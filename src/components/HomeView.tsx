import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Play,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import { filterTools, TOOLS } from '../tools/registry';
import { CATEGORY_LABELS, type ToolCategory } from '../tools/types';

interface HomeViewProps {
  onSelectTool: (toolId: string) => void;
}

export function HomeView({ onSelectTool }: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory | 'all'>('all');

  const categories = useMemo(() => {
    const present = new Set(TOOLS.map((t) => t.category));
    return Array.from(present);
  }, []);

  const visibleTools = useMemo(
    () => filterTools(query, selectedCategory),
    [query, selectedCategory]
  );

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      {/* Studio Hero Card */}
      <div className="mb-8 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-9">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Lightning Fast Browser Workspace
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Inspect spreadsheets, preview Markdown, and format JSON instantly. Engineered for
              privacy with <strong className="font-semibold text-slate-700 dark:text-slate-200">zero server uploads</strong>.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search tools by name, format, or keyword..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  All ({TOOLS.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                      selectedCategory === cat
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                <strong className="font-semibold text-slate-700 dark:text-slate-200">100% Private</strong>{' '}
                Client-Side
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-slate-400" />
                <strong className="font-semibold text-slate-700 dark:text-slate-200">0ms</strong>{' '}
                Server Latency
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5 text-slate-400" />
                Drop <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-slate-800">.csv</code>{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-slate-800">.md</code>{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-slate-800">.json</code>{' '}
                anywhere
              </span>
            </div>
          </div>

          {/* Mini Window Quick-Launch Preview */}
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-950 dark:shadow-none">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTool('csv-reader')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition-colors hover:bg-blue-700"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Open Workspace
                </button>
              </div>

              <div className="divide-y divide-slate-100 p-2 dark:divide-slate-800/80">
                {TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onSelectTool(tool.id)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            {tool.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {tool.acceptedFileExtensions?.join(' · ')}
                          </div>
                        </div>
                      </div>
                      <span className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
                        Launch
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section Header */}
      <div className="mb-4 flex items-center justify-between">
        <div className="text-xs font-semibold tracking-wider text-blue-600 uppercase dark:text-blue-400">
          Available Tools
        </div>
        <div className="text-xs text-slate-400">
          Press{' '}
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            ⌘K
          </kbd>{' '}
          to quick jump
        </div>
      </div>

      {/* Tool Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleTools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/70"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-950/70 dark:text-blue-400 dark:group-hover:bg-blue-500 dark:group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                </div>

                <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                  {tool.name}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  {tool.shortDescription}
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {CATEGORY_LABELS[tool.category]}
                </span>
                {tool.acceptedFileExtensions?.map((ext) => (
                  <span
                    key={ext}
                    className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {ext}
                  </span>
                ))}
              </div>
            </button>
          );
        })}

        {/* Extensibility hint card */}
        <div className="flex flex-col justify-between rounded-2xl border border-dashed border-slate-300 bg-white/75 p-5 dark:border-slate-700 dark:bg-slate-900/50">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <PlusCircle className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-800 dark:text-slate-200">
              Extensible Tool Registry
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              More utilities on the way — Diff Viewer, Regex Tester, Base64, JWT Decoder, and more
              via a single registry entry.
            </p>
          </div>

          <div className="mt-5 flex items-center gap-1.5 border-t border-slate-200/70 pt-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-blue-500" />
            <code className="text-[11px]">src/tools/registry.ts</code>
          </div>
        </div>
      </div>

      {visibleTools.length === 0 && (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No tools found matching &quot;{query}&quot;.
        </div>
      )}
    </div>
  );
}
