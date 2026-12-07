import React from 'react';
import PropTypes from 'prop-types';

import { SectionMessage } from 'nr1';

import { useBoardImportCheck } from '../../hooks';
import { summarizeBoard } from '../../utils';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// What an import will bring in (and, for a replace, what it changes), plus
// warnings for workloads that don't resolve here, KPI accounts the user can't
// query, and unsupported fields (`ignored`) that were dropped. `fromFile` adds
// a reminder that imported KPIs run NRQL.
const BoardImportSummary = ({ board, changes, ignored, fromFile = false }) => {
  const { loading, missingWorkloads, inaccessibleAccountIds } =
    useBoardImportCheck(board);
  if (!board) return null;
  const { workloadCount, kpiCount } = summarizeBoard(board);

  return (
    <div className="board-import-summary">
      <div className="import-counts">
        {plural(workloadCount, 'workload')} · {plural(kpiCount, 'KPI')}
      </div>

      {changes?.length > 0 && (
        <ul className="import-changes">
          {changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}

      {loading && <div className="import-checking">Checking workloads…</div>}

      {missingWorkloads.length > 0 && (
        <SectionMessage
          type={SectionMessage.TYPE.WARNING}
          title={`${plural(
            missingWorkloads.length,
            'workload'
          )} couldn’t be found`}
          description={`${missingWorkloads
            .map((w) => w.name || w.guid)
            .join(', ')}. ${
            missingWorkloads.length === 1 ? 'It' : 'They'
          } may have been deleted, or belong to an account you can’t access, so ${
            missingWorkloads.length === 1 ? 'its card' : 'their cards'
          } will be empty.`}
        />
      )}

      {inaccessibleAccountIds.length > 0 && (
        <SectionMessage
          type={SectionMessage.TYPE.WARNING}
          title="Some KPIs won’t show values"
          description={`They query ${
            inaccessibleAccountIds.length === 1 ? 'an account' : 'accounts'
          } you don’t have access to: ${inaccessibleAccountIds.join(', ')}.`}
        />
      )}

      {ignored?.length > 0 && (
        <SectionMessage
          type={SectionMessage.TYPE.WARNING}
          title={`${
            ignored.length === 1
              ? '1 field isn’t'
              : `${ignored.length} fields aren’t`
          } supported`}
          description={`${
            ignored.length === 1 ? 'It' : 'They'
          } will be ignored: ${ignored.join(', ')}`}
        />
      )}

      {fromFile && kpiCount > 0 && (
        <SectionMessage
          title="Imported KPIs run NRQL"
          description="KPI queries run as whoever views the board. If you didn’t create this file, check its queries before sharing the board."
        />
      )}
    </div>
  );
};

// A file that couldn't be imported, with the reasons.
export const BoardImportErrors = ({ errors, fileName }) =>
  errors?.length ? (
    <SectionMessage
      type={SectionMessage.TYPE.CRITICAL}
      title={fileName ? `Couldn’t import ${fileName}` : 'Couldn’t import file'}
      description={errors.join(' ')}
    />
  ) : null;

BoardImportErrors.propTypes = {
  errors: PropTypes.arrayOf(PropTypes.string),
  fileName: PropTypes.string,
};

BoardImportSummary.propTypes = {
  board: PropTypes.object,
  changes: PropTypes.arrayOf(PropTypes.string),
  ignored: PropTypes.arrayOf(PropTypes.string),
  fromFile: PropTypes.bool,
};

export default BoardImportSummary;
