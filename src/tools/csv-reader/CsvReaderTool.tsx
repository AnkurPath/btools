import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Columns3,
  Copy,
  Download,
  FileSpreadsheet,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { ToolProps } from '../types';
import { copyToClipboard, downloadTextFile, formatBytes } from '../../utils/format';
import {
  computeColumnStats,
  formatDelimiterLabel,
  parseCsvText,
  SAMPLE_CSV_DATASETS,
  serializeToCsv,
  serializeToJson,
  sortRowIndices,
  type DelimiterOption,
} from './csvUtils';

export default function CsvReaderTool({ initialFile, onConsumeInitialFile }: ToolProps) {
  const [rawText, setRawText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);

  const [delimiter, setDelimiter] = useState<DelimiterOption>('auto');
  const [hasHeader, setHasHeader] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [hiddenCols, setHiddenCols] = useState<Set<number>>(new Set());
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [showStatsPanel, setShowStatsPanel] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localDragActive, setLocalDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawText(text);
      setFileName(file.name);
      setFileSize(file.size);
      setSearchQuery('');
      setSortCol(null);
      setHiddenCols(new Set());
      setPage(1);
      setSelectedRowIndex(null);
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    if (initialFile) {
      loadFile(initialFile);
      onConsumeInitialFile?.();
    }
  }, [initialFile, onConsumeInitialFile]);

  const parsed = useMemo(
    () => parseCsvText(rawText, { delimiter, hasHeader }),
    [rawText, delimiter, hasHeader]
  );

  const stats = useMemo(
    () => computeColumnStats(parsed.headers, parsed.rows),
    [parsed.headers, parsed.rows]
  );

  const visibleColIndices = useMemo(() => {
    return parsed.headers.map((_, idx) => idx).filter((idx) => !hiddenCols.has(idx));
  }, [parsed.headers, hiddenCols]);

  const filteredIndices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return parsed.rows.map((_, idx) => idx);
    }
    const result: number[] = [];
    for (let i = 0; i < parsed.rows.length; i += 1) {
      const row = parsed.rows[i];
      if (row.some((cell) => cell.toLowerCase().includes(q))) {
        result.push(i);
      }
    }
    return result;
  }, [parsed.rows, searchQuery]);

  const sortedIndices = useMemo(() => {
    const colType = sortCol !== null ? stats[sortCol]?.type : undefined;
    return sortRowIndices(filteredIndices, parsed.rows, sortCol, sortDir, colType);
  }, [filteredIndices, parsed.rows, sortCol, sortDir, stats]);

  const totalPages = Math.max(1, Math.ceil(sortedIndices.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedIndices = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedIndices.slice(start, start + pageSize);
  }, [sortedIndices, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, pageSize, sortCol, sortDir]);

  const handleSortClick = (colIdx: number) => {
    if (sortCol !== colIdx) {
      setSortCol(colIdx);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortCol(null);
    }
  };

  const toggleColumnVisibility = (colIdx: number) => {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(colIdx)) {
        next.delete(colIdx);
      } else if (parsed.headers.length - next.size > 1) {
        next.add(colIdx);
      }
      return next;
    });
  };

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const getExportData = () => {
    const exportHeaders = visibleColIndices.map((idx) => parsed.headers[idx]);
    const exportRows = sortedIndices.map((rowIdx) =>
      visibleColIndices.map((colIdx) => parsed.rows[rowIdx]?.[colIdx] ?? '')
    );
    return { exportHeaders, exportRows };
  };

  const handleDownloadCsv = () => {
    const { exportHeaders, exportRows } = getExportData();
    const baseName = fileName ? fileName.replace(/\.[^.]+$/, '') : 'export';
    downloadTextFile(`${baseName}_filtered.csv`, serializeToCsv(exportHeaders, exportRows), 'text/csv;charset=utf-8');
  };

  const handleDownloadJson = () => {
    const { exportHeaders, exportRows } = getExportData();
    const baseName = fileName ? fileName.replace(/\.[^.]+$/, '') : 'export';
    downloadTextFile(
      `${baseName}.json`,
      serializeToJson(exportHeaders, exportRows),
      'application/json;charset=utf-8'
    );
  };

  const handleCopyJson = () => {
    const { exportHeaders, exportRows } = getExportData();
    handleCopy('json', serializeToJson(exportHeaders, exportRows));
  };

  const handleLoadSample = (sample: (typeof SAMPLE_CSV_DATASETS)[number]) => {
    setRawText(sample.content);
    setFileName(sample.filename);
    setFileSize(new Blob([sample.content]).size);
    setDelimiter('auto');
    setHasHeader(true);
    setSearchQuery('');
    setSortCol(null);
    setHiddenCols(new Set());
    setPage(1);
    setSelectedRowIndex(null);
  };

  const handleApplyPaste = () => {
    if (!pasteDraft.trim()) return;
    setRawText(pasteDraft);
    setFileName('pasted-data.csv');
    setFileSize(new Blob([pasteDraft]).size);
    setSearchQuery('');
    setSortCol(null);
    setHiddenCols(new Set());
    setPage(1);
    setSelectedRowIndex(null);
    setShowPasteModal(false);
    setPasteDraft('');
  };

  const hasData = parsed.headers.length > 0;

  return (
    <div className="flex h-full flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadFile(f);
          e.target.value = '';
        }}
      />

      {!hasData ? (
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-10">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setLocalDragActive(true);
            }}
            onDragLeave={() => setLocalDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setLocalDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) loadFile(f);
            }}
            className={`flex flex-col items-center rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${
              localDragActive
                ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
            }`}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400">
              <FileSpreadsheet className="h-7 w-7" />
            </div>

            <h1 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
              CSV &amp; TSV Reader
            </h1>
            <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
              Drop a <code className="font-mono">.csv</code> or{' '}
              <code className="font-mono">.tsv</code> file here to search, sort, inspect column
              statistics, and export filtered views — all locally in your browser.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700"
              >
                <Upload className="h-4 w-4" />
                Choose CSV File
              </button>

              <button
                type="button"
                onClick={() => setShowPasteModal(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ClipboardPaste className="h-4 w-4" />
                Paste Raw CSV
              </button>
            </div>

            <div className="mt-8 w-full border-t border-slate-100 pt-6 dark:border-slate-800">
              <div className="mb-3 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-400 uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                Try a sample dataset
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {SAMPLE_CSV_DATASETS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleLoadSample(sample)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:bg-blue-950/40"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Top Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5 text-xs dark:bg-slate-800">
                <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span className="max-w-[180px] truncate font-semibold text-slate-900 dark:text-white">
                  {fileName || 'Untitled'}
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-600 dark:text-slate-300">
                  {formatBytes(fileSize)}
                </span>
                <span className="text-slate-400">•</span>
                <span className="tabular-nums text-slate-600 dark:text-slate-300">
                  {parsed.rows.length.toLocaleString()} rows × {parsed.headers.length} cols
                </span>
              </div>

              <select
                value={delimiter}
                onChange={(e) => setDelimiter(e.target.value as DelimiterOption)}
                aria-label="Delimiter"
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="auto">
                  Delimiter: Auto ({formatDelimiterLabel(parsed.detectedDelimiter)})
                </option>
                <option value=",">Delimiter: Comma (,)</option>
                <option value={'\t'}>Delimiter: Tab (\t)</option>
                <option value=";">Delimiter: Semicolon (;)</option>
                <option value="|">Delimiter: Pipe (|)</option>
              </select>

              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(e) => setHasHeader(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                Header row
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowStatsPanel((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showStatsPanel
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Column Stats
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowColumnMenu((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  Columns ({visibleColIndices.length}/{parsed.headers.length})
                </button>
                {showColumnMenu && (
                  <div className="absolute right-0 z-30 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="mb-1.5 flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase">
                      <span>Visible Columns</span>
                      <button
                        type="button"
                        onClick={() => setHiddenCols(new Set())}
                        className="text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Show all
                      </button>
                    </div>
                    <div className="max-h-60 space-y-0.5 overflow-y-auto">
                      {parsed.headers.map((header, idx) => (
                        <label
                          key={`${header}-${idx}`}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <input
                            type="checkbox"
                            checked={!hiddenCols.has(idx)}
                            onChange={() => toggleColumnVisibility(idx)}
                            className="rounded accent-blue-600"
                          />
                          <span className="truncate">{header}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Download filtered rows as CSV"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Download filtered rows as JSON"
              >
                <Download className="h-3.5 w-3.5" />
                JSON
              </button>

              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copiedKey === 'json' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'json' ? 'Copied' : 'Copy JSON'}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Open File
              </button>

              <button
                type="button"
                onClick={() => setShowPasteModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste
              </button>
            </div>
          </div>

          {/* Search & Parse Errors Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter rows across all columns..."
                className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-8 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              {parsed.errors.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  title={parsed.errors.join('\n')}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {parsed.errors.length} parse warning{parsed.errors.length > 1 ? 's' : ''}
                </span>
              )}

              <span className="tabular-nums">
                Showing <strong className="text-slate-800 dark:text-slate-200">{sortedIndices.length.toLocaleString()}</strong> of{' '}
                {parsed.rows.length.toLocaleString()} rows
              </span>

              {sortCol !== null && (
                <button
                  type="button"
                  onClick={() => setSortCol(null)}
                  className="rounded-lg bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-300/70 dark:bg-slate-800 dark:text-slate-300"
                >
                  Clear sort ({parsed.headers[sortCol]})
                </button>
              )}
            </div>
          </div>

          {/* Optional Column Stats Strip */}
          {showStatsPanel && (
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex gap-3 overflow-x-auto pb-1">
                {visibleColIndices.map((idx) => {
                  const s = stats[idx];
                  if (!s) return null;
                  return (
                    <div
                      key={`${s.name}-${idx}`}
                      className="min-w-[200px] shrink-0 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-slate-900 dark:text-white">
                          {s.name}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 uppercase dark:bg-slate-800 dark:text-slate-300">
                          {s.type}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Unique: {s.uniqueCount.toLocaleString()}</span>
                        <span>Empty: {s.emptyCount.toLocaleString()}</span>
                        {s.type === 'number' && s.min !== undefined && s.max !== undefined ? (
                          <>
                            <span className="tabular-nums">Min: {s.min.toLocaleString()}</span>
                            <span className="tabular-nums">Max: {s.max.toLocaleString()}</span>
                            <span className="col-span-2 tabular-nums">
                              Avg: {s.avg !== undefined ? s.avg.toFixed(2) : '—'}
                            </span>
                          </>
                        ) : (
                          s.topValue && (
                            <span className="col-span-2 truncate" title={s.topValue.value}>
                              Top: {s.topValue.value} ({s.topValue.count})
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Data Grid */}
          <div className="min-h-0 flex-1 overflow-auto bg-white dark:bg-slate-950">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 shadow-2xs dark:bg-slate-900 dark:text-slate-200">
                <tr>
                  <th className="w-14 border-r border-b border-slate-200 px-3 py-2.5 text-right font-mono text-[11px] font-medium text-slate-400 dark:border-slate-800">
                    #
                  </th>
                  {visibleColIndices.map((colIdx) => {
                    const header = parsed.headers[colIdx];
                    const isSorted = sortCol === colIdx;
                    const colStat = stats[colIdx];
                    const isNum = colStat?.type === 'number';
                    return (
                      <th
                        key={`${header}-${colIdx}`}
                        className="border-r border-b border-slate-200 px-3 py-2.5 font-semibold whitespace-nowrap select-none dark:border-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => handleSortClick(colIdx)}
                          className={`flex w-full items-center gap-1.5 hover:text-blue-600 dark:hover:text-blue-400 ${
                            isNum ? 'justify-end' : 'justify-between'
                          }`}
                        >
                          <span className="truncate">{header}</span>
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 shrink-0 opacity-35" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {pagedIndices.map((rowIdx) => {
                  const row = parsed.rows[rowIdx];
                  return (
                    <tr
                      key={rowIdx}
                      onClick={() => setSelectedRowIndex(rowIdx)}
                      className="cursor-pointer transition-colors hover:bg-blue-50/60 dark:hover:bg-blue-950/30"
                    >
                      <td className="border-r border-slate-100 px-3 py-2 text-right font-mono text-[11px] text-slate-400 tabular-nums dark:border-slate-800/80">
                        {rowIdx + 1}
                      </td>
                      {visibleColIndices.map((colIdx) => {
                        const value = row[colIdx] ?? '';
                        const isNum = stats[colIdx]?.type === 'number';
                        return (
                          <td
                            key={colIdx}
                            className={`max-w-[320px] truncate border-r border-slate-100 px-3 py-2 dark:border-slate-800/80 ${
                              isNum ? 'text-right font-mono tabular-nums' : ''
                            } ${
                              value === ''
                                ? 'text-slate-300 dark:text-slate-700'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                            title={value}
                          >
                            {value === '' ? '—' : value}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {pagedIndices.length === 0 && (
                  <tr>
                    <td
                      colSpan={visibleColIndices.length + 1}
                      className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      No rows match "{searchQuery}".
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {[25, 50, 100, 250, 500].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <span className="hidden text-slate-400 sm:inline">• Click any row to inspect</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Row Inspector Modal */}
      {selectedRowIndex !== null && parsed.rows[selectedRowIndex] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setSelectedRowIndex(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Row ${selectedRowIndex + 1} Inspector`}
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Row #{selectedRowIndex + 1} Inspector
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {parsed.headers.length} fields
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const obj: Record<string, string> = {};
                    parsed.headers.forEach((h, i) => {
                      obj[h] = parsed.rows[selectedRowIndex]?.[i] ?? '';
                    });
                    handleCopy('row-json', JSON.stringify(obj, null, 2));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {copiedKey === 'row-json' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'row-json' ? 'Copied' : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRowIndex(null)}
                  aria-label="Close row inspector"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 overflow-y-auto px-5 py-2 dark:divide-slate-800">
              {parsed.headers.map((header, idx) => {
                const value = parsed.rows[selectedRowIndex]?.[idx] ?? '';
                return (
                  <div key={`${header}-${idx}`} className="py-2.5">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {header}
                    </div>
                    <div className="mt-0.5 text-sm break-words text-slate-900 dark:text-slate-100">
                      {value === '' ? (
                        <span className="italic text-slate-400">(empty)</span>
                      ) : (
                        value
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Paste Raw CSV Modal */}
      {showPasteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setShowPasteModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Paste CSV or TSV Data"
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Paste CSV / TSV Data
              </h2>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                aria-label="Close paste modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <textarea
                value={pasteDraft}
                onChange={(e) => setPasteDraft(e.target.value)}
                rows={10}
                placeholder={'id,name,role\n1,Alice,Engineer\n2,Bob,Designer'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!pasteDraft.trim()}
                  onClick={handleApplyPaste}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Load Data
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
