import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  Braces,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  FolderTree,
  Minimize2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { ToolProps } from '../types';
import { copyToClipboard, downloadTextFile, formatBytes } from '../../utils/format';
import {
  computeJsonStats,
  formatJsonValue,
  SAMPLE_JSON,
  sortJsonKeys,
  validateJson,
  type IndentOption,
} from './jsonUtils';

type OutputView = 'formatted' | 'tree';

function JsonTreeNode({
  label,
  value,
  path,
  depth,
  defaultExpandedDepth,
  expandSignal,
  onCopyPath,
}: {
  label?: string | number;
  value: unknown;
  path: string;
  depth: number;
  defaultExpandedDepth: number;
  expandSignal: { version: number; expanded: boolean } | null;
  onCopyPath: (path: string, val: unknown) => void;
}) {
  const [expanded, setExpanded] = useState(depth < defaultExpandedDepth);

  useEffect(() => {
    if (expandSignal) {
      setExpanded(expandSignal.expanded);
    }
  }, [expandSignal]);

  const isArray = Array.isArray(value);
  const isObject = value !== null && typeof value === 'object' && !isArray;
  const isContainer = isArray || isObject;

  const entries = useMemo(() => {
    if (isArray) {
      return (value as unknown[]).map((v, i) => [i, v] as const);
    }
    if (isObject) {
      return Object.entries(value as Record<string, unknown>);
    }
    return [];
  }, [isArray, isObject, value]);

  const renderPrimitive = (val: unknown) => {
    if (val === null) {
      return <span className="text-rose-600 dark:text-rose-400">null</span>;
    }
    if (typeof val === 'string') {
      return (
        <span className="break-all text-emerald-700 dark:text-emerald-400">
          &quot;{val}&quot;
        </span>
      );
    }
    if (typeof val === 'number') {
      return <span className="text-sky-600 dark:text-sky-400">{String(val)}</span>;
    }
    if (typeof val === 'boolean') {
      return <span className="text-violet-600 dark:text-violet-400">{String(val)}</span>;
    }
    return <span>{String(val)}</span>;
  };

  return (
    <div className="font-mono text-xs leading-6">
      <div className="group flex items-start gap-1 rounded-md px-1.5 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-900">
        {isContainer ? (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="mt-1 shrink-0 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label={expanded ? 'Collapse node' : 'Expand node'}
          >
            {expanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="inline-block w-3.5 shrink-0" />
        )}

        <div className="min-w-0 flex-1">
          {label !== undefined && (
            <>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {typeof label === 'number' ? `[${label}]` : `"${label}"`}
              </span>
              <span className="mr-1.5 text-slate-400">:</span>
            </>
          )}

          {isContainer ? (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="text-left text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              {isArray ? `[${entries.length}]` : `{${entries.length}}`}
              {!expanded && (
                <span className="ml-1.5 text-[11px] text-slate-400">
                  {isArray ? 'Array' : 'Object'}
                </span>
              )}
            </button>
          ) : (
            renderPrimitive(value)
          )}
        </div>

        <button
          type="button"
          onClick={() => onCopyPath(path, value)}
          title={`Copy path (${path})`}
          className="hidden shrink-0 rounded px-1.5 py-0.5 text-[10px] text-slate-500 group-hover:inline-block hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          {path}
        </button>
      </div>

      {isContainer && expanded && entries.length > 0 && (
        <div className="ml-4 border-l border-slate-200 pl-2 dark:border-slate-800">
          {entries.map(([key, childVal]) => {
            const childPath =
              typeof key === 'number'
                ? `${path}[${key}]`
                : /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)
                  ? `${path}.${key}`
                  : `${path}[${JSON.stringify(key)}]`;
            return (
              <JsonTreeNode
                key={String(key)}
                label={key}
                value={childVal}
                path={childPath}
                depth={depth + 1}
                defaultExpandedDepth={defaultExpandedDepth}
                expandSignal={expandSignal}
                onCopyPath={onCopyPath}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function JsonFormatterTool({ initialFile, onConsumeInitialFile }: ToolProps) {
  const [input, setInput] = useState<string>(SAMPLE_JSON);
  const [fileName, setFileName] = useState<string>('sample.json');
  const [indent, setIndent] = useState<IndentOption>('2');
  const [minify, setMinify] = useState<boolean>(false);
  const [sortKeys, setSortKeys] = useState<boolean>(false);
  const [outputView, setOutputView] = useState<OutputView>('formatted');
  const [expandSignal, setExpandSignal] = useState<{ version: number; expanded: boolean } | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localDragActive, setLocalDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setInput(text);
      setFileName(file.name);
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    if (initialFile) {
      loadFile(initialFile);
      onConsumeInitialFile?.();
    }
  }, [initialFile, onConsumeInitialFile]);

  const validation = useMemo(() => validateJson(input), [input]);

  const formattedOutput = useMemo(() => {
    if (!validation.valid) return '';
    return formatJsonValue(validation.value, { indent, minify, sortKeys });
  }, [validation, indent, minify, sortKeys]);

  const treeValue = useMemo(() => {
    if (!validation.valid) return undefined;
    return sortKeys ? sortJsonKeys(validation.value) : validation.value;
  }, [validation, sortKeys]);

  const stats = useMemo(() => {
    if (!validation.valid) return null;
    return computeJsonStats(validation.value, formattedOutput);
  }, [validation, formattedOutput]);

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const handleFormatInPlace = () => {
    if (!validation.valid) return;
    setInput(formattedOutput);
  };

  const handleDownload = () => {
    if (!validation.valid) return;
    const base = fileName.replace(/\.[^.]+$/, '') || 'formatted';
    downloadTextFile(`${base}.json`, formattedOutput, 'application/json;charset=utf-8');
  };

  return (
    <div
      className="relative flex h-full flex-col"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setLocalDragActive(true);
        }
      }}
      onDragLeave={() => setLocalDragActive(false)}
      onDrop={(e) => {
        setLocalDragActive(false);
        const f = e.dataTransfer.files?.[0];
        if (f) {
          e.preventDefault();
          loadFile(f);
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.geojson,.txt,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadFile(f);
          e.target.value = '';
        }}
      />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5 text-xs dark:bg-slate-800">
            <Braces className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="max-w-[160px] truncate font-semibold text-slate-900 dark:text-white">
              {fileName}
            </span>
          </div>

          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMinify(false)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                !minify
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              Beautify
            </button>
            <button
              type="button"
              onClick={() => setMinify(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                minify
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Minify
            </button>
          </div>

          {!minify && (
            <select
              value={indent}
              onChange={(e) => setIndent(e.target.value as IndentOption)}
              aria-label="Indentation"
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="2">Indent: 2 spaces</option>
              <option value="4">Indent: 4 spaces</option>
              <option value="tab">Indent: Tab</option>
            </select>
          )}

          <button
            type="button"
            onClick={() => setSortKeys((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              sortKeys
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            Sort Keys
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setOutputView('formatted')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                outputView === 'formatted'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              Text
            </button>
            <button
              type="button"
              onClick={() => setOutputView('tree')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                outputView === 'tree'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <FolderTree className="h-3.5 w-3.5" />
              Tree
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setInput(SAMPLE_JSON);
              setFileName('sample.json');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Sample
          </button>

          <button
            type="button"
            disabled={!validation.valid}
            onClick={() => handleCopy('output', formattedOutput)}
            title="Copy formatted JSON output"
            aria-label="Copy formatted JSON output"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copiedKey === 'output' ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedKey === 'output' ? 'Copied JSON' : 'Copy JSON'}
          </button>

          <button
            type="button"
            disabled={!validation.valid}
            onClick={handleDownload}
            title="Download formatted JSON file"
            aria-label="Download formatted JSON file"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            .json
          </button>

          <button
            type="button"
            onClick={() => setInput('')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title="Clear input"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Open File
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* Input Pane */}
        <div className="flex min-h-0 flex-1 flex-col border-b border-slate-200 bg-slate-50/70 md:w-1/2 md:border-r md:border-b-0 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-1.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>RAW JSON INPUT</span>
            <button
              type="button"
              disabled={!validation.valid}
              onClick={handleFormatInPlace}
              className="font-medium text-blue-600 hover:underline disabled:opacity-40 dark:text-blue-400"
            >
              Apply formatted to input
            </button>
          </div>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder='{"hello": "world"}'
            className="min-h-0 flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed text-slate-800 focus:outline-none dark:text-slate-200"
          />
        </div>

        {/* Output Pane */}
        <div className="flex min-h-0 flex-1 flex-col bg-white md:w-1/2 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-1.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>{outputView === 'tree' ? 'TREE INSPECTOR' : 'FORMATTED OUTPUT'}</span>
            {validation.valid && (
              <div className="flex items-center gap-2">
                {outputView === 'tree' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandSignal((prev) => ({
                          version: (prev?.version ?? 0) + 1,
                          expanded: true,
                        }))
                      }
                      className="hover:text-slate-900 dark:hover:text-white"
                    >
                      Expand all
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandSignal((prev) => ({
                          version: (prev?.version ?? 0) + 1,
                          expanded: false,
                        }))
                      }
                      className="hover:text-slate-900 dark:hover:text-white"
                    >
                      Collapse all
                    </button>
                    <span>•</span>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy('pane-json', formattedOutput)}
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  {copiedKey === 'pane-json' ? 'Copied!' : 'Copy JSON'}
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'pane-min',
                      formatJsonValue(validation.value, { indent, minify: true, sortKeys })
                    )
                  }
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  {copiedKey === 'pane-min' ? 'Copied Minified!' : 'Copy Minified'}
                </button>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-auto p-4">
            {!validation.valid ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    {input.trim() ? 'Invalid JSON' : 'Waiting for JSON input'}
                    {validation.errorLine !== undefined &&
                      ` (Line ${validation.errorLine}, Col ${validation.errorColumn ?? 1})`}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-[12px] opacity-90">
                  {validation.errorMessage}
                </p>
              </div>
            ) : outputView === 'formatted' ? (
              <pre className="font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                {formattedOutput}
              </pre>
            ) : (
              <div>
                <JsonTreeNode
                  value={treeValue}
                  path="$"
                  depth={0}
                  defaultExpandedDepth={3}
                  expandSignal={expandSignal}
                  onCopyPath={(path) => handleCopy('path', path)}
                />
                {copiedKey === 'path' && (
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    Copied JSONPath to clipboard
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Status Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="flex items-center gap-2">
          {validation.valid ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Valid JSON
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5" />
              Invalid JSON
            </span>
          )}
          {stats && (
            <>
              <span>•</span>
              <span>{stats.topLevelType}</span>
              <span>•</span>
              <span className="tabular-nums">{stats.totalNodes.toLocaleString()} nodes</span>
              <span>•</span>
              <span className="tabular-nums">depth {stats.maxDepth}</span>
            </>
          )}
        </div>

        <div className="tabular-nums">
          Input: {formatBytes(new Blob([input]).size)}
          {stats ? ` • Output: ${formatBytes(stats.bytes)}` : ''}
        </div>
      </div>

      {localDragActive && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-blue-600/10 backdrop-blur-[1px]">
          <div className="rounded-2xl border-2 border-dashed border-blue-500 bg-white px-8 py-5 text-sm font-semibold text-blue-700 shadow-lg dark:bg-slate-900 dark:text-blue-300">
            Drop JSON file to load
          </div>
        </div>
      )}
    </div>
  );
}
