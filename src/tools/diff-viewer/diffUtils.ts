export type DiffOpType = 'equal' | 'add' | 'remove';

export interface DiffLine {
  type: DiffOpType;
  text: string;
  oldLineNumber: number | null;
  newLineNumber: number | null;
}

export interface InlineToken {
  type: 'equal' | 'add' | 'remove';
  text: string;
}

export interface SplitDiffRow {
  kind: 'pair' | 'separator';
  left?: DiffLine;
  right?: DiffLine;
  leftTokens?: InlineToken[];
  rightTokens?: InlineToken[];
  hiddenCount?: number;
}

export interface DiffStats {
  added: number;
  removed: number;
  unchanged: number;
  similarityPercent: number;
}

export interface DiffOptions {
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
}

function normalizeLine(line: string, options: DiffOptions): string {
  let out = line;
  if (options.ignoreWhitespace) {
    out = out.trim().replace(/\s+/g, ' ');
  }
  if (options.ignoreCase) {
    out = out.toLowerCase();
  }
  return out;
}

function splitLines(text: string): string[] {
  if (text === '') return [];
  return text.replace(/\r\n/g, '\n').split('\n');
}

/**
 * Computes a line-by-line diff using an LCS dynamic programming table
 * with prefix/suffix trimming for speed on large inputs.
 */
export function computeLineDiff(
  originalText: string,
  modifiedText: string,
  options: DiffOptions = {}
): DiffLine[] {
  const aLines = splitLines(originalText);
  const bLines = splitLines(modifiedText);

  const aNorm = aLines.map((l) => normalizeLine(l, options));
  const bNorm = bLines.map((l) => normalizeLine(l, options));

  let start = 0;
  while (start < aLines.length && start < bLines.length && aNorm[start] === bNorm[start]) {
    start += 1;
  }

  let aEnd = aLines.length - 1;
  let bEnd = bLines.length - 1;
  while (aEnd >= start && bEnd >= start && aNorm[aEnd] === bNorm[bEnd]) {
    aEnd -= 1;
    bEnd -= 1;
  }

  const result: DiffLine[] = [];

  for (let i = 0; i < start; i += 1) {
    result.push({
      type: 'equal',
      text: bLines[i],
      oldLineNumber: i + 1,
      newLineNumber: i + 1,
    });
  }

  const m = aEnd - start + 1;
  const n = bEnd - start + 1;

  if (m > 0 && n > 0 && m * n <= 2_500_000) {
    const dp = new Int32Array((m + 1) * (n + 1));
    const cols = n + 1;

    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (aNorm[start + i] === bNorm[start + j]) {
          dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
        } else {
          const down = dp[(i + 1) * cols + j];
          const right = dp[i * cols + (j + 1)];
          dp[i * cols + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (aNorm[start + i] === bNorm[start + j]) {
        result.push({
          type: 'equal',
          text: bLines[start + j],
          oldLineNumber: start + i + 1,
          newLineNumber: start + j + 1,
        });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        result.push({
          type: 'remove',
          text: aLines[start + i],
          oldLineNumber: start + i + 1,
          newLineNumber: null,
        });
        i += 1;
      } else {
        result.push({
          type: 'add',
          text: bLines[start + j],
          oldLineNumber: null,
          newLineNumber: start + j + 1,
        });
        j += 1;
      }
    }

    while (i < m) {
      result.push({
        type: 'remove',
        text: aLines[start + i],
        oldLineNumber: start + i + 1,
        newLineNumber: null,
      });
      i += 1;
    }

    while (j < n) {
      result.push({
        type: 'add',
        text: bLines[start + j],
        oldLineNumber: null,
        newLineNumber: start + j + 1,
      });
      j += 1;
    }
  } else {
    for (let i = start; i <= aEnd; i += 1) {
      result.push({
        type: 'remove',
        text: aLines[i],
        oldLineNumber: i + 1,
        newLineNumber: null,
      });
    }
    for (let j = start; j <= bEnd; j += 1) {
      result.push({
        type: 'add',
        text: bLines[j],
        oldLineNumber: null,
        newLineNumber: j + 1,
      });
    }
  }

  for (let i = aEnd + 1; i < aLines.length; i += 1) {
    const bIndex = bEnd + 1 + (i - (aEnd + 1));
    result.push({
      type: 'equal',
      text: bLines[bIndex],
      oldLineNumber: i + 1,
      newLineNumber: bIndex + 1,
    });
  }

  return result;
}

/**
 * Computes word/token-level inline diff between two modified lines.
 */
export function computeInlineDiff(
  oldLine: string,
  newLine: string
): { leftTokens: InlineToken[]; rightTokens: InlineToken[] } {
  const aTokens = oldLine.match(/\S+|\s+/g) ?? [];
  const bTokens = newLine.match(/\S+|\s+/g) ?? [];

  if (aTokens.length * bTokens.length > 40_000) {
    return {
      leftTokens: [{ type: 'remove', text: oldLine }],
      rightTokens: [{ type: 'add', text: newLine }],
    };
  }

  const m = aTokens.length;
  const n = bTokens.length;
  const cols = n + 1;
  const dp = new Int32Array((m + 1) * (n + 1));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (aTokens[i] === bTokens[j]) {
        dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
      } else {
        const down = dp[(i + 1) * cols + j];
        const right = dp[i * cols + (j + 1)];
        dp[i * cols + j] = down >= right ? down : right;
      }
    }
  }

  const leftTokens: InlineToken[] = [];
  const rightTokens: InlineToken[] = [];

  const pushToken = (list: InlineToken[], type: InlineToken['type'], text: string) => {
    const last = list[list.length - 1];
    if (last && last.type === type) {
      last.text += text;
    } else {
      list.push({ type, text });
    }
  };

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (aTokens[i] === bTokens[j]) {
      pushToken(leftTokens, 'equal', aTokens[i]);
      pushToken(rightTokens, 'equal', bTokens[j]);
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
      pushToken(leftTokens, 'remove', aTokens[i]);
      i += 1;
    } else {
      pushToken(rightTokens, 'add', bTokens[j]);
      j += 1;
    }
  }

  while (i < m) {
    pushToken(leftTokens, 'remove', aTokens[i]);
    i += 1;
  }
  while (j < n) {
    pushToken(rightTokens, 'add', bTokens[j]);
    j += 1;
  }

  return { leftTokens, rightTokens };
}

