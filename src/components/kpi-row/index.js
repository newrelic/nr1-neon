import React, { useMemo } from 'react';
import PropTypes from 'prop-types';

import { Icon } from 'nr1';

import {
  computeDelta,
  deltaTone,
  describeThreshold,
  evaluateThreshold,
  formatValue,
} from '../../utils';

const SEVERITY_LABELS = { warning: 'Warning', critical: 'Critical' };

const KpiRow = ({ kpi = {} }) => {
  const { label, value, unit, compareValue, compareLabel, thresholds } =
    useMemo(() => kpi, [kpi]);

  const delta = useMemo(() => computeDelta(kpi.value, kpi.compareValue), [kpi]);
  // Breached thresholds tint the value and add a status icon, so severity is
  // never conveyed by color alone.
  const severity = useMemo(
    () => evaluateThreshold(kpi.value, kpi.thresholds),
    [kpi]
  );

  return (
    <div className="kpi-row">
      <span className="label" title={label}>
        {label}
      </span>
      <span className="metrics">
        {delta && (
          <span
            className={`delta ${delta.direction} ${deltaTone(
              delta.direction,
              thresholds
            )}`}
            title={
              compareLabel ?? `vs previous: ${formatValue(compareValue, kpi)}`
            }
          >
            <span className="direction">
              <Icon
                type={
                  delta.direction === 'up'
                    ? Icon.TYPE.INTERFACE__CARET__CARET_TOP__WEIGHT_BOLD
                    : Icon.TYPE.INTERFACE__CARET__CARET_BOTTOM__WEIGHT_BOLD
                }
              />
            </span>
            {delta.display}
          </span>
        )}
        <span
          className={`value${severity ? ` ${severity}` : ''}`}
          title={
            severity
              ? `${SEVERITY_LABELS[severity]}: ${describeThreshold(
                  severity,
                  thresholds,
                  unit
                )}`
              : undefined
          }
        >
          {severity && (
            <span className="severity-icon">
              <Icon
                type={
                  severity === 'critical'
                    ? Icon.TYPE.INTERFACE__STATE__CRITICAL__WEIGHT_BOLD
                    : Icon.TYPE.INTERFACE__STATE__WARNING__WEIGHT_BOLD
                }
              />
            </span>
          )}
          {formatValue(value, kpi)}
          {unit && <span className="unit">{unit}</span>}
        </span>
      </span>
    </div>
  );
};

KpiRow.propTypes = {
  kpi: PropTypes.shape({
    label: PropTypes.string,
    value: PropTypes.number,
    unit: PropTypes.string,
    compareValue: PropTypes.number,
    compareLabel: PropTypes.string,
    thresholds: PropTypes.shape({
      direction: PropTypes.oneOf(['above', 'below']),
      warning: PropTypes.number,
      critical: PropTypes.number,
    }),
  }),
};

export default KpiRow;
