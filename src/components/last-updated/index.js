import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';

import { formatUpdatedAgo } from '../../utils';

const TICK_MS = 30 * 1000;

// Small fixed label in the board's corner saying how fresh the data is
// ("Updated 3m ago"), so a board left on a wall display can be trusted at a
// glance. Re-renders on its own every 30s to keep the age current.
const LastUpdated = ({ updatedAt, refreshing = false, autoRefreshMinutes }) => {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [updatedAt]);

  if (!updatedAt) return null;

  const title = autoRefreshMinutes
    ? `Refreshes every ${autoRefreshMinutes} minutes`
    : 'Auto-refresh is off';

  return (
    <div className="last-updated" role="status" title={title}>
      {refreshing ? 'Updating…' : `Updated ${formatUpdatedAgo(updatedAt, now)}`}
    </div>
  );
};

LastUpdated.propTypes = {
  updatedAt: PropTypes.number,
  refreshing: PropTypes.bool,
  autoRefreshMinutes: PropTypes.number,
};

export default LastUpdated;
