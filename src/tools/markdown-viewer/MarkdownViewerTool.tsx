import { Children, isValidElement, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeSlug from 'rehype-slug';
import {
  Check,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileText,
  ListTree,
  Printer,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ToolProps } from '../types';
import { copyToClipboard, downloadTextFile } from '../../utils/format';
import {
  computeMarkdownStats,
  extractHeadings,
  SAMPLE_MARKDOWN,
  wrapStandaloneHtml,
} from './markdownUtils';

type ViewMode = 'split' | 'preview' | 'editor';

const DRAFT_STORAGE_KEY = 'btools-markdown-draft';
const FILENAME_STORAGE_KEY = 'btools-markdown-filename';

function extractTextFromChildren(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextFromChildren).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractTextFromChildren(node.props.children);
  }
  return '';
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  const codeElement = Children.toArray(children).find((child) =>
    isValidElement<{ className?: string; children?: ReactNode }>(child)
  );
  const codeClass = isValidElement<{ className?: string }>(codeElement)
    ? codeElement.props.className ?? ''
    : className ?? '';
  const langMatch = codeClass.match(/language-([\w-]+)/);
  const language = langMatch ? langMatch[1] : 'text';
  const rawCode = extractTextFromChildren(children).replace(/\n$/, '');

  const handleCopyCode = async () => {
    const ok = await copyToClipboard(rawCode);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="group my-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/80 px-3.5 py-1.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-400">
        <span className="font-mono uppercase">{language}</span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-600 transition-colors hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed">{children}</pre>
    </div>
  );
}

