# CLAUDE.md

This file provides guidance to Claude Code when working with this repository.

## Project Overview

An AI assistant that searches and navigates the indexed Simon Willison weblog (simonwillison.net), powered by [Nia](https://trynia.ai). The agent helps users find essays, TILs, and notes on Datasette, SQLite, AI tooling, and the modern web.

## Commands

```bash
bun install       # Install dependencies
bun run dev       # Start development server
bun run build     # Production build
bun run lint      # Run ESLint
bun run type-check # TypeScript checking
```

## Architecture

### Tech Stack
- **Framework**: Next.js 15 with App Router (edge runtime)
- **AI**: Vercel AI SDK with streaming support
- **Styling**: Tailwind CSS v4 with shadcn/ui
- **Package Manager**: pnpm (via bun)

### Key Files
- `app/api/chat/route.ts` - Chat endpoint with Simon Willison weblog system prompt
- `lib/nia-tools.ts` - Nia tools for blog search (searchBlog, browseBlog, etc.)
- `lib/constants.ts` - Model configuration
- `components/chat.tsx` - Main chat interface

### Nia Tools

#### Blog Tools
- **searchBlog**: Semantic search across the blog archive
- **browseBlog**: Navigate the archive structure
- **readBlogPost**: Read full blog post content
- **grepBlog**: Pattern matching search in the blog
- **getBlogContent**: Fetch full content from search results

#### General Tools
- **webSearch**: External web search (use sparingly)

### Environment Variables
```
NIA_API_KEY              # Nia API key
AI_GATEWAY_API_KEY       # AI provider gateway key
NIA_SIMONWILLISON_ID     # Indexed Simon Willison blog source UUID
```
