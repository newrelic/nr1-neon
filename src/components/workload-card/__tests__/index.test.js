import React from 'react';
import { render, fireEvent } from '@testing-library/react';

import useNrqlData from '../../../hooks/use-nrql-data';

jest.mock('../../../hooks/use-nrql-data');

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
  useNrqlData.mockImplementation(({ query }) => ({
    data: [{ data: [{ y: values[query.slice(2)] }], metadata: {} }],
    loading: false,
    error: null,
  }));

const renderCard = (props) =>
  render(<WorkloadCard name="API" kpis={KPIS} {...props} />);

describe('WorkloadCard KPI thresholds', () => {
  afterEach(() => useNrqlData.mockReset());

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

  it('features hero KPIs as big numbers, in KPI-list order, not as rows', () => {
    mockValues({ throughput: 1200, errors: 9, apdex: 0.95 });
    const { container } = renderCard({
      // Saved order differs from list order; the list order wins.
      heroKpiIds: ['apdex', 'errors'],
      pinnedKpiIds: ['errors', 'apdex'],
    });
    const labels = [...container.querySelectorAll('.hero-label-text')].map(
      (el) => el.textContent
    );
    expect(labels).toEqual(['errors', 'apdex']);
    expect(container.querySelector('.hero-kpis')).toHaveClass('count-2');
    // Heroes aren't repeated as rows.
    const rowLabels = [...container.querySelectorAll('.kpi-row .label')].map(
      (el) => el.textContent
    );
    expect(rowLabels).not.toContain('errors');
    expect(rowLabels).not.toContain('apdex');
  });

  it('highlights a breaching hero with its value color and a threshold badge', () => {
    mockValues({ throughput: 1200, errors: 9, apdex: 0.95 });
    const { container } = renderCard({
      heroKpiIds: ['errors'],
      pinnedKpiIds: ['errors'],
    });
    expect(container.querySelector('.hero-value')).toHaveClass('critical');
    const badge = container.querySelector('.hero-threshold');
    expect(badge).toHaveClass('critical');
    expect(badge).toHaveAccessibleName('Critical: ≥ 5');
  });

  it("doesn't drill into the card when its threshold badge is tapped", () => {
    mockValues({ throughput: 1200, errors: 9, apdex: 0.95 });
    const onClick = jest.fn();
    const { container } = renderCard({
      heroKpiIds: ['errors'],
      pinnedKpiIds: ['errors'],
      onClick,
    });
    fireEvent.click(container.querySelector('.hero-threshold'));
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('.hero-value'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('shows at most three heroes', () => {
    mockValues({ throughput: 1, errors: 1, apdex: 1, extra: 1 });
    const kpis = [...KPIS, kpi('extra')];
    const ids = kpis.map((k) => k.id);
    const { container } = render(
      <WorkloadCard
        name="API"
        kpis={kpis}
        heroKpiIds={ids}
        pinnedKpiIds={ids}
      />
    );
    expect(container.querySelectorAll('.hero-kpi')).toHaveLength(3);
    // The fourth falls back to a regular row.
    expect(container.querySelector('.kpi-row .label')).toHaveTextContent(
      'extra'
    );
  });
});

describe('WorkloadCard description', () => {
  it('renders the description between the name and the meta row', () => {
    const { container } = render(
      <WorkloadCard name="API" description="Checkout and payments" />
    );
    const description = container.querySelector('.header + .description');
    expect(description).toHaveTextContent('Checkout and payments');
    expect(description.nextElementSibling).toHaveClass('meta');
  });

  it('renders nothing when there is no description', () => {
    const { container } = render(<WorkloadCard name="API" />);
    expect(container.querySelector('.description')).toBeNull();
  });
});

describe('WorkloadCard status history', () => {
  beforeEach(() =>
    useNrqlData.mockImplementation(() => ({
      data: [{ metadata: {}, data: [{ x: Date.now() - 60000, y: 0 }] }],
      loading: false,
      error: null,
    }))
  );
  afterEach(() => useNrqlData.mockReset());

  it('shows the strip when the board turns status history on', () => {
    const { container } = render(
      <WorkloadCard name="API" guid="wl-1" accountId={1} showStatusHistory />
    );
    expect(container.querySelector('.status-history')).not.toBeNull();
  });

  it('omits the strip by default', () => {
    const { container } = render(
      <WorkloadCard name="API" guid="wl-1" accountId={1} />
    );
    expect(container.querySelector('.status-history')).toBeNull();
  });
});
