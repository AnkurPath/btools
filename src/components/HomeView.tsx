import { useMemo, useState } from 'react';
import { ArrowUpRight, PlusCircle, Search, ShieldCheck, Sparkles, Upload } from 'lucide-react';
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
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="mb-8 rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-blue-50/50 p-6 shadow-xs dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/30 sm:p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 dark:bg-blue-950/70">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Client-Side &amp; Private
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Upload className="h-3.5 w-3.5" />
            Drop any .csv or .md file anywhere
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Browser Utilities, Zero Backend
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Fast, local-first tools that run entirely inside your browser tab. Your files never get
          uploaded to any server. Pick a tool below or press{' '}
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs font-medium text-slate-700 shadow-2xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            ⌘K
          </kbd>{' '}
          to switch anytime.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools by name, format, or keyword..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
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
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleTools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition-all hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/70"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-600 group-hover:text-white dark:bg-blue-950/70 dark:text-blue-400 dark:group-hover:bg-blue-500 dark:group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                </div>

                <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                  {tool.name}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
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
                    className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                  >
                    {ext}
                  </span>
                ))}
              </div>
            </button>
          );
        })}

        {/* Extensibility hint card */}
        <div className="flex flex-col justify-between rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-5 dark:border-slate-700 dark:bg-slate-900/40">
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              <PlusCircle className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-800 dark:text-slate-200">
              Ready for More Tools
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Built with a modular tool registry. Add JSON Formatter, Diff Viewer, Regex Tester, or
              Base64 tools in minutes by registering a single entry.
            </p>
          </div>

          <div className="mt-5 flex items-center gap-1.5 border-t border-slate-200/70 pt-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            <code className="text-[11px]">src/tools/registry.ts</code>
          </div>
        </div>
      </div>

      {visibleTools.length === 0 && (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No tools found matching "{query}".
        </div>
      )}
    </div>
  );
}
