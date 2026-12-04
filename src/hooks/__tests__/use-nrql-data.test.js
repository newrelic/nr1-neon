import React from 'react';
import { render, waitFor } from '@testing-library/react';

import * as nr1 from 'nr1';
import useNrqlData from '../use-nrql-data';
import { RefreshContext } from '../../contexts';

const series = (y) => [{ metadata: {}, data: [{ y }] }];

const captured = {};
const Probe = (hookProps) => {
  captured.current = useNrqlData(hookProps);
  return null;
};
// eslint-disable-next-line react/prop-types
const Harness = ({ refreshKey, ...hookProps }) => (
  <RefreshContext.Provider value={refreshKey}>
    <Probe {...hookProps} />
  </RefreshContext.Provider>
);

const renderNrql = (props) => {
  const { rerender } = render(<Harness refreshKey={0} {...props} />);
  captured.rerender = (next) => rerender(<Harness refreshKey={0} {...next} />);
  return captured;
};

describe('useNrqlData', () => {
  beforeEach(() => jest.clearAllMocks());

  it('runs the query, then re-runs it on each refresh tick without going back to loading', async () => {
    nr1.NrqlQuery.query.mockResolvedValueOnce({ data: series(1) });
    const props = { accountId: 1, query: 'SELECT 1' };
    const captured = renderNrql(props);
    expect(captured.current.loading).toBe(true);
    await waitFor(() => expect(captured.current.data).toEqual(series(1)));
    expect(nr1.NrqlQuery.query).toHaveBeenCalledWith({
      accountIds: [1],
      query: 'SELECT 1',
    });

    nr1.NrqlQuery.query.mockResolvedValueOnce({ data: series(2) });
    captured.rerender({ ...props, refreshKey: 1 });
    expect(captured.current.loading).toBe(false);
    expect(captured.current.data).toEqual(series(1));
    await waitFor(() => expect(captured.current.data).toEqual(series(2)));
    expect(nr1.NrqlQuery.query).toHaveBeenLastCalledWith(
      expect.objectContaining({ fetchPolicyType: 'network-only' })
    );
  });

  it('keeps the last good result when a refresh fails', async () => {
    nr1.NrqlQuery.query.mockResolvedValueOnce({ data: series(1) });
    const props = { accountId: 1, query: 'SELECT 1' };
    const captured = renderNrql(props);
    await waitFor(() => expect(captured.current.data).toEqual(series(1)));

    nr1.NrqlQuery.query.mockResolvedValueOnce({ error: new Error('boom') });
    captured.rerender({ ...props, refreshKey: 1 });
    await waitFor(() => expect(nr1.NrqlQuery.query).toHaveBeenCalledTimes(2));
    expect(captured.current.data).toEqual(series(1));
    expect(captured.current.error).toBeNull();
  });

  it('starts over, without the old result, when the query changes', async () => {
    nr1.NrqlQuery.query.mockResolvedValueOnce({ data: series(1) });
    const captured = renderNrql({ accountId: 1, query: 'SELECT 1' });
    await waitFor(() => expect(captured.current.data).toEqual(series(1)));

    nr1.NrqlQuery.query.mockResolvedValueOnce({ data: series(9) });
    captured.rerender({ accountId: 1, query: 'SELECT 9' });
    expect(captured.current).toEqual(
      expect.objectContaining({ data: null, loading: true })
    );
    await waitFor(() => expect(captured.current.data).toEqual(series(9)));
  });

  it('does nothing when skipped or missing an account or query', () => {
    const captured = renderNrql({
      accountId: 1,
      query: 'SELECT 1',
      skip: true,
    });
    expect(captured.current).toEqual({
      data: null,
      error: null,
      loading: false,
    });
    captured.rerender({ query: 'SELECT 1' });
    expect(nr1.NrqlQuery.query).not.toHaveBeenCalled();
  });
});
