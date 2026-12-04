import React, { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';

import {
  Button,
  HeadingText,
  InlineMessage,
  MultilineTextField,
  Switch,
  TextField,
} from 'nr1';

import Modal from '../modal';
import IssuesButton from '../issues-button';
import SegmentedControl from '../segmented-control';
import {
  DEFAULT_HISTORY_HOURS,
  DEFAULT_REFRESH_MINUTES,
  HISTORY_PERIODS,
  REFRESH_INTERVALS,
} from '../../utils';

// Issues row style options shown in the User settings picker. `variant` maps to
// IssuesButton's prop (undefined = the default light tile).
const ISSUES_STYLE_OPTIONS = [
  { value: 'default', label: 'Default', variant: undefined },
  { value: 'solid', label: 'Solid', variant: 'solid' },
];

// Board settings: edit the board's title/description, toggle the unacknowledged
// count and the cards' status history, pick the auto-refresh interval, and
// delete the board. The workloads picker lives in WorkloadsModal.
// Deleting repurposes this same modal: the settings panel slides out and a
// confirmation panel slides in (see styles.scss / .settings-slider).
const SettingsModal = ({
  onSave,
  onDelete,
  onSetDefault,
  onSetIssuesStyle,
  isSettingsModalOpen,
  setIsSettingsModalOpen,
  savedTitle = '',
  savedDescription = '',
  savedHideUnacknowledged = false,
  savedShowStatusHistory = false,
  savedStatusHistoryHours = DEFAULT_HISTORY_HOURS,
  savedAutoRefreshMinutes = DEFAULT_REFRESH_MINUTES,
  savedIsDefault = false,
  savedIssuesStyle = 'default',
  otherDefaultBoardTitle = null,
}) => {
  const [title, setTitle] = useState(savedTitle);
  const [description, setDescription] = useState(savedDescription);
  const [hideUnacknowledged, setHideUnacknowledged] = useState(
    savedHideUnacknowledged
  );
  const [showStatusHistory, setShowStatusHistory] = useState(
    savedShowStatusHistory
  );
  const [statusHistoryHours, setStatusHistoryHours] = useState(
    savedStatusHistoryHours
  );
  const [autoRefreshMinutes, setAutoRefreshMinutes] = useState(
    savedAutoRefreshMinutes
  );
  const [isDefault, setIsDefault] = useState(savedIsDefault);
  const [issuesStyle, setIssuesStyle] = useState(savedIssuesStyle);
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingDescription, setEditingDescription] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Reset to saved state each time the modal opens.
  useEffect(() => {
    if (isSettingsModalOpen) {
      setTitle(savedTitle);
      setDescription(savedDescription);
      setHideUnacknowledged(savedHideUnacknowledged);
      setShowStatusHistory(savedShowStatusHistory);
      setStatusHistoryHours(savedStatusHistoryHours);
      setAutoRefreshMinutes(savedAutoRefreshMinutes);
      setIsDefault(savedIsDefault);
      setIssuesStyle(savedIssuesStyle);
      setEditingTitle(false);
      setEditingDescription(false);
      setShowDeleteConfirm(false);
      setSaveError(null);
      setDeleteError(null);
    }
  }, [isSettingsModalOpen]);

  const trimmedTitle = title.trim();
  const canSave = trimmedTitle.length > 0 && !isSaving;

  // Any edit to title/description/toggles means there are unsaved changes.
  const isDirty =
    trimmedTitle !== savedTitle.trim() ||
    description.trim() !== savedDescription.trim() ||
    hideUnacknowledged !== savedHideUnacknowledged ||
    showStatusHistory !== savedShowStatusHistory ||
    statusHistoryHours !== savedStatusHistoryHours ||
    autoRefreshMinutes !== savedAutoRefreshMinutes ||
    isDefault !== savedIsDefault ||
    issuesStyle !== savedIssuesStyle;

  const closeHandler = useCallback(() => {
    setIsSettingsModalOpen?.(false);
  }, [setIsSettingsModalOpen]);

  const handleSave = useCallback(async () => {
    if (!trimmedTitle) return;
    setSaveError(null);
    setIsSaving(true);
    try {
      const result = await onSave?.({
        title: trimmedTitle,
        description: description.trim(),
        hideUnacknowledged,
        showStatusHistory,
        statusHistoryHours,
        autoRefreshMinutes,
      });
      if (result?.error) {
        setSaveError(result.error);
        return;
      }
      if (isDefault !== savedIsDefault) {
        const defaultResult = await onSetDefault?.(isDefault);
        if (defaultResult?.error) {
          setSaveError(defaultResult.error);
          return;
        }
      }
      if (issuesStyle !== savedIssuesStyle) {
        const styleResult = await onSetIssuesStyle?.(issuesStyle);
        if (styleResult?.error) {
          setSaveError(styleResult.error);
          return;
        }
      }
      setIsSettingsModalOpen?.(false);
    } finally {
      setIsSaving(false);
    }
  }, [
    trimmedTitle,
    description,
    hideUnacknowledged,
    showStatusHistory,
    statusHistoryHours,
    autoRefreshMinutes,
    isDefault,
    savedIsDefault,
    issuesStyle,
    savedIssuesStyle,
    onSave,
    onSetDefault,
    onSetIssuesStyle,
    setIsSettingsModalOpen,
  ]);

  const handleDelete = useCallback(async () => {
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const result = await onDelete?.();
      if (result?.error) {
        setDeleteError(result.error);
        return;
      }
      // On success the board is gone; the parent redirects to the listing and
      // unmounts this modal, so there's nothing more to do here.
    } finally {
      setIsDeleting(false);
    }
  }, [onDelete]);

  return (
    <Modal
      hidden={!isSettingsModalOpen}
      onClose={closeHandler}
      style={{ '--modal-width': '480px', '--modal-padding': '16px 32px' }}
    >
      <div className="settings-modal board-settings">
        <div
          className={`settings-slider ${
            showDeleteConfirm ? 'show-confirm' : ''
          }`}
        >
          <div className="slide-panel settings-panel">
            <HeadingText type={HeadingText.TYPE.HEADING_3}>
              Settings
            </HeadingText>

            <div className="panel-body">
              <div className="meta-field">
                <div className="meta-header">
                  <span className="meta-label">Title</span>
                  <Button
                    variant={Button.VARIANT.TERTIARY}
                    sizeType={Button.SIZE_TYPE.SMALL}
                    iconType={
                      editingTitle
                        ? Button.ICON_TYPE.INTERFACE__OPERATIONS__CLOSE
                        : Button.ICON_TYPE.INTERFACE__OPERATIONS__EDIT
                    }
                    onClick={() => setEditingTitle((v) => !v)}
                    ariaLabel={
                      editingTitle ? 'Done editing title' : 'Edit title'
                    }
                  />
                </div>
                {editingTitle ? (
                  <TextField
                    label="Title"
                    name="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                ) : (
                  <span className="meta-text" title={title}>
                    {title}
                  </span>
                )}
              </div>

              <div className="meta-field">
                <div className="meta-header">
                  <span className="meta-label">Description</span>
                  <Button
                    variant={Button.VARIANT.TERTIARY}
                    sizeType={Button.SIZE_TYPE.SMALL}
                    iconType={
                      editingDescription
                        ? Button.ICON_TYPE.INTERFACE__OPERATIONS__CLOSE
                        : Button.ICON_TYPE.INTERFACE__OPERATIONS__EDIT
                    }
                    onClick={() => setEditingDescription((v) => !v)}
                    ariaLabel={
                      editingDescription
                        ? 'Done editing description'
                        : 'Edit description'
                    }
                  />
                </div>
                {editingDescription ? (
                  <MultilineTextField
                    label="Description"
                    name="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                ) : (
                  <span
                    className={`meta-text ${description ? '' : 'muted'}`}
                    title={description}
                  >
                    {description || 'No description'}
                  </span>
                )}
              </div>

              <div className="display-options">
                <Switch
                  label="Hide unacknowledged count"
                  checked={hideUnacknowledged}
                  onChange={(e) => setHideUnacknowledged(e.target.checked)}
                />
                <Switch
                  label="Show status history"
                  description="A strip on each card showing the workload's recent status."
                  checked={showStatusHistory}
                  onChange={(e) => setShowStatusHistory(e.target.checked)}
                />
                {showStatusHistory && (
                  <div className="history-period-field">
                    <span className="field-label">Time period</span>
                    <SegmentedControl
                      options={HISTORY_PERIODS.map((p) => ({
                        value: p.hours,
                        label: p.label,
                      }))}
                      value={statusHistoryHours}
                      onChange={setStatusHistoryHours}
                      ariaLabel="Status history time period"
                    />
                  </div>
                )}
                <div className="auto-refresh-field">
                  <span className="field-label">Auto-refresh</span>
                  <span className="field-description">
                    How often the board reloads statuses, issues, KPIs and
                    status history. Paused while the board is in a background
                    tab.
                  </span>
                  <SegmentedControl
                    options={REFRESH_INTERVALS.map((i) => ({
                      value: i.minutes,
                      label: i.label,
                    }))}
                    value={autoRefreshMinutes}
                    onChange={setAutoRefreshMinutes}
                    ariaLabel="Auto-refresh interval"
                  />
                </div>
              </div>

              <div className="settings-section">
                <span className="section-label">User settings</span>
                <Switch
                  label="Set as default board"
                  description={
                    otherDefaultBoardTitle
                      ? `Opens automatically when you launch the app. Only one board can be your default at a time. Current default board: ${otherDefaultBoardTitle}`
                      : 'Opens automatically when you launch the app. Only one board can be your default at a time.'
                  }
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                />

                <div className="issues-style-field">
                  <span className="field-label">Issues row style</span>
                  <span className="field-description">
                    Choose how the issues row appears on each card.
                  </span>
                  <div
                    className="issues-style-options"
                    role="radiogroup"
                    aria-label="Issues row style"
                  >
                    {ISSUES_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={issuesStyle === opt.value}
                        className={`u-unstyledButton issues-style-option ${
                          issuesStyle === opt.value ? 'selected' : ''
                        }`}
                        onClick={() => setIssuesStyle(opt.value)}
                      >
                        <span className="issues-style-preview">
                          <IssuesButton
                            preview
                            statusClass="critical"
                            issuesCount={2}
                            unacknowledgedCount={2}
                            hideUnacknowledged={hideUnacknowledged}
                            variant={opt.variant}
                          />
                        </span>
                        <span className="issues-style-name">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {saveError && (
                <div className="save-error" role="alert">
                  Couldn&apos;t save settings:{' '}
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

            <div className="buttons-bar split">
              <Button
                variant={Button.VARIANT.DESTRUCTIVE}
                onClick={() => setShowDeleteConfirm(true)}
                disabled={isSaving}
              >
                Delete board
              </Button>
              <div className="right-buttons">
                <Button onClick={closeHandler} disabled={isSaving}>
                  Cancel
                </Button>
                <Button
                  variant={Button.VARIANT.PRIMARY}
                  onClick={handleSave}
                  loading={isSaving}
                  disabled={!canSave}
                >
                  Save
                </Button>
              </div>
            </div>
          </div>

          <div className="slide-panel confirm-panel">
            <HeadingText type={HeadingText.TYPE.HEADING_3}>
              Delete board?
            </HeadingText>
            <p className="confirm-text">
              Are you sure you want to delete{' '}
              <strong>{savedTitle || 'this board'}</strong> and its settings?
            </p>

            {deleteError && (
              <div className="save-error" role="alert">
                Couldn&apos;t delete board:{' '}
                {deleteError.message || 'Unknown error'}
              </div>
            )}

            <div className="buttons-bar split">
              <Button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant={Button.VARIANT.DESTRUCTIVE}
                onClick={handleDelete}
                loading={isDeleting}
                disabled={isDeleting}
              >
                Delete board
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};

SettingsModal.propTypes = {
  onSave: PropTypes.func,
  onDelete: PropTypes.func,
  onSetDefault: PropTypes.func,
  onSetIssuesStyle: PropTypes.func,
  isSettingsModalOpen: PropTypes.bool,
  setIsSettingsModalOpen: PropTypes.func,
  savedTitle: PropTypes.string,
  savedDescription: PropTypes.string,
  savedHideUnacknowledged: PropTypes.bool,
  savedShowStatusHistory: PropTypes.bool,
  savedStatusHistoryHours: PropTypes.number,
  savedAutoRefreshMinutes: PropTypes.number,
  savedIsDefault: PropTypes.bool,
  savedIssuesStyle: PropTypes.oneOf(['default', 'solid']),
  otherDefaultBoardTitle: PropTypes.string,
};

export default SettingsModal;
