import { describe, expect, it } from 'vitest';
import {
  computeColumnStats,
  filterRowIndices,
  parseCsvText,
  serializeFullCsv,
  serializeToJson,
  sortRowIndices,
} from '../csv-reader/csvUtils';
import { computeMarkdownStats, extractHeadings } from '../markdown-viewer/markdownUtils';
import { computeJsonStats, formatJsonValue, sortJsonKeys, validateJson } from '../json-formatter/jsonUtils';
import {
  buildSplitRows,
  computeDiffStats,
  computeInlineDiff,
  computeLineDiff,
  formatUnifiedPatch,
} from '../diff-viewer/diffUtils';
import { filterTools, findToolForFile } from '../registry';

describe('tool registry', () => {
  it('matches files to tools by extension', () => {
    const csvTool = findToolForFile({ name: 'report.CSV' } as File);
    const mdTool = findToolForFile({ name: 'README.markdown' } as File);
    const jsonTool = findToolForFile({ name: 'package.json' } as File);
    const unknownTool = findToolForFile({ name: 'photo.png' } as File);

    expect(csvTool?.id).toBe('csv-reader');
    expect(mdTool?.id).toBe('markdown-viewer');
    expect(jsonTool?.id).toBe('json-formatter');
    expect(unknownTool).toBeUndefined();
  });

  it('filters tools by search query and category', () => {
    expect(filterTools('csv').map((t) => t.id)).toEqual(['csv-reader']);
    expect(filterTools('gfm', 'documents').map((t) => t.id)).toEqual(['markdown-viewer']);
    expect(filterTools('csv', 'documents')).toEqual([]);
  });
});

describe('csvUtils', () => {
  it('parses quoted CSV fields and deduplicates headers', () => {
    const raw = 'name,score,name\n"Lin, Maya",100,extra\nBob,25,';
    const parsed = parseCsvText(raw, { delimiter: 'auto', hasHeader: true });

    expect(parsed.headers).toEqual(['name', 'score', 'name (2)']);
    expect(parsed.rows).toEqual([
      ['Lin, Maya', '100', 'extra'],
      ['Bob', '25', ''],
    ]);
  });

  it('infers numeric stats, avoids false date matches on IDs, and sorts numerically', () => {
    const headers = ['id', 'created_at', 'price'];
    const rows = [
      ['ORD-1001', '2026-01-04', '100'],
      ['ORD-1002', '2026-01-05', '20'],
      ['ORD-1003', '2026-01-06', ''],
      ['ORD-1004', '2026-01-07', '5'],
    ];
    const stats = computeColumnStats(headers, rows);
    expect(stats[0].type).toBe('text');
    expect(stats[1].type).toBe('date');
    expect(stats[2].type).toBe('number');
    expect(stats[2].min).toBe(5);
    expect(stats[2].max).toBe(100);
    expect(stats[2].emptyCount).toBe(1);

    const asc = sortRowIndices([0, 1, 2, 3], rows, 2, 'asc', 'number');
    expect(asc).toEqual([3, 1, 0, 2]);
  });

  it('serializes rows to JSON objects and full CSV with/without headers', () => {
    const json = serializeToJson(['id', 'ok'], [['1', 'yes']]);
    expect(JSON.parse(json)).toEqual([{ id: '1', ok: 'yes' }]);

    expect(serializeFullCsv(['id', 'ok'], [['1', 'yes']], true)).toBe('id,ok\r\n1,yes');
    expect(serializeFullCsv(['id', 'ok'], [['1', 'yes']], true, '\t')).toBe('id\tok\r\n1\tyes');
    expect(serializeFullCsv(['Column 1', 'Column 2'], [['1', 'yes']], false)).toBe('1,yes');
  });

  it('filters rows by a specific column and per-column filters', () => {
    const rows = [
      ['Alice', 'Europe', 'Delivered'],
      ['Bob', 'North America', 'Delivered'],
      ['Europe Corp', 'APAC', 'Cancelled'],
    ];

    // Searching "europe" only in column 1 (region) should exclude row 2 ("Europe Corp")
    expect(
      filterRowIndices(rows, { searchQuery: 'europe', searchColumn: 1 })
    ).toEqual([0]);

    // Multi-column filters combine with AND
    expect(
      filterRowIndices(rows, {
        searchQuery: '',
        searchColumn: 'all',
        columnFilters: { 2: 'delivered', 1: 'north' },
      })
    ).toEqual([1]);
  });
});

