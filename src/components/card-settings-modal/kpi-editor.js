import React, { useContext, useMemo, useState } from 'react';
import PropTypes from 'prop-types';

import { Button, HeadingText, Icon, TextField } from 'nr1';
import { NrqlEditor } from '@newrelic/nr-labs-components';

import LiveKpiRow from '../live-kpi-row';
import { AppContext } from '../../contexts';
import { THRESHOLD_DIRECTIONS, validateThresholds } from '../../utils';

const DIRECTION_OPTIONS = [
  { value: THRESHOLD_DIRECTIONS.ABOVE, label: 'Above (higher is worse)' },
  { value: THRESHOLD_DIRECTIONS.BELOW, label: 'Below (lower is worse)' },
];

// Threshold inputs are free text; blank means "not set". Returns a number,
// undefined (blank), or NaN (not a number).
const parseThreshold = (text) => {
  const trimmed = String(text ?? '').trim();
  return trimmed === '' ? undefined : Number(trimmed);
};

// Editor for a single KPI. Rendered as the second panel of the CardSettingsModal
// carousel. Local, uncommitted state — the parent remounts this (via `key`) for
// each add/edit so state always starts fresh from `initialKpi`.
const KpiEditor = ({ initialKpi, defaultAccountId, onDone, onCancel }) => {
  const { accounts } = useContext(AppContext) || {};
  const [label, setLabel] = useState(initialKpi?.label ?? '');
  const [accountId, setAccountId] = useState(
    initialKpi?.accountId ?? defaultAccountId ?? null
  );
  const [query, setQuery] = useState(initialKpi?.query ?? '');
  const [unit, setUnit] = useState(initialKpi?.unit ?? '');
  const [direction, setDirection] = useState(
    initialKpi?.thresholds?.direction ?? THRESHOLD_DIRECTIONS.ABOVE
  );
  const [warningText, setWarningText] = useState(
    initialKpi?.thresholds?.warning ?? ''
  );
  const [criticalText, setCriticalText] = useState(
    initialKpi?.thresholds?.critical ?? ''
  );

  // Feed NrqlEditor's built-in account picker. It renders as a native <select>,
  // which floats above the modal dialog — unlike nr1's AccountPicker, whose
  // popover is trapped beneath the dialog's z-index.
  const accountsList = useMemo(
    () => (accounts || []).map(({ id, name }) => ({ value: id, label: name })),
    [accounts]
  );

  const trimmedLabel = label.trim();
  const trimmedUnit = unit.trim();
  const trimmedQuery = query.trim();
  // Thresholds are kept only when at least one limit is set, so KPIs without
  // them keep the default delta coloring.
  const warning = parseThreshold(warningText);
  const critical = parseThreshold(criticalText);
  const thresholdError =
    Number.isNaN(warning) || Number.isNaN(critical)
      ? 'Thresholds must be numbers.'
      : validateThresholds({ direction, warning, critical });
  const thresholds = useMemo(() => {
    if (thresholdError || (warning === undefined && critical === undefined)) {
      return undefined;
    }
    return {
      direction,
      ...(warning !== undefined ? { warning } : {}),
      ...(critical !== undefined ? { critical } : {}),
    };
  }, [thresholdError, direction, warning, critical]);
  const comparator = direction === THRESHOLD_DIRECTIONS.BELOW ? '≤' : '≥';

  const canSave =
    trimmedLabel.length > 0 && trimmedQuery.length > 0 && !thresholdError;

  const handleDone = () => {
    if (!canSave) return;
    const next = {
      ...(initialKpi || {}),
      label: trimmedLabel,
      accountId,
      query: trimmedQuery,
    };
    // Blank optional fields are dropped rather than saved empty.
    if (trimmedUnit) next.unit = trimmedUnit;
    else delete next.unit;
    // Clearing both inputs removes previously saved thresholds.
    if (thresholds) next.thresholds = thresholds;
    else delete next.thresholds;
    onDone?.(next);
  };

  return (
    <div className="slide-panel kpi-editor-panel">
      <HeadingText type={HeadingText.TYPE.HEADING_4}>
        {initialKpi ? 'Edit KPI' : 'Add KPI'}
      </HeadingText>

      <div className="editor-body">
        <TextField
          label="Label"
          placeholder="e.g. Error rate"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />

        <TextField
          label="Unit (optional)"
          placeholder="e.g. %, ms, rpm"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        />

        <div className="field">
          <span className="field-label">Query</span>
          <NrqlEditor
            query={query}
            accountId={accountId}
            // Its own account <select> (renders above the dialog). Passing
            // accounts is also required — NrqlEditor calls accounts.reduce(...)
            // unconditionally, so omitting it throws on mount.
            accounts={accountsList}
            onSave={({ query: nextQuery, accountId: nextAccountId }) => {
              setQuery(nextQuery ?? '');
              if (nextAccountId) setAccountId(nextAccountId);
            }}
            placeholder="Enter a NRQL query..."
            saveButtonText="Preview"
          />
        </div>

        <div className="field thresholds">
          <span className="field-label">
            Thresholds <span className="optional">(optional)</span>
          </span>
          <div className="threshold-box">
            <div className="threshold-direction">
              <span className="field-help">Highlight when the value is</span>
              <div className="segmented" role="radiogroup">
                {DIRECTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={direction === opt.value}
                    className={`u-unstyledButton segmented-option${
                      direction === opt.value ? ' is-selected' : ''
                    }`}
                    onClick={() => setDirection(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="threshold-grid">
              <span className="threshold-label warning">
                <Icon type={Icon.TYPE.INTERFACE__STATE__WARNING__WEIGHT_BOLD} />
                Warning
              </span>
              <div className="threshold-input">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Warning threshold"
                  aria-invalid={Number.isNaN(warning) || undefined}
                  placeholder="Not set"
                  value={warningText}
                  onChange={(e) => setWarningText(e.target.value)}
                />
                {typeof warning === 'number' && !Number.isNaN(warning) && (
                  <span className="field-help">
                    value {comparator} {warning}
                  </span>
                )}
              </div>
              <span className="threshold-label critical">
                <Icon
                  type={Icon.TYPE.INTERFACE__STATE__CRITICAL__WEIGHT_BOLD}
                />
                Critical
              </span>
              <div className="threshold-input">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Critical threshold"
                  aria-invalid={Number.isNaN(critical) || undefined}
                  placeholder="Not set"
                  value={criticalText}
                  onChange={(e) => setCriticalText(e.target.value)}
                />
                {typeof critical === 'number' && !Number.isNaN(critical) && (
                  <span className="field-help">
                    value {comparator} {critical}
                  </span>
                )}
              </div>
            </div>
            {thresholdError && (
              <span className="threshold-error" role="alert">
                {thresholdError}
              </span>
            )}
          </div>
        </div>

        <div className="preview">
          <span className="field-label">Preview</span>
          <div className="preview-card">
            <div className="kpi-list">
              {trimmedQuery ? (
                <LiveKpiRow
                  def={{
                    label: trimmedLabel || 'Untitled KPI',
                    accountId,
                    query: trimmedQuery,
                    unit: trimmedUnit || undefined,
                    thresholds,
                  }}
                />
              ) : (
                <div className="preview-empty">
                  Apply a query to preview this KPI.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="buttons-bar">
        <Button onClick={onCancel}>Cancel</Button>
        <Button
          variant={Button.VARIANT.PRIMARY}
          onClick={handleDone}
          disabled={!canSave}
        >
          {initialKpi ? 'Update KPI' : 'Add KPI'}
        </Button>
      </div>
    </div>
  );
};

KpiEditor.propTypes = {
  initialKpi: PropTypes.shape({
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
  }),
  defaultAccountId: PropTypes.number,
  onDone: PropTypes.func,
  onCancel: PropTypes.func,
};

export default KpiEditor;
