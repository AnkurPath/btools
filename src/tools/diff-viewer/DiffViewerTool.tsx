import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Columns2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileDiff,
  Rows3,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ToolProps } from '../types';
import { copyToClipboard, downloadTextFile } from '../../utils/format';
import {
  buildSplitRows,
  computeDiffStats,
  computeLineDiff,
  formatUnifiedPatch,
  SAMPLE_DIFF_PAIR,
  type InlineToken,
} from './diffUtils';

type DiffViewMode = 'split' | 'unified';

function InlineTokenText({
  tokens,
  fallback,
  highlightType,
}: {
  tokens?: InlineToken[];
  fallback: string;
  highlightType: 'add' | 'remove';
}) {
  if (!tokens) {
    return <>{fallback}</>;
  }
  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === highlightType) {
          return (
            <span
              key={idx}
              className={
                highlightType === 'remove'
                  ? 'rounded-xs bg-rose-200/90 text-rose-950 dark:bg-rose-900/80 dark:text-rose-100'
                  : 'rounded-xs bg-emerald-200/90 text-emerald-950 dark:bg-emerald-900/80 dark:text-emerald-100'
              }
            >
              {tok.text}
            </span>
          );
        }
        return <span key={idx}>{tok.text}</span>;
      })}
    </>
  );
}

