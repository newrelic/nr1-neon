import React from 'react';
import { render } from '@testing-library/react';

import { useNrqlQuery } from 'nr1';

import HeroKpis from '../index';

// Answer each def's query with [value, compareValue?].
const mockValues = (values) =>
  useNrqlQuery.mockImplementation(({ query }) => {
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
  afterEach(() => useNrqlQuery.mockReset());

  it('renders nothing without defs', () => {
    const { container } = render(<HeroKpis defs={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows a check pill with the normal range when within thresholds', () => {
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
    const pill = container.querySelector('.hero-caption-pill');
    expect(pill).toHaveClass('ok');
    expect(pill).toHaveTextContent('< 0.5%');
    expect(pill.querySelector('.hero-ok-icon')).not.toBeNull();
    expect(container.querySelector('.hero-value')).toHaveTextContent('0.300%');
    expect(container.querySelector('.hero-value')).not.toHaveClass('critical');
  });

  it('falls back to the toned delta when there are no thresholds', () => {
    mockValues({ orders: [62, 100] });
    const { container } = render(<HeroKpis defs={[def('orders')]} />);
    expect(container.querySelector('.hero-caption-pill')).toBeNull();
    const delta = container.querySelector('.hero-delta');
    expect(delta).toHaveClass('bad');
    expect(delta).toHaveTextContent('38%');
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
