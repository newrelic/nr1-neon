import { useEffect, useRef, useState } from 'react';
import { NerdGraphQuery } from 'nr1';

import { loadWorkloadTree } from '../utils/workload-tree';

const EMPTY_RESULT = {
  data: [],
  loading: false,
  refreshing: false,
  error: null,
};

// Loads the workload tree for `topLevelGuids` (see loadWorkloadTree). `data`
// is only published once the whole tree is in, and `loading` stays true until
// then — partial NerdGraph errors along the way don't end the load early.
//
// Bumping `refreshKey` re-fetches (bypassing the Apollo cache) in the
// background: the current tree stays published with `refreshing` true until
// the new one lands, and if the refresh loads nothing the current tree is kept
// alongside the error. Changing `topLevelGuids` is a fresh load instead.
const useDataManager = (topLevelGuids, refreshKey = 0) => {
  const [result, setResult] = useState(EMPTY_RESULT);
  const startedSigRef = useRef(null);
  // The guids whose load has started, and those whose tree is published.
  const startedGuidsRef = useRef(null);
  const loadedGuidsRef = useRef(null);
  // Bumped per fetch (and on unmount) so a superseded load can't land.
  const fetchIdRef = useRef(0);

  useEffect(
    () => () => {
      fetchIdRef.current += 1;
    },
    []
  );

  const guidsSig = (topLevelGuids || []).join('|');

  useEffect(() => {
    if (!topLevelGuids?.length) {
      // All workloads removed from the board: drop the previous tree rather
      // than keep showing it.
      if (startedSigRef.current !== null) {
        startedSigRef.current = null;
        startedGuidsRef.current = null;
        loadedGuidsRef.current = null;
        fetchIdRef.current += 1;
        setResult(EMPTY_RESULT);
      }
      return;
    }

    // refreshKey is part of the sig so a refresh forces a fresh fetch even
    // when the topLevelGuids array contents are unchanged.
    const sig = `${guidsSig}#${refreshKey}`;
    if (startedSigRef.current === sig) return;
    startedSigRef.current = sig;
    startedGuidsRef.current = guidsSig;

    const fetchId = ++fetchIdRef.current;
    const background = loadedGuidsRef.current === guidsSig;
    // A refresh must bypass the Apollo cache to pick up new statuses.
    const fetchPolicy =
      refreshKey > 0
        ? { fetchPolicyType: NerdGraphQuery.FETCH_POLICY_TYPE?.NETWORK_ONLY }
        : {};
    const runQuery = (query) => NerdGraphQuery.query({ query, ...fetchPolicy });

    if (background) {
      setResult((prev) => ({ ...prev, refreshing: true }));
    } else {
      loadedGuidsRef.current = null;
      setResult({ ...EMPTY_RESULT, loading: true });
    }
    (async () => {
      let next;
      try {
        next = await loadWorkloadTree(topLevelGuids, runQuery);
      } catch (error) {
        next = { data: [], error };
      }
      if (fetchId !== fetchIdRef.current) return;
      if (next.error) {
        // eslint-disable-next-line no-console
        console.error('[useDataManager] load failed', next.error);
      }
      loadedGuidsRef.current = guidsSig;
      setResult((prev) =>
        background && next.error && !next.data?.length
          ? { ...prev, refreshing: false, error: next.error }
          : { ...EMPTY_RESULT, data: next.data, error: next.error }
      );
    })();
  }, [guidsSig, refreshKey]);

  // Bridge the gap between "we know there are guids to fetch" and "the start
  // effect above has actually flipped result.loading to true". Without this,
  // there's a render right after topLevelGuids becomes non-empty (or changes)
  // where result.loading is still false, which lets consumers briefly render an
  // empty/"no data" state before the fetch even kicks off. Once the fetch has
  // been started for the current guids (startedGuidsRef matches), loading
  // follows result.loading, so a genuinely-empty result still settles to
  // loading:false. A refresh of the same guids bridges to `refreshing`.
  const wantsData = guidsSig.length > 0;
  const loading =
    result.loading || (wantsData && startedGuidsRef.current !== guidsSig);
  const refreshing =
    !loading &&
    (result.refreshing ||
      (wantsData && startedSigRef.current !== `${guidsSig}#${refreshKey}`));

  return { ...result, loading, refreshing };
};

export default useDataManager;
