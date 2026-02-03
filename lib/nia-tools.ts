import { tool } from "ai";
import { z } from "zod";

const NIA_API_BASE = "https://apigcp.trynia.ai/v2";

// Logging helpers
const log = {
  tool: (name: string, input: unknown) => {
    console.log(`\n🔧 [NIA TOOL] ${name}`);
    console.log(`   Input:`, JSON.stringify(input, null, 2).split('\n').join('\n   '));
  },
  success: (name: string, summary: string) => {
    console.log(`✅ [NIA SUCCESS] ${name}: ${summary}`);
  },
  error: (name: string, error: string) => {
    console.error(`❌ [NIA ERROR] ${name}: ${error}`);
  },
  response: (data: unknown) => {
    const preview = JSON.stringify(data, null, 2);
    const lines = preview.split('\n');
    const truncated = lines.length > 20
      ? lines.slice(0, 20).join('\n') + '\n   ... (truncated)'
      : preview;
    console.log(`   Response:`, truncated.split('\n').join('\n   '));
  }
};

async function niaFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const apiKey = process.env.NIA_API_KEY;
  if (!apiKey) {
    throw new Error("NIA_API_KEY environment variable is not set");
  }

  return fetch(`${NIA_API_BASE}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
}

/**
 * Get Simon Willison blog source UUID
 */
export function getSimonWillisonBlogSource(): string {
  const source = process.env.NIA_SIMONWILLISON_ID;
  if (!source) {
    throw new Error("NIA_SIMONWILLISON_ID not configured");
  }
  return source;
}

/**
 * Get Simon Willison blog sources as array (for search)
 */
export function getSimonWillisonBlogSources(): string[] {
  const source = getSimonWillisonBlogSource();
  return source ? [source] : [];
}


/**
 * Semantic search over Simon Willison's weblog
 */
export const searchBlog = tool({
  description: `Search Simon Willison's weblog using semantic search.

Searches across indexed blog content including:
- Blog posts and essays
- TILs (Today I Learned)
- Notes on tools, APIs, and libraries
- Datasette, SQLite, LLMs, and data journalism
- Links and annotations

Use this to find posts about specific topics, tools, or ideas.`,
  inputSchema: z.object({
    query: z
      .string()
      .describe("The search query - a question, topic, tool, or idea to search for"),
  }),
  execute: async ({ query }) => {
    const sources = getSimonWillisonBlogSources();

    if (sources.length === 0) {
      throw new Error("No Simon Willison blog source configured. Check your .env");
    }

    log.tool("searchBlog", {
      query,
      sourceCount: sources.length
    });

    const body: Record<string, unknown> = {
      messages: [{ role: "user", content: query }],
      search_mode: "sources",
      include_sources: true,
      data_sources: sources,
    };

    const response = await niaFetch("/search/query", {
      method: "POST",
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const error = await response.text();
      log.error("searchBlog", error);
      throw new Error(`Nia API error: ${error}`);
    }

    const data = await response.json();
    const sourcesCount = data.sources?.length || 0;
    log.success("searchBlog", `Found ${sourcesCount} sources`);
    log.response(data);
    return data;
  },
});

/**
 * Get the tree structure of the indexed blog
 */
export const browseBlog = tool({
  description:
    "Get the structure of the indexed Simon Willison weblog content. Use this to explore available sections and paths.",
  inputSchema: z.object({
    sourceId: z
      .string()
      .optional()
      .describe("Optional: specific source ID (defaults to NIA_SIMONWILLISON_ID)"),
  }),
  execute: async ({ sourceId }) => {
    const resolvedSourceId = sourceId || getSimonWillisonBlogSource();
    log.tool("browseBlog", { sourceId: resolvedSourceId });
    const response = await niaFetch(`/data-sources/${encodeURIComponent(resolvedSourceId)}/tree`);

    if (!response.ok) {
      const error = await response.text();
      log.error("browseBlog", error);
      throw new Error(`Nia API error: ${error}`);
    }

    const data = await response.json();
    const result = {
      tree: data.tree_string,
      pageCount: data.page_count,
      baseUrl: data.base_url,
      sourceId: resolvedSourceId,
    };
    log.success("browseBlog", `Found ${result.pageCount} pages`);
    log.response(result);
    return result;
  },
});

/**
 * Read the full content of a blog post
 */
export const readBlogPost = tool({
  description:
    "Read the full content of a specific blog post. Use after searchBlog or browseBlog to get complete context.",
  inputSchema: z.object({
    path: z
      .string()
      .describe("Virtual path to read. Get paths from browseBlog or search results."),
    sourceId: z
      .string()
      .optional()
      .describe("Optional: specific source ID (defaults to NIA_SIMONWILLISON_ID)"),
  }),
  execute: async ({ path, sourceId }) => {
    const resolvedSourceId = sourceId || getSimonWillisonBlogSource();
    log.tool("readBlogPost", { path, sourceId: resolvedSourceId });
    const params = new URLSearchParams({ path });
    const response = await niaFetch(
      `/data-sources/${encodeURIComponent(resolvedSourceId)}/read?${params.toString()}`
    );

    if (!response.ok) {
      const error = await response.text();
      log.error("readBlogPost", error);
      throw new Error(`Nia API error: ${error}`);
    }

    const data = await response.json();
    const result = {
      path: data.path,
      url: data.url,
      content: data.content,
      metadata: data.metadata,
      sourceId: resolvedSourceId,
    };
    const contentLength = result.content?.length || 0;
    log.success("readBlogPost", `Read ${contentLength} chars from ${path}`);
    return result;
  },
});

/**
 * Search blog using pattern matching
 */
export const grepBlog = tool({
  description:
    "Search the Simon Willison blog using pattern matching. Use for exact terms, function names, URLs, or specific text patterns.",
  inputSchema: z.object({
    pattern: z
      .string()
      .describe("Regex pattern to search for (e.g., 'SQLite', 'Datasette', 'LLM', 'python')"),
    path: z
      .string()
      .default("/")
      .describe("Limit search to this virtual path prefix"),
    sourceId: z
      .string()
      .optional()
      .describe("Optional: specific source ID (defaults to NIA_SIMONWILLISON_ID)"),
    contextLines: z
      .number()
      .min(0)
      .max(10)
      .optional()
      .describe("Lines before AND after each match (default: 3)"),
    linesAfter: z
      .number()
      .min(0)
      .max(20)
      .optional()
      .describe("Lines after each match (like grep -A). Overrides contextLines for after."),
    linesBefore: z
      .number()
      .min(0)
      .max(20)
      .optional()
      .describe("Lines before each match (like grep -B). Overrides contextLines for before."),
    caseSensitive: z
      .boolean()
      .default(false)
      .describe("Case-sensitive matching (default is case-insensitive)"),
    wholeWord: z
      .boolean()
      .default(false)
      .describe("Match whole words only"),
    fixedString: z
      .boolean()
      .default(false)
      .describe("Treat pattern as literal string, not regex"),
    maxMatchesPerFile: z
      .number()
      .min(1)
      .max(100)
      .default(10)
      .describe("Maximum matches to return per file"),
    maxTotalMatches: z
      .number()
      .min(1)
      .max(1000)
      .default(100)
      .describe("Maximum total matches to return"),
    outputMode: z
      .enum(["content", "files_with_matches", "count"])
      .default("content")
      .describe("Output format: content (matched lines), files_with_matches (file paths only), count (match counts)"),
    highlight: z
      .boolean()
      .default(false)
      .describe("Add >>markers<< around matched text in results"),
    exhaustive: z
      .boolean()
      .default(true)
      .describe("Search ALL chunks for complete results (true = like real grep, false = faster BM25 pre-filter)"),
  }),
  execute: async ({
    pattern,
    path,
    sourceId,
    contextLines,
    linesAfter,
    linesBefore,
    caseSensitive,
    wholeWord,
    fixedString,
    maxMatchesPerFile,
    maxTotalMatches,
    outputMode,
    highlight,
    exhaustive,
  }) => {
    const resolvedSourceId = sourceId || getSimonWillisonBlogSource();
    log.tool("grepBlog", { pattern, path, sourceId: resolvedSourceId, outputMode, exhaustive });

    // Build request body, only including defined values
    const requestBody: Record<string, unknown> = {
      pattern,
      context_lines: contextLines ?? 3,
    };

    if (path) requestBody.path = path;
    if (linesAfter !== undefined) requestBody.A = linesAfter;
    if (linesBefore !== undefined) requestBody.B = linesBefore;
    if (caseSensitive !== undefined) requestBody.case_sensitive = caseSensitive;
    if (wholeWord !== undefined) requestBody.whole_word = wholeWord;
    if (fixedString !== undefined) requestBody.fixed_string = fixedString;
    if (maxMatchesPerFile !== undefined) requestBody.max_matches_per_file = maxMatchesPerFile;
    if (maxTotalMatches !== undefined) requestBody.max_total_matches = maxTotalMatches;
    if (outputMode) requestBody.output_mode = outputMode;
    if (highlight !== undefined) requestBody.highlight = highlight;
    if (exhaustive !== undefined) requestBody.exhaustive = exhaustive;

    const response = await niaFetch(`/data-sources/${encodeURIComponent(resolvedSourceId)}/grep`, {
      method: "POST",
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const error = await response.text();
      log.error("grepBlog", error);
      throw new Error(`Nia API error: ${error}`);
    }

    const data = await response.json();
    const result = {
      matches: data.matches,
      files: data.files,
      counts: data.counts,
      pattern: data.pattern,
      pathFilter: data.path_filter,
      totalMatches: data.total_matches,
      filesSearched: data.files_searched,
      filesWithMatches: data.files_with_matches,
      truncated: data.truncated,
      options: data.options,
      sourceId: resolvedSourceId,
    };
    log.success("grepBlog", `Found ${result.totalMatches} matches in ${result.filesWithMatches || result.filesSearched} files`);
    log.response(result);
    return result;
  },
});

/**
 * Web search for additional context
 */
export const webSearch = tool({
 description:
    "Search the web for additional context not available in the indexed blog. Use sparingly - prefer searchBlog first.",
  inputSchema: z.object({
    query: z.string().describe("Search query"),
    numResults: z
      .number()
      .min(1)
      .max(10)
      .default(5)
      .describe("Number of results to return"),
    category: z
      .enum(["github", "company", "research", "news", "tweet", "pdf", "blog"])
      .optional()
      .describe("Filter by content category"),
    daysBack: z
      .number()
      .optional()
      .describe("Limit results to the last N days (recency filter)"),
    findSimilarTo: z
      .string()
      .optional()
      .describe("URL to find similar content to"),
  }),
  execute: async ({ query, numResults, category, daysBack, findSimilarTo }) => {
    log.tool("webSearch", { query, numResults, category, daysBack, findSimilarTo });
    const response = await niaFetch("/search/web", {
      method: "POST",
      body: JSON.stringify({
        query,
        num_results: numResults,
        ...(category && { category }),
        ...(daysBack !== undefined && { days_back: daysBack }),
        ...(findSimilarTo && { find_similar_to: findSimilarTo }),
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      log.error("webSearch", error);
      throw new Error(`Nia API error: ${error}`);
    }

    const data = await response.json();
    const resultsCount = (data.github_repos?.length || 0) + (data.documentation?.length || 0) + (data.other_content?.length || 0);
    log.success("webSearch", `Found ${resultsCount} web results`);
    log.response(data);
    return data;
  },
});

/**
 * Get full content by path (from search results)
 */
export const getBlogContent = tool({
  description:
    "Retrieve the full content of a specific blog page. Use this when you have a path from searchBlog results.",
  inputSchema: z.object({
    path: z
      .string()
      .describe("The virtual path (from search results or browseBlog)"),
    sourceId: z
      .string()
      .optional()
      .describe("Optional: specific source ID (defaults to NIA_SIMONWILLISON_ID)"),
  }),
  execute: async ({ path, sourceId }) => {
    const resolvedSourceId = sourceId || getSimonWillisonBlogSource();
    log.tool("getBlogContent", { path, sourceId: resolvedSourceId });

    const params = new URLSearchParams({ path });
    const response = await niaFetch(
      `/data-sources/${encodeURIComponent(resolvedSourceId)}/read?${params.toString()}`
    );

    if (!response.ok) {
      const error = await response.text();
      log.error("getBlogContent", error);
      throw new Error(`Nia API error: ${error}`);
    }

    const data = await response.json();
    const contentLength = data.content?.length || 0;
    log.success("getBlogContent", `Retrieved ${contentLength} chars from ${path}`);
    return {
      success: data.success,
      path: data.path,
      url: data.url,
      content: data.content,
      metadata: data.metadata,
    };
  },
});

/**
 * List directory contents at a specific path
 */
export const lsBlog = tool({
  description: `List contents of a virtual directory in the blog. Like the Unix 'ls' command.
Shows files (pages) and subdirectories at the specified path.
Use this to explore specific sections without loading the full tree.`,
  inputSchema: z.object({
    path: z
      .string()
      .default("/")
      .describe("Virtual path to list (default is root '/')"),
    sourceId: z
      .string()
      .optional()
      .describe("Optional: specific source ID (defaults to NIA_SIMONWILLISON_ID)"),
  }),
  execute: async ({ path, sourceId }) => {
    const resolvedSourceId = sourceId || getSimonWillisonBlogSource();
    log.tool("lsBlog", { path, sourceId: resolvedSourceId });

    const params = new URLSearchParams({ path });
    const response = await niaFetch(
      `/data-sources/${encodeURIComponent(resolvedSourceId)}/ls?${params.toString()}`
    );

    if (!response.ok) {
      const error = await response.text();
      log.error("lsBlog", error);
      throw new Error(`Nia API error: ${error}`);
    }

    const data = await response.json();
    const result = {
      success: data.success,
      path: data.path,
      directories: data.directories,
      files: data.files,
      total: data.total,
      sourceId: resolvedSourceId,
    };
    log.success("lsBlog", `Found ${data.directories?.length || 0} dirs, ${data.files?.length || 0} files at ${path}`);
    log.response(result);
    return result;
  },
});

/**
 * Get blog content by URL directly
 */
export const getBlogContentByUrl = tool({
  description: `Retrieve blog page content using a direct URL. 
Use this when you have the actual URL (e.g., from search result metadata) rather than a virtual path.`,
  inputSchema: z.object({
    url: z
      .string()
      .describe("Direct URL of the page (e.g., https://simonwillison.net/2024/...)"),
    sourceId: z
      .string()
      .optional()
      .describe("Optional: specific source ID (defaults to NIA_SIMONWILLISON_ID)"),
  }),
  execute: async ({ url, sourceId }) => {
    const resolvedSourceId = sourceId || getSimonWillisonBlogSource();
    log.tool("getBlogContentByUrl", { url, sourceId: resolvedSourceId });

    const params = new URLSearchParams({ url });
    const response = await niaFetch(
      `/data-sources/${encodeURIComponent(resolvedSourceId)}/content?${params.toString()}`
    );

    if (!response.ok) {
      const error = await response.text();
      log.error("getBlogContentByUrl", error);
      throw new Error(`Nia API error: ${error}`);
    }

    const data = await response.json();
    const contentLength = data.content?.length || 0;
    log.success("getBlogContentByUrl", `Retrieved ${contentLength} chars from ${url}`);
    return {
      success: data.success,
      content: data.content,
      url: data.url,
      metadata: data.metadata,
    };
  },
});

// Export all tools as a single object for easy use
export const niaSimonTools = {
  // Blog tools
  searchBlog,
  browseBlog,
  readBlogPost,
  grepBlog,
  getBlogContent,
  lsBlog,
  getBlogContentByUrl,
  // General tool
  webSearch,
};
