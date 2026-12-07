import React, { useRef } from 'react';
import PropTypes from 'prop-types';

import { Button } from 'nr1';

// "Upload JSON file…" button backed by a hidden file input — the keyboard- and
// screen-reader-friendly counterpart to dropping a file on the modal.
const BoardFileButton = ({ onFile, disabled, children }) => {
  const inputRef = useRef(null);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="board-file-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Clear so picking the same file again still fires onChange.
          e.target.value = '';
          if (file) onFile?.(file);
        }}
      />
      <Button
        variant={Button.VARIANT.TERTIARY}
        iconType={Button.ICON_TYPE.INTERFACE__OPERATIONS__IMPORT}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        {children || 'Upload JSON file…'}
      </Button>
    </>
  );
};

BoardFileButton.propTypes = {
  onFile: PropTypes.func,
  disabled: PropTypes.bool,
  children: PropTypes.node,
};

export default BoardFileButton;
