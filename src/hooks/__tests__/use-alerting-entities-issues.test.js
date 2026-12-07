import React from 'react';
import { render, waitFor } from '@testing-library/react';

import * as nr1 from 'nr1';
import useAlertingEntitiesIssues from '../use-alerting-entities-issues';

const tree = [
  {
    guid: 'wl-1',
    type: 'WORKLOAD',
    children: [
      {
        guid: 'app-1',
        accountId: 7,
        alertSeverity: 'CRITICAL',
        type: 'APPLICATION',
      },
    ],
  },
];

const nrqlRows = (...titles) => ({
  data: {
    actor: {
      account: {
        nrql: {
          results: titles.map((title, i) => ({
            facet: `issue-${i}`,
            title,
            event: 'activate',
            entityGuids: ['app-1'],
          })),
        },
      },
    },
  },
});

const renderIssues = () => {
  const captured = {};
  // eslint-disable-next-line react/prop-types
  const Harness = ({ refreshKey }) => {
    captured.current = useAlertingEntitiesIssues({
      data: tree,
      skip: false,
      refreshKey,
    });
    return null;
  };
  const { rerender } = render(<Harness refreshKey={0} />);
  captured.refresh = (refreshKey) =>
    rerender(<Harness refreshKey={refreshKey} />);
  return captured;
};

const issueTitles = (captured) =>
  captured.current.data[0].children[0].issues.map((i) => i.title);

describe('useAlertingEntitiesIssues refresh', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('re-fetches issues for the same entities on a refresh, keeping the current ones up meanwhile', async () => {
    nr1.NerdGraphQuery.query.mockResolvedValueOnce(nrqlRows('CPU high'));
    const captured = renderIssues();
    await waitFor(() => expect(captured.current.loading).toBe(false));
    expect(issueTitles(captured)).toEqual(['CPU high']);

    nr1.NerdGraphQuery.query.mockResolvedValueOnce(
      nrqlRows('CPU high', 'Errors spiking')
    );
    captured.refresh(1);
    expect(captured.current.loading).toBe(false);
    expect(captured.current.refreshing).toBe(true);
    expect(issueTitles(captured)).toEqual(['CPU high']);

    await waitFor(() => expect(captured.current.refreshing).toBe(false));
    expect(issueTitles(captured)).toEqual(['CPU high', 'Errors spiking']);
    expect(nr1.NerdGraphQuery.query).toHaveBeenCalledTimes(2);
    expect(nr1.NerdGraphQuery.query).toHaveBeenLastCalledWith(
      expect.objectContaining({ fetchPolicyType: 'network-only' })
    );
  });

  it('keeps the current issues when a refresh fails', async () => {
    nr1.NerdGraphQuery.query.mockResolvedValueOnce(nrqlRows('CPU high'));
    const captured = renderIssues();
    await waitFor(() => expect(captured.current.loading).toBe(false));

    nr1.NerdGraphQuery.query.mockRejectedValueOnce(new Error('boom'));
    captured.refresh(1);
    await waitFor(() => expect(captured.current.refreshing).toBe(false));
    expect(captured.current.error).toBeTruthy();
    expect(issueTitles(captured)).toEqual(['CPU high']);
  });
});
