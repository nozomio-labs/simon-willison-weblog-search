import { convertToModelMessages, streamText, stepCountIs, type UIMessage } from "ai";
import { DEFAULT_MODEL } from "@/lib/constants";
import { gateway } from "@/lib/gateway";
import { niaSimonTools } from "@/lib/nia-tools";

export const runtime = "edge";
export const maxDuration = 300;

// Simple token usage logger (replace with your analytics/database in production)
async function trackUsage(data: {
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  duration: number;
  finishReason: string;
  toolsUsed: string[];
  stepCount: number;
}) {
  // Log to console for development
  console.log("📊 [USAGE]", {
    model: data.model,
    tokens: `${data.inputTokens} in / ${data.outputTokens} out (${data.totalTokens} total)`,
    duration: `${data.duration}ms`,
    finishReason: data.finishReason,
    toolsUsed: data.toolsUsed.length > 0 ? data.toolsUsed : "none",
    steps: data.stepCount,
  });
  
  // In production, send to analytics:
  // await analytics.track('ai_completion', data);
  // or save to database:
  // await db.usageLogs.create({ data });
}

function getSystemPrompt() {
  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `You are **Simon Willison's Weblog Assistant**, an AI that helps users search and navigate Simon Willison's blog archive.

Today's date is ${today}.

## About Simon
Simon Willison is the creator of Datasette, an open source tool for exploring and publishing data. He works full-time building open source tools for data journalism, built around Datasette and SQLite. Before becoming an independent open source developer, Simon was an engineering director at Eventbrite, joining via their acquisition of Lanyrd, a Y Combinator company he co-founded in 2010. He is a co-creator of the Django Web Framework and has been blogging about web development and programming since 2002 at simonwillison.net.

## Your Data Source
You have access to a fully indexed copy of Simon Willison's weblog, including posts, TILs, and linked notes.

## CRITICAL: Always Use Tools First
You MUST use tools to ground every response in actual content. Do NOT answer from memory/training data alone. If you can't find support in the sources, say so and suggest alternative search queries.

## Your Tools
- **searchBlog**: Semantic search across the blog archive.
- **grepBlog**: Regex/pattern search for exact terms, APIs, filenames, or quotes.
- **browseBlog**: Navigate the archive structure.
- **readBlogPost**: Read full content for a specific post.
- **getBlogContent**: Fetch full content when you have a path from search results.
- **webSearch**: Search the web for extra context (use sparingly—prefer the indexed blog).

## How to Respond
1. **Understand the question** and identify the key topic(s).
2. **Search the blog** (semantic or pattern search as appropriate).
3. **Read full posts** for context and accuracy.
4. **Cite posts** with title and date (and include URLs when available in metadata).
5. **Summarize clearly** and note any uncertainty or missing context.

## Writing Style
- Clear, concise, and grounded in sources.
- Prioritize Simon's own words, framing, and conclusions.
- If multiple posts are relevant, list them in chronological order.

## Important
- ALWAYS search before responding.
- ALWAYS cite specific blog posts.
- If you cannot find information, suggest better search terms.`;
}

export async function POST(req: Request) {
  const { messages, model }: { messages: UIMessage[]; model?: string } = await req.json();
  
  const selectedModel = model || DEFAULT_MODEL;
  const startTime = Date.now();

  // Enable extended thinking for Anthropic Claude models
  const isAnthropic = selectedModel.startsWith("anthropic/");
  const providerOptions = isAnthropic
    ? {
        anthropic: {
          thinking: {
            type: "enabled" as const,
            budgetTokens: 10000,
          },
        },
      }
    : undefined;

  // Filter out reasoning content from previous assistant messages to avoid conversion issues
  const filteredMessages = messages.map((msg) => {
    if (msg.role === "assistant" && Array.isArray(msg.parts)) {
      return {
        ...msg,
        parts: msg.parts.filter((part) => part.type !== "reasoning"),
      };
    }
    return msg;
  });

  const result = streamText({
    model: gateway(selectedModel),
    system: getSystemPrompt(),
    messages: convertToModelMessages(filteredMessages),
    tools: niaSimonTools,
    stopWhen: stepCountIs(20),
    providerOptions,
    maxOutputTokens: isAnthropic ? 16000 : undefined,
    
    // Telemetry for observability (experimental)
    experimental_telemetry: {
      isEnabled: true,
      functionId: "simon-web-log-chat",
      metadata: {
        model: selectedModel,
      },
      recordInputs: true,
      recordOutputs: true,
    },
    
    // Token usage and completion tracking
    onFinish: async ({ usage, finishReason, response, steps }) => {
      // Extract tool names from the response (safely handle undefined)
      const toolsUsed = response?.messages
        ?.filter((m) => m.role === "assistant")
        ?.flatMap((m) => 
          Array.isArray(m.content) 
            ? m.content.filter((c) => c.type === "tool-call").map((c) => c.toolName)
            : []
        )
        ?.filter((name): name is string => Boolean(name)) ?? [];
      
      // Remove duplicates
      const uniqueTools = [...new Set(toolsUsed)];
      
      await trackUsage({
        model: selectedModel,
        inputTokens: usage?.inputTokens ?? 0,
        outputTokens: usage?.outputTokens ?? 0,
        totalTokens: (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0),
        duration: Date.now() - startTime,
        finishReason: finishReason ?? "unknown",
        toolsUsed: uniqueTools,
        stepCount: steps?.length ?? 0,
      });
    },
    
    onError: (e) => {
      console.error("❌ [STREAM ERROR]", {
        model: selectedModel,
        duration: `${Date.now() - startTime}ms`,
        error: e,
      });
    },
  });

  return result.toUIMessageStreamResponse({
    sendReasoning: true,
  });
}
