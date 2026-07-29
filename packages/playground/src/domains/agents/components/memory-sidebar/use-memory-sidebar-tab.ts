import { useState, useCallback } from 'react';

const STORAGE_KEY = 'agent-memory-sidebar-tab-v2';

// ponytail: 'memory' was a toggle value for the overlay, never a sidebar tab.
// It leaked into the outer Tabs `value` prop, unmounting all TabContents.
const VALID_TABS = ['threads', 'compare'] as const;
type SidebarTab = (typeof VALID_TABS)[number];

function isValidTab(value: string | null): value is SidebarTab {
  return VALID_TABS.includes(value as SidebarTab);
}

export const useMemorySidebarTab = () => {
  const [selectedTab, setSelectedTab] = useState<SidebarTab>(() => {
    const stored = sessionStorage.getItem(STORAGE_KEY) || 'threads';
    return isValidTab(stored) ? stored : 'threads';
  });

  // ponytail: separate state machine for the memory overlay expand/collapse.
  const MEMORY_OVERLAY_KEY = `${STORAGE_KEY}-overlay`;
  const [showMemory, setShowMemory] = useState(() => sessionStorage.getItem(MEMORY_OVERLAY_KEY) === 'true');

  const toggleMemory = useCallback(() => {
    setShowMemory(prev => {
      const next = !prev;
      sessionStorage.setItem(`${STORAGE_KEY}-overlay`, String(next));
      return next;
    });
  }, []);

  const handleTabChange = useCallback((value: string) => {
    if (!isValidTab(value)) return;
    setSelectedTab(value);
    sessionStorage.setItem(STORAGE_KEY, value);
  }, []);

  return {
    selectedTab,
    handleTabChange,
    showMemory,
    toggleMemory,
  };
};
