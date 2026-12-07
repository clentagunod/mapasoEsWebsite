import { useEffect, useRef } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { LedgerRow } from '../../../lib/leaveCredits';
import { daysText } from './shared';

interface LeaveCardTableProps {
  rows: LedgerRow[];
  /** Teachers' cards have Sick Leave columns only. */
  showVacation: boolean;
  /** Print layout: no actions and compact cells. */
  print?: boolean;
  /** Application id whose row is highlighted and scrolled into view. */
  highlightRefId?: string;
  onEditEntry?: (entryId: string) => void;
  onDeleteEntry?: (entryId: string) => void;
}

const cell = (value: number) => (value ? daysText(value) : '');
const COLUMNS = ['Earned', 'Used with pay', 'Balance', 'Without pay'];
/** First column of a group: gets the heavier dividing line. */
const START = 'col-start';
const isHighlighted = (row: LedgerRow, refId: string | undefined) => Boolean(refId) && row.source === 'leave' && row.refId === refId;

/** The employee's leave card ledger. Manual rows can be edited when handlers are passed. */
export function LeaveCardTable({ rows, showVacation, print = false, highlightRefId, onEditEntry, onDeleteEntry }: LeaveCardTableProps) {
  const manage = !print && Boolean(onEditEntry || onDeleteEntry);
  const groupCell = (label: string, className: string) => <th scope="colgroup" colSpan={4} className={`${className} ${START}`}>{label}</th>;
  const highlightRow = useRef<HTMLTableRowElement>(null);
  const highlightIndex = print ? -1 : rows.findIndex((row) => isHighlighted(row, highlightRefId));

  // Bring the leave opened from the applications list into view once its row exists.
  useEffect(() => {
    if (highlightIndex < 0) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    highlightRow.current?.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
  }, [highlightRefId, highlightIndex >= 0]);

  return (
    <table className={print ? 'leave-card-table leave-card-print-table' : 'leave-card-table'}>
      <thead>
        <tr>
          <th scope="col" rowSpan={2}>Period</th>
          <th scope="col" rowSpan={2}>Particulars</th>
          {showVacation && groupCell('Vacation Leave', 'col-vl')}
          {groupCell('Sick Leave', 'col-sl')}
          <th scope="col" rowSpan={2} className={START}>Remarks</th>
          {manage && <th scope="col" rowSpan={2} className={START}><span className="sr-only">Actions</span></th>}
        </tr>
        <tr>
          {showVacation && COLUMNS.map((label, column) => <th scope="col" key={`vl-${label}`} className={`col-vl num${column ? '' : ` ${START}`}`}>{label}</th>)}
          {COLUMNS.map((label, column) => <th scope="col" key={`sl-${label}`} className={`col-sl num${column ? '' : ` ${START}`}`}>{label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const highlighted = highlightIndex >= 0 && isHighlighted(row, highlightRefId);
          const className = [row.source === 'manual' && 'is-manual', highlighted && 'is-highlighted'].filter(Boolean).join(' ') || undefined;
          return (
            <tr
              key={`${row.source}-${row.refId ?? index}-${row.date}`}
              className={className}
              ref={index === highlightIndex ? highlightRow : undefined}
              aria-current={index === highlightIndex ? 'true' : undefined}
            >
              <td className="nowrap">{row.period}</td>
              <td>{row.particulars}{row.source === 'manual' && !print && <span className="tag tag-muted leave-manual-tag">Manual</span>}</td>
              {showVacation && (
                <>
                  <td className={`col-vl num ${START}`}>{cell(row.vlEarned)}</td>
                  <td className="col-vl num">{cell(row.vlUsed)}</td>
                  <td className="col-vl num strong">{daysText(row.vlBalance)}</td>
                  <td className="col-vl num">{cell(row.vlWithoutPay)}</td>
                </>
              )}
              <td className={`col-sl num ${START}`}>{cell(row.slEarned)}</td>
              <td className="col-sl num">{cell(row.slUsed)}</td>
              <td className="col-sl num strong">{daysText(row.slBalance)}</td>
              <td className="col-sl num">{cell(row.slWithoutPay)}</td>
              <td className={START}>{row.remarks}</td>
              {manage && (
                <td className={START}>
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
          );
        })}
      </tbody>
    </table>
  );
}
