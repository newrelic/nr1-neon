import React from 'react';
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

// Filled circle check for KPIs within their thresholds, drawn to pair with
// nr1's filled critical / warning state icons.
const OkIcon = () => (
  <svg className="hero-ok-icon" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="7" fill="currentColor" />
    <path
      d="M4.8 8.3 7 10.4l4.3-4.6"
      fill="none"
      stroke="#fff"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const STATE_ICONS = {
  critical: Icon.TYPE.INTERFACE__STATE__CRITICAL__WEIGHT_BOLD,
  warning: Icon.TYPE.INTERFACE__STATE__WARNING__WEIGHT_BOLD,
};

// The caption under a hero's number. With thresholds it's an outline pill: the
// state icon (critical / warning / check) plus the crossed limit or the normal
// range, in muted text so the icon carries the state. Without thresholds it
// falls back to the comparison delta; with neither it's left empty (the grid
// row keeps its height so numbers stay aligned).
const HeroCaption = ({ value, compareValue, def }) => {
  const caption = thresholdCaption(value, def.thresholds, def.unit);
  if (caption) {
    return (
      <span
        className={`hero-caption-pill ${caption.state}`}
        title={caption.title}
      >
        <span className="hero-caption-icon">
          {caption.state === 'ok' ? (
            <OkIcon />
          ) : (
            <Icon type={STATE_ICONS[caption.state]} />
          )}
        </span>
        {caption.text}
      </span>
    );
  }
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

HeroCaption.propTypes = {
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
      <div className="hero-label" title={def.label}>
        {def.label}
      </div>
      <div
        className={`hero-value${severity ? ` ${severity}` : ''}`}
        title={`${formatted}${def.unit ?? ''}`}
      >
        {formatted}
        {def.unit && <span className="unit">{def.unit}</span>}
      </div>
      <div className="hero-caption">
        <HeroCaption value={value} compareValue={compareValue} def={def} />
      </div>
    </div>
  );
};

HeroKpi.propTypes = {
  def: PropTypes.object.isRequired,
};

// Up to three featured KPIs shown side by side as big numbers, each with a
// short caption. Every hero runs its own query, like the KPI rows.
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
