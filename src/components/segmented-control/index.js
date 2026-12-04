import React from 'react';
import PropTypes from 'prop-types';

// A radio group drawn as a gray track with the selected option raised on a
// white chip. Options are { value, label }; onChange receives the new value.
const SegmentedControl = ({ options, value, onChange, ariaLabel }) => (
  <div className="segmented-control" role="radiogroup" aria-label={ariaLabel}>
    {options.map((opt) => (
      <button
        key={opt.value}
        type="button"
        role="radio"
        aria-checked={value === opt.value}
        className={`u-unstyledButton segmented-option${
          value === opt.value ? ' is-selected' : ''
        }`}
        onClick={() => onChange?.(opt.value)}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

SegmentedControl.propTypes = {
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
        .isRequired,
      label: PropTypes.node.isRequired,
    })
  ).isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func,
  ariaLabel: PropTypes.string,
};

export default SegmentedControl;
