import { createContext } from 'react';

// The board's refresh tick: 0 on first load, bumped by the Refresh button and
// by auto-refresh. NRQL-backed parts of a card (KPIs, sparklines, the status
// history ribbon) re-run their query whenever it changes, so they stay in step
// with the board's statuses and issues.
export const RefreshContext = createContext(0);
