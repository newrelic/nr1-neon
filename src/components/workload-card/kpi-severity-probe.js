import { useEffect } from 'react';
import PropTypes from 'prop-types';

import { useKpiValue } from '../../hooks';
import { evaluateThreshold } from '../../utils';

// Renders nothing: runs a hidden (collapsed, unpinned) KPI's query so the card
// can still surface its threshold breach on the Expand pill. Reports the
// severity ('warning' | 'critical' | null) and clears it on unmount.
const KpiSeverityProbe = ({ def, onSeverity }) => {
  const { value } = useKpiValue(def);
  const severity = evaluateThreshold(value, def.thresholds);
  const key = def.id ?? def.label;

  useEffect(() => {
    onSeverity(key, severity);
  }, [key, severity, onSeverity]);

  useEffect(() => () => onSeverity(key, null), [key, onSeverity]);

  return null;
};

KpiSeverityProbe.propTypes = {
  def: PropTypes.shape({
    id: PropTypes.string,
    label: PropTypes.string,
    accountId: PropTypes.number,
    query: PropTypes.string,
    thresholds: PropTypes.object,
  }).isRequired,
  onSeverity: PropTypes.func.isRequired,
};

export default KpiSeverityProbe;
