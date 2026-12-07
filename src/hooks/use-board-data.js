import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAccountStorageMutation, useAccountStorageQuery } from 'nr1';

import useAutoRefresh from './use-auto-refresh';
import useDataManager from './use-data-manager';
import useAlertingEntitiesIssues from './use-alerting-entities-issues';
import { mergeData, refreshInterval } from '../utils';
import { BOARDS_STORE } from '../constants';

// Board data layer: loads the board document, its workload statuses and the
// alerting issues for those workloads, and exposes a merged `rootGrid` (the
// top-level workload grid) plus a merge-write helper for the board doc.
// Statuses and issues refresh together on the board's refresh tick (the
// Refresh button, plus the board's auto-refresh interval unless `paused`);
// `refreshKey` is exposed so the rest of the board can follow the same tick.
export const useBoardData = (boardId, accountId, { paused = false } = {}) => {
  const {
    loading: docLoading,
    error: docError,
    data: docData,
  } = useAccountStorageQuery({
    accountId,
    ...BOARDS_STORE,
    documentId: boardId,
    skip: !accountId || !boardId,
  });

  const [docWrite] = useAccountStorageMutation({
    actionType: useAccountStorageMutation.ACTION_TYPE.WRITE_DOCUMENT,
  });

  const workloadGuids = useMemo(
    () => docData?.start?.map(({ guid }) => guid) || [],
    [docData]
  );

  const autoRefreshMinutes = refreshInterval(
    docData?.autoRefreshMinutes
  ).minutes;
  const {
    refreshKey,
    refresh: refreshData,
    busyRef,
  } = useAutoRefresh({ intervalMinutes: autoRefreshMinutes, paused });

  const {
    loading: dataLoading,
    refreshing: dataRefreshing,
    error: dataError,
    data,
  } = useDataManager(workloadGuids, refreshKey);

  const {
    data: issuesData,
    loading: issuesLoading,
    refreshing: issuesRefreshing,
    error: issuesError,
  } = useAlertingEntitiesIssues({
    data,
    skip: dataLoading || !data || data.length === 0,
    refreshKey,
  });

  // A refresh tick that lands mid-load waits for it rather than stacking.
  const busy =
    docLoading ||
    dataLoading ||
    !!dataRefreshing ||
    issuesLoading ||
    !!issuesRefreshing;
  busyRef.current = busy;

  // When the statuses and issues last finished loading.
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  useEffect(() => {
    if (!busy) setLastUpdatedAt(Date.now());
  }, [busy]);

  const rootGrid = useMemo(
    () => mergeData(data, issuesData),
    [data, issuesData]
  );

  // A board document is missing once the query has settled with no data.
  const boardMissing = !docLoading && !docError && !docData;

  // Merge-write the board doc: preserve identity/metadata, patch only the given fields.
  const writeBoard = useCallback(
    async (patch) => {
      const { error } = await docWrite({
        accountId,
        ...BOARDS_STORE,
        documentId: boardId,
        document: { ...(docData || {}), id: boardId, ...patch },
      });
      return { error };
    },
    [accountId, boardId, docData, docWrite]
  );

  // Overwrite the whole board doc (import/undo). Unlike writeBoard nothing from
  // the current doc is carried over, so fields absent from `doc` are removed.
  const replaceBoard = useCallback(
    async (doc) => {
      const { error } = await docWrite({
        accountId,
        ...BOARDS_STORE,
        documentId: boardId,
        document: { ...doc, id: boardId },
      });
      return { error };
    },
    [accountId, boardId, docWrite]
  );

  return {
    docLoading,
    docError,
    docData,
    boardMissing,
    data,
    dataLoading,
    dataError,
    refreshData,
    refreshKey,
    refreshing: !!dataRefreshing || !!issuesRefreshing,
    lastUpdatedAt,
    autoRefreshMinutes,
    issuesData,
    issuesLoading,
    issuesError,
    workloadGuids,
    rootGrid,
    writeBoard,
    replaceBoard,
  };
};

export default useBoardData;
