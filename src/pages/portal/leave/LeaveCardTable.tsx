import { Icon } from '../../../components/ui/Icon';
import type { LedgerRow } from '../../../lib/leaveCredits';
import { daysText } from './shared';

interface LeaveCardTableProps {
  rows: LedgerRow[];
  /** Teachers' cards have Sick Leave columns only. */
  showVacation: boolean;
  /** Print layout: no actions and compact cells. */
  print?: boolean;
  onEditEntry?: (entryId: string) => void;
  onDeleteEntry?: (entryId: string) => void;
}

const cell = (value: number) => (value ? daysText(value) : '');
const COLUMNS = ['Earned', 'Used with pay', 'Balance', 'Without pay'];

/** The employee's leave card ledger. Manual rows can be edited when handlers are passed. */
export function LeaveCardTable({ rows, showVacation, print = false, onEditEntry, onDeleteEntry }: LeaveCardTableProps) {
  const manage = !print && Boolean(onEditEntry || onDeleteEntry);
  const groupCell = (label: string, className: string) => <th scope="colgroup" colSpan={4} className={className}>{label}</th>;

  return (
    <table className={print ? 'leave-card-table leave-card-print-table' : 'leave-card-table'}>
      <thead>
        <tr>
          <th scope="col" rowSpan={2}>Period</th>
          <th scope="col" rowSpan={2}>Particulars</th>
          {showVacation && groupCell('Vacation Leave', 'col-vl')}
          {groupCell('Sick Leave', 'col-sl')}
          <th scope="col" rowSpan={2}>Remarks</th>
          {manage && <th scope="col" rowSpan={2}><span className="sr-only">Actions</span></th>}
        </tr>
        <tr>
          {showVacation && COLUMNS.map((label) => <th scope="col" key={`vl-${label}`} className="col-vl num">{label}</th>)}
          {COLUMNS.map((label) => <th scope="col" key={`sl-${label}`} className="col-sl num">{label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.source}-${row.refId ?? index}-${row.date}`} className={row.source === 'manual' ? 'is-manual' : undefined}>
            <td className="nowrap">{row.period}</td>
            <td>{row.particulars}{row.source === 'manual' && !print && <span className="tag tag-muted leave-manual-tag">Manual</span>}</td>
            {showVacation && (
              <>
                <td className="col-vl num">{cell(row.vlEarned)}</td>
                <td className="col-vl num">{cell(row.vlUsed)}</td>
                <td className="col-vl num strong">{daysText(row.vlBalance)}</td>
                <td className="col-vl num">{cell(row.vlWithoutPay)}</td>
              </>
            )}
            <td className="col-sl num">{cell(row.slEarned)}</td>
            <td className="col-sl num">{cell(row.slUsed)}</td>
            <td className="col-sl num strong">{daysText(row.slBalance)}</td>
            <td className="col-sl num">{cell(row.slWithoutPay)}</td>
            <td>{row.remarks}</td>
            {manage && (
              <td>
                {row.source === 'manual' && row.refId && (
                  <div className="row-actions">
                    {onEditEntry && (
                      <button className="icon-button" type="button" onClick={() => onEditEntry(row.refId!)} title="Edit row">
                        <Icon name="edit" size={17} label={`Edit ${row.particulars}`} />
                      </button>
                    )}
                    {onDeleteEntry && (
                      <button className="icon-button icon-button-danger" type="button" onClick={() => onDeleteEntry(row.refId!)} title="Delete row">
                        <Icon name="trash" size={17} label={`Delete ${row.particulars}`} />
                      </button>
                    )}
                  </div>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
