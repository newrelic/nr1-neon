import React from 'react';
import { fireEvent, render } from '@testing-library/react';

import { useNrqlQuery } from 'nr1';

import StatusHistory from '../index';

const MIN = 60 * 1000;
const NOW = Date.UTC(2026, 11, 4, 8, 15);

const mockCodes = (codes, { loading = false, bucket = 15 } = {}) =>
  useNrqlQuery.mockImplementation(() => ({
    data: loading
      ? undefined
      : [
          {
            metadata: {},
            data: codes.map((y, i) => ({
              x: NOW - (codes.length - i) * bucket * MIN,
              y,
            })),
          },
        ],
    loading,
    error: null,
  }));

const renderStrip = (props) =>
  render(<StatusHistory accountId={1} guid="wl-1" {...props} />);

describe('StatusHistory', () => {
  beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue(NOW));
  afterEach(() => {
    useNrqlQuery.mockReset();
    jest.restoreAllMocks();
  });

  it('draws a bar per bucket in its worst status', () => {
    mockCodes([0, 2, null, 3]);
    const { container } = renderStrip();
    const bars = [...container.querySelectorAll('.bar')].map(
      (b) => b.className
    );
    expect(bars).toEqual([
      'bar success',
      'bar warning',
      'bar no-data',
      'bar critical',
    ]);
  });

  it('captions how long the current status has held', () => {
    mockCodes([0, 0, 3, 3]);
    const { container } = renderStrip();
    expect(container.querySelector('.summary')).toHaveTextContent(
      'Disrupted for 30m'
    );
  });

  it('says when the status held for the whole window', () => {
    mockCodes([0, 0, 0]);
    const { container } = renderStrip();
    expect(container.querySelector('.summary')).toHaveTextContent(
      'Operational for the last 6h'
    );
  });

  it('shows the hovered bucket in a tooltip', () => {
    mockCodes([0, 2]);
    const { container } = renderStrip();
    fireEvent.mouseEnter(container.querySelectorAll('.bar')[1]);
    expect(
      container.querySelector('.status-history-tooltip')
    ).toHaveTextContent('DEGRADED');
  });

  it('shows placeholder bars while loading', () => {
    mockCodes([], { loading: true });
    const { container } = renderStrip();
    expect(container.querySelector('.status-history')).toHaveClass('loading');
    expect(container.querySelectorAll('.bar')).toHaveLength(24);
  });

  it('queries and labels the 24 hour period', () => {
    mockCodes([0, 0, 0], { bucket: 30 });
    const { container } = renderStrip({ hours: 24 });
    expect(useNrqlQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.stringContaining(
          'SINCE 24 hours ago TIMESERIES 30 minutes'
        ),
      })
    );
    expect(container.querySelector('.summary')).toHaveTextContent(
      'Operational for the last 24h'
    );
    expect(container.querySelector('.status-history-axis')).toHaveTextContent(
      '24h ago'
    );
  });

  it('shows a placeholder bar per 30 minutes while loading 24 hours', () => {
    mockCodes([], { loading: true });
    const { container } = renderStrip({ hours: 24 });
    expect(container.querySelectorAll('.bar')).toHaveLength(48);
  });

  it('renders nothing without samples or without a workload', () => {
    mockCodes([null, null]);
    expect(renderStrip().container).toBeEmptyDOMElement();
    expect(
      render(<StatusHistory accountId={1} />).container
    ).toBeEmptyDOMElement();
  });
});
