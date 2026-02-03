# Simon Willison Weblog Assistant

AI-powered search assistant for the Simon Willison weblog, built with Next.js and powered by [Nia](https://trynia.ai).

## Features

- Search across the Simon Willison blog archive
- Pattern matching for specific terms, APIs, and quotes
- Direct access to full post content
- Multi-model support (Claude)

## Quick Start

1. Clone the repo
2. Copy `.env.example` to `.env` and fill in:
   - `NIA_API_KEY` - Get from [trynia.ai](https://trynia.ai)
   - `AI_GATEWAY_API_KEY` - Your AI provider key
   - `NIA_SIMONWILLISON_ID` - Subscribe to the Simon Willison blog source at [app.trynia.ai/explore](https://app.trynia.ai/explore), then copy the source UUID
3. Install & run:
   ```bash
   bun install
   bun run dev
   ```

## Data Source

- **Simon Willison’s Weblog**: simonwillison.net - Posts, TILs, links, and essays

The source is indexed using [Nia](https://trynia.ai).

## Docs

[docs.trynia.ai](https://docs.trynia.ai)
