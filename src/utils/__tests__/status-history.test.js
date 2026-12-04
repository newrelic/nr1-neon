import {
  currentStatusRun,
  formatDuration,
  historyPeriod,
  statusHistoryQuery,
  toStatusBuckets,
  toStatusSegments,
} from '../status-history';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 4, 2, 0);

// A max(statusValueCode) TIMESERIES result: one series, a point per 15m bucket.
const series = (codes) => [
  {
    metadata: { name: 'max.statusValueCode' },
    data: codes.map((y, i) => ({ x: T0 + i * 15 * MIN, y })),
  },
];
const toStatusBuckets15 = (data) => toStatusBuckets(data, 15);
const statuses = (buckets) => buckets.map((b) => b.status);

describe('historyPeriod', () => {
  it('looks up a supported period', () => {
    expect(historyPeriod(24)).toMatchObject({ hours: 24, bucketMinutes: 30 });
  });

  it('falls back to 6 hours for a missing or unsupported period', () => {
    expect(historyPeriod(undefined)).toMatchObject({
      hours: 6,
      bucketMinutes: 15,
    });
    expect(historyPeriod(12).hours).toBe(6);
  });
});

describe('statusHistoryQuery', () => {
  it('buckets the worst status code for one workload over the period', () => {
    expect(statusHistoryQuery('abc', historyPeriod(6))).toBe(
      "FROM WorkloadStatus SELECT max(statusValueCode) WHERE workloadGuid = 'abc' SINCE 6 hours ago TIMESERIES 15 minutes"
    );
    expect(statusHistoryQuery('abc', historyPeriod(24))).toBe(
      "FROM WorkloadStatus SELECT max(statusValueCode) WHERE workloadGuid = 'abc' SINCE 24 hours ago TIMESERIES 30 minutes"
    );
  });
});

describe('toStatusBuckets', () => {
  it('maps status codes, and empty buckets to null', () => {
    const buckets = toStatusBuckets15(series([0, 2, 3, -99, null]));
    expect(statuses(buckets)).toEqual([
      'OPERATIONAL',
      'DEGRADED',
      'DISRUPTED',
      'UNKNOWN',
      null,
    ]);
    expect(buckets[1]).toMatchObject({
      from: T0 + 15 * MIN,
      to: T0 + 30 * MIN,
    });
  });

  it('prefers the bucket end time from the result when present', () => {
    const data = [{ data: [{ x: T0, end_time: T0 + 10 * MIN, y: 0 }] }];
    expect(toStatusBuckets(data, 15)[0].to).toBe(T0 + 10 * MIN);
  });

  it('returns nothing for missing or malformed data', () => {
    expect(toStatusBuckets(undefined)).toEqual([]);
    expect(toStatusBuckets([])).toEqual([]);
    expect(toStatusBuckets([{ data: [{ y: 3 }] }])).toEqual([]);
  });
});

describe('toStatusSegments', () => {
  it('merges adjacent buckets in the same status, gaps included', () => {
    const buckets = toStatusBuckets15(series([0, 0, null, null, 3]));
    expect(toStatusSegments(buckets, T0 + 75 * MIN)).toEqual([
      { from: T0, to: T0 + 30 * MIN, status: 'OPERATIONAL' },
      { from: T0 + 30 * MIN, to: T0 + 60 * MIN, status: null },
      { from: T0 + 60 * MIN, to: T0 + 75 * MIN, status: 'DISRUPTED' },
    ]);
  });

  it('ends the last segment at now, inside its bucket', () => {
    const buckets = toStatusBuckets15(series([0, 3]));
    const segments = toStatusSegments(buckets, T0 + 20 * MIN);
    expect(segments[1]).toEqual({
      from: T0 + 15 * MIN,
      to: T0 + 20 * MIN,
      status: 'DISRUPTED',
    });
  });

  it('does not mutate the buckets', () => {
    const buckets = toStatusBuckets15(series([0, 0]));
    toStatusSegments(buckets, T0 + 30 * MIN);
    expect(buckets[0].to).toBe(T0 + 15 * MIN);
  });

  it('returns nothing for no buckets', () => {
    expect(toStatusSegments([], T0)).toEqual([]);
  });
});

describe('currentStatusRun', () => {
  it('walks back over the buckets in the latest status', () => {
    const run = currentStatusRun(toStatusBuckets15(series([0, 0, 2, 3, 3])));
    expect(run).toEqual({
      status: 'DISRUPTED',
      since: T0 + 45 * MIN,
      whole: false,
    });
  });

  it('skips trailing empty buckets, and stops at a gap', () => {
    const run = currentStatusRun(
      toStatusBuckets15(series([2, null, 2, 2, null]))
    );
    expect(run).toEqual({
      status: 'DEGRADED',
      since: T0 + 30 * MIN,
      whole: false,
    });
  });

  it('flags a status that held for the whole window', () => {
    expect(currentStatusRun(toStatusBuckets15(series([0, 0, 0]))).whole).toBe(
      true
    );
  });

  it('returns null when nothing was sampled', () => {
    expect(
      currentStatusRun(toStatusBuckets15(series([null, null])))
    ).toBeNull();
    expect(currentStatusRun([])).toBeNull();
  });
});

describe('formatDuration', () => {
  it('formats minutes and hours', () => {
    expect(formatDuration(45 * MIN)).toBe('45m');
    expect(formatDuration(60 * MIN)).toBe('1h');
    expect(formatDuration(75 * MIN)).toBe('1h 15m');
  });
});
