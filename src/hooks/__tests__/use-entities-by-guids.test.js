import React from 'react';
import { render, waitFor } from '@testing-library/react';

import * as nr1 from 'nr1';
import useEntitiesByGuids from '../use-entities-by-guids';

const renderHookResult = (props) => {
  const captured = {};
  const Harness = () => {
    captured.current = useEntitiesByGuids(props);
    return null;
  };
  render(<Harness />);
  return captured;
};

const guids = (n) => Array.from({ length: n }, (_, i) => `g-${i}`);

beforeEach(() => {
  jest.clearAllMocks();
  nr1.useEntitiesByGuidsQuery.mockReturnValue({
    data: { entities: [{ guid: 'from-hook' }] },
    loading: false,
  });
  nr1.EntitiesByGuidsQuery.query.mockImplementation(
    async ({ entityGuids }) => ({
      data: { entities: entityGuids.map((guid) => ({ guid })) },
    })
  );
});

describe('useEntitiesByGuids', () => {
  it('uses useEntitiesByGuidsQuery directly for up to 25 guids', () => {
    const captured = renderHookResult({ entityGuids: guids(25) });
    expect(nr1.useEntitiesByGuidsQuery).toHaveBeenCalledWith(
      expect.objectContaining({ entityGuids: guids(25), skip: false })
    );
    expect(nr1.EntitiesByGuidsQuery.query).not.toHaveBeenCalled();
    expect(captured.current.data.entities).toEqual([{ guid: 'from-hook' }]);
  });

  it('fetches more than 25 guids in 25-guid batches and merges them', async () => {
    const captured = renderHookResult({ entityGuids: guids(60) });
    expect(captured.current.loading).toBe(true);
    expect(captured.current.data.entities).toEqual([]);

    await waitFor(() => expect(captured.current.loading).toBe(false));

    const batches = nr1.EntitiesByGuidsQuery.query.mock.calls.map(
      ([{ entityGuids }]) => entityGuids.length
    );
    expect(batches).toEqual([25, 25, 10]);
    expect(captured.current.data.entities.map((e) => e.guid)).toEqual(
      guids(60)
    );
    // The single-shot hook is skipped above the cap.
    expect(nr1.useEntitiesByGuidsQuery).toHaveBeenCalledWith(
      expect.objectContaining({ entityGuids: [], skip: true })
    );
  });
});

describe('useEntitiesByGuids refresh', () => {
  beforeEach(() => jest.clearAllMocks());

  it('re-fetches the current guids on a refresh tick, bypassing the cache', async () => {
    const captured = {};
    // eslint-disable-next-line react/prop-types
    const Harness = ({ refreshKey }) => {
      captured.current = useEntitiesByGuids({
        entityGuids: guids(3),
        refreshKey,
      });
      return null;
    };
    const { rerender } = render(<Harness refreshKey={0} />);
    expect(captured.current.data.entities).toEqual([{ guid: 'from-hook' }]);
    expect(nr1.EntitiesByGuidsQuery.query).not.toHaveBeenCalled();

    rerender(<Harness refreshKey={1} />);
    // The regular result stays up until the refreshed one lands.
    expect(captured.current.data.entities).toEqual([{ guid: 'from-hook' }]);
    await waitFor(() =>
      expect(captured.current.data.entities.map((e) => e.guid)).toEqual(
        guids(3)
      )
    );
    expect(captured.current.loading).toBe(false);
    expect(nr1.EntitiesByGuidsQuery.query).toHaveBeenCalledWith(
      expect.objectContaining({ entityGuids: guids(3) })
    );
  });
});
