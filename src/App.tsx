import { Suspense, useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { CommandPalette } from './components/CommandPalette';
import { HomeView } from './components/HomeView';
import { useHashToolRoute } from './hooks/useHashToolRoute';
import { useTheme } from './hooks/useTheme';
import { findToolById } from './tools/registry';

export function App() {
  const { activeToolId, navigateToTool } = useHashToolRoute();
  const { theme, toggleTheme } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<{ toolId: string; file: File } | null>(null);

  const activeTool = findToolById(activeToolId);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleDropFileForTool = useCallback(
    (toolId: string, file: File) => {
      setPendingFile({ toolId, file });
      navigateToTool(toolId);
    },
    [navigateToTool]
  );

  const handleConsumeInitialFile = useCallback(() => {
    setPendingFile(null);
  }, []);

  const ActiveComponent = activeTool?.component;
  const initialFileForActiveTool =
    activeTool && pendingFile?.toolId === activeTool.id ? pendingFile.file : null;

  return (
    <>
      <AppShell
        activeTool={activeTool}
        onSelectTool={navigateToTool}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onDropFileForTool={handleDropFileForTool}
        theme={theme}
        onToggleTheme={toggleTheme}
      >
        {ActiveComponent ? (
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                Loading {activeTool?.name}...
              </div>
            }
          >
            <ActiveComponent
              initialFile={initialFileForActiveTool}
              onConsumeInitialFile={handleConsumeInitialFile}
            />
          </Suspense>
        ) : (
          <HomeView onSelectTool={(id) => navigateToTool(id)} />
        )}
      </AppShell>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectTool={navigateToTool}
      />
    </>
  );
}

export default App;
