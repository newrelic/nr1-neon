import React from 'react';
import PropTypes from 'prop-types';

import { BOARD_FILE_SCHEMA, childSchema } from '../../utils';

const INDENT = '  ';

const UNKNOWN_KEY_HINT =
  'Not a supported board field. It will be ignored when this JSON is imported.';

// Leaf value with a type-based token class.
const renderScalar = (v) => {
  let type = 'null';
  if (typeof v === 'string') type = 'string';
  else if (typeof v === 'number') type = 'number';
  else if (typeof v === 'boolean') type = 'boolean';
  return <span className={`json-${type}`}>{JSON.stringify(v)}</span>;
};

const punct = (text) => <span className="json-punct">{text}</span>;

// Render `value` exactly as JSON.stringify(value, null, 2) would, so the text a
// user selects and copies matches the downloaded file byte-for-byte. Keys are
// classed from the board schema; unsupported ones (and everything under them)
// are flagged. `schema` is null below an unsupported key.
const renderValue = (value, schema, depth, path) => {
  if (value === null || typeof value !== 'object') return renderScalar(value);

  const isArray = Array.isArray(value);
  const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);
  const [open, close] = isArray ? ['[', ']'] : ['{', '}'];
  if (entries.length === 0) return punct(`${open}${close}`);

  const pad = INDENT.repeat(depth + 1);
  return (
    <>
      {punct(open)}
      {'\n'}
      {entries.map(([k, v], i) => {
        const childPath = `${path}/${k}`;
        const comma = i < entries.length - 1 ? punct(',') : null;
        if (isArray) {
          const itemSchema =
            schema?.kind === 'array' ? schema.item : schema && { kind: 'leaf' };
          return (
            <React.Fragment key={childPath}>
              {pad}
              {renderValue(v, itemSchema, depth + 1, childPath)}
              {comma}
              {'\n'}
            </React.Fragment>
          );
        }
        const { keyType, schema: next } = schema
          ? childSchema(schema, k)
          : { keyType: 'ignored', schema: null };
        const keyNode = (
          <span
            className={`json-key json-key-${keyType}`}
            title={keyType === 'unknown' ? UNKNOWN_KEY_HINT : undefined}
          >
            {JSON.stringify(k)}
          </span>
        );
        const body = (
          <>
            {keyNode}
            {punct(': ')}
            {renderValue(v, next, depth + 1, childPath)}
          </>
        );
        return (
          <React.Fragment key={childPath}>
            {pad}
            {keyType === 'unknown' ? (
              <span className="json-unsupported">{body}</span>
            ) : (
              body
            )}
            {comma}
            {'\n'}
          </React.Fragment>
        );
      })}
      {INDENT.repeat(depth)}
      {punct(close)}
    </>
  );
};

// Select all text inside `el`.
const selectContents = (el) => {
  if (!el) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
};

// Read-only, syntax-highlighted board JSON. Focusable so Cmd/Ctrl+A selects
// just the JSON (not the whole page) for copying by hand — the clipboard API
// isn't available inside the nerdlet iframe.
const JsonView = ({ value, schema = BOARD_FILE_SCHEMA }) => {
  const selectAll = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      selectContents(e.currentTarget);
    }
  };

  return (
    <pre
      className="board-json-source"
      aria-label="Board JSON"
      aria-readonly="true"
      role="textbox"
      aria-multiline="true"
      tabIndex={0}
      onKeyDown={selectAll}
    >
      <code>{renderValue(value, schema, 0, '')}</code>
    </pre>
  );
};

JsonView.propTypes = {
  value: PropTypes.any,
  schema: PropTypes.object,
};

export default JsonView;
