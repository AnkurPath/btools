import { useCallback, useEffect, useState } from 'react';
import { findToolById } from '../tools/registry';

function parseToolIdFromHash(hash: string): string | null {
  const cleaned = hash.replace(/^#\/?/, '').trim();
  if (!cleaned) return null;
  const parts = cleaned.split('/');
  const candidate = parts[0] === 'tools' ? parts[1] : parts[0];
  return findToolById(candidate) ? candidate : null;
}

export function useHashToolRoute() {
  const [activeToolId, setActiveToolId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseToolIdFromHash(window.location.hash) : null
  );

  useEffect(() => {
    const handleHashChange = () => {
      setActiveToolId(parseToolIdFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigateToTool = useCallback((toolId: string | null) => {
    const targetHash = toolId ? `#/tools/${toolId}` : '#/';
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setActiveToolId(toolId);
    }
  }, []);

  return { activeToolId, navigateToTool };
}
