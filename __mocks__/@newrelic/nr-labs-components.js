const React = require('react');

const FilterBar = ({ onChange, options }) =>
  React.createElement('div', {
    'data-testid': 'nr-labs-FilterBar',
    'data-option-count': options?.length ?? 0,
    onClick: () => onChange?.([]),
  });
FilterBar.displayName = 'FilterBar';

const NrqlEditor = ({ query }) =>
  React.createElement('div', { 'data-testid': 'nr-labs-NrqlEditor' }, query);
NrqlEditor.displayName = 'NrqlEditor';

module.exports = { FilterBar, NrqlEditor };
