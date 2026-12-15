export type IndentOption = '2' | '4' | 'tab';

export interface JsonValidationResult {
  valid: boolean;
  value?: unknown;
  errorMessage?: string;
  errorLine?: number;
  errorColumn?: number;
}

export interface JsonStats {
  topLevelType: string;
  totalNodes: number;
  maxDepth: number;
  bytes: number;
}

export function validateJson(input: string): JsonValidationResult {
  if (!input.trim()) {
    return { valid: false, errorMessage: 'Enter or drop JSON to validate and format.' };
  }

  try {
    const value = JSON.parse(input) as unknown;
    return { valid: true, value };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON';
    const posMatch = message.match(/position\s+(\d+)/i);
    let errorLine: number | undefined;
    let errorColumn: number | undefined;

    if (posMatch) {
      const pos = Number(posMatch[1]);
      if (!Number.isNaN(pos) && pos >= 0) {
        const upToPos = input.slice(0, pos);
        const lines = upToPos.split(/\r?\n/);
        errorLine = lines.length;
        errorColumn = lines[lines.length - 1].length + 1;
      }
    } else {
      const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
      if (lineColMatch) {
        errorLine = Number(lineColMatch[1]);
        errorColumn = Number(lineColMatch[2]);
      }
    }

    return {
      valid: false,
      errorMessage: message,
      errorLine,
      errorColumn,
    };
  }
}

export function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJsonKeys);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort((a, b) => a.localeCompare(b))) {
      sorted[key] = sortJsonKeys(record[key]);
    }
    return sorted;
  }
  return value;
}

export function formatJsonValue(
  value: unknown,
  options: { indent: IndentOption; minify?: boolean; sortKeys?: boolean }
): string {
  const prepared = options.sortKeys ? sortJsonKeys(value) : value;
  if (options.minify) {
    return JSON.stringify(prepared);
  }
  const space = options.indent === 'tab' ? '\t' : Number(options.indent);
  return JSON.stringify(prepared, null, space);
}

export function computeJsonStats(value: unknown, rawText: string): JsonStats {
  let totalNodes = 0;
  let maxDepth = 0;

  const walk = (node: unknown, depth: number) => {
    totalNodes += 1;
    if (depth > maxDepth) maxDepth = depth;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
    } else if (node !== null && typeof node === 'object') {
      for (const val of Object.values(node as Record<string, unknown>)) {
        walk(val, depth + 1);
      }
    }
  };

  walk(value, 1);

  const topLevelType = Array.isArray(value)
    ? `array (${value.length})`
    : value === null
      ? 'null'
      : typeof value === 'object'
        ? `object (${Object.keys(value as Record<string, unknown>).length} keys)`
        : typeof value;

  return {
    topLevelType,
    totalNodes,
    maxDepth,
    bytes: new Blob([rawText]).size,
  };
}

export const SAMPLE_JSON = JSON.stringify(
  {
    service: 'btools',
    version: '0.2.0',
    clientSideOnly: true,
    updatedAt: '2026-12-16T01:12:00Z',
    tools: [
      { id: 'csv-reader', category: 'data', formats: ['.csv', '.tsv'], active: true },
      { id: 'markdown-viewer', category: 'documents', formats: ['.md', '.markdown'], active: true },
      { id: 'json-formatter', category: 'developer', formats: ['.json', '.geojson'], active: true },
    ],
    limits: {
      maxUploadMb: null,
      serverCalls: 0,
    },
  },
  null,
  2
);
