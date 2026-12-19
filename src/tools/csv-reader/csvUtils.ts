import Papa from 'papaparse';

export type DelimiterOption = 'auto' | ',' | '\t' | ';' | '|';
export type InferredColumnType = 'number' | 'boolean' | 'date' | 'text' | 'empty';

export interface ParsedCsvData {
  headers: string[];
  rows: string[][];
  detectedDelimiter: string;
  errors: string[];
}

export interface ColumnStats {
  name: string;
  index: number;
  type: InferredColumnType;
  nonEmptyCount: number;
  emptyCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  avg?: number;
  topValue?: { value: string; count: number };
}

export function formatDelimiterLabel(delimiter: string): string {
  switch (delimiter) {
    case ',':
      return 'Comma (,)';
    case '\t':
      return 'Tab (\\t)';
    case ';':
      return 'Semicolon (;)';
    case '|':
      return 'Pipe (|)';
    default:
      return delimiter || 'Comma (,)';
  }
}

function deduplicateHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = raw.trim() || `Column ${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

export function parseCsvText(
  text: string,
  options: { delimiter: DelimiterOption; hasHeader: boolean }
): ParsedCsvData {
  const trimmed = text.replace(/^\uFEFF/, '');
  if (!trimmed.trim()) {
    return {
      headers: [],
      rows: [],
      detectedDelimiter: options.delimiter === 'auto' ? ',' : options.delimiter,
      errors: [],
    };
  }

  const result = Papa.parse<string[]>(trimmed, {
    delimiter: options.delimiter === 'auto' ? '' : options.delimiter,
    skipEmptyLines: 'greedy',
    header: false,
  });

  const rawRows = result.data;
  if (rawRows.length === 0) {
    return {
      headers: [],
      rows: [],
      detectedDelimiter: result.meta.delimiter || ',',
      errors: result.errors.map((e) => `Row ${e.row ?? '?'}: ${e.message}`),
    };
  }

  let maxCols = 0;
  for (const row of rawRows) {
    if (row.length > maxCols) maxCols = row.length;
  }

  const normalizeRow = (row: string[]): string[] => {
    const normalized = new Array<string>(maxCols);
    for (let i = 0; i < maxCols; i += 1) {
      normalized[i] = row[i] ?? '';
    }
    return normalized;
  };

  let headers: string[];
  let dataRows: string[][];

  if (options.hasHeader) {
    headers = deduplicateHeaders(normalizeRow(rawRows[0]));
    dataRows = rawRows.slice(1).map(normalizeRow);
  } else {
    headers = Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);
    dataRows = rawRows.map(normalizeRow);
  }

  return {
    headers,
    rows: dataRows,
    detectedDelimiter: result.meta.delimiter || ',',
    errors: result.errors.slice(0, 10).map((e) => `Row ${(e.row ?? 0) + 1}: ${e.message}`),
  };
}

function isNumericValue(value: string): boolean {
  if (!value) return false;
  const cleaned = value.replace(/[$,%\s,]/g, '');
  if (!cleaned) return false;
  return !Number.isNaN(Number(cleaned)) && Number.isFinite(Number(cleaned));
}

function parseNumericValue(value: string): number {
  return Number(value.replace(/[$,%\s,]/g, ''));
}

function isBooleanValue(value: string): boolean {
  const lower = value.toLowerCase();
  return lower === 'true' || lower === 'false' || lower === 'yes' || lower === 'no';
}

function isDateValue(value: string): boolean {
  if (value.length < 6 || /^\d+$/.test(value)) return false;
  // Require standard date structure (starts with digits like 2026-01-04 or 01/04/2026, or contains a month/day name)
  const looksLikeDate =
    /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(value) ||
    /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(value) ||
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun)\b/i.test(
      value
    );
  if (!looksLikeDate) return false;
  return !Number.isNaN(Date.parse(value));
}

export function computeColumnStats(headers: string[], rows: string[][]): ColumnStats[] {
  return headers.map((name, colIdx) => {
    let nonEmptyCount = 0;
    let emptyCount = 0;
    let numCount = 0;
    let boolCount = 0;
    let dateCount = 0;
    let min: number | undefined;
    let max: number | undefined;
    let sum = 0;
    const freq = new Map<string, number>();

    for (const row of rows) {
      const raw = (row[colIdx] ?? '').trim();
      if (!raw) {
        emptyCount += 1;
        continue;
      }
      nonEmptyCount += 1;
      freq.set(raw, (freq.get(raw) ?? 0) + 1);

      if (isNumericValue(raw)) {
        numCount += 1;
        const n = parseNumericValue(raw);
        if (min === undefined || n < min) min = n;
        if (max === undefined || n > max) max = n;
        sum += n;
      } else if (isBooleanValue(raw)) {
        boolCount += 1;
      } else if (isDateValue(raw)) {
        dateCount += 1;
      }
    }

    let type: InferredColumnType = 'text';
    if (nonEmptyCount === 0) {
      type = 'empty';
    } else if (numCount / nonEmptyCount >= 0.9) {
      type = 'number';
    } else if (boolCount / nonEmptyCount >= 0.9) {
      type = 'boolean';
    } else if (dateCount / nonEmptyCount >= 0.85) {
      type = 'date';
    }

    let topValue: { value: string; count: number } | undefined;
    for (const [value, count] of freq.entries()) {
      if (!topValue || count > topValue.count) {
        topValue = { value, count };
      }
    }

    return {
      name,
      index: colIdx,
      type,
      nonEmptyCount,
      emptyCount,
      uniqueCount: freq.size,
      min: type === 'number' ? min : undefined,
      max: type === 'number' ? max : undefined,
      avg: type === 'number' && numCount > 0 ? sum / numCount : undefined,
      topValue,
    };
  });
}

export function filterRowIndices(
  rows: string[][],
  options: {
    searchQuery: string;
    searchColumn: number | 'all';
    columnFilters?: Record<number, string>;
  }
): number[] {
  const globalQ = options.searchQuery.trim().toLowerCase();
  const activeColFilters = Object.entries(options.columnFilters ?? {})
    .map(([colIdx, val]) => [Number(colIdx), val.trim().toLowerCase()] as const)
    .filter(([, val]) => val.length > 0);

  if (!globalQ && activeColFilters.length === 0) {
    return rows.map((_, idx) => idx);
  }

  const result: number[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];

    if (globalQ) {
      if (options.searchColumn === 'all') {
        if (!row.some((cell) => cell.toLowerCase().includes(globalQ))) continue;
      } else {
        const cell = (row[options.searchColumn] ?? '').toLowerCase();
        if (!cell.includes(globalQ)) continue;
      }
    }

    let matchesAllCols = true;
    for (const [colIdx, colQuery] of activeColFilters) {
      if (!(row[colIdx] ?? '').toLowerCase().includes(colQuery)) {
        matchesAllCols = false;
        break;
      }
    }
    if (!matchesAllCols) continue;

    result.push(i);
  }

  return result;
}

export function sortRowIndices(
  indices: number[],
  rows: string[][],
  sortCol: number | null,
  direction: 'asc' | 'desc',
  colType: InferredColumnType | undefined
): number[] {
  if (sortCol === null) return indices;
  const factor = direction === 'asc' ? 1 : -1;

  return [...indices].sort((ia, ib) => {
    const a = (rows[ia]?.[sortCol] ?? '').trim();
    const b = (rows[ib]?.[sortCol] ?? '').trim();

    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;

    if (colType === 'number' && isNumericValue(a) && isNumericValue(b)) {
      return (parseNumericValue(a) - parseNumericValue(b)) * factor;
    }

    if (colType === 'date') {
      const ta = Date.parse(a);
      const tb = Date.parse(b);
      if (!Number.isNaN(ta) && !Number.isNaN(tb)) {
        return (ta - tb) * factor;
      }
    }

    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) * factor;
  });
}

export function serializeToCsv(headers: string[], rows: string[][]): string {
  return Papa.unparse({
    fields: headers,
    data: rows,
  });
}

export function serializeFullCsv(
  headers: string[],
  rows: string[][],
  hasHeader: boolean,
  delimiter = ','
): string {
  const unparseConfig = { delimiter: delimiter || ',' };
  if (hasHeader) {
    return Papa.unparse(
      {
        fields: headers,
        data: rows,
      },
      unparseConfig
    );
  }
  return Papa.unparse(rows, unparseConfig);
}

export function serializeToJson(headers: string[], rows: string[][]): string {
  const objects = rows.map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] ?? '';
    });
    return obj;
  });
  return JSON.stringify(objects, null, 2);
}

export const SAMPLE_CSV_DATASETS: Array<{
  id: string;
  label: string;
  filename: string;
  content: string;
}> = [
  {
    id: 'orders',
    label: 'E-Commerce Orders (Sample)',
    filename: 'sample_orders.csv',
    content: [
      'order_id,order_date,customer,region,category,units,unit_price,total,status',
      'ORD-1001,2026-01-04,Maya Lin,North America,Electronics,2,249.00,498.00,Delivered',
      'ORD-1002,2026-01-05,Liam Carter,Europe,Office,5,34.50,172.50,Delivered',
      'ORD-1003,2026-01-07,Sofia Alvarez,LATAM,Accessories,3,19.99,59.97,Shipped',
      'ORD-1004,2026-01-09,Kenji Sato,APAC,Electronics,1,899.00,899.00,Delivered',
      'ORD-1005,2026-01-11,Priya Nair,APAC,Software,4,49.00,196.00,Delivered',
      'ORD-1006,2026-01-14,Noah Brooks,North America,Office,10,12.00,120.00,Cancelled',
      'ORD-1007,2026-01-15,Elena Rostova,Europe,Electronics,2,320.00,640.00,Processing',
      'ORD-1008,2026-01-18,Lucas Meyer,Europe,Accessories,6,24.00,144.00,Delivered',
      'ORD-1009,2026-01-20,Amara Okafor,EMEA,Software,2,149.00,298.00,Delivered',
      'ORD-1010,2026-01-22,Chloe Park,North America,Electronics,1,1299.00,1299.00,Shipped',
      'ORD-1011,2026-01-25,Mateo Silva,LATAM,Office,8,15.50,124.00,Delivered',
      'ORD-1012,2026-01-28,Hannah Abbott,Europe,Accessories,4,29.50,118.00,Delivered',
    ].join('\n'),
  },
  {
    id: 'metrics',
    label: 'Web Vitals Benchmarks (TSV)',
    filename: 'web_vitals.tsv',
    content: [
      'route\tlcp_ms\tfid_ms\tcls\trequests\tbundle_kb\tgrade',
      '/\t840\t12\t0.01\t14\t118\tA',
      '/pricing\t920\t14\t0.02\t18\t134\tA',
      '/docs\t1150\t18\t0.00\t22\t142\tA',
      '/dashboard\t1940\t42\t0.08\t46\t310\tB',
      '/reports\t2680\t65\t0.14\t61\t428\tC',
      '/settings\t1050\t16\t0.01\t19\t165\tA',
    ].join('\n'),
  },
];
