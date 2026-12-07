import { useEffect, useMemo, useRef, useState } from 'react';
import { NerdGraphQuery } from 'nr1';

import {
  alertingEntitiesByAccount,
  composeIssuesNrqlQuery,
  issuesByEntity,
  issuesTree,
  mapNrqlRowToIssue,
} from '../utils';

const NRQL_LIMIT_MAX = 5000;
const LOG_PREFIX = '[useAlertingEntitiesIssues]';

// Fetches the open issues touching the alerting entities in `data`. Bumping
// `refreshKey` re-fetches them (bypassing the cache). Once issues have loaded,
// later fetches run in the background: the current issues stay published with
// `refreshing` true, and a failed refetch keeps them alongside the error.
const useAlertingEntitiesIssues = ({ data, skip, refreshKey = 0 }) => {
  const [issuesData, setIssuesData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const fetchIdRef = useRef(0);
  const startedSigRef = useRef(null);
  const hasIssuesRef = useRef(false);

  const entitiesByAccount = useMemo(() => {
    if (skip) return null;
    const map = alertingEntitiesByAccount(data);
    return map.size === 0 ? null : map;
  }, [data, skip]);

  const sig = useMemo(() => {
    if (!entitiesByAccount) return null;
    return [...entitiesByAccount.entries()]
      .map(([acct, guids]) => `${acct}:${[...guids].sort().join(',')}`)
      .sort()
      .join('|');
  }, [entitiesByAccount]);

  useEffect(() => {
    if (!entitiesByAccount || !sig) {
      setIssuesData(null);
      setLoading(false);
      setRefreshing(false);
      setError(null);
      startedSigRef.current = null;
      hasIssuesRef.current = false;
      return;
    }

    const startSig = `${sig}#${refreshKey}`;
    if (startedSigRef.current === startSig) return;
    startedSigRef.current = startSig;

    const fetchId = ++fetchIdRef.current;
    const background = hasIssuesRef.current;
    // A refresh must bypass the Apollo cache to pick up new issues.
    const fetchPolicy =
      refreshKey > 0
        ? { fetchPolicyType: NerdGraphQuery.FETCH_POLICY_TYPE?.NETWORK_ONLY }
        : {};
    if (background) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError(null);
    }

    const totalEntities = [...entitiesByAccount.values()].reduce(
      (sum, g) => sum + g.length,
      0
    );
    // eslint-disable-next-line no-console
    console.log(
      `${LOG_PREFIX} starting fetch: ${
        entitiesByAccount.size
      } account(s), ${totalEntities} alerting entit${
        totalEntities === 1 ? 'y' : 'ies'
      }`
    );

    (async () => {
      const allIssues = [];
      let droppedClosed = 0;
      let droppedNoMatch = 0;
      try {
        for (const [accountId, guids] of entitiesByAccount.entries()) {
          const guidSet = new Set(guids);
          const query = composeIssuesNrqlQuery(accountId);
          const { data: queryData, error: queryError } =
            await NerdGraphQuery.query({ query, ...fetchPolicy });
          if (fetchId !== fetchIdRef.current) return;
          if (queryError) throw queryError;

          const rows = queryData?.actor?.account?.nrql?.results || [];
          if (rows.length >= NRQL_LIMIT_MAX) {
            // eslint-disable-next-line no-console
            console.warn(
              `${LOG_PREFIX} account ${accountId} returned ${rows.length} rows; results may be truncated by NRQL LIMIT MAX`
            );
          }

          rows.forEach((row) => {
            const issue = mapNrqlRowToIssue(row, accountId);
            if (issue.state === 'CLOSED') {
              droppedClosed += 1;
              return;
            }
            const touches = issue.entityGuids.some((g) => guidSet.has(g));
            if (!touches) {
              droppedNoMatch += 1;
              return;
            }
            allIssues.push(issue);
          });
        }
        if (fetchId !== fetchIdRef.current) return;
        // eslint-disable-next-line no-console
        console.log(
          `${LOG_PREFIX} done: ${allIssues.length} active issue(s), ${droppedClosed} closed dropped, ${droppedNoMatch} non-matching dropped`
        );
        hasIssuesRef.current = true;
        setIssuesData(issuesByEntity(allIssues));
        setError(null);
        setLoading(false);
        setRefreshing(false);
      } catch (e) {
        if (fetchId !== fetchIdRef.current) return;
        // eslint-disable-next-line no-console
        console.error(`${LOG_PREFIX} query error`, e);
        setError(e);
        setLoading(false);
        setRefreshing(false);
      }
    })();
  }, [entitiesByAccount, sig, refreshKey]);

  const results = useMemo(() => {
    if (!data || data.length === 0) return data || [];
    if (!issuesData) return issuesTree(data, new Map());
    return issuesTree(data, issuesData);
  }, [data, issuesData]);

  return {
    data: results,
    loading,
    refreshing,
    error,
  };
};

export default useAlertingEntitiesIssues;
