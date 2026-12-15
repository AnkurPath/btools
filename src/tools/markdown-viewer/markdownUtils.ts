export interface HeadingItem {
  level: number;
  text: string;
  id: string;
}

export interface MarkdownStats {
  words: number;
  chars: number;
  lines: number;
  readingMinutes: number;
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-');
}

export function extractHeadings(markdown: string): HeadingItem[] {
  const lines = markdown.split(/\r?\n/);
  const headings: HeadingItem[] = [];
  const slugCounts = new Map<string, number>();
  let inCodeFence = false;
  let fenceChar = '';

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inCodeFence) {
        inCodeFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inCodeFence = false;
        fenceChar = '';
      }
      continue;
    }

    if (inCodeFence) continue;

    const match = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (!match) continue;

    const level = match[1].length;
    const rawText = match[2]
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[`*_~]/g, '')
      .trim();

    if (!rawText) continue;

    const baseSlug = slugifyHeading(rawText) || 'section';
    const seen = slugCounts.get(baseSlug) ?? 0;
    slugCounts.set(baseSlug, seen + 1);
    const id = seen === 0 ? baseSlug : `${baseSlug}-${seen}`;

    headings.push({ level, text: rawText, id });
  }

  return headings;
}

export function computeMarkdownStats(markdown: string): MarkdownStats {
  const trimmed = markdown.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = markdown.length;
  const lines = markdown ? markdown.split(/\r?\n/).length : 0;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { words, chars, lines, readingMinutes };
}

export function wrapStandaloneHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.7;
      max-width: 820px;
      margin: 2.5rem auto;
      padding: 0 1.25rem;
      color: #0f172a;
    }
    h1, h2 { border-bottom: 1px solid #e2e8f0; padding-bottom: 0.3em; }
    pre { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 1rem; overflow-x: auto; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; }
    :not(pre) > code { background: #f1f5f9; padding: 0.15em 0.35em; border-radius: 4px; }
    table { border-collapse: collapse; width: 100%; margin: 1.25em 0; }
    th, td { border: 1px solid #e2e8f0; padding: 0.5rem 0.75rem; text-align: left; }
    th { background: #f8fafc; }
    blockquote { border-left: 4px solid #3b82f6; margin: 1em 0; padding: 0.5em 1em; background: #f8fafc; color: #475569; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

export const SAMPLE_MARKDOWN = `# btools Markdown Viewer

A fast, **100% client-side** Markdown editor & reader with GitHub Flavored Markdown (GFM), syntax highlighting, and a live Table of Contents.

## Key Features

- [x] Live **Split**, **Preview**, and **Editor** layouts
- [x] GitHub Flavored Markdown tables, task lists, and strikethrough
- [x] Syntax-highlighted code blocks with one-click copy
- [x] Clickable **Table of Contents** outline
- [x] Export as \`.md\` or standalone \`.html\`, or print to PDF

> **Privacy First:** Everything renders locally inside your browser. No text or files are ever sent to a server.

## Code Highlighting Example

\`\`\`typescript
export interface ToolDefinition {
  id: string;
  name: string;
  category: 'data' | 'documents' | 'developer' | 'text';
  acceptedFileExtensions?: string[];
}

export function greet(tool: ToolDefinition): string {
  return \`Loaded \${tool.name} (\${tool.id})\`;
}
\`\`\`

## Supported Shortcuts & Formats

| Action | Format / Feature | Status |
| --- | --- | --- |
| Drag & Drop | \`.md\`, \`.markdown\`, \`.mdx\` | Ready |
| Tables & Checklists | GFM Specification | Ready |
| Code Blocks | Auto language detection | Ready |
| Export | Markdown & Standalone HTML | Ready |

## Adding More Tools Later

Because **btools** uses a central registry in \`src/tools/registry.ts\`, you can drop in new browser utilities (JSON Formatter, Diff Viewer, Regex Tester, JWT Decoder) without touching the shell.
`;
