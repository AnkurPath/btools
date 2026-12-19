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
  CloudUpload,
  Columns3,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Pencil,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type { ToolProps } from '../types';
import { copyToClipboard, downloadTextFile, formatBytes } from '../../utils/format';
import {
  computeColumnStats,
  filterRowIndices,
  formatDelimiterLabel,
  parseCsvText,
  SAMPLE_CSV_DATASETS,
  serializeFullCsv,
  serializeToCsv,
  serializeToJson,
  sortRowIndices,
  type DelimiterOption,
} from './csvUtils';

interface FsWritableStream {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface FsFileHandle {
  kind?: 'file' | 'directory';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsWritableStream>;
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

interface DataTransferItemWithHandle extends DataTransferItem {
  getAsFileSystemHandle?: () => Promise<FsFileHandle | null>;
}

interface FsPickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FsFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FsFileHandle>;
}

const CSV_DRAFT_STORAGE_KEY = 'btools-csv-draft-v1';

interface StoredCsvDraft {
  rawText: string;
  fileName: string;
  fileSize: number;
  delimiter: DelimiterOption;
  hasHeader: boolean;
  editableHeaders: string[];
  editableRows: string[][];
  isEdited: boolean;
  isSampleData?: boolean;
}

function loadStoredCsvDraft(): StoredCsvDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CSV_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as StoredCsvDraft;
    if (!data || !Array.isArray(data.editableHeaders) || !Array.isArray(data.editableRows)) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function HighlightedCell({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;

  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const matchIdx = lowerText.indexOf(lowerQuery);
  if (matchIdx === -1) return <>{text}</>;

  const before = text.slice(0, matchIdx);
  const match = text.slice(matchIdx, matchIdx + trimmed.length);
  const after = text.slice(matchIdx + trimmed.length);

  return (
    <>
      {before}
      <mark className="rounded bg-blue-100 px-0.5 font-medium text-blue-900 dark:bg-blue-900/70 dark:text-blue-100">
        {match}
      </mark>
      {after}
    </>
  );
}

const PREVIEW_ROWS = [
  { id: '#101', name: 'Hosting Enterprise', category: 'Cloud', price: '$299.00', highlight: 'Host' },
  { id: '#102', name: 'Dedicated VPS Server', category: 'Infrastructure', price: '$149.00' },
  { id: '#103', name: 'Domain Registration', category: 'Services', price: '$12.99', activeRow: true },
  { id: '#104', name: 'SSL Wildcard Cert', category: 'Security', price: 'Free' },
  { id: '#105', name: 'DNS Management', category: 'Services', price: 'Free' },
];

export default function CsvReaderTool({ initialFile, onConsumeInitialFile }: ToolProps) {
  const initialDraftRef = useRef<StoredCsvDraft | null | undefined>(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = initialFile ? null : loadStoredCsvDraft();
  }
  const restored = initialDraftRef.current;

  const [rawText, setRawText] = useState<string>(() => restored?.rawText ?? '');
  const [fileName, setFileName] = useState<string>(() => restored?.fileName ?? '');
  const [fileSize, setFileSize] = useState<number>(() => restored?.fileSize ?? 0);
  const [fileHandle, setFileHandle] = useState<FsFileHandle | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [delimiter, setDelimiter] = useState<DelimiterOption>(() => restored?.delimiter ?? 'auto');
  const [hasHeader, setHasHeader] = useState<boolean>(() => restored?.hasHeader ?? true);

  const [editableHeaders, setEditableHeaders] = useState<string[]>(
    () => restored?.editableHeaders ?? []
  );
  const [editableRows, setEditableRows] = useState<string[][]>(
    () => restored?.editableRows ?? []
  );
  const [isEdited, setIsEdited] = useState<boolean>(() =>
    restored?.isSampleData ? false : (restored?.isEdited ?? false)
  );
  const [isSampleData, setIsSampleData] = useState<boolean>(
    () =>
      restored?.isSampleData ??
      Boolean(
        restored?.fileName && SAMPLE_CSV_DATASETS.some((s) => s.filename === restored.fileName)
      )
  );
  const skipNextParseSyncRef = useRef<boolean>(Boolean(restored) && !restored?.isSampleData);
  const [editingCell, setEditingCell] = useState<{ row: number; col: number } | null>(null);
  const [editingDraft, setEditingDraft] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchColumn, setSearchColumn] = useState<number | 'all'>('all');
  const [columnFilters, setColumnFilters] = useState<Record<number, string>>({});
  const [showColumnFilters, setShowColumnFilters] = useState<boolean>(false);

  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [hiddenCols, setHiddenCols] = useState<Set<number>>(new Set());
  const [pinnedCols, setPinnedCols] = useState<Set<number>>(new Set());
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [showStatsPanel, setShowStatsPanel] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [viewTab, setViewTab] = useState<'table' | 'json'>('table');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [focusedRowCol, setFocusedRowCol] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localDragActive, setLocalDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFile = (file: File, handle: FsFileHandle | null = null) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      skipNextParseSyncRef.current = false;
      setIsSampleData(false);
      setFileHandle(handle);
      setSaveNotice(null);
      setRawText(text);
      setFileName(file.name);
      setFileSize(file.size);
      setSearchQuery('');
      setSearchColumn('all');
      setColumnFilters({});
      setSortCol(null);
      setHiddenCols(new Set());
      setPinnedCols(new Set());
      setPage(1);
      setSelectedRowIndex(null);
      setFocusedRowCol(null);
      setEditingCell(null);
    };
    reader.readAsText(file);
  };

  const handleOpenPicker = async () => {
    const pickerWin = window as FsPickerWindow;
    if (pickerWin.showOpenFilePicker) {
      try {
        const [handle] = await pickerWin.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: 'CSV / TSV Files',
              accept: {
                'text/csv': ['.csv', '.tsv', '.txt'],
              },
            },
          ],
        });
        if (handle) {
          const file = await handle.getFile();
          loadFile(file, handle);
          return;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }
    fileInputRef.current?.click();
  };

  useEffect(() => {
    if (initialFile) {
      loadFile(initialFile, null);
      onConsumeInitialFile?.();
    }
  }, [initialFile, onConsumeInitialFile]);

  const parsed = useMemo(
    () => parseCsvText(rawText, { delimiter, hasHeader }),
    [rawText, delimiter, hasHeader]
  );

  useEffect(() => {
    if (skipNextParseSyncRef.current) {
      skipNextParseSyncRef.current = false;
      return;
    }
    setEditableHeaders(parsed.headers);
    setEditableRows(parsed.rows.map((r) => [...r]));
    setIsEdited(false);
    setEditingCell(null);
    setFocusedRowCol(null);
    setSelectedRowIndex(null);
  }, [parsed]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (editableHeaders.length === 0) {
      window.localStorage.removeItem(CSV_DRAFT_STORAGE_KEY);
      return;
    }
    try {
      const payload: StoredCsvDraft = {
        rawText,
        fileName,
        fileSize,
        delimiter,
        hasHeader,
        editableHeaders,
        editableRows,
        isEdited,
        isSampleData,
      };
      const serialized = JSON.stringify(payload);
      if (serialized.length <= 2_000_000) {
        window.localStorage.setItem(CSV_DRAFT_STORAGE_KEY, serialized);
      }
    } catch {
      // Ignore storage quota errors for large CSVs
    }
  }, [rawText, fileName, fileSize, delimiter, hasHeader, editableHeaders, editableRows, isEdited, isSampleData]);

  const stats = useMemo(
    () => computeColumnStats(editableHeaders, editableRows),
    [editableHeaders, editableRows]
  );

  const visibleColIndices = useMemo(() => {
    const allVisible = editableHeaders.map((_, idx) => idx).filter((idx) => !hiddenCols.has(idx));
    const pinned = allVisible.filter((idx) => pinnedCols.has(idx));
    const unpinned = allVisible.filter((idx) => !pinnedCols.has(idx));
    return [...pinned, ...unpinned];
  }, [editableHeaders, hiddenCols, pinnedCols]);

  const activeColFilterCount = useMemo(
    () => Object.values(columnFilters).filter((v) => v.trim().length > 0).length,
    [columnFilters]
  );

  const filteredIndices = useMemo(
    () =>
      filterRowIndices(editableRows, {
        searchQuery,
        searchColumn,
        columnFilters,
      }),
    [editableRows, searchQuery, searchColumn, columnFilters]
  );

  const sortedIndices = useMemo(() => {
    const colType = sortCol !== null ? stats[sortCol]?.type : undefined;
    return sortRowIndices(filteredIndices, editableRows, sortCol, sortDir, colType);
  }, [filteredIndices, editableRows, sortCol, sortDir, stats]);

  const totalPages = Math.max(1, Math.ceil(sortedIndices.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedIndices = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedIndices.slice(start, start + pageSize);
  }, [sortedIndices, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, searchColumn, columnFilters, pageSize, sortCol, sortDir]);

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

  const togglePinColumn = (colIdx: number) => {
    setPinnedCols((prev) => {
      const next = new Set(prev);
      if (next.has(colIdx)) {
        next.delete(colIdx);
      } else {
        next.add(colIdx);
      }
      return next;
    });
  };

  const toggleColumnVisibility = (colIdx: number) => {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(colIdx)) {
        next.delete(colIdx);
      } else if (editableHeaders.length - next.size > 1) {
        next.add(colIdx);
      }
      return next;
    });
  };

  const updateCellValue = (rowIdx: number, colIdx: number, nextValue: string) => {
    if (isSampleData) return;
    const current = editableRows[rowIdx]?.[colIdx] ?? '';
    if (current === nextValue) return;
    setEditableRows((prev) => {
      const copy = [...prev];
      const rowCopy = [...(copy[rowIdx] ?? [])];
      rowCopy[colIdx] = nextValue;
      copy[rowIdx] = rowCopy;
      return copy;
    });
    setIsEdited(true);
  };

  const startCellEdit = (rowIdx: number, colIdx: number) => {
    if (isSampleData) return;
    setEditingCell({ row: rowIdx, col: colIdx });
    setEditingDraft(editableRows[rowIdx]?.[colIdx] ?? '');
  };

  const commitCellEdit = (moveNext = false) => {
    if (!editingCell) return;
    const { row, col } = editingCell;
    updateCellValue(row, col, editingDraft);

    if (moveNext) {
      const currentVisIdx = visibleColIndices.indexOf(col);
      if (currentVisIdx !== -1 && currentVisIdx + 1 < visibleColIndices.length) {
        const nextCol = visibleColIndices[currentVisIdx + 1];
        setEditingCell({ row, col: nextCol });
        setEditingDraft(editableRows[row]?.[nextCol] ?? '');
        return;
      }
    }
    setEditingCell(null);
  };

  const handleAddRow = () => {
    if (isSampleData) return;
    const newRow = new Array<string>(editableHeaders.length).fill('');
    const newIdx = editableRows.length;
    setEditableRows((prev) => [...prev, newRow]);
    setIsEdited(true);
    setSelectedRowIndex(newIdx);
  };

  const handleDeleteRow = (rowIdx: number) => {
    if (isSampleData) return;
    setEditableRows((prev) => prev.filter((_, i) => i !== rowIdx));
    setIsEdited(true);
    setSelectedRowIndex(null);
    if (editingCell?.row === rowIdx) {
      setEditingCell(null);
    }
  };

  const handleResetEdits = () => {
    setEditableHeaders(parsed.headers);
    setEditableRows(parsed.rows.map((r) => [...r]));
    setIsEdited(false);
    setEditingCell(null);
    setFocusedRowCol(null);
    setSelectedRowIndex(null);
  };

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const getExportData = () => {
    const exportHeaders = visibleColIndices.map((idx) => editableHeaders[idx]);
    const exportRows = sortedIndices.map((rowIdx) =>
      visibleColIndices.map((colIdx) => editableRows[rowIdx]?.[colIdx] ?? '')
    );
    return { exportHeaders, exportRows };
  };

  const buildPendingSaveState = () => {
    let rowsToSave = editableRows;
    if (editingCell) {
      const { row, col } = editingCell;
      const current = editableRows[row]?.[col] ?? '';
      if (current !== editingDraft) {
        rowsToSave = [...editableRows];
        const rowCopy = [...(rowsToSave[row] ?? [])];
        rowCopy[col] = editingDraft;
        rowsToSave[row] = rowCopy;
        setEditableRows(rowsToSave);
      }
      setEditingCell(null);
    }
    const activeDelimiter = delimiter === 'auto' ? parsed.detectedDelimiter : delimiter;
    const fullCsv = serializeFullCsv(editableHeaders, rowsToSave, hasHeader, activeDelimiter);
    return { fullCsv };
  };

  const markSavedState = (fullCsv: string, notice: string, handle?: FsFileHandle) => {
    if (handle) {
      setFileHandle(handle);
      setFileName(handle.name);
    }
    if (fullCsv !== rawText) {
      skipNextParseSyncRef.current = true;
      setRawText(fullCsv);
    }
    setFileSize(new Blob([fullCsv]).size);
    setIsEdited(false);
    setSaveNotice(notice);
    window.setTimeout(() => setSaveNotice(null), 2500);
  };

  const handleSaveAsCsv = async () => {
    const { fullCsv } = buildPendingSaveState();
    const targetName = fileName || 'data.csv';
    const pickerWin = window as FsPickerWindow;

    if (pickerWin.showSaveFilePicker) {
      try {
        const handle = await pickerWin.showSaveFilePicker({
          suggestedName: targetName,
          types: [
            {
              description: 'CSV File',
              accept: { 'text/csv': ['.csv', '.tsv', '.txt'] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(fullCsv);
        await writable.close();
        markSavedState(fullCsv, `Saved to ${handle.name}`, handle);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    downloadTextFile(targetName, fullCsv, 'text/csv;charset=utf-8');
    markSavedState(fullCsv, `Downloaded ${targetName}`);
  };

  const handleSaveCsv = async () => {
    if (editableHeaders.length === 0 || isSampleData) return;
    const { fullCsv } = buildPendingSaveState();

    if (fileHandle) {
      try {
        if (fileHandle.queryPermission && fileHandle.requestPermission) {
          const perm = await fileHandle.queryPermission({ mode: 'readwrite' });
          if (perm !== 'granted') {
            const requested = await fileHandle.requestPermission({ mode: 'readwrite' });
            if (requested !== 'granted') {
              throw new Error('Write permission denied');
            }
          }
        }
        const writable = await fileHandle.createWritable();
        await writable.write(fullCsv);
        await writable.close();
        markSavedState(fullCsv, `Saved to ${fileHandle.name}`);
        return;
      } catch {
        // Permission denied or handle invalidated; fall back to Save As
      }
    }

    await handleSaveAsCsv();
  };

  const handleCloseFile = () => {
    setFileHandle(null);
    setIsSampleData(false);
    setSaveNotice(null);
    setRawText('');
    setFileName('');
    setFileSize(0);
    setEditableHeaders([]);
    setEditableRows([]);
    setIsEdited(false);
    setEditingCell(null);
    setSelectedRowIndex(null);
    setFocusedRowCol(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(CSV_DRAFT_STORAGE_KEY);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (editableHeaders.length > 0) {
          e.preventDefault();
          void handleSaveCsv();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleDownloadCsv = () => {
    const { exportHeaders, exportRows } = getExportData();
    const baseName = fileName ? fileName.replace(/\.[^.]+$/, '') : 'export';
    const suffix = isEdited ? '_edited' : '_filtered';
    downloadTextFile(
      `${baseName}${suffix}.csv`,
      serializeToCsv(exportHeaders, exportRows),
      'text/csv;charset=utf-8'
    );
  };

  const handleCopyCsv = () => {
    const { exportHeaders, exportRows } = getExportData();
    handleCopy('csv', serializeToCsv(exportHeaders, exportRows));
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
    skipNextParseSyncRef.current = false;
    setIsSampleData(true);
    setFileHandle(null);
    setSaveNotice(null);
    setRawText(sample.content);
    setFileName(sample.filename);
    setFileSize(new Blob([sample.content]).size);
    setDelimiter('auto');
    setHasHeader(true);
    setSearchQuery('');
    setSearchColumn('all');
    setColumnFilters({});
    setSortCol(null);
    setHiddenCols(new Set());
    setPinnedCols(new Set([0]));
    setPage(1);
    setSelectedRowIndex(null);
  };

  const handleApplyPaste = () => {
    if (!pasteDraft.trim()) return;
    skipNextParseSyncRef.current = false;
    setIsSampleData(false);
    setFileHandle(null);
    setSaveNotice(null);
    setRawText(pasteDraft);
    setFileName('pasted-data.csv');
    setFileSize(new Blob([pasteDraft]).size);
    setSearchQuery('');
    setSearchColumn('all');
    setColumnFilters({});
    setSortCol(null);
    setHiddenCols(new Set());
    setPinnedCols(new Set());
    setPage(1);
    setSelectedRowIndex(null);
    setShowPasteModal(false);
    setPasteDraft('');
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setSearchColumn('all');
    setColumnFilters({});
  };

  const hasData = editableHeaders.length > 0;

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
        <div className="mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-8 sm:px-8">
          <div className="w-full rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-10">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              {/* Left Column: Title + Dropzone + Privacy Footer */}
              <div className="lg:col-span-6">
                <h1 className="text-2xl leading-tight font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                  Lightning Fast
                  <br />
                  Spreadsheet Workspace
                </h1>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  View, filter, lock columns, edit inline, and convert CSV files instantly.
                  Engineered for privacy with{' '}
                  <strong className="font-semibold text-slate-700 dark:text-slate-200">
                    zero server uploads
                  </strong>
                  .
                </p>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setLocalDragActive(true);
                  }}
                  onDragLeave={() => setLocalDragActive(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setLocalDragActive(false);
                    const item = e.dataTransfer.items?.[0] as DataTransferItemWithHandle | undefined;
                    if (item?.getAsFileSystemHandle) {
                      try {
                        const handle = await item.getAsFileSystemHandle();
                        if (handle && (!handle.kind || handle.kind === 'file')) {
                          const file = await handle.getFile();
                          loadFile(file, handle);
                          return;
                        }
                      } catch {
                        // Fall back to regular File object
                      }
                    }
                    const f = e.dataTransfer.files?.[0];
                    if (f) loadFile(f);
                  }}
                  className={`mt-6 flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                    localDragActive
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 bg-slate-50/40 dark:border-slate-700 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400">
                    <CloudUpload className="h-6 w-6" />
                  </div>

                  <p className="mt-4 text-sm font-semibold text-slate-900 dark:text-white">
                    Drag &amp; drop your CSV file anywhere
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    Supports{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      .csv
                    </code>{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      .tsv
                    </code>{' '}
                    and{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      .txt
                    </code>{' '}
                    files locally
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleOpenPicker()}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Browse CSV File
                    </button>

                    <button
                      type="button"
                      onClick={() => handleLoadSample(SAMPLE_CSV_DATASETS[0])}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Try Sample Data
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => setShowPasteModal(true)}
                      className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      Paste raw CSV/TSV
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      onClick={() => handleLoadSample(SAMPLE_CSV_DATASETS[1])}
                      className="hover:text-slate-700 hover:underline dark:hover:text-slate-200"
                    >
                      Load TSV Benchmark Sample
                    </button>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                    <strong className="font-semibold text-slate-700 dark:text-slate-200">
                      100% Private
                    </strong>{' '}
                    Client-Side
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-slate-400" />
                    <strong className="font-semibold text-slate-700 dark:text-slate-200">0ms</strong>{' '}
                    Server Latency
                  </span>
                </div>
              </div>

              {/* Right Column: Live Window Preview Card */}
              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-200/60 dark:border-slate-800 dark:bg-slate-950 dark:shadow-none">
                  {/* Window Titlebar */}
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLoadSample(SAMPLE_CSV_DATASETS[0])}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-blue-700"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Try Sample
                    </button>
                  </div>

                  {/* Mini Search & Column Count Bar */}
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                    <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                      <Search className="h-3 w-3" />
                      <span>Search &quot;Host&quot;...</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300">
                      <Columns3 className="h-3 w-3 text-slate-400" />
                      4 cols
                    </div>
                  </div>

                  {/* Preview Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/80 text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:bg-slate-900/70 dark:text-slate-400">
                        <tr className="border-b border-slate-100 dark:border-slate-800">
                          <th className="px-4 py-2.5 text-blue-600 dark:text-blue-400">
                            <span className="inline-flex items-center gap-1">
                              <Pin className="h-3 w-3" />
                              ID
                            </span>
                          </th>
                          <th className="px-4 py-2.5">PRODUCT NAME</th>
                          <th className="px-4 py-2.5">CATEGORY</th>
                          <th className="px-4 py-2.5 text-right">PRICE</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {PREVIEW_ROWS.map((row) => (
                          <tr
                            key={row.id}
                            className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/40"
                          >
                            <td className="px-4 py-2.5 font-mono text-xs font-medium text-blue-600 dark:text-blue-400">
                              {row.id}
                            </td>
                            <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                              {row.highlight ? (
                                <HighlightedCell text={row.name} query={row.highlight} />
                              ) : row.activeRow ? (
                                <span className="font-medium text-blue-600 dark:text-blue-400">
                                  {row.name}
                                </span>
                              ) : (
                                row.name
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                              {row.category}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums dark:text-slate-300">
                              {row.price}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Top Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs dark:bg-slate-800">
                <FileSpreadsheet className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span className="max-w-[150px] truncate font-semibold text-slate-900 dark:text-white">
                  {fileName || 'Untitled'}
                </span>
                {isSampleData ? (
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                    Sample (Read-only)
                  </span>
                ) : (
                  isEdited && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                      Edited
                    </span>
                  )
                )}
                <span className="text-slate-400">•</span>
                <span className="tabular-nums text-slate-600 dark:text-slate-300">
                  {editableRows.length.toLocaleString()}×{editableHeaders.length}
                </span>
                <span className="hidden text-slate-400 sm:inline">•</span>
                <span className="hidden text-slate-500 sm:inline dark:text-slate-400">
                  {formatBytes(fileSize)}
                </span>
                <button
                  type="button"
                  onClick={handleCloseFile}
                  title="Close file"
                  aria-label="Close file"
                  className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>

              <select
                value={delimiter}
                onChange={(e) => setDelimiter(e.target.value as DelimiterOption)}
                aria-label="Delimiter"
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="auto">
                  Auto ({formatDelimiterLabel(parsed.detectedDelimiter)})
                </option>
                <option value=",">Comma (,)</option>
                <option value={'\t'}>Tab (\t)</option>
                <option value=";">Semicolon (;)</option>
                <option value="|">Pipe (|)</option>
              </select>

              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(e) => setHasHeader(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                Header
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!isSampleData && (
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  title="Add a new row"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Row
                </button>
              )}

              {!isSampleData && isEdited && (
                <button
                  type="button"
                  onClick={handleResetEdits}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                  title="Discard edits and revert to original"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowColumnFilters((s) => !s)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showColumnFilters || activeColFilterCount > 0
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
                title="Toggle per-column filter inputs"
              >
                <Filter className="h-3.5 w-3.5" />
                Filters
                {activeColFilterCount > 0 && (
                  <span className="rounded-full bg-blue-600 px-1.5 text-[10px] text-white">
                    {activeColFilterCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowStatsPanel((s) => !s)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showStatsPanel
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
                title="Toggle column summary statistics"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Stats
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowColumnMenu((s) => !s);
                    setShowExportMenu(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  {visibleColIndices.length} cols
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
                      {editableHeaders.map((header, idx) => (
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
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Copy filtered rows as JSON"
              >
                {copiedKey === 'json' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'json' ? 'Copied JSON' : 'Copy JSON'}
              </button>

              <button
                type="button"
                onClick={handleCopyCsv}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Copy filtered rows as CSV"
              >
                {copiedKey === 'csv' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'csv' ? 'Copied CSV' : 'Copy CSV'}
              </button>

              {saveNotice && (
                <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  {saveNotice}
                </span>
              )}

              {!isSampleData && (
                <button
                  type="button"
                  onClick={() => void handleSaveCsv()}
                  title={
                    fileHandle
                      ? `Save changes back to ${fileHandle.name} (⌘S)`
                      : 'Save edited CSV (⌘S)'
                  }
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isEdited
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Save className="h-3.5 w-3.5" />
                  Save CSV
                </button>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu((s) => !s);
                    setShowColumnMenu(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  title="Download CSV or JSON"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </button>
                {showExportMenu && (
                  <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false);
                        void handleSaveAsCsv();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save CSV as...
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadCsv();
                        setShowExportMenu(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download filtered .csv
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadJson();
                        setShowExportMenu(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download .json
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleOpenPicker()}
                className="inline-flex items-center gap-1 rounded-xl border border-blue-600 bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Open
              </button>

              <button
                type="button"
                onClick={() => setShowPasteModal(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste
              </button>
            </div>
          </div>

          {/* Search (Global or Specific Column) & View Toggle Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex min-w-[260px] max-w-xl flex-1 items-center gap-2">
              <select
                value={searchColumn === 'all' ? 'all' : String(searchColumn)}
                onChange={(e) =>
                  setSearchColumn(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                aria-label="Search target column"
                className="max-w-[170px] rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all">Search: All columns</option>
                {editableHeaders.map((header, idx) => (
                  <option key={`${header}-${idx}`} value={idx}>
                    Column: {header}
                  </option>
                ))}
              </select>

              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    searchColumn === 'all'
                      ? 'Filter rows across all columns...'
                      : `Filter in "${editableHeaders[searchColumn] ?? ''}"...`
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-8 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
              {parsed.errors.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  title={parsed.errors.join('\n')}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {parsed.errors.length} warning{parsed.errors.length > 1 ? 's' : ''}
                </span>
              )}

              <span className="tabular-nums">
                <strong className="text-slate-800 dark:text-slate-200">
                  {sortedIndices.length.toLocaleString()}
                </strong>{' '}
                / {editableRows.length.toLocaleString()} rows
              </span>

              {(searchQuery || searchColumn !== 'all' || activeColFilterCount > 0) && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="rounded-lg bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-300/70 dark:bg-slate-800 dark:text-slate-300"
                >
                  Clear filters
                </button>
              )}

              {sortCol !== null && (
                <button
                  type="button"
                  onClick={() => setSortCol(null)}
                  className="rounded-lg bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-300/70 dark:bg-slate-800 dark:text-slate-300"
                >
                  Clear sort
                </button>
              )}

              <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setViewTab('table')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                    viewTab === 'table'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('json')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                    viewTab === 'json'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  JSON
                </button>
              </div>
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
                      className="min-w-[200px] shrink-0 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-2xs dark:border-slate-800 dark:bg-slate-900"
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

          {/* Data Grid or JSON View */}
          <div className="min-h-0 flex-1 overflow-auto bg-white dark:bg-slate-950">
            {viewTab === 'json' ? (
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <span>
                    JSON Preview ({sortedIndices.length.toLocaleString()} row
                    {sortedIndices.length === 1 ? '' : 's'})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyJson}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {copiedKey === 'json' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === 'json' ? 'Copied JSON' : 'Copy JSON'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download .json
                    </button>
                  </div>
                </div>
                <pre className="min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                  {serializeToJson(
                    visibleColIndices.map((idx) => editableHeaders[idx]),
                    sortedIndices.map((rowIdx) =>
                      visibleColIndices.map((colIdx) => editableRows[rowIdx]?.[colIdx] ?? '')
                    )
                  )}
                </pre>
              </div>
            ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] tracking-wider text-slate-500 uppercase shadow-2xs dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="w-12 border-r border-b border-slate-200 px-2 py-2 text-right font-mono text-[11px] font-medium text-slate-400 dark:border-slate-800">
                    #
                  </th>
                  {visibleColIndices.map((colIdx) => {
                    const header = editableHeaders[colIdx];
                    const isSorted = sortCol === colIdx;
                    const isPinned = pinnedCols.has(colIdx);
                    const colStat = stats[colIdx];
                    const isNum = colStat?.type === 'number';
                    return (
                      <th
                        key={`${header}-${colIdx}`}
                        className={`border-r border-b border-slate-200 px-2.5 py-2 font-semibold whitespace-nowrap select-none dark:border-slate-800 ${
                          isPinned
                            ? 'bg-blue-50/70 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => togglePinColumn(colIdx)}
                            title={isPinned ? 'Unpin column' : 'Pin column first'}
                            className={`rounded p-0.5 transition-colors ${
                              isPinned
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-300 hover:text-slate-600 dark:text-slate-600 dark:hover:text-slate-300'
                            }`}
                          >
                            <Pin className="h-3 w-3" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSortClick(colIdx)}
                            className={`flex min-w-0 flex-1 items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 ${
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
                        </div>
                      </th>
                    );
                  })}
                </tr>

                {/* Per-Column Filter Inputs Row */}
                {showColumnFilters && (
                  <tr className="bg-white normal-case dark:bg-slate-950">
                    <th className="border-r border-b border-slate-200 px-2 py-1.5 text-right font-mono text-[10px] font-normal text-slate-400 dark:border-slate-800">
                      <Filter className="ml-auto h-3 w-3" />
                    </th>
                    {visibleColIndices.map((colIdx) => {
                      const header = editableHeaders[colIdx];
                      const val = columnFilters[colIdx] ?? '';
                      return (
                        <th
                          key={`filter-${colIdx}`}
                          className="border-r border-b border-slate-200 p-1.5 font-normal dark:border-slate-800"
                        >
                          <div className="relative">
                            <input
                              type="text"
                              value={val}
                              onChange={(e) =>
                                setColumnFilters((prev) => ({
                                  ...prev,
                                  [colIdx]: e.target.value,
                                }))
                              }
                              placeholder={`Filter ${header}...`}
                              aria-label={`Filter ${header}`}
                              className="w-full min-w-[90px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 pr-6 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900"
                            />
                            {val && (
                              <button
                                type="button"
                                onClick={() =>
                                  setColumnFilters((prev) => ({
                                    ...prev,
                                    [colIdx]: '',
                                  }))
                                }
                                aria-label={`Clear ${header} filter`}
                                className="absolute top-1/2 right-1.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {pagedIndices.map((rowIdx) => {
                  const row = editableRows[rowIdx] ?? [];
                  return (
                    <tr
                      key={rowIdx}
                      className="transition-colors hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
                    >
                      <td className="border-r border-slate-100 px-2 py-1.5 text-right font-mono text-[11px] text-slate-400 tabular-nums dark:border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => {
                            setFocusedRowCol(null);
                            setSelectedRowIndex(rowIdx);
                          }}
                          title="Inspect / edit full row"
                          className="w-full rounded px-1 py-0.5 text-right hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-900/50 dark:hover:text-blue-300"
                        >
                          {rowIdx + 1}
                        </button>
                      </td>
                      {visibleColIndices.map((colIdx) => {
                        const value = row[colIdx] ?? '';
                        const isNum = stats[colIdx]?.type === 'number';
                        const isPinned = pinnedCols.has(colIdx);
                        const isEditing =
                          editingCell?.row === rowIdx && editingCell?.col === colIdx;
                        const activeHighlight =
                          (columnFilters[colIdx] ?? '').trim() ||
                          (searchColumn === 'all' || searchColumn === colIdx ? searchQuery : '');

                        return (
                          <td
                            key={colIdx}
                            onDoubleClick={() => startCellEdit(rowIdx, colIdx)}
                            className={`group max-w-[220px] border-r border-slate-100 dark:border-slate-800/80 ${
                              isEditing ? 'p-1' : 'px-2.5 py-1.5'
                            } ${isNum ? 'text-right font-mono tabular-nums' : ''} ${
                              isPinned
                                ? 'bg-blue-50/25 font-medium text-blue-700 dark:bg-blue-950/15 dark:text-blue-300'
                                : value === ''
                                  ? 'text-slate-300 dark:text-slate-700'
                                  : 'text-slate-800 dark:text-slate-200'
                            }`}
                            title={
                              isEditing
                                ? undefined
                                : isSampleData
                                  ? value
                                  : `${value} (double-click to edit)`
                            }
                          >
                            {isEditing ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingDraft}
                                onChange={(e) => setEditingDraft(e.target.value)}
                                onBlur={() => commitCellEdit(false)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitCellEdit(false);
                                  } else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    commitCellEdit(true);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingCell(null);
                                  }
                                }}
                                aria-label={`Edit ${editableHeaders[colIdx]} row ${rowIdx + 1}`}
                                className={`w-full min-w-[80px] rounded-md border border-blue-500 bg-white px-2 py-1 text-xs text-slate-900 ring-2 ring-blue-500/20 focus:outline-none dark:bg-slate-900 dark:text-white ${
                                  isNum ? 'text-right font-mono' : ''
                                }`}
                              />
                            ) : (
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`min-w-0 flex-1 truncate ${
                                    isNum ? 'text-right' : ''
                                  }`}
                                >
                                  {value === '' ? (
                                    '—'
                                  ) : (
                                    <HighlightedCell text={value} query={activeHighlight} />
                                  )}
                                </span>
                                <span className="hidden shrink-0 items-center gap-0.5 group-hover:inline-flex">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFocusedRowCol(colIdx);
                                      setSelectedRowIndex(rowIdx);
                                    }}
                                    title="View / edit row"
                                    aria-label={`View row ${rowIdx + 1} (${editableHeaders[colIdx]})`}
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  >
                                    <Eye className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(`cell-${rowIdx}-${colIdx}`, value)}
                                    title="Copy cell"
                                    aria-label={`Copy ${editableHeaders[colIdx]} row ${rowIdx + 1}`}
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  >
                                    {copiedKey === `cell-${rowIdx}-${colIdx}` ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                  </button>
                                  {!isSampleData && (
                                    <button
                                      type="button"
                                      onClick={() => startCellEdit(rowIdx, colIdx)}
                                      title="Edit cell"
                                      aria-label={`Edit ${editableHeaders[colIdx]} row ${rowIdx + 1}`}
                                      className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                  )}
                                </span>
                              </div>
                            )}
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
                      No rows match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            )}
          </div>

          {/* Pagination Footer */}
          {viewTab === 'table' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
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
              <span className="hidden text-slate-400 sm:inline">
                {isSampleData
                  ? '• Sample data (read-only) • Click row # to inspect'
                  : '• Double-click cell to edit • Click row # to inspect/edit row'}
              </span>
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
                  className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Row Inspector & Editor Modal */}
      {selectedRowIndex !== null && editableRows[selectedRowIndex] && (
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
                  Row #{selectedRowIndex + 1} {isSampleData ? 'Inspector' : 'Editor'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {editableHeaders.length} fields —{' '}
                  {isSampleData
                    ? 'sample data is read-only'
                    : 'click Save CSV to write changes'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!isSampleData && (
                  <button
                    type="button"
                    onClick={() => void handleSaveCsv()}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      isEdited
                        ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save CSV
                  </button>
                )}
                {!isSampleData && (
                  <button
                    type="button"
                    onClick={() => handleDeleteRow(selectedRowIndex)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const obj: Record<string, string> = {};
                    editableHeaders.forEach((h, i) => {
                      obj[h] = editableRows[selectedRowIndex]?.[i] ?? '';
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

            <div className="space-y-3 overflow-y-auto px-5 py-4">
              {editableHeaders.map((header, idx) => {
                const value = editableRows[selectedRowIndex]?.[idx] ?? '';
                const isFocusedCol = focusedRowCol === idx;
                return (
                  <div key={`${header}-${idx}`}>
                    <label
                      className={`block text-[11px] font-semibold ${
                        isFocusedCol
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {header}
                    </label>
                    <input
                      type="text"
                      readOnly={isSampleData}
                      autoFocus={!isSampleData && isFocusedCol}
                      value={value}
                      onChange={(e) => {
                        if (!isSampleData) {
                          updateCellValue(selectedRowIndex, idx, e.target.value);
                        }
                      }}
                      placeholder="(empty)"
                      className={`mt-1 w-full rounded-xl border px-3 py-1.5 text-sm text-slate-900 focus:outline-none dark:text-slate-100 ${
                        isSampleData
                          ? 'cursor-default border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-950/70'
                          : isFocusedCol
                            ? 'border-blue-400 bg-blue-50/40 ring-2 ring-blue-500/15 focus:border-blue-500 focus:bg-white dark:border-blue-500 dark:bg-blue-950/30 dark:focus:bg-slate-900'
                            : 'border-slate-200 bg-slate-50/70 focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus:bg-slate-900'
                      }`}
                    />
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
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950"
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
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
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
