import { lazy } from 'react';
import { FileText, Table } from 'lucide-react';
import type { ToolCategory, ToolDefinition } from './types';

export const TOOLS: ToolDefinition[] = [
  {
    id: 'csv-reader',
    name: 'CSV Reader',
    shortDescription:
      'Inspect, search, sort, filter, summarize columns, and export CSV/TSV datasets right in your browser.',
    category: 'data',
    icon: Table,
    keywords: ['csv', 'tsv', 'table', 'spreadsheet', 'excel', 'data', 'delimiter', 'json'],
    acceptedFileExtensions: ['.csv', '.tsv'],
    component: lazy(() => import('./csv-reader/CsvReaderTool')),
  },
  {
    id: 'markdown-viewer',
    name: 'Markdown Viewer',
    shortDescription:
      'Live split editor & GitHub-flavored Markdown reader with syntax highlighting, table of contents, and HTML export.',
    category: 'documents',
    icon: FileText,
    keywords: ['markdown', 'md', 'readme', 'gfm', 'preview', 'editor', 'docs', 'html'],
    acceptedFileExtensions: ['.md', '.markdown', '.mdx'],
    component: lazy(() => import('./markdown-viewer/MarkdownViewerTool')),
  },
];

export function findToolById(id: string | null | undefined): ToolDefinition | undefined {
  if (!id) return undefined;
  return TOOLS.find((tool) => tool.id === id);
}

export function findToolForFile(file: File): ToolDefinition | undefined {
  const lowerName = file.name.toLowerCase();
  return TOOLS.find((tool) =>
    tool.acceptedFileExtensions?.some((ext) => lowerName.endsWith(ext.toLowerCase()))
  );
}

export function filterTools(query: string, category: ToolCategory | 'all' = 'all'): ToolDefinition[] {
  const q = query.trim().toLowerCase();
  return TOOLS.filter((tool) => {
    if (category !== 'all' && tool.category !== category) return false;
    if (!q) return true;
    return (
      tool.name.toLowerCase().includes(q) ||
      tool.shortDescription.toLowerCase().includes(q) ||
      tool.keywords.some((kw) => kw.toLowerCase().includes(q))
    );
  });
}
