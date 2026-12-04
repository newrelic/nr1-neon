import { WORKLOAD_STATUSES } from '../constants';

// Card status strip periods (a board setting): WorkloadStatus samples, written
// about every 10 min, in fixed buckets sized so the strip stays readable.
export const HISTORY_PERIODS = [
  { hours: 6, label: '6 hours', bucketMinutes: 15 },
  { hours: 24, label: '24 hours', bucketMinutes: 30 },
];
export const DEFAULT_HISTORY_HOURS = 6;

// The saved period, or the default when it's missing or no longer offered.
export const historyPeriod = (hours) =>
  HISTORY_PERIODS.find((p) => p.hours === hours) ??
  HISTORY_PERIODS.find((p) => p.hours === DEFAULT_HISTORY_HOURS);

const MINUTE = 60 * 1000;

// WorkloadStatus.statusValueCode, which orders statuses best to worst, so
// max() over a bucket is its worst status and a short disruption still shows.
const STATUS_BY_CODE = {
  [-99]: WORKLOAD_STATUSES.UNKNOWN,
  0: WORKLOAD_STATUSES.OPERATIONAL,
  2: WORKLOAD_STATUSES.DEGRADED,
  3: WORKLOAD_STATUSES.DISRUPTED,
};

export const statusHistoryQuery = (guid, { hours, bucketMinutes }) =>
  `FROM WorkloadStatus SELECT max(statusValueCode) ` +
  `WHERE workloadGuid = '${guid}' SINCE ${hours} hours ago ` +
  `TIMESERIES ${bucketMinutes} minutes`;

// One entry per TIMESERIES bucket: { from, to, status }, where status is the
// worst one sampled in the bucket, or null when the bucket has no samples.
export const toStatusBuckets = (data, bucketMinutes) => {
  const points = Array.isArray(data) ? data[0]?.data : null;
  if (!Array.isArray(points)) return [];
  return points
    .map((p) => {
      const from = p?.x ?? p?.begin_time;
      return {
        from,
        to: p?.end_time ?? from + bucketMinutes * MINUTE,
        status: STATUS_BY_CODE[p?.y] ?? null,
      };
    })
    .filter((b) => typeof b.from === 'number');
};

// Merges adjacent buckets in the same status into ribbon segments
// ({ from, to, status }), with the last one ending at `now` rather than at its
// bucket's end.
export const toStatusSegments = (buckets, now) => {
  const segments = [];
  buckets.forEach((b) => {
    const last = segments[segments.length - 1];
    if (last && last.status === b.status) last.to = b.to;
    else segments.push({ ...b });
  });
  const last = segments[segments.length - 1];
  if (last) last.to = Math.max(last.from, Math.min(last.to, now));
  return segments;
};

// How long the latest sampled status has held: walks back over the adjacent
// buckets that show it (a gap in the data ends the run). Accurate to a bucket.
// Returns null when nothing was sampled; `whole` means the run fills the window.
export const currentStatusRun = (buckets) => {
  let i = buckets.length - 1;
  while (i >= 0 && buckets[i].status === null) i--;
  if (i < 0) return null;
  const { status } = buckets[i];
  let start = i;
  while (start > 0 && buckets[start - 1].status === status) start--;
  return { status, since: buckets[start].from, whole: start === 0 };
};

export const formatDuration = (ms) => {
  const mins = Math.max(0, Math.round(ms / MINUTE));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
};

export const formatClock = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const statusLabel = (status) =>
  status ? `${status[0]}${status.slice(1).toLowerCase()}` : 'No data';
