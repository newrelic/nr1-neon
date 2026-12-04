// Auto-refresh intervals offered in Board settings. 0 turns auto-refresh off.
// There's no 1-minute option: WorkloadStatus is only written about every 10
// minutes, so polling faster mostly re-fetches unchanged statuses.
export const REFRESH_INTERVALS = [
  { minutes: 0, label: 'Off' },
  { minutes: 5, label: '5 min' },
  { minutes: 10, label: '10 min' },
  { minutes: 15, label: '15 min' },
];
export const DEFAULT_REFRESH_MINUTES = 5;

// The saved interval, or the default when it's missing or no longer offered
// (boards saved before auto-refresh have none).
export const refreshInterval = (minutes) =>
  REFRESH_INTERVALS.find((i) => i.minutes === minutes) ??
  REFRESH_INTERVALS.find((i) => i.minutes === DEFAULT_REFRESH_MINUTES);

// "just now" / "4m ago" / "2h ago" for the board's last-updated label.
export const formatUpdatedAgo = (then, now = Date.now()) => {
  const minutes = Math.floor((now - then) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
};
