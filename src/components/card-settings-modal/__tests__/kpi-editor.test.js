import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';

import KpiEditor from '../kpi-editor';

// KPI previews run live NRQL; keep them idle so no result lands after a test.
jest.mock('../../../hooks/use-nrql-data', () => () => ({
  data: null,
  loading: false,
  error: null,
}));

const initialKpi = {
  id: 'k1',
  label: 'Error rate',
  accountId: 1,
  query: 'SELECT 1',
};

const setField = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('KpiEditor thresholds', () => {
  it('saves thresholds with the selected direction', () => {
    const onDone = jest.fn();
    render(<KpiEditor initialKpi={initialKpi} onDone={onDone} />);
    fireEvent.click(screen.getByRole('radio', { name: /lower is worse/i }));
    setField('Warning threshold', '0.85');
    setField('Critical threshold', '0.7');
    fireEvent.click(screen.getByText('Update KPI'));
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        thresholds: { direction: 'below', warning: 0.85, critical: 0.7 },
      })
    );
  });

  it('blocks saving when thresholds are ordered against the direction', () => {
    const onDone = jest.fn();
    render(<KpiEditor initialKpi={initialKpi} onDone={onDone} />);
    setField('Warning threshold', '5');
    setField('Critical threshold', '1');
    expect(screen.getByRole('alert')).toHaveTextContent(/higher/);
    fireEvent.click(screen.getByText('Update KPI'));
    expect(onDone).not.toHaveBeenCalled();
  });

  it('rejects non-numeric thresholds', () => {
    render(<KpiEditor initialKpi={initialKpi} onDone={jest.fn()} />);
    setField('Warning threshold', 'abc');
    expect(screen.getByRole('alert')).toHaveTextContent(/numbers/);
  });

  it('removes saved thresholds when both inputs are cleared', () => {
    const onDone = jest.fn();
    render(
      <KpiEditor
        initialKpi={{
          ...initialKpi,
          thresholds: { direction: 'above', warning: 1, critical: 5 },
        }}
        onDone={onDone}
      />
    );
    setField('Warning threshold', '');
    setField('Critical threshold', '');
    fireEvent.click(screen.getByText('Update KPI'));
    expect(onDone.mock.calls[0][0]).not.toHaveProperty('thresholds');
  });
});
