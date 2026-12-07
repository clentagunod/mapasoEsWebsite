import { Icon, type IconName } from '../../../components/ui/Icon';
import { formatDay, toDay } from '../../../lib/leaveCredits';
import { REPORT_STATE_LABEL, type ReportCell, type ReportState } from '../../../lib/reportProgress';

const STATE_ICON: Record<ReportState, IconName> = { submitted: 'check', late: 'clock', pending: 'clock', missing: 'alert' };

/**
 * One required report and its state. Icon and word carry the state, so colour is
 * never the only cue. `detailed` also shows the due or upload date.
 */
export function ReportChip({ cell, detailed = false }: { cell: ReportCell; detailed?: boolean }) {
  const { folder, state, submittedAt } = cell;
  const when = submittedAt
    ? `uploaded ${formatDay(toDay(new Date(submittedAt)))}`
    : folder.dueDate ? `due ${formatDay(folder.dueDate)}` : 'no due date';
  return (
    <li className={`report-chip is-${state}`} title={`${folder.name}: ${REPORT_STATE_LABEL[state]}, ${when}`}>
      <Icon name={STATE_ICON[state]} size={14} />
      <span className="report-chip-name">{folder.name}</span>
      <span className="report-chip-state">{REPORT_STATE_LABEL[state]}</span>
      {detailed ? <small className="report-chip-when">{when}</small> : <span className="sr-only">, {when}</span>}
    </li>
  );
}
