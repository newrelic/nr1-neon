import {
  deltaTone,
  describeThreshold,
  evaluateThreshold,
  thresholdCaption,
  validateThresholds,
} from '../kpi';

describe('evaluateThreshold', () => {
  const above = { direction: 'above', warning: 1, critical: 5 };
  const below = { direction: 'below', warning: 0.85, critical: 0.7 };

  it('returns null without thresholds or a numeric value', () => {
    expect(evaluateThreshold(10, undefined)).toBeNull();
    expect(evaluateThreshold(null, above)).toBeNull();
    expect(evaluateThreshold(NaN, above)).toBeNull();
  });

  it('flags values that meet or cross an "above" threshold', () => {
    expect(evaluateThreshold(0.5, above)).toBeNull();
    expect(evaluateThreshold(1, above)).toBe('warning');
    expect(evaluateThreshold(4.99, above)).toBe('warning');
    expect(evaluateThreshold(5, above)).toBe('critical');
    expect(evaluateThreshold(50, above)).toBe('critical');
  });

  it('flags values that meet or cross a "below" threshold', () => {
    expect(evaluateThreshold(0.9, below)).toBeNull();
    expect(evaluateThreshold(0.85, below)).toBe('warning');
    expect(evaluateThreshold(0.7, below)).toBe('critical');
    expect(evaluateThreshold(0.1, below)).toBe('critical');
  });

  it('works with only one limit set', () => {
    expect(evaluateThreshold(3, { direction: 'above', critical: 2 })).toBe(
      'critical'
    );
    expect(evaluateThreshold(3, { direction: 'above', warning: 2 })).toBe(
      'warning'
    );
    expect(evaluateThreshold(1, { direction: 'above', warning: 2 })).toBeNull();
  });

  it('defaults to "above" when direction is missing', () => {
    expect(evaluateThreshold(6, { warning: 1, critical: 5 })).toBe('critical');
  });
});

describe('validateThresholds', () => {
  it('accepts correctly ordered or partial thresholds', () => {
    expect(
      validateThresholds({ direction: 'above', warning: 1, critical: 5 })
    ).toBeNull();
    expect(
      validateThresholds({ direction: 'below', warning: 5, critical: 1 })
    ).toBeNull();
    expect(validateThresholds({ direction: 'above', warning: 5 })).toBeNull();
    expect(
      validateThresholds({ direction: 'above', warning: 3, critical: 3 })
    ).toBeNull();
  });

  it('rejects thresholds ordered against the direction', () => {
    expect(
      validateThresholds({ direction: 'above', warning: 5, critical: 1 })
    ).toMatch(/higher/);
    expect(
      validateThresholds({ direction: 'below', warning: 1, critical: 5 })
    ).toMatch(/lower/);
  });
});

describe('describeThreshold', () => {
  it('renders the comparator and limit for the severity', () => {
    const t = { direction: 'above', warning: 1, critical: 5 };
    expect(describeThreshold('critical', t)).toBe('≥ 5');
    expect(describeThreshold('warning', { ...t, direction: 'below' })).toBe(
      '≤ 1'
    );
    expect(describeThreshold('critical', { direction: 'above' })).toBe('');
  });
});

describe('deltaTone', () => {
  it('treats up as good by default', () => {
    expect(deltaTone('up')).toBe('good');
    expect(deltaTone('down')).toBe('bad');
    expect(deltaTone('up', { direction: 'below' })).toBe('good');
  });

  it('inverts when higher is worse', () => {
    expect(deltaTone('up', { direction: 'above' })).toBe('bad');
    expect(deltaTone('down', { direction: 'above' })).toBe('good');
  });
});

describe('thresholdCaption', () => {
  const above = { direction: 'above', warning: 1, critical: 5 };
  const below = { direction: 'below', warning: 0.85, critical: 0.7 };

  it('returns null without a value or thresholds', () => {
    expect(thresholdCaption(null, above)).toBeNull();
    expect(thresholdCaption(3, undefined)).toBeNull();
    expect(thresholdCaption(3, { direction: 'above' })).toBeNull();
  });

  it('shows the crossed limit when breached, with the unit', () => {
    expect(thresholdCaption(6, above, '%')).toEqual({
      state: 'critical',
      text: '≥ 5%',
      title: 'Critical: ≥ 5%',
    });
    expect(thresholdCaption(0.8, below)).toEqual({
      state: 'warning',
      text: '≤ 0.85',
      title: 'Warning: ≤ 0.85',
    });
  });

  it('shows the normal range up to the first limit when within thresholds', () => {
    expect(thresholdCaption(0.5, above, '%').text).toBe('< 1%');
    expect(thresholdCaption(0.9, below).text).toBe('> 0.85');
    expect(thresholdCaption(0.5, above).state).toBe('ok');
    // Only a critical limit set: that's the normal range.
    expect(thresholdCaption(1, { direction: 'above', critical: 2 }).text).toBe(
      '< 2'
    );
  });
});
