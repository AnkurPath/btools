import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Home,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sun,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { findToolForFile, TOOLS } from '../tools/registry';
import { CATEGORY_LABELS, type ToolCategory, type ToolDefinition } from '../tools/types';
import type { ThemeMode } from '../hooks/useTheme';

interface AppShellProps {
  activeTool: ToolDefinition | undefined;
  onSelectTool: (toolId: string | null) => void;
  onOpenCommandPalette: () => void;
  onDropFileForTool: (toolId: string, file: File) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  children: ReactNode;
}

export function AppShell({
  activeTool,
  onSelectTool,
  onOpenCommandPalette,
  onDropFileForTool,
  theme,
  onToggleTheme,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalDragActive, setGlobalDragActive] = useState(false);
  const [dropNotice, setDropNotice] = useState<string | null>(null);

  const groupedTools = useMemo(() => {
    const groups = new Map<ToolCategory, ToolDefinition[]>();
    for (const tool of TOOLS) {
      const existing = groups.get(tool.category) ?? [];
      existing.push(tool);
      groups.set(tool.category, existing);
    }
    return Array.from(groups.entries());
  }, []);

  useEffect(() => {
    if (!dropNotice) return;
    const timer = window.setTimeout(() => setDropNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [dropNotice]);

  // Global file drag-and-drop: routes dropped file to the matching tool by extension
  useEffect(() => {
    let dragCounter = 0;

    const handleDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      dragCounter += 1;
      setGlobalDragActive(true);
    };

    const handleDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) setGlobalDragActive(false);
    };

    const handleDrop = (e: DragEvent) => {
      dragCounter = 0;
      setGlobalDragActive(false);
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      e.preventDefault();

      const matchedTool = findToolForFile(file);
      if (matchedTool) {
        onDropFileForTool(matchedTool.id, file);
      } else if (activeTool) {
        onDropFileForTool(activeTool.id, file);
      } else {
        setDropNotice(
          `Unsupported file "${file.name}". Open a tool first or drop a .csv, .tsv, or .md file.`
        );
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [activeTool, onDropFileForTool]);

  const handleNavClick = (toolId: string | null) => {
    onSelectTool(toolId);
    setMobileMenuOpen(false);
  };

  const SidebarContent = ({ collapsed = false }: { collapsed?: boolean }) => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleNavClick(null)}
          className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <Wrench className="h-4 w-4" />
          </span>
          {!collapsed && (
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                btools
              </div>
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Browser Utilities
              </div>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 lg:inline-flex dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        <button
          type="button"
          onClick={() => handleNavClick(null)}
          title="All Tools"
          className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors ${
            !activeTool
              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
          }`}
        >
          <Home className="h-4 w-4 shrink-0" />
          {!collapsed && <span>All Tools</span>}
        </button>

        <div className="mt-4 space-y-4">
          {groupedTools.map(([category, tools]) => (
            <div key={category}>
              {!collapsed && (
                <div className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                  {CATEGORY_LABELS[category]}
                </div>
              )}
              <div className="space-y-1">
                {tools.map((tool) => {
                  const Icon = tool.icon;
                  const isActive = activeTool?.id === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => handleNavClick(tool.id)}
                      title={tool.name}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{tool.name}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {!collapsed ? (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Local-only processing. Nothing leaves your device.</span>
          </div>
        ) : (
          <div
            className="flex justify-center text-emerald-600 dark:text-emerald-400"
            title="Local-only processing"
          >
            <ShieldCheck className="h-4 w-4" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block dark:border-slate-800 dark:bg-slate-900 ${
          sidebarCollapsed ? 'w-16' : 'w-60'
        }`}
      >
        <SidebarContent collapsed={sidebarCollapsed} />
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="h-full w-64 border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-end p-2 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="no-print flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => onSelectTool(null)}
                className="font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                btools
              </button>
              {activeTool && (
                <>
                  <span className="text-slate-300 dark:text-slate-600">/</span>
                  <span className="truncate font-semibold text-slate-900 dark:text-white">
                    {activeTool.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-slate-600"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Quick jump</span>
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Workspace */}
        <main className="bg-dot-grid min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>

      {/* Global File Drop Overlay */}
      {globalDragActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-600/15 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-blue-500 bg-white px-10 py-8 text-center shadow-2xl dark:bg-slate-900">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
              <Upload className="h-6 w-6" />
            </div>
            <div className="text-base font-semibold text-slate-900 dark:text-white">
              Drop file to open in btools
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Supports <code className="font-mono">.csv</code>, <code className="font-mono">.tsv</code>,{' '}
              <code className="font-mono">.md</code>, <code className="font-mono">.json</code>
            </div>
          </div>
        </div>
      )}

      {/* Unsupported drop toast */}
      {dropNotice && (
        <div className="fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 shadow-lg dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <span>{dropNotice}</span>
          <button
            type="button"
            onClick={() => setDropNotice(null)}
            className="rounded p-0.5 hover:bg-amber-200/60 dark:hover:bg-amber-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
