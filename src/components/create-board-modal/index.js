import React, { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';

import {
  Button,
  HeadingText,
  MultilineTextField,
  SectionMessage,
  TextField,
  useAccountStorageMutation,
  useUserQuery,
} from 'nr1';

import Modal from '../modal';
import BoardFileButton from '../board-file-button';
import BoardImportSummary, { BoardImportErrors } from '../board-import-summary';
import { useFileDrop } from '../../hooks';
import { BOARDS_STORE } from '../../constants';
import { buildBoardDoc, generateId, parseBoardFile } from '../../utils';

// Modal for creating a new board: title (required) + optional description.
// The board can start empty, from an uploaded/dropped board JSON file, or — when
// `template` (an existing board's content) is given — as a duplicate of another
// board. Writes a uuid-keyed document to the boards collection, then hands the
// new id back to the caller so it can open the board.
const CreateBoardModal = ({
  isOpen,
  accountId,
  onClose,
  onCreated,
  template,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [saveError, setSaveError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  // Content the new board starts from: { board, fileName?, ignored? } or null
  // for an empty board.
  const [imported, setImported] = useState(null);
  const [importFailure, setImportFailure] = useState(null); // { errors, fileName }
  const { data: user } = useUserQuery();
  const [write] = useAccountStorageMutation({
    actionType: useAccountStorageMutation.ACTION_TYPE.WRITE_DOCUMENT,
  });

  // Reset the form each time the modal opens (prefilled when duplicating).
  useEffect(() => {
    if (isOpen) {
      setTitle(template ? `Copy of ${template.title || 'Untitled board'}` : '');
      setDescription(template?.description || '');
      setImported(template ? { board: template } : null);
      setImportFailure(null);
      setSaveError(null);
      setIsSaving(false);
    }
  }, [isOpen, template]);

  const handleFile = useCallback(async (file) => {
    setImportFailure(null);
    const { board, errors, ignored } = await parseBoardFile(file);
    if (!board) {
      setImportFailure({ errors, fileName: file.name });
      return;
    }
    setImported({ board, fileName: file.name, ignored });
    setTitle(board.title || '');
    setDescription(board.description || '');
  }, []);

  const { isDragging, dropHandlers } = useFileDrop(handleFile, {
    disabled: isSaving || !!template,
  });

  const trimmedTitle = title.trim();
  const canSave = trimmedTitle.length > 0 && !isSaving;

  const handleSave = useCallback(async () => {
    if (!trimmedTitle) return;
    const id = generateId();
    const createdBy = user
      ? {
          id: user.id ?? null,
          name: user.name ?? null,
          email: user.email ?? null,
        }
      : null;
    setSaveError(null);
    setIsSaving(true);
    try {
      const content = {
        ...(imported?.board || { start: [], hideUnacknowledged: false }),
        title: trimmedTitle,
        description: description.trim(),
      };
      const { error } = await write({
        accountId,
        ...BOARDS_STORE,
        documentId: id,
        document: buildBoardDoc(content, { id, createdBy }),
      });
      if (error) {
        setSaveError(error);
        return;
      }
      onCreated?.(id);
    } finally {
      setIsSaving(false);
    }
  }, [trimmedTitle, description, imported, user, accountId, write, onCreated]);

  return (
    <Modal
      hidden={!isOpen}
      onClose={onClose}
      style={{ '--modal-width': '480px', '--modal-padding': '16px 32px' }}
    >
      <div className="create-board-modal" {...dropHandlers}>
        {isDragging && (
          <div className="file-drop-overlay">Drop to import this board</div>
        )}
        <HeadingText type={HeadingText.TYPE.HEADING_3}>
          {template ? 'Duplicate board' : 'New board'}
        </HeadingText>
        <div className="create-board-fields">
          <TextField
            label="Title"
            name="title"
            placeholder="e.g. Payments platform health"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <MultilineTextField
            label="Description"
            name="description"
            placeholder="Optional. What does this board cover?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {!template && (
          <div className="create-board-import">
            {imported ? (
              <div className="import-source">
                <span>
                  Importing <strong>{imported.fileName}</strong>
                </span>
                <Button
                  variant={Button.VARIANT.TERTIARY}
                  sizeType={Button.SIZE_TYPE.SMALL}
                  onClick={() => setImported(null)}
                  disabled={isSaving}
                >
                  Don&apos;t import
                </Button>
              </div>
            ) : (
              <div className="import-source">
                <span>Start from a board JSON file, or drop one here.</span>
                <BoardFileButton onFile={handleFile} disabled={isSaving} />
              </div>
            )}
            <BoardImportErrors
              errors={importFailure?.errors}
              fileName={importFailure?.fileName}
            />
          </div>
        )}
        {imported && (
          <BoardImportSummary
            board={imported.board}
            ignored={imported.ignored}
            fromFile={!template}
          />
        )}

        {saveError && (
          <SectionMessage
            type={SectionMessage.TYPE.CRITICAL}
            title="Couldn’t create board"
            description={saveError.message || 'Unknown error'}
          />
        )}
        <div className="buttons-bar">
          <Button onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type={Button.TYPE.PRIMARY}
            onClick={handleSave}
            loading={isSaving}
            disabled={!canSave}
          >
            {template ? 'Duplicate board' : 'Create board'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

CreateBoardModal.propTypes = {
  isOpen: PropTypes.bool,
  accountId: PropTypes.number,
  onClose: PropTypes.func,
  onCreated: PropTypes.func,
  // An existing board's content to duplicate; see `boardContent`.
  template: PropTypes.object,
};

export default CreateBoardModal;
