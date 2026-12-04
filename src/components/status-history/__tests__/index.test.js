import React from 'react';
import { fireEvent, render } from '@testing-library/react';

import useNrqlData from '../../../hooks/use-nrql-data';

jest.mock('../../../hooks/use-nrql-data');

import StatusHistory from '../index';

const MIN = 60 * 1000;
const NOW = Date.UTC(2026, 11, 4, 8, 15);

const mockCodes = (codes, { loading = false, bucket = 15 } = {}) =>
  useNrqlData.mockImplementation(() => ({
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
    useNrqlData.mockReset();
    jest.restoreAllMocks();
  });

  const segments = (container) =>
    [...container.querySelectorAll('.segment')].map((el) => ({
      cls: el.className,
      grow: Number(el.style.flexGrow),
    }));

  it('merges runs of the same status into proportional segments', () => {
    mockCodes([0, 0, 2, null, 3, 3]);
    const { container } = renderStrip();
    const min15 = 15 * MIN;
    expect(segments(container)).toEqual([
      { cls: 'segment success', grow: 2 * min15 },
      { cls: 'segment warning', grow: min15 },
      { cls: 'segment no-data', grow: min15 },
      { cls: 'segment critical', grow: 2 * min15 },
    ]);
  });

  it('has no caption, and summarizes the current status for screen readers', () => {
    mockCodes([0, 0, 3, 3]);
    const { container, getByRole } = renderStrip();
    expect(container.querySelector('.status-history-caption')).toBeNull();
    expect(getByRole('img')).toHaveAttribute(
      'aria-label',
      'Status, last 6 hours: Disrupted for 30m'
    );
  });

  it('says when the status held for the whole window', () => {
    mockCodes([0, 0, 0]);
    const { getByRole } = renderStrip();
    expect(getByRole('img')).toHaveAttribute(
      'aria-label',
      'Status, last 6 hours: Operational for the last 6h'
    );
  });

  it('shows the hovered segment with its time range and duration', () => {
    mockCodes([0, 2, 2]);
    const { container } = renderStrip();
    fireEvent.mouseEnter(container.querySelectorAll('.segment')[1]);
    const tooltip = container.querySelector('.status-history-tooltip');
    expect(tooltip).toHaveTextContent('DEGRADED');
    expect(tooltip).toHaveTextContent('30m');
  });

  it('shows a single placeholder segment while loading', () => {
    mockCodes([], { loading: true });
    const { container } = renderStrip();
    expect(container.querySelector('.status-history')).toHaveClass('loading');
    expect(container.querySelectorAll('.segment')).toHaveLength(1);
  });

  it('queries and labels the 24 hour period', () => {
    mockCodes([0, 0, 0], { bucket: 30 });
    const { container, getByRole } = renderStrip({ hours: 24 });
    expect(useNrqlData).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.stringContaining(
          'SINCE 24 hours ago TIMESERIES 30 minutes'
        ),
      })
    );
    expect(getByRole('img')).toHaveAttribute(
      'aria-label',
      'Status, last 24 hours: Operational for the last 24h'
    );
    expect(container.querySelector('.status-history-axis')).toHaveTextContent(
      '24h ago'
    );
  });

  it('renders nothing without samples or without a workload', () => {
    mockCodes([null, null]);
    expect(renderStrip().container).toBeEmptyDOMElement();
    expect(
      render(<StatusHistory accountId={1} />).container
    ).toBeEmptyDOMElement();
  });
});
