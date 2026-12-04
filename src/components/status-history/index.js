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
  toStatusSegments,
} from '../../utils';
import { WORKLOAD_STATUSES } from '../../constants';

const STATUS_CLASS = {
  [WORKLOAD_STATUSES.OPERATIONAL]: 'success',
  [WORKLOAD_STATUSES.DEGRADED]: 'warning',
  [WORKLOAD_STATUSES.DISRUPTED]: 'critical',
  [WORKLOAD_STATUSES.UNKNOWN]: 'unknown',
};
const segmentClass = (status) => STATUS_CLASS[status] ?? 'no-data';

// Timeline ribbon under the card's status badge: one segment per run of
// buckets in the same (worst sampled) status, as wide as the run lasted.
// Hidden once loaded if the workload wrote no WorkloadStatus samples.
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

  if (skip || (!loading && !run)) return null;

  const now = Date.now();
  const segments = run ? toStatusSegments(buckets, now) : [];
  const start = segments[0]?.from ?? now;
  const total = Math.max(now - start, 1);
  // The current status and how long it has held, for screen readers.
  const summary = run
    ? run.whole
      ? `${statusLabel(run.status)} for the last ${period.hours}h`
      : `${statusLabel(run.status)} for ${formatDuration(now - run.since)}`
    : '';
  const hovered = hover !== null ? segments[hover] : null;
  // Center the tooltip over its segment, clamped so it never overflows the card.
  const tooltipLeft = hovered
    ? Math.min(
        Math.max((((hovered.from + hovered.to) / 2 - start) / total) * 100, 16),
        84
      )
    : 0;

  return (
    <div className={`status-history${run ? '' : ' loading'}`}>
      <div
        className="status-history-ribbon"
        role="img"
        aria-label={`Status, last ${period.hours} hours: ${summary}`}
        onMouseLeave={() => setHover(null)}
      >
        {run ? (
          segments.map((seg, i) => (
            <span
              key={seg.from}
              className={`segment ${segmentClass(seg.status)}`}
              style={{ flexGrow: seg.to - seg.from }}
              onMouseEnter={() => setHover(i)}
            />
          ))
        ) : (
          <span className="segment no-data" style={{ flexGrow: 1 }} />
        )}
        {hovered && (
          // A div, so .segment:last-of-type still matches the last segment.
          <div
            className="status-history-tooltip"
            style={{ left: `${tooltipLeft}%` }}
          >
            <span className="tooltip-status">
              <span className={`swatch ${segmentClass(hovered.status)}`} />
              {hovered.status ?? 'NO DATA'}
            </span>
            <span className="tooltip-time">
              {formatClock(hovered.from)} – {formatClock(hovered.to)} ·{' '}
              {formatDuration(hovered.to - hovered.from)}
            </span>
          </div>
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
