import React, { useState } from 'react';
import PropTypes from 'prop-types';

import { Icon } from 'nr1';

import {
  computeDelta,
  deltaTone,
  formatValue,
  thresholdCaption,
} from '../../utils';
import { useKpiValue } from '../../hooks';
import { MAX_HERO_KPIS } from '../../constants';

const STATE_ICONS = {
  critical: Icon.TYPE.INTERFACE__STATE__CRITICAL__WEIGHT_BOLD,
  warning: Icon.TYPE.INTERFACE__STATE__WARNING__WEIGHT_BOLD,
  ok: Icon.TYPE.INTERFACE__SIGN__CHECKMARK__V_ALTERNATE__WEIGHT_BOLD,
};

// Threshold state for a hero, pinned to the top-right of its label. Collapsed
// it's just the state icon (critical / warning / check) in a light outline
// circle, so the number stays the focus. Hover, keyboard focus or a tap opens
// it: the pill widens leftward from its right edge, sliding the icon left and
// revealing the limit ("≥ 5%") or normal range ("< 1%") to the icon's right.
// It grows over the label, never the number.
const ThresholdBadge = ({ caption }) => {
  // Tap-to-open for touch screens, where there's no hover.
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className={`u-unstyledButton hero-threshold ${caption.state}${
        open ? ' is-open' : ''
      }`}
      aria-label={caption.title}
      onClick={() => setOpen((prev) => !prev)}
      onBlur={() => setOpen(false)}
    >
      <span className="hero-threshold-icon">
        <Icon type={STATE_ICONS[caption.state]} />
      </span>
      <span className="hero-threshold-limit" aria-hidden="true">
        {caption.text}
      </span>
    </button>
  );
};

ThresholdBadge.propTypes = {
  caption: PropTypes.shape({
    state: PropTypes.oneOf(['critical', 'warning', 'ok']).isRequired,
    text: PropTypes.string.isRequired,
    title: PropTypes.string.isRequired,
  }).isRequired,
};

// The comparison delta under a hero's number (from a COMPARE WITH query), toned
// like the KPI rows. Empty without one; the grid row keeps its height so the
// numbers stay aligned.
const HeroDelta = ({ value, compareValue, def }) => {
  const delta = computeDelta(value, compareValue);
  if (!delta) return null;
  return (
    <span
      className={`hero-delta ${deltaTone(delta.direction, def.thresholds)}`}
      title={`vs previous: ${formatValue(compareValue, def)}`}
    >
      <Icon
        type={
          delta.direction === 'up'
            ? Icon.TYPE.INTERFACE__CARET__CARET_TOP__WEIGHT_BOLD
            : Icon.TYPE.INTERFACE__CARET__CARET_BOTTOM__WEIGHT_BOLD
        }
      />
      {delta.display}
    </span>
  );
};

HeroDelta.propTypes = {
  value: PropTypes.number,
  compareValue: PropTypes.number,
  def: PropTypes.object.isRequired,
};

// One hero column. Renders `display: contents`, so its label / value / caption
// land in the strip's shared grid rows.
const HeroKpi = ({ def }) => {
  const { value, compareValue } = useKpiValue(def);
  const caption = thresholdCaption(value, def.thresholds, def.unit);
  const severity =
    caption?.state === 'critical' || caption?.state === 'warning'
      ? caption.state
      : null;
  const formatted = formatValue(value, def);

  return (
    <div className="hero-kpi">
      <div className={`hero-label${caption ? ' has-threshold' : ''}`}>
        <span className="hero-label-text" title={def.label}>
          {def.label}
        </span>
        {caption && <ThresholdBadge caption={caption} />}
      </div>
      <div
        className={`hero-value${severity ? ` ${severity}` : ''}`}
        title={`${formatted}${def.unit ?? ''}`}
      >
        {formatted}
        {def.unit && <span className="unit">{def.unit}</span>}
      </div>
      <div className="hero-caption">
        <HeroDelta value={value} compareValue={compareValue} def={def} />
      </div>
    </div>
  );
};

HeroKpi.propTypes = {
  def: PropTypes.object.isRequired,
};

// Up to three featured KPIs shown side by side as big numbers, each with its
// threshold state and comparison delta. Every hero runs its own query, like the
// KPI rows.
const HeroKpis = ({ defs = [] }) => {
  const heroes = defs.slice(0, MAX_HERO_KPIS);
  if (heroes.length === 0) return null;
  return (
    <div className={`hero-kpis count-${heroes.length}`}>
      {heroes.map((def, i) => (
        <HeroKpi key={def.id ?? def.label ?? i} def={def} />
      ))}
    </div>
  );
};

HeroKpis.propTypes = {
  defs: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      label: PropTypes.string,
      accountId: PropTypes.number,
      query: PropTypes.string,
      unit: PropTypes.string,
      thresholds: PropTypes.shape({
        direction: PropTypes.oneOf(['above', 'below']),
        warning: PropTypes.number,
        critical: PropTypes.number,
      }),
    })
  ),
};

export default HeroKpis;
