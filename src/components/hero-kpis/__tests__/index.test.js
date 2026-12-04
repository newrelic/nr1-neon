import React from 'react';
import { render, fireEvent } from '@testing-library/react';

import useNrqlData from '../../../hooks/use-nrql-data';

jest.mock('../../../hooks/use-nrql-data');

import HeroKpis from '../index';

// Answer each def's query with [value, compareValue?].
const mockValues = (values) =>
  useNrqlData.mockImplementation(({ query }) => {
    const [value, compareValue] = values[query];
    const data = [{ data: [{ y: value }], metadata: {} }];
    if (compareValue !== undefined) {
      data.push({
        data: [{ y: compareValue }],
        metadata: { comparison: true },
      });
    }
    return { data, loading: false, error: null };
  });

const def = (id, extra = {}) => ({
  id,
  label: id,
  accountId: 1,
  query: id,
  ...extra,
});

describe('HeroKpis', () => {
  afterEach(() => useNrqlData.mockReset());

  it('renders nothing without defs', () => {
    const { container } = render(<HeroKpis defs={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows a check badge with the normal range when within thresholds', () => {
    mockValues({ errors: [0.3] });
    const { container } = render(
      <HeroKpis
        defs={[
          def('errors', {
            unit: '%',
            thresholds: { direction: 'above', warning: 0.5, critical: 2 },
          }),
        ]}
      />
    );
    const badge = container.querySelector('.hero-label .hero-threshold');
    expect(badge).toHaveClass('ok');
    expect(badge).toHaveAccessibleName('Within thresholds: < 0.5%');
    expect(badge.querySelector('.hero-threshold-limit')).toHaveTextContent(
      '< 0.5%'
    );
    expect(badge.querySelector('[data-testid="nr1-Icon"]')).toHaveAttribute(
      'data-icon-type',
      'Icon.TYPE.INTERFACE__SIGN__CHECKMARK__V_ALTERNATE__WEIGHT_BOLD'
    );
    // The label reserves room for the collapsed badge.
    expect(container.querySelector('.hero-label')).toHaveClass('has-threshold');
    expect(container.querySelector('.hero-value')).toHaveTextContent('0.300%');
    expect(container.querySelector('.hero-value')).not.toHaveClass('critical');
  });

  it('falls back to the toned delta when there are no thresholds', () => {
    mockValues({ orders: [62, 100] });
    const { container } = render(<HeroKpis defs={[def('orders')]} />);
    expect(container.querySelector('.hero-threshold')).toBeNull();
    expect(container.querySelector('.hero-label')).not.toHaveClass(
      'has-threshold'
    );
    const delta = container.querySelector('.hero-delta');
    expect(delta).toHaveClass('bad');
    expect(delta).toHaveTextContent('38%');
  });

  it('shows the threshold badge and the delta when both apply', () => {
    mockValues({ errors: [6, 4] });
    const { container } = render(
      <HeroKpis
        defs={[
          def('errors', {
            unit: '%',
            thresholds: { direction: 'above', warning: 1, critical: 5 },
          }),
        ]}
      />
    );
    const badge = container.querySelector('.hero-threshold');
    expect(badge).toHaveClass('critical');
    expect(badge).toHaveAccessibleName('Critical: ≥ 5%');
    // The caption row holds only the delta.
    const caption = container.querySelector('.hero-caption');
    expect(caption.children).toHaveLength(1);
    const delta = caption.querySelector('.hero-delta');
    expect(delta).toHaveTextContent('50%');
    // Higher is worse, so a rise is bad news.
    expect(delta).toHaveClass('bad');
  });

  it('opens the badge on tap and closes it on blur', () => {
    mockValues({ errors: [6] });
    const { container } = render(
      <HeroKpis
        defs={[
          def('errors', {
            thresholds: { direction: 'above', warning: 1, critical: 5 },
          }),
        ]}
      />
    );
    const badge = container.querySelector('.hero-threshold');
    expect(badge).not.toHaveClass('is-open');
    fireEvent.click(badge);
    expect(badge).toHaveClass('is-open');
    fireEvent.blur(badge);
    expect(badge).not.toHaveClass('is-open');
  });

  it('leaves the caption empty with neither thresholds nor a comparison', () => {
    mockValues({ orders: [62] });
    const { container } = render(<HeroKpis defs={[def('orders')]} />);
    expect(container.querySelector('.hero-caption')).toBeEmptyDOMElement();
  });

  it('sizes the strip by hero count, capped at three', () => {
    mockValues({ a: [1], b: [1], c: [1], d: [1] });
    const { container } = render(
      <HeroKpis defs={['a', 'b', 'c', 'd'].map((id) => def(id))} />
    );
    expect(container.querySelector('.hero-kpis')).toHaveClass('count-3');
    expect(container.querySelectorAll('.hero-kpi')).toHaveLength(3);
  });
});
