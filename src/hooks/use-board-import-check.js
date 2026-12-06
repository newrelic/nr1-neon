import { useContext, useMemo } from 'react';

import useEntitiesByGuids from './use-entities-by-guids';
import { AppContext } from '../contexts';

// Pre-import sanity check for a sanitized board: which of its workloads don't
// resolve for this user (deleted, or from another account/org they can't see),
// and which KPI accounts they don't have access to. Both are warnings — the
// board still imports, but those cards/KPIs would come up empty.
const useBoardImportCheck = (board) => {
  const app = useContext(AppContext);

  const guids = useMemo(() => (board?.start || []).map((w) => w.guid), [board]);
  const { data, loading } = useEntitiesByGuids({
    entityGuids: guids,
    skip: guids.length === 0,
  });

  const missingWorkloads = useMemo(() => {
    if (!board || loading) return [];
    const found = new Set((data?.entities || []).map((e) => e?.guid));
    return (board.start || []).filter((w) => !found.has(w.guid));
  }, [board, data, loading]);

  const inaccessibleAccountIds = useMemo(() => {
    const accounts = app?.accounts;
    if (!board || !accounts?.length) return [];
    const known = new Set(accounts.map((a) => a.id));
    const ids = new Set(
      Object.values(board.kpis || {}).map((k) => k.accountId)
    );
    return [...ids].filter((id) => !known.has(id)).sort((a, b) => a - b);
  }, [board, app]);

  return {
    loading: !!board && guids.length > 0 && loading,
    missingWorkloads,
    inaccessibleAccountIds,
  };
};

export default useBoardImportCheck;
