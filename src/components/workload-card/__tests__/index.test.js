import React from 'react';
import { render } from '@testing-library/react';

import { useNrqlQuery } from 'nr1';

import WorkloadCard from '../index';

const kpi = (id, thresholds) => ({
  id,
  label: id,
  accountId: 1,
  query: `q_${id}`,
  thresholds,
});

const KPIS = [
  kpi('throughput'),
  kpi('errors', { direction: 'above', warning: 1, critical: 5 }),
  kpi('apdex', { direction: 'below', warning: 0.85, critical: 0.7 }),
];

// Answer each KPI's query (keyed by `q_<id>`) with the given value.
const mockValues = (values) =>
  useNrqlQuery.mockImplementation(({ query }) => ({
    data: [{ data: [{ y: values[query.slice(2)] }], metadata: {} }],
    loading: false,
    error: null,
  }));

const renderCard = (props) =>
  render(<WorkloadCard name="API" kpis={KPIS} {...props} />);

describe('WorkloadCard KPI thresholds', () => {
  afterEach(() => useNrqlQuery.mockReset());

  it('badges the Expand pill with the count of hidden breaching KPIs', () => {
    mockValues({ throughput: 1200, errors: 2, apdex: 0.8 });
    const { container } = renderCard({ pinnedKpiIds: ['throughput'] });
    const badge = container.querySelector('.kpi-bar .breach-count');
    expect(badge).toHaveTextContent('2');
    expect(badge).toHaveClass('warning');
    // Hidden KPIs run their queries but don't render rows.
    expect(container.querySelectorAll('.kpi-row')).toHaveLength(1);
  });

  it('uses the worst hidden severity', () => {
    mockValues({ throughput: 1200, errors: 9, apdex: 0.8 });
    const { container } = renderCard({ pinnedKpiIds: ['throughput'] });
    const badge = container.querySelector('.breach-count');
    expect(badge).toHaveTextContent('2');
    expect(badge).toHaveClass('critical');
  });

  it('shows no badge when hidden KPIs are within thresholds', () => {
    mockValues({ throughput: 1200, errors: 0.2, apdex: 0.95 });
    const { container } = renderCard({ pinnedKpiIds: ['throughput'] });
    expect(container.querySelector('.breach-count')).toBeNull();
  });

  it('does not count breaches on visible KPIs', () => {
    mockValues({ throughput: 1200, errors: 9, apdex: 0.95 });
    const { container } = renderCard({ pinnedKpiIds: ['errors'] });
    expect(container.querySelector('.kpi-row .value.critical')).not.toBeNull();
    expect(container.querySelector('.breach-count')).toBeNull();
  });

  it('highlights a breaching hero KPI with a severity chip', () => {
    mockValues({ throughput: 1200, errors: 9, apdex: 0.95 });
    const { container } = renderCard({
      heroKpiId: 'errors',
      pinnedKpiIds: ['errors'],
    });
    expect(container.querySelector('.kpi-chart')).toHaveClass('critical');
    expect(container.querySelector('.severity-chip')).toHaveTextContent(
      'CRITICAL ≥ 5'
    );
  });
});
