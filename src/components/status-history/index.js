import React, { useMemo, useState } from 'react';
import PropTypes from 'prop-types';

import { useNrqlQuery } from 'nr1';

import {
  DEFAULT_HISTORY_HOURS,
  currentStatusRun,
  formatClock,
  formatDuration,
  historyPeriod,
  statusHistoryQuery,
  statusLabel,
  toStatusBuckets,
} from '../../utils';
import { WORKLOAD_STATUSES } from '../../constants';

const STATUS_CLASS = {
  [WORKLOAD_STATUSES.OPERATIONAL]: 'success',
  [WORKLOAD_STATUSES.DEGRADED]: 'warning',
  [WORKLOAD_STATUSES.DISRUPTED]: 'critical',
  [WORKLOAD_STATUSES.UNKNOWN]: 'unknown',
};
const barClass = (status) => STATUS_CLASS[status] ?? 'no-data';

// Uptime-style strip under the card's status badge: one bar per bucket in the
// worst status sampled there, with a caption for how long the current status
// has held. Hidden once loaded if the workload wrote no WorkloadStatus samples.
const StatusHistory = ({ accountId, guid, hours = DEFAULT_HISTORY_HOURS }) => {
  const period = historyPeriod(hours);
  const skip = !accountId || !guid;
  const { data, loading } = useNrqlQuery({
    accountIds: accountId ? [accountId] : [],
    query: guid ? statusHistoryQuery(guid, period) : '',
    skip,
  });
  const [hover, setHover] = useState(null);

  const buckets = useMemo(
    () => toStatusBuckets(data, period.bucketMinutes),
    [data, period.bucketMinutes]
  );
  const run = useMemo(() => currentStatusRun(buckets), [buckets]);
  const placeholderBars = useMemo(
    () =>
      Array.from(
        { length: (period.hours * 60) / period.bucketMinutes },
        (_, i) => ({ from: i, status: null })
      ),
    [period]
  );

  if (skip || (!loading && !run)) return null;

  const now = Date.now();
  const bars = run ? buckets : placeholderBars;
  const summary = run
    ? run.whole
      ? `${statusLabel(run.status)} for the last ${period.hours}h`
      : `${statusLabel(run.status)} for ${formatDuration(now - run.since)}`
    : '';
  const hovered = hover !== null ? bars[hover] : null;

  return (
    <div className={`status-history${run ? '' : ' loading'}`}>
      <div className="status-history-caption">
        <span className="summary">{summary}</span>
        {run && !run.whole && <span>since {formatClock(run.since)}</span>}
      </div>
      <div
        className="status-history-bars"
        role="img"
        aria-label={`Status, last ${period.hours} hours: ${summary}`}
        onMouseLeave={() => setHover(null)}
      >
        {bars.map((b, i) => (
          <span
            key={b.from}
            className={`bar ${barClass(b.status)}`}
            onMouseEnter={run ? () => setHover(i) : undefined}
          />
        ))}
        {hovered && (
          <span
            className="status-history-tooltip"
            style={{
              // Clamp so the tooltip never overflows the card edges.
              left: `${Math.min(
                Math.max(((hover + 0.5) / bars.length) * 100, 12),
                88
              )}%`,
            }}
          >
            <span className="tooltip-status">
              <span className={`swatch ${barClass(hovered.status)}`} />
              {hovered.status ?? 'NO DATA'}
            </span>
            <span className="tooltip-time">
              {formatClock(hovered.from)} –{' '}
              {formatClock(Math.min(hovered.to, now))}
            </span>
          </span>
        )}
      </div>
      <div className="status-history-axis">
        <span>{period.hours}h ago</span>
        <span>{period.hours / 2}h</span>
        <span>now</span>
      </div>
    </div>
  );
};

StatusHistory.propTypes = {
  accountId: PropTypes.number,
  guid: PropTypes.string,
  // Period to show, one of HISTORY_PERIODS' hours.
  hours: PropTypes.number,
};

export default StatusHistory;