describe('markdownUtils', () => {
  it('extracts headings outside fenced code blocks with deduplicated slugs', () => {
    const md = [
      '# Title',
      '```md',
      '# Ignored Heading',
      '```',
      '## Setup',
      '## Setup',
      '### Deep [Link](https://example.com)',
    ].join('\n');

    expect(extractHeadings(md)).toEqual([
      { level: 1, text: 'Title', id: 'title' },
      { level: 2, text: 'Setup', id: 'setup' },
      { level: 2, text: 'Setup', id: 'setup-1' },
      { level: 3, text: 'Deep Link', id: 'deep-link' },
    ]);
  });

  it('computes word, line, and reading-time stats', () => {
    const stats = computeMarkdownStats('Hello world\nSecond line');
    expect(stats.words).toBe(4);
    expect(stats.lines).toBe(2);
    expect(stats.readingMinutes).toBe(1);
  });
});

describe('jsonUtils', () => {
  it('validates valid and invalid JSON with line/column info', () => {
    const ok = validateJson('{"a": 1}');
    expect(ok.valid).toBe(true);
    expect(ok.value).toEqual({ a: 1 });

    const bad = validateJson('{\n  "a": \n}');
    expect(bad.valid).toBe(false);
    expect(bad.errorMessage).toBeTruthy();
  });

  it('sorts object keys recursively, formats, minifies, and computes stats', () => {
    const input = { b: 1, a: { d: 2, c: 3 } };
    expect(Object.keys(sortJsonKeys(input) as Record<string, unknown>)).toEqual(['a', 'b']);

    const pretty = formatJsonValue(input, { indent: '2', sortKeys: true });
    expect(pretty).toBe('{\n  "a": {\n    "c": 3,\n    "d": 2\n  },\n  "b": 1\n}');

    const minified = formatJsonValue(input, { indent: '2', minify: true, sortKeys: true });
    expect(minified).toBe('{"a":{"c":3,"d":2},"b":1}');

    const stats = computeJsonStats(input, minified);
    expect(stats.topLevelType).toBe('object (2 keys)');
    expect(stats.maxDepth).toBe(3);
  });
});

describe('diffUtils', () => {
  it('computes line diffs, inline word diffs, stats, and unified patches', () => {
    const lines = computeLineDiff('alpha\nbeta value\ngamma', 'alpha\nbeta updated\ngamma\ndelta');
    const stats = computeDiffStats(lines);

    expect(stats.unchanged).toBe(2);
    expect(stats.removed).toBe(1);
    expect(stats.added).toBe(2);

    const inline = computeInlineDiff('beta value', 'beta updated');
    expect(inline.leftTokens).toEqual([
      { type: 'equal', text: 'beta ' },
      { type: 'remove', text: 'value' },
    ]);
    expect(inline.rightTokens).toEqual([
      { type: 'equal', text: 'beta ' },
      { type: 'add', text: 'updated' },
    ]);

    const patch = formatUnifiedPatch(lines, 'a.txt', 'b.txt');
    expect(patch).toContain('--- a.txt');
    expect(patch).toContain('+++ b.txt');
    expect(patch).toContain('-beta value');
    expect(patch).toContain('+beta updated');
    expect(patch).toContain('+delta');
  });

  it('supports ignoreWhitespace and collapsing unchanged lines in split rows', () => {
    const lines = computeLineDiff('  hello   world  ', 'hello world', {
      ignoreWhitespace: true,
    });
    expect(lines.every((l) => l.type === 'equal')).toBe(true);

    const many = Array.from({ length: 12 }, (_, i) => `line ${i}`).join('\n');
    const changed = many.replace('line 11', 'line 11 edited');
    const split = buildSplitRows(computeLineDiff(many, changed), true, 2);
    expect(split[0].kind).toBe('separator');
    expect(split[0].hiddenCount).toBe(9);
  });
});
