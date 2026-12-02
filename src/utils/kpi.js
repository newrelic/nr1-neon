// Compact notation (1.2K, 5.98M, 3.4B) via the platform Intl formatter. Reused
// for the explicit `compact` format and for large default-number KPI values.
const compactFormatter = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 2,
});

// Percentage change of `value` vs `compareValue` (from a COMPARE WITH query).
// Returns { direction: 'up' | 'down', display: '12%' } or null when there's no
// meaningful comparison. Shared by KpiRow and HeroKpis.
export const computeDelta = (value, compareValue) => {
  if (
    typeof compareValue !== 'number' ||
    typeof value !== 'number' ||
    compareValue === 0 // guard against division by zero
  ) {
    return null;
  }
  const diff = value - compareValue;
  const absPct = Math.abs((diff / Math.abs(compareValue)) * 100);
  return {
    direction: diff >= 0 ? 'up' : 'down',
    display: absPct >= 10 ? `${absPct.toFixed(0)}%` : `${absPct.toFixed(1)}%`,
  };
};

export const THRESHOLD_DIRECTIONS = {
  ABOVE: 'above', // higher is worse (error rate, latency)
  BELOW: 'below', // lower is worse (apdex, success rate)
};

const isFiniteNumber = (n) => typeof n === 'number' && Number.isFinite(n);

// Severity of `value` against a KPI's optional thresholds
// ({ direction, warning, critical }). A threshold is breached when the value
// meets or crosses it (>= for 'above', <= for 'below'); critical wins over
// warning. Returns 'critical' | 'warning' | null.
export const evaluateThreshold = (value, thresholds) => {
  if (!isFiniteNumber(value) || !thresholds) return null;
  const {
    direction = THRESHOLD_DIRECTIONS.ABOVE,
    warning,
    critical,
  } = thresholds;
  const crossed = (limit) =>
    isFiniteNumber(limit) &&
    (direction === THRESHOLD_DIRECTIONS.BELOW
      ? value <= limit
      : value >= limit);
  if (crossed(critical)) return 'critical';
  if (crossed(warning)) return 'warning';
  return null;
};

// Error message when both thresholds are set but ordered against the
// direction (e.g. critical below warning while higher is worse), else null.
export const validateThresholds = ({ direction, warning, critical } = {}) => {
  if (!isFiniteNumber(warning) || !isFiniteNumber(critical)) return null;
  if (direction === THRESHOLD_DIRECTIONS.BELOW) {
    return critical > warning
      ? 'When lower is worse, the critical threshold should be lower than the warning threshold.'
      : null;
  }
  return critical < warning
    ? 'When higher is worse, the critical threshold should be higher than the warning threshold.'
    : null;
};

const thresholdNumberFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 6,
});

const formatLimit = (limit, unit = '') =>
  `${thresholdNumberFormatter.format(limit)}${unit}`;

// Comparator + limit for the breached severity, e.g. "≥ 5%". Used in tooltips
// and hero captions.
export const describeThreshold = (severity, thresholds, unit = '') => {
  const limit = thresholds?.[severity];
  if (!isFiniteNumber(limit)) return '';
  const op = thresholds.direction === THRESHOLD_DIRECTIONS.BELOW ? '≤' : '≥';
  return `${op} ${formatLimit(limit, unit)}`;
};

const SEVERITY_LABELS = { critical: 'Critical', warning: 'Warning' };

// Caption for a hero KPI with thresholds: { state, text, title }, or null when
// there's no value or no thresholds (the hero falls back to its delta).
//   breached -> state 'critical' | 'warning', text is the crossed limit ("≥ 5%")
//   within   -> state 'ok', text is the normal range up to the first limit
//               that would be crossed ("< 1%" when higher is worse)
export const thresholdCaption = (value, thresholds, unit = '') => {
  if (!isFiniteNumber(value) || !thresholds) return null;
  const severity = evaluateThreshold(value, thresholds);
  if (severity) {
    const text = describeThreshold(severity, thresholds, unit);
    return {
      state: severity,
      text,
      title: `${SEVERITY_LABELS[severity]}: ${text}`,
    };
  }
  const limits = [thresholds.warning, thresholds.critical].filter(
    isFiniteNumber
  );
  if (limits.length === 0) return null;
  const below = thresholds.direction === THRESHOLD_DIRECTIONS.BELOW;
  const limit = below ? Math.max(...limits) : Math.min(...limits);
  const text = `${below ? '>' : '<'} ${formatLimit(limit, unit)}`;
  return { state: 'ok', text, title: `Within thresholds: ${text}` };
};

// Whether a delta direction ('up' | 'down') is good or bad news. KPIs whose
// thresholds say higher is worse invert the default (up = good).
export const deltaTone = (direction, thresholds) => {
  const higherIsWorse = thresholds?.direction === THRESHOLD_DIRECTIONS.ABOVE;
  return (direction === 'up') !== higherIsWorse ? 'good' : 'bad';
};

export const formatValue = (value, kpi = {}) => {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';

  const { format = 'number', precision } = kpi;

  switch (format) {
    case 'percent': {
      const p = precision ?? 2;
      return value.toFixed(p);
    }
    case 'duration': {
      const p = precision ?? (value < 10 ? 2 : value < 100 ? 1 : 0);
      return value.toFixed(p);
    }
    case 'bytes': {
      return formatBytes(value);
    }
    case 'compact': {
      return compactFormatter.format(value);
    }
    case 'number':
    default: {
      const abs = Math.abs(value);
      // Large numbers get compact notation for legibility on the card.
      if (abs >= 1000 && precision === undefined) {
        return compactFormatter.format(value);
      }
      if (Number.isInteger(value) && precision === undefined) {
        return value.toLocaleString();
      }
      const p = precision ?? (abs < 1 ? 3 : abs < 10 ? 2 : 1);
      return value.toFixed(p);
    }
  }
};

const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes}`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(1)} ${units[i]}`;
};
