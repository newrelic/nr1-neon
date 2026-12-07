import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';

import { Button, HeadingText, SectionMessage } from 'nr1';

import Modal from '../modal';
import BoardFileButton from '../board-file-button';
import BoardImportSummary, { BoardImportErrors } from '../board-import-summary';
import JsonView from './json-view';
import { useFileDrop } from '../../hooks';
import {
  boardFileName,
  describeBoardChanges,
  downloadJson,
  findUnsupportedKeys,
  parseBoardFile,
  serializeBoard,
} from '../../utils';

// Full-screen view of a board's JSON: download it, or replace the board by
// dropping/uploading a board file. A valid file goes to a confirm step that
// lists what would change; `onReplace(content)` does the write (and owns undo).
const BoardJsonModal = ({ isOpen, setIsOpen, board, onReplace }) => {
  const [pending, setPending] = useState(null); // { board, fileName, ignored }
  const [importFailure, setImportFailure] = useState(null); // { errors, fileName }
  const [replaceError, setReplaceError] = useState(null);
  const [isReplacing, setIsReplacing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPending(null);
      setImportFailure(null);
      setReplaceError(null);
      setIsReplacing(false);
    }
  }, [isOpen]);

  const json = useMemo(
    () => (isOpen && board ? serializeBoard(board) : ''),
    [isOpen, board]
  );

  // The parsed export drives the highlighted view; `json` (the same thing as
  // text) is what's downloaded.
  const exported = useMemo(() => (json ? JSON.parse(json) : null), [json]);
  const unsupported = useMemo(
    () => (exported ? findUnsupportedKeys(exported) : []),
    [exported]
  );

  const close = useCallback(() => setIsOpen?.(false), [setIsOpen]);

  const download = useCallback(
    () => downloadJson(boardFileName(board?.title), json),
    [board, json]
  );

  const handleFile = useCallback(async (file) => {
    setImportFailure(null);
    setReplaceError(null);
    const { board: next, errors, ignored } = await parseBoardFile(file);
    if (!next) {
      setImportFailure({ errors, fileName: file.name });
      return;
    }
    setPending({ board: next, fileName: file.name, ignored });
  }, []);

  const { isDragging, dropHandlers } = useFileDrop(handleFile, {
    disabled: isReplacing,
  });

  const changes = useMemo(
    () => (pending ? describeBoardChanges(board || {}, pending.board) : []),
    [board, pending]
  );

  const handleReplace = useCallback(async () => {
    if (!pending) return;
    setReplaceError(null);
    setIsReplacing(true);
    try {
      const { error } = (await onReplace?.(pending.board)) || {};
      if (error) {
        setReplaceError(error);
        return;
      }
      close();
    } finally {
      setIsReplacing(false);
    }
  }, [pending, onReplace, close]);

  return (
    <Modal
      hidden={!isOpen}
      onClose={close}
      // border-box keeps the padding inside the viewport-wide frame; otherwise
      // it pushes the frame past the left edge of the screen.
      style={{
        '--modal-width': '100vw',
        '--modal-padding': '16px 32px',
        boxSizing: 'border-box',
      }}
    >
      <div className="board-json-modal" {...dropHandlers}>
        {isDragging && (
          <div className="file-drop-overlay">Drop to replace this board</div>
        )}

        {!pending ? (
          <>
            <HeadingText type={HeadingText.TYPE.HEADING_3}>
              Board JSON
            </HeadingText>
            <p className="board-json-hint">
              Download this board to back it up or recreate it elsewhere. To
              replace it, drop a board JSON file here or upload one.
            </p>

            <BoardImportErrors
              errors={importFailure?.errors}
              fileName={importFailure?.fileName}
            />

            {unsupported.length > 0 && (
              <SectionMessage
                type={SectionMessage.TYPE.WARNING}
                title={`${
                  unsupported.length === 1
                    ? '1 field on this board isn’t'
                    : `${unsupported.length} fields on this board aren’t`
                } supported`}
                description={`${
                  unsupported.length === 1 ? 'It’s' : 'They’re'
                } highlighted below, and will be dropped if this JSON is imported: ${unsupported.join(
                  ', '
                )}`}
              />
            )}

            {exported && <JsonView value={exported} />}

            <div className="buttons-bar split">
              <BoardFileButton onFile={handleFile} />
              <div className="right-buttons">
                <Button onClick={close}>Close</Button>
                <Button
                  variant={Button.VARIANT.PRIMARY}
                  iconType={Button.ICON_TYPE.INTERFACE__OPERATIONS__DOWNLOAD}
                  onClick={download}
                  disabled={!json}
                >
                  Download
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="board-json-confirm">
            <HeadingText type={HeadingText.TYPE.HEADING_3}>
              Replace this board?
            </HeadingText>
            <p className="confirm-text">
              <strong>{board?.title || 'This board'}</strong> will be replaced
              with the contents of <strong>{pending.fileName}</strong> for
              everyone with access to this account. You can undo this from the
              notification shown afterwards.
            </p>

            {changes.length === 0 ? (
              <SectionMessage
                title="Nothing to replace"
                description="This file matches the board; nothing would change."
              />
            ) : (
              <BoardImportSummary
                board={pending.board}
                changes={changes}
                ignored={pending.ignored}
                fromFile
              />
            )}

            <div>
              <Button
                variant={Button.VARIANT.TERTIARY}
                sizeType={Button.SIZE_TYPE.SMALL}
                iconType={Button.ICON_TYPE.INTERFACE__OPERATIONS__DOWNLOAD}
                onClick={download}
              >
                Download current version first
              </Button>
            </div>

            {replaceError && (
              <SectionMessage
                type={SectionMessage.TYPE.CRITICAL}
                title="Couldn’t replace board"
                description={replaceError.message || 'Unknown error'}
              />
            )}

            <div className="buttons-bar split">
              <Button onClick={() => setPending(null)} disabled={isReplacing}>
                Cancel
              </Button>
              <Button
                variant={Button.VARIANT.DESTRUCTIVE}
                onClick={handleReplace}
                loading={isReplacing}
                disabled={isReplacing || changes.length === 0}
              >
                Replace board
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

BoardJsonModal.propTypes = {
  isOpen: PropTypes.bool,
  setIsOpen: PropTypes.func,
  board: PropTypes.object,
  onReplace: PropTypes.func,
};

export default BoardJsonModal;