export default function MarkdownViewerTool({ initialFile, onConsumeInitialFile }: ToolProps) {
  const [markdown, setMarkdown] = useState<string>(() => {
    if (typeof window === 'undefined') return SAMPLE_MARKDOWN;
    const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    return saved !== null ? saved : SAMPLE_MARKDOWN;
  });
  const [fileName, setFileName] = useState<string>(() => {
    if (typeof window === 'undefined') return 'welcome.md';
    return window.localStorage.getItem(FILENAME_STORAGE_KEY) || 'welcome.md';
  });
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [showToc, setShowToc] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localDragActive, setLocalDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, markdown);
  }, [markdown]);

  useEffect(() => {
    window.localStorage.setItem(FILENAME_STORAGE_KEY, fileName);
  }, [fileName]);

  const loadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setMarkdown(text);
      setFileName(file.name);
      if (viewMode === 'editor') {
        setViewMode('split');
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    if (initialFile) {
      loadFile(initialFile);
      setViewMode('preview');
      onConsumeInitialFile?.();
    }
  }, [initialFile, onConsumeInitialFile]);

  const headings = useMemo(() => extractHeadings(markdown), [markdown]);
  const stats = useMemo(() => computeMarkdownStats(markdown), [markdown]);

  const handleCopy = async (key: string, value: string) => {
    const ok = await copyToClipboard(value);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const handleCopyHtml = () => {
    const html = previewContainerRef.current?.innerHTML ?? '';
    if (!html) return;
    handleCopy('html', html);
  };

  const handleDownloadHtml = () => {
    const html = previewContainerRef.current?.innerHTML ?? '';
    const baseName = fileName.replace(/\.[^.]+$/, '') || 'document';
    downloadTextFile(`${baseName}.html`, wrapStandaloneHtml(baseName, html), 'text/html;charset=utf-8');
  };

  const handleDownloadMarkdown = () => {
    const targetName = fileName.endsWith('.md') ? fileName : `${fileName || 'document'}.md`;
    downloadTextFile(targetName, markdown, 'text/markdown;charset=utf-8');
  };

  const scrollToHeading = (id: string) => {
    const container = previewContainerRef.current;
    if (!container) return;
    const escapedId = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : id;
    const target = container.querySelector(`#${escapedId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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
        accept=".md,.markdown,.mdx,.txt,text/markdown,text/plain"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadFile(f);
          e.target.value = '';
        }}
      />

      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5 text-xs dark:bg-slate-800">
            <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              aria-label="Document filename"
              className="w-32 bg-transparent font-semibold text-slate-900 focus:outline-none dark:text-white"
            />
          </div>

          {/* View mode switcher */}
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
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'preview'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => setViewMode('editor')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'editor'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              Editor
            </button>
          </div>

          {viewMode !== 'editor' && (
            <button
              type="button"
              onClick={() => setShowToc((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showToc
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <ListTree className="h-3.5 w-3.5" />
              Outline ({headings.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMarkdown(SAMPLE_MARKDOWN);
              setFileName('welcome.md');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Sample
          </button>

          <button
            type="button"
            onClick={() => handleCopy('md', markdown)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copiedKey === 'md' ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedKey === 'md' ? 'Copied MD' : 'Copy MD'}
          </button>

          {viewMode !== 'editor' && (
            <button
              type="button"
              onClick={handleCopyHtml}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedKey === 'html' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <FileCode2 className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'html' ? 'Copied HTML' : 'Copy HTML'}
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Download .md"
          >
            <Download className="h-3.5 w-3.5" />
            .md
          </button>

          {viewMode !== 'editor' && (
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Download standalone .html"
            >
              <Download className="h-3.5 w-3.5" />
              .html
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Print or save as PDF"
          >
            <Printer className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMarkdown('')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title="Clear document"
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

      {/* Main Content Area */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Editor Pane */}
        {(viewMode === 'split' || viewMode === 'editor') && (
          <div
            className={`no-print flex min-h-0 flex-col border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950 ${
              viewMode === 'split' ? 'w-[44%] min-w-0 border-r' : 'w-full'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-1.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>MARKDOWN SOURCE</span>
              <span>Drop a .md file or type below</span>
            </div>
            <textarea
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
              spellCheck={false}
              placeholder="Write or paste Markdown here..."
              className="min-h-0 flex-1 resize-none bg-transparent p-5 font-mono text-[13px] leading-relaxed text-slate-800 focus:outline-none dark:text-slate-200"
            />
          </div>
        )}

        {/* Preview Pane */}
        {(viewMode === 'split' || viewMode === 'preview') && (
          <div
            className={`relative flex min-h-0 flex-1 overflow-hidden bg-white dark:bg-slate-950 ${
              viewMode === 'split' ? 'w-[56%] min-w-0' : 'w-full'
            }`}
          >
            <div ref={previewContainerRef} className="min-h-0 flex-1 overflow-y-auto px-6 py-7 sm:px-8">
              {markdown.trim() ? (
                <article className="markdown-body mx-auto max-w-3xl text-slate-800 dark:text-slate-200">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    rehypePlugins={[rehypeSlug, rehypeHighlight]}
                    components={{
                      pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
                      a: ({ href, children, ...props }) => {
                        const isExternal = href?.startsWith('http');
                        return (
                          <a
                            href={href}
                            target={isExternal ? '_blank' : undefined}
                            rel={isExternal ? 'noopener noreferrer' : undefined}
                            {...props}
                          >
                            {children}
                          </a>
                        );
                      },
                    }}
                  >
                    {markdown}
                  </ReactMarkdown>
                </article>
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-center text-sm text-slate-400">
                  <FileText className="mb-2 h-8 w-8 opacity-40" />
                  <p>Nothing to preview yet. Write some Markdown or open a .md file.</p>
                </div>
              )}
            </div>

            {/* Table of Contents Drawer (docked on large Preview mode, floating overlay otherwise so it always works at any width) */}
            {showToc && headings.length > 0 && (
              <aside
                className={`no-print w-60 shrink-0 overflow-y-auto border-l border-slate-200 bg-slate-50/95 p-4 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95 ${
                  viewMode === 'preview'
                    ? 'hidden lg:block'
                    : 'absolute top-0 right-0 bottom-0 z-20 shadow-xl'
                } ${viewMode === 'preview' ? '!block max-lg:absolute max-lg:top-0 max-lg:right-0 max-lg:bottom-0 max-lg:z-20 max-lg:shadow-xl' : ''}`}
              >
                <div className="mb-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                  On This Page
                </div>
                <nav className="space-y-1">
                  {headings.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => scrollToHeading(h.id)}
                      style={{ paddingLeft: `${(h.level - 1) * 10 + 8}px` }}
                      className="block w-full truncate rounded-lg py-1 pr-2 text-left text-xs text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      title={h.text}
                    >
                      {h.text}
                    </button>
                  ))}
                </nav>
              </aside>
            )}
          </div>
        )}
      </div>

      {/* Status Footer */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span>{stats.words.toLocaleString()} words</span>
          <span>•</span>
          <span>{stats.chars.toLocaleString()} chars</span>
          <span>•</span>
          <span>{stats.lines.toLocaleString()} lines</span>
          <span>•</span>
          <span>~{stats.readingMinutes} min read</span>
        </div>
        <div className="hidden text-[11px] sm:block">
          Draft auto-saved locally in browser storage
        </div>
      </div>

      {localDragActive && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-blue-600/10 backdrop-blur-[1px]">
          <div className="rounded-2xl border-2 border-dashed border-blue-500 bg-white px-8 py-5 text-sm font-semibold text-blue-700 shadow-lg dark:bg-slate-900 dark:text-blue-300">
            Drop Markdown file to load
          </div>
        </div>
      )}
    </div>
  );
}
