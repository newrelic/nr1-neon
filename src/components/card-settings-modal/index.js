import React, { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';

import { Button, HeadingText, Icon, InlineMessage, TextField } from 'nr1';

import Modal from '../modal';
import LiveKpiRow from '../live-kpi-row';
import KpiEditor from './kpi-editor';
import { generateId } from '../../utils';
import { MAX_CARD_DESCRIPTION_LENGTH, MAX_HERO_KPIS } from '../../constants';

// Stable serialization of a KPI list for dirty-checking (order-sensitive).
const serializeKpis = (list) =>
  JSON.stringify(
    (list || []).map(({ id, label, accountId, query, unit, thresholds }) => ({
      id,
      label,
      accountId,
      query,
      unit: unit ?? null,
      thresholds: thresholds ?? null,
    }))
  );

// "↑ 1 / 5": direction arrow then warning / critical, "–" for an unset limit.
const summarizeThresholds = (thresholds) => {
  if (!thresholds) return null;
  const { direction, warning, critical } = thresholds;
  const fmt = (n) => (typeof n === 'number' ? String(n) : '–');
  return `${direction === 'below' ? '↓' : '↑'} ${fmt(warning)} / ${fmt(
    critical
  )}`;
};

// Order-insensitive serialization of an id set (heroes, pins) for dirty-checking.
const serializeIds = (ids) => JSON.stringify([...(ids || [])].sort());

const HERO_LIMIT_MESSAGE = `Up to ${MAX_HERO_KPIS} hero KPIs. Unset one to feature this KPI.`;

// The ⚡ hero toggle on a KPI row, disabled once the card has MAX_HERO_KPIS
// heroes. The reason is a native `title` on a wrapper rather than nr1's
// Tooltip: the modal is a showModal() <dialog> in the browser's top layer, and
// Tooltip portals to <body>, so it would render beneath the dialog.
const HeroToggle = ({ label, isHero, disabled, onToggle }) => {
  const name = label || 'KPI';
  const button = (
    <Button
      className={isHero ? 'hero-toggle is-hero' : 'hero-toggle'}
      variant={Button.VARIANT.TERTIARY}
      sizeType={Button.SIZE_TYPE.SMALL}
      iconType={Button.ICON_TYPE.INTERFACE__OPERATIONS__THUNDER}
      ariaLabel={
        isHero
          ? `Unset ${name} as hero`
          : `Set ${name} as hero${disabled ? ` (${HERO_LIMIT_MESSAGE})` : ''}`
      }
      disabled={disabled}
      onClick={onToggle}
    />
  );
  if (!disabled) return button;
  return (
    <span className="hero-toggle-wrap is-disabled" title={HERO_LIMIT_MESSAGE}>
      {button}
    </span>
  );
};

HeroToggle.propTypes = {
  label: PropTypes.string,
  isHero: PropTypes.bool,
  disabled: PropTypes.bool,
  onToggle: PropTypes.func,
};

// Per-card settings, opened from the card's actions menu. Built as a two-panel
// carousel (see styles.scss / .card-settings-slider): the card's description
// and its list of KPIs (reorderable, each with hero + pin toggles) slide out and
// the single-KPI editor slides in.
//
// All edits are staged locally and only persisted when the user clicks Save,
// via `onSave({ description, kpis, heroIds, pinnedIds })`.
const CardSettingsModal = ({
  isOpen,
  setIsOpen,
  workloadName = '',
  savedDescription = '',
  savedKpis = [],
  savedHeroIds = [],
  savedPinnedIds = [],
  defaultAccountId = null,
  onSave,
}) => {
  const [description, setDescription] = useState(savedDescription);
  const [workingKpis, setWorkingKpis] = useState(savedKpis);
  const [heroIds, setHeroIds] = useState(savedHeroIds);
  const [pinnedIds, setPinnedIds] = useState(savedPinnedIds);
  const [view, setView] = useState('list'); // 'list' | 'editor'
  const [editingKpi, setEditingKpi] = useState(null);
  // Bumped on each add/edit so KpiEditor remounts with fresh state. null until
  // the editor is first opened, so it (and its live preview query) stays
  // unmounted while the user is only looking at the list.
  const [editorSession, setEditorSession] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  // Drag-to-reorder state. `armed` gates the row's draggable attribute so a drag
  // only starts from the sort handle (not from a stray grab on the row body).
  const [armed, setArmed] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);

  // Reset to the saved state each time the modal opens.
  useEffect(() => {
    if (isOpen) {
      setDescription(savedDescription || '');
      setWorkingKpis(savedKpis);
      setHeroIds(savedHeroIds || []);
      setPinnedIds(savedPinnedIds || []);
      setView('list');
      setEditingKpi(null);
      setEditorSession(null);
      setSaveError(null);
    }
  }, [isOpen]);

  const openEditor = useCallback((kpi) => {
    setEditingKpi(kpi ?? null);
    setEditorSession((n) => (n === null ? 0 : n + 1));
    setView('editor');
  }, []);

  const backToList = useCallback(() => setView('list'), []);

  const commitKpi = useCallback((kpi) => {
    setWorkingKpis((prev) => {
      // The editor returns the complete definition (it starts from the saved
      // one), so replace rather than merge: merging would resurrect fields the
      // user cleared, like thresholds or the unit.
      if (kpi.id && prev.some((k) => k.id === kpi.id)) {
        return prev.map((k) => (k.id === kpi.id ? kpi : k));
      }
      return [...prev, { ...kpi, id: kpi.id || generateId() }];
    });
    setView('list');
  }, []);

  const removeKpi = useCallback((id) => {
    setWorkingKpis((prev) => prev.filter((k) => k.id !== id));
    // A removed KPI can't remain a hero or stay pinned.
    setHeroIds((prev) => prev.filter((h) => h !== id));
    setPinnedIds((prev) => prev.filter((p) => p !== id));
  }, []);

  // Up to MAX_HERO_KPIS heroes; they show in KPI-list order. The toggle for a
  // non-hero is disabled once the limit is reached.
  const toggleHero = useCallback((id) => {
    setHeroIds((prev) => {
      if (prev.includes(id)) return prev.filter((h) => h !== id);
      return prev.length < MAX_HERO_KPIS ? [...prev, id] : prev;
    });
  }, []);
  const heroLimitReached = heroIds.length >= MAX_HERO_KPIS;

  // Any number of KPIs can be pinned (kept visible when the card is collapsed).
  const togglePin = useCallback((id) => {
    setPinnedIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  }, []);

  // Reorder matters: the card shows KPIs in this order (pinned ones stay visible
  // when collapsed).
  const reorderKpi = useCallback((from, to) => {
    setWorkingKpis((prev) => {
      if (from == null || to == null || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }, []);

  const endDrag = useCallback(() => {
    setArmed(false);
    setDragIndex(null);
    setOverIndex(null);
  }, []);

  const closeHandler = useCallback(() => setIsOpen?.(false), [setIsOpen]);

  const handleSave = useCallback(async () => {
    setSaveError(null);
    setIsSaving(true);
    try {
      const result = await onSave?.({
        description: description.trim(),
        kpis: workingKpis,
        heroIds,
        pinnedIds,
      });
      if (result?.error) {
        setSaveError(result.error);
        return;
      }
      setIsOpen?.(false);
    } finally {
      setIsSaving(false);
    }
  }, [description, workingKpis, heroIds, pinnedIds, onSave, setIsOpen]);

  // Staged changes aren't persisted until Save; warn the user so a Cancel or a
  // backdrop click doesn't silently drop their edits.
  const isDirty =
    description.trim() !== (savedDescription || '').trim() ||
    serializeKpis(workingKpis) !== serializeKpis(savedKpis) ||
    serializeIds(heroIds) !== serializeIds(savedHeroIds) ||
    serializeIds(pinnedIds) !== serializeIds(savedPinnedIds);

  return (
    <Modal
      hidden={!isOpen}
      onClose={closeHandler}
      style={{ '--modal-width': '560px', '--modal-padding': '16px 32px' }}
    >
      <div className="settings-modal card-settings-modal">
        <div
          className="card-settings-slider"
          style={{
            // Panels are ordered list (0), editor (1); shift one panel-width
            // (half the slider) left to reveal the editor.
            transform: `translateX(-${view === 'editor' ? 50 : 0}%)`,
          }}
        >
          {/* List panel */}
          <div className="slide-panel list-panel">
            <div className="panel-heading">
              <HeadingText
                type={HeadingText.TYPE.HEADING_3}
                className="workload-name"
                title={workloadName}
              >
                {workloadName || 'Card'}
              </HeadingText>
              <span className="panel-subtitle">Card settings</span>
            </div>

            <div className="panel-body">
              {/* A wrapping <label> names the input after the section label,
                  styled like the KPIs header below rather than TextField's own
                  label. */}
              <label className="description-section">
                <span className="section-header">
                  <span className="section-label">Description</span>
                </span>
                <TextField
                  name="card-description"
                  placeholder="e.g. Checkout and payment services"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={MAX_CARD_DESCRIPTION_LENGTH}
                  description={`${description.length}/${MAX_CARD_DESCRIPTION_LENGTH}`}
                />
              </label>

              <div className="section-header">
                <span className="section-label">KPIs</span>
                <Button
                  variant={Button.VARIANT.TERTIARY}
                  sizeType={Button.SIZE_TYPE.SMALL}
                  iconType={Button.ICON_TYPE.INTERFACE__SIGN__PLUS}
                  onClick={() => openEditor(null)}
                >
                  Add KPI
                </Button>
              </div>

              {workingKpis.length === 0 ? (
                <div className="kpis-empty">
                  No KPIs yet. Click <strong>Add KPI</strong> to create one.
                </div>
              ) : (
                <div className="kpi-defs">
                  {workingKpis.map((kpi, index) => (
                    <div
                      className={`kpi-def-row${
                        dragIndex === index ? ' dragging' : ''
                      }${
                        overIndex === index && dragIndex !== index
                          ? ' drag-over'
                          : ''
                      }`}
                      key={kpi.id}
                      draggable={armed}
                      onDragStart={(e) => {
                        setDragIndex(index);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (overIndex !== index) setOverIndex(index);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        reorderKpi(dragIndex, index);
                        endDrag();
                      }}
                      onDragEnd={endDrag}
                    >
                      <span
                        className="kpi-def-reorder"
                        role="button"
                        aria-label={`Drag to reorder ${kpi.label || 'KPI'}`}
                        title="Drag to reorder"
                        // Arm draggable only while grabbing the handle so the
                        // rest of the row stays interactive.
                        onMouseDown={() => setArmed(true)}
                        onMouseUp={() => setArmed(false)}
                      >
                        <Icon type={Icon.TYPE.INTERFACE__ARROW__SORT} />
                      </span>
                      <div className="kpi-def-preview kpi-list">
                        <LiveKpiRow def={kpi} />
                      </div>
                      {kpi.thresholds && (
                        <span
                          className="kpi-def-thresholds"
                          title="Thresholds (warning / critical)"
                        >
                          {summarizeThresholds(kpi.thresholds)}
                        </span>
                      )}
                      <div className="kpi-def-actions">
                        <HeroToggle
                          label={kpi.label}
                          isHero={heroIds.includes(kpi.id)}
                          disabled={
                            !heroIds.includes(kpi.id) && heroLimitReached
                          }
                          onToggle={() => toggleHero(kpi.id)}
                        />
                        <Button
                          className={
                            pinnedIds.includes(kpi.id)
                              ? 'pin-toggle is-pinned'
                              : 'pin-toggle'
                          }
                          variant={Button.VARIANT.TERTIARY}
                          sizeType={Button.SIZE_TYPE.SMALL}
                          iconType={
                            pinnedIds.includes(kpi.id)
                              ? Button.ICON_TYPE
                                  .INTERFACE__OPERATIONS__PIN__WEIGHT_BOLD
                              : Button.ICON_TYPE.INTERFACE__OPERATIONS__PIN
                          }
                          ariaLabel={
                            pinnedIds.includes(kpi.id)
                              ? `Unpin ${kpi.label || 'KPI'}`
                              : `Pin ${kpi.label || 'KPI'}`
                          }
                          onClick={() => togglePin(kpi.id)}
                        />
                        <Button
                          variant={Button.VARIANT.TERTIARY}
                          sizeType={Button.SIZE_TYPE.SMALL}
                          iconType={
                            Button.ICON_TYPE.INTERFACE__OPERATIONS__EDIT
                          }
                          ariaLabel={`Edit ${kpi.label || 'KPI'}`}
                          onClick={() => openEditor(kpi)}
                        />
                        <Button
                          variant={Button.VARIANT.TERTIARY}
                          sizeType={Button.SIZE_TYPE.SMALL}
                          iconType={
                            Button.ICON_TYPE.INTERFACE__OPERATIONS__TRASH
                          }
                          ariaLabel={`Remove ${kpi.label || 'KPI'}`}
                          onClick={() => removeKpi(kpi.id)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {saveError && (
                <div className="save-error" role="alert">
                  Couldn&apos;t save card settings:{' '}
                  {saveError.message || 'Unknown error'}
                </div>
              )}
            </div>

            {isDirty && (
              <div className="unsaved-hint">
                <InlineMessage
                  type={InlineMessage.TYPE.WARNING}
                  label="You have unsaved changes. Click Save to keep them."
                />
              </div>
            )}

            <div className="buttons-bar">
              <Button onClick={closeHandler} disabled={isSaving}>
                Cancel
              </Button>
              <Button
                variant={Button.VARIANT.PRIMARY}
                onClick={handleSave}
                loading={isSaving}
                disabled={isSaving}
              >
                Save
              </Button>
            </div>
          </div>

          {/* Editor panel (mounted lazily once the editor is first opened) */}
          {editorSession !== null && (
            <KpiEditor
              key={editorSession}
              initialKpi={editingKpi}
              defaultAccountId={defaultAccountId}
              onDone={commitKpi}
              onCancel={backToList}
            />
          )}
        </div>
      </div>
    </Modal>
  );
};

CardSettingsModal.propTypes = {
  isOpen: PropTypes.bool,
  setIsOpen: PropTypes.func,
  workloadName: PropTypes.string,
  // Persisted description for the card being edited.
  savedDescription: PropTypes.string,
  // Resolved KPI definitions for the card being edited.
  savedKpis: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      label: PropTypes.string,
      accountId: PropTypes.number,
      query: PropTypes.string,
      unit: PropTypes.string,
    })
  ),
  // Persisted hero KPI ids for the card being edited.
  savedHeroIds: PropTypes.arrayOf(PropTypes.string),
  // Persisted pinned KPI ids for the card being edited.
  savedPinnedIds: PropTypes.arrayOf(PropTypes.string),
  defaultAccountId: PropTypes.number,
  onSave: PropTypes.func,
};

export default CardSettingsModal;
