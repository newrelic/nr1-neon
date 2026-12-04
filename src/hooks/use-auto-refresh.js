import { useCallback, useEffect, useRef, useState } from 'react';

const MINUTE = 60 * 1000;
// How long to wait before trying again when a tick lands mid-load.
const BUSY_RETRY_MS = 30 * 1000;

// The board's refresh tick. `refresh()` bumps `refreshKey` (the Refresh
// button), and every `intervalMinutes` (0 = off) it's bumped automatically,
// counted from the last refresh so a manual one resets the clock. A tick is
// held off while `paused` (e.g. a settings modal is open) or the tab is hidden
// and fires as soon as that ends if it's overdue; while the previous load is
// still running (set `busyRef.current`) it's retried shortly after instead.
const useAutoRefresh = ({ intervalMinutes = 0, paused = false } = {}) => {
  const [refreshKey, setRefreshKey] = useState(0);
  const lastRefreshRef = useRef(Date.now());
  const busyRef = useRef(false);

  const refresh = useCallback(() => {
    lastRefreshRef.current = Date.now();
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!intervalMinutes || paused) return undefined;
    const intervalMs = intervalMinutes * MINUTE;
    let timer;
    const tick = () => {
      if (document.hidden) return; // picked up again on visibilitychange
      if (busyRef.current) {
        timer = setTimeout(tick, BUSY_RETRY_MS);
        return;
      }
      refresh();
    };
    const schedule = () => {
      clearTimeout(timer);
      const due = lastRefreshRef.current + intervalMs - Date.now();
      timer = setTimeout(tick, Math.max(due, 0));
    };
    const onVisibilityChange = () => {
      if (!document.hidden) schedule();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [intervalMinutes, paused, refreshKey, refresh]);

  return { refreshKey, refresh, busyRef };
};

export default useAutoRefresh;