export default function DiffViewerTool({ initialFile, onConsumeInitialFile }: ToolProps) {
  const [leftText, setLeftText] = useState<string>(SAMPLE_DIFF_PAIR.left);
  const [rightText, setRightText] = useState<string>(SAMPLE_DIFF_PAIR.right);
  const [leftLabel, setLeftLabel] = useState<string>(SAMPLE_DIFF_PAIR.leftLabel);
  const [rightLabel, setRightLabel] = useState<string>(SAMPLE_DIFF_PAIR.rightLabel);

  const [viewMode, setViewMode] = useState<DiffViewMode>('split');
  const [showInputs, setShowInputs] = useState<boolean>(true);
  const [onlyChanges, setOnlyChanges] = useState<boolean>(false);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState<boolean>(false);
  const [ignoreCase, setIgnoreCase] = useState<boolean>(false);
  const [copiedPatch, setCopiedPatch] = useState<boolean>(false);

  const leftFileInputRef = useRef<HTMLInputElement>(null);
  const rightFileInputRef = useRef<HTMLInputElement>(null);

  const loadFileIntoSide = (file: File, side: 'left' | 'right') => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (side === 'left') {
        setLeftText(text);
        setLeftLabel(file.name);
      } else {
        setRightText(text);
        setRightLabel(file.name);
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    if (initialFile) {
      loadFileIntoSide(initialFile, 'left');
      onConsumeInitialFile?.();
    }
  }, [initialFile, onConsumeInitialFile]);

  const diffLines = useMemo(
    () => computeLineDiff(leftText, rightText, { ignoreWhitespace, ignoreCase }),
    [leftText, rightText, ignoreWhitespace, ignoreCase]
  );

  const splitRows = useMemo(
    () => buildSplitRows(diffLines, onlyChanges, 3),
    [diffLines, onlyChanges]
  );

  const unifiedLines = useMemo(() => {
    if (!onlyChanges) return diffLines;
    const keep = new Array<boolean>(diffLines.length).fill(false);
    for (let i = 0; i < diffLines.length; i += 1) {
      if (diffLines[i].type !== 'equal') {
        const from = Math.max(0, i - 3);
        const to = Math.min(diffLines.length - 1, i + 3);
        for (let c = from; c <= to; c += 1) keep[c] = true;
      }
    }
    return diffLines.filter((_, idx) => keep[idx]);
  }, [diffLines, onlyChanges]);

  const stats = useMemo(() => computeDiffStats(diffLines), [diffLines]);

  const handleSwap = () => {
    setLeftText(rightText);
    setRightText(leftText);
    setLeftLabel(rightLabel);
    setRightLabel(leftLabel);
  };

  const handleLoadSample = () => {
    setLeftText(SAMPLE_DIFF_PAIR.left);
    setRightText(SAMPLE_DIFF_PAIR.right);
    setLeftLabel(SAMPLE_DIFF_PAIR.leftLabel);
    setRightLabel(SAMPLE_DIFF_PAIR.rightLabel);
  };

  const handleClear = () => {
    setLeftText('');
    setRightText('');
    setLeftLabel('original.txt');
    setRightLabel('modified.txt');
  };

  const handleCopyPatch = async () => {
    const patch = formatUnifiedPatch(diffLines, leftLabel, rightLabel);
    const ok = await copyToClipboard(patch);
    if (ok) {
      setCopiedPatch(true);
      window.setTimeout(() => setCopiedPatch(false), 1800);
    }
  };

  const handleDownloadPatch = () => {
    const patch = formatUnifiedPatch(diffLines, leftLabel, rightLabel);
    downloadTextFile('changes.patch', patch, 'text/plain;charset=utf-8');
  };

  return (
    <div className="flex h-full flex-col">
      <input
        ref={leftFileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadFileIntoSide(f, 'left');
          e.target.value = '';
        }}
      />
      <input
        ref={rightFileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadFileIntoSide(f, 'right');
          e.target.value = '';
        }}
      />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:bg-slate-800 dark:text-white">
            <FileDiff className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            Diff Viewer
          </div>

          {/* Split / Unified switcher */}
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'split'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('unified')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'unified'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Rows3 className="h-3.5 w-3.5" />
              Unified
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowInputs((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              showInputs
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {showInputs ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showInputs ? 'Hide Inputs' : 'Edit Inputs'}
          </button>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={onlyChanges}
              onChange={(e) => setOnlyChanges(e.target.checked)}
              className="rounded accent-blue-600"
            />
            Only changes
          </label>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={ignoreWhitespace}
              onChange={(e) => setIgnoreWhitespace(e.target.checked)}
              className="rounded accent-blue-600"
            />
            Ignore whitespace
          </label>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={ignoreCase}
              onChange={(e) => setIgnoreCase(e.target.checked)}
              className="rounded accent-blue-600"
            />
            Ignore case
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Swap Original and Modified"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Swap
          </button>

          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Sample
          </button>

          <button
            type="button"
            onClick={handleCopyPatch}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copiedPatch ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedPatch ? 'Copied' : 'Copy .patch'}
          </button>

          <button
            type="button"
            onClick={handleDownloadPatch}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            .patch
          </button>

          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title="Clear both inputs"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsible Editable Input Panes */}
      {showInputs && (
        <div className="grid shrink-0 border-b border-slate-200 bg-slate-50/70 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-950">
          {/* Original Input */}
          <div
            className="flex flex-col border-b border-slate-200 md:border-r md:border-b-0 dark:border-slate-800"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) e.preventDefault();
            }}
            onDrop={(e) => {
              const f = e.dataTransfer.files?.[0];
              if (f) {
                e.preventDefault();
                e.stopPropagation();
                loadFileIntoSide(f, 'left');
              }
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-3.5 py-1.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                  ORIGINAL
                </span>
                <input
                  type="text"
                  value={leftLabel}
                  onChange={(e) => setLeftLabel(e.target.value)}
                  aria-label="Original label"
                  className="w-36 bg-transparent font-mono text-slate-700 focus:outline-none dark:text-slate-200"
                />
              </div>
              <button
                type="button"
                onClick={() => leftFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50"
              >
                <Upload className="h-3 w-3" />
                Load file
              </button>
            </div>
            <textarea
              value={leftText}
              onChange={(e) => setLeftText(e.target.value)}
              spellCheck={false}
              rows={7}
              placeholder="Paste or drop original text here..."
              className="w-full resize-y bg-transparent p-3.5 font-mono text-xs leading-relaxed text-slate-800 focus:outline-none dark:text-slate-200"
            />
          </div>

          {/* Modified Input */}
          <div
            className="flex flex-col"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) e.preventDefault();
            }}
            onDrop={(e) => {
              const f = e.dataTransfer.files?.[0];
              if (f) {
                e.preventDefault();
                e.stopPropagation();
                loadFileIntoSide(f, 'right');
              }
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-3.5 py-1.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                  MODIFIED
                </span>
                <input
                  type="text"
                  value={rightLabel}
                  onChange={(e) => setRightLabel(e.target.value)}
                  aria-label="Modified label"
                  className="w-36 bg-transparent font-mono text-slate-700 focus:outline-none dark:text-slate-200"
                />
              </div>
              <button
                type="button"
                onClick={() => rightFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50"
              >
                <Upload className="h-3 w-3" />
                Load file
              </button>
            </div>
            <textarea
              value={rightText}
              onChange={(e) => setRightText(e.target.value)}
              spellCheck={false}
              rows={7}
              placeholder="Paste or drop modified text here..."
              className="w-full resize-y bg-transparent p-3.5 font-mono text-xs leading-relaxed text-slate-800 focus:outline-none dark:text-slate-200"
            />
          </div>
        </div>
      )}

      {/* Diff Output */}
      <div className="min-h-0 flex-1 overflow-auto bg-white dark:bg-slate-950">
        {diffLines.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center text-sm text-slate-400">
            <FileDiff className="mb-2 h-8 w-8 opacity-40" />
            <p>Enter or load text on both sides to inspect differences.</p>
          </div>
        ) : stats.added === 0 && stats.removed === 0 && onlyChanges ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            <Check className="mb-2 h-8 w-8 text-emerald-500" />
            <p className="font-medium text-slate-800 dark:text-slate-200">No differences found</p>
            <p className="mt-1 text-xs text-slate-400">
              Both inputs match under the current comparison options.
            </p>
          </div>
        ) : viewMode === 'split' ? (
          <table className="w-full table-fixed border-collapse font-mono text-xs leading-5">
            <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] text-slate-500 shadow-2xs dark:bg-slate-900 dark:text-slate-400">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="w-12 border-r border-slate-200 px-2 py-1.5 text-right font-medium dark:border-slate-800">
                  Old
                </th>
                <th className="w-1/2 border-r border-slate-200 px-3 py-1.5 text-left font-medium dark:border-slate-800">
                  {leftLabel}
                </th>
                <th className="w-12 border-r border-slate-200 px-2 py-1.5 text-right font-medium dark:border-slate-800">
                  New
                </th>
                <th className="w-1/2 px-3 py-1.5 text-left font-medium">{rightLabel}</th>
              </tr>
            </thead>
            <tbody>
              {splitRows.map((row, idx) => {
                if (row.kind === 'separator') {
                  return (
                    <tr
                      key={`sep-${idx}`}
                      className="border-y border-slate-200/80 bg-slate-50 text-center text-[11px] text-slate-400 dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <td colSpan={4} className="py-1">
                        ⋯ {row.hiddenCount} unchanged line{row.hiddenCount === 1 ? '' : 's'} ⋯
                      </td>
                    </tr>
                  );
                }

                const left = row.left;
                const right = row.right;
                const leftBg =
                  left?.type === 'remove'
                    ? 'bg-rose-50/90 text-rose-950 dark:bg-rose-950/35 dark:text-rose-100'
                    : !left
                      ? 'bg-slate-50/60 dark:bg-slate-900/30'
                      : 'text-slate-800 dark:text-slate-200';
                const rightBg =
                  right?.type === 'add'
                    ? 'bg-emerald-50/90 text-emerald-950 dark:bg-emerald-950/35 dark:text-emerald-100'
                    : !right
                      ? 'bg-slate-50/60 dark:bg-slate-900/30'
                      : 'text-slate-800 dark:text-slate-200';

                return (
                  <tr key={idx} className="border-b border-slate-100/80 dark:border-slate-900">
                    <td
                      className={`border-r border-slate-200/80 px-2 py-0.5 text-right text-[11px] text-slate-400 select-none dark:border-slate-800 ${leftBg}`}
                    >
                      {left?.oldLineNumber ?? ''}
                    </td>
                    <td
                      className={`border-r border-slate-200/80 px-3 py-0.5 break-all whitespace-pre-wrap dark:border-slate-800 ${leftBg}`}
                    >
                      {left ? (
                        <span className="flex gap-2">
                          <span className="w-3 shrink-0 select-none opacity-60">
                            {left.type === 'remove' ? '-' : ' '}
                          </span>
                          <span className="min-w-0 flex-1">
                            <InlineTokenText
                              tokens={row.leftTokens}
                              fallback={left.text}
                              highlightType="remove"
                            />
                          </span>
                        </span>
                      ) : null}
                    </td>
                    <td
                      className={`border-r border-slate-200/80 px-2 py-0.5 text-right text-[11px] text-slate-400 select-none dark:border-slate-800 ${rightBg}`}
                    >
                      {right?.newLineNumber ?? ''}
                    </td>
                    <td className={`px-3 py-0.5 break-all whitespace-pre-wrap ${rightBg}`}>
                      {right ? (
                        <span className="flex gap-2">
                          <span className="w-3 shrink-0 select-none opacity-60">
                            {right.type === 'add' ? '+' : ' '}
                          </span>
                          <span className="min-w-0 flex-1">
                            <InlineTokenText
                              tokens={row.rightTokens}
                              fallback={right.text}
                              highlightType="add"
                            />
                          </span>
                        </span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse font-mono text-xs leading-5">
            <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] text-slate-500 shadow-2xs dark:bg-slate-900 dark:text-slate-400">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="w-12 border-r border-slate-200 px-2 py-1.5 text-right font-medium dark:border-slate-800">
                  Old
                </th>
                <th className="w-12 border-r border-slate-200 px-2 py-1.5 text-right font-medium dark:border-slate-800">
                  New
                </th>
                <th className="w-8 border-r border-slate-200 px-1 py-1.5 text-center font-medium dark:border-slate-800" />
                <th className="px-3 py-1.5 text-left font-medium">
                  {leftLabel} → {rightLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              {unifiedLines.map((line, idx) => {
                const rowClass =
                  line.type === 'add'
                    ? 'bg-emerald-50/90 text-emerald-950 dark:bg-emerald-950/35 dark:text-emerald-100'
                    : line.type === 'remove'
                      ? 'bg-rose-50/90 text-rose-950 dark:bg-rose-950/35 dark:text-rose-100'
                      : 'text-slate-800 dark:text-slate-200';
                return (
                  <tr
                    key={idx}
                    className={`border-b border-slate-100/80 dark:border-slate-900 ${rowClass}`}
                  >
                    <td className="border-r border-slate-200/80 px-2 py-0.5 text-right text-[11px] text-slate-400 select-none dark:border-slate-800">
                      {line.oldLineNumber ?? ''}
                    </td>
                    <td className="border-r border-slate-200/80 px-2 py-0.5 text-right text-[11px] text-slate-400 select-none dark:border-slate-800">
                      {line.newLineNumber ?? ''}
                    </td>
                    <td className="border-r border-slate-200/80 px-1 py-0.5 text-center select-none opacity-70 dark:border-slate-800">
                      {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                    </td>
                    <td className="px-3 py-0.5 break-all whitespace-pre-wrap">{line.text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            +{stats.added} added
          </span>
          <span className="font-semibold text-rose-600 dark:text-rose-400">
            -{stats.removed} removed
          </span>
          <span>{stats.unchanged} unchanged</span>
        </div>
        <div className="tabular-nums">{stats.similarityPercent}% similarity</div>
      </div>
    </div>
  );
}