export function buildSplitRows(
  lines: DiffLine[],
  onlyChanges: boolean,
  contextLines = 3
): SplitDiffRow[] {
  const rawPairs: SplitDiffRow[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.type === 'equal') {
      rawPairs.push({ kind: 'pair', left: line, right: line });
      i += 1;
      continue;
    }

    const removedBlock: DiffLine[] = [];
    while (i < lines.length && lines[i].type === 'remove') {
      removedBlock.push(lines[i]);
      i += 1;
    }

    const addedBlock: DiffLine[] = [];
    while (i < lines.length && lines[i].type === 'add') {
      addedBlock.push(lines[i]);
      i += 1;
    }

    const pairCount = Math.max(removedBlock.length, addedBlock.length);
    for (let k = 0; k < pairCount; k += 1) {
      const left = removedBlock[k];
      const right = addedBlock[k];
      if (left && right) {
        const { leftTokens, rightTokens } = computeInlineDiff(left.text, right.text);
        rawPairs.push({ kind: 'pair', left, right, leftTokens, rightTokens });
      } else {
        rawPairs.push({ kind: 'pair', left, right });
      }
    }
  }

  if (!onlyChanges) return rawPairs;

  const keep = new Array<boolean>(rawPairs.length).fill(false);
  for (let idx = 0; idx < rawPairs.length; idx += 1) {
    const row = rawPairs[idx];
    const isChanged = row.left?.type !== 'equal' || row.right?.type !== 'equal';
    if (isChanged) {
      const from = Math.max(0, idx - contextLines);
      const to = Math.min(rawPairs.length - 1, idx + contextLines);
      for (let c = from; c <= to; c += 1) {
        keep[c] = true;
      }
    }
  }

  const collapsed: SplitDiffRow[] = [];
  let hiddenRun = 0;
  for (let idx = 0; idx < rawPairs.length; idx += 1) {
    if (keep[idx]) {
      if (hiddenRun > 0) {
        collapsed.push({ kind: 'separator', hiddenCount: hiddenRun });
        hiddenRun = 0;
      }
      collapsed.push(rawPairs[idx]);
    } else {
      hiddenRun += 1;
    }
  }
  if (hiddenRun > 0) {
    collapsed.push({ kind: 'separator', hiddenCount: hiddenRun });
  }

  return collapsed;
}

export function computeDiffStats(lines: DiffLine[]): DiffStats {
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  for (const line of lines) {
    if (line.type === 'add') added += 1;
    else if (line.type === 'remove') removed += 1;
    else unchanged += 1;
  }

  const total = added + removed + unchanged;
  const similarityPercent = total === 0 ? 100 : Math.round((unchanged / total) * 100);

  return { added, removed, unchanged, similarityPercent };
}

export function formatUnifiedPatch(
  lines: DiffLine[],
  leftLabel = 'a/original',
  rightLabel = 'b/modified'
): string {
  const header = [`--- ${leftLabel}`, `+++ ${rightLabel}`];
  const body = lines.map((line) => {
    if (line.type === 'add') return `+${line.text}`;
    if (line.type === 'remove') return `-${line.text}`;
    return ` ${line.text}`;
  });
  return [...header, ...body].join('\n');
}

export const SAMPLE_DIFF_PAIR = {
  leftLabel: 'config.v1.json',
  rightLabel: 'config.v2.json',
  left: `{
  "app": "btools",
  "version": "0.1.0",
  "theme": "system",
  "features": {
    "csvReader": true,
    "markdownViewer": true,
    "jsonFormatter": false
  },
  "limits": {
    "maxRowsPerPage": 100,
    "timeoutMs": 3000
  }
}`,
  right: `{
  "app": "btools",
  "version": "0.3.0",
  "theme": "light",
  "privacy": "client-side-only",
  "features": {
    "csvReader": true,
    "markdownViewer": true,
    "jsonFormatter": true,
    "diffViewer": true
  },
  "limits": {
    "maxRowsPerPage": 500,
    "timeoutMs": 3000
  }
}`,
};
