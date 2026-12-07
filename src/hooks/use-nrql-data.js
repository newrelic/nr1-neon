import { useContext, useEffect, useState } from 'react';

import { NrqlQuery } from 'nr1';

import { RefreshContext } from '../contexts';

const EMPTY = { sig: null, data: null, error: null };

// Runs one NRQL query (chart format, like useNrqlQuery) and re-runs it on
// every board refresh tick (RefreshContext), bypassing the cache after the
// first load. A refresh keeps showing the previous result until the new one
// lands, so a card never flashes back to its loading state, and a failed
// refresh keeps the last good result. Changing the query starts over.
const useNrqlData = ({ accountId, query, skip = false }) => {
  const refreshKey = useContext(RefreshContext);
  const sig = skip || !accountId || !query ? null : `${accountId}|${query}`;
  const [result, setResult] = useState(EMPTY);

  useEffect(() => {
    if (!sig) return undefined;
    let cancelled = false;
    const fetchPolicy =
      refreshKey > 0
        ? { fetchPolicyType: NrqlQuery.FETCH_POLICY_TYPE?.NETWORK_ONLY }
        : {};
    const settle = (data, error) => {
      if (cancelled) return;
      setResult((prev) =>
        error && prev.sig === sig && prev.data
          ? prev
          : { sig, data: data ?? null, error: error ?? null }
      );
    };
    NrqlQuery.query({ accountIds: [accountId], query, ...fetchPolicy })
      .then(({ data, error } = {}) => settle(data, error))
      .catch((error) => settle(null, error));
    return () => {
      cancelled = true;
    };
  }, [sig, refreshKey]);

  const current = sig !== null && result.sig === sig;
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    loading: sig !== null && !current,
  };
};

export default useNrqlData;
