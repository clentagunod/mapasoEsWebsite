import type { PropertyItem, PropertySettings, TransferType } from '../../../features/property/types';
import { formatDay } from '../../../lib/leaveCredits';
import { money, slashDate } from './propertyFormat';

interface PtrPrintProps {
  /** Items on one PTR. The header (from, to, date, type, reason) comes from the first. */
  items: PropertyItem[];
  settings: PropertySettings;
}

/**
 * Table rows, blank ones included. The sheet has 25 (rows 18–42), but at 5 mm each the form
 * then runs past one Letter or A4 page, so it keeps 15. More items keep extending the table.
 */
const MIN_ROWS = 15;
/** Lines under the reason, as on the sheet. */
const REASON_LINES = 4;
const blank = (value: string, width = '') => value || <span className={`prop-blank ${width}`} />;

/** Date Acquired, Property No., Description, Amount, Condition of PPE: widths of columns A–I of the sheet. */
const COLUMNS = ['14.9%', '19.2%', '38.7%', '12.6%', '14.6%'];
/** Transfer Type boxes in the sheet's order: down the first column, then the second. */
const TYPE_ORDER: TransferType[] = ['Donation', 'Relocate', 'Reassignment', 'Others'];

const describe = (item: PropertyItem) => [
  [item.article, item.description].filter(Boolean).join(', '),
  item.serialNo && `SN ${item.serialNo}`,
].filter(Boolean).join('; ');

/** Property Transfer Report (Appendix 76), laid out like the PROP TRANSFER sheet of disposal.xls. */
export function PtrPrint({ items, settings }: PtrPrintProps) {
  const transfer = items[0]!.transfer;
  const date = transfer.date ? formatDay(transfer.date) : '';
  const signers = [
    { role: 'Approved by:', name: settings.schoolHead.name, position: settings.schoolHead.position },
    { role: 'Released/Issued by:', name: transfer.from.name, position: transfer.from.position },
    { role: 'Received by:', name: transfer.to.name, position: transfer.to.position },
  ];
  return (
    <article className="prop-form prop-ptr">
      <p className="prop-appendix">Appendix 76</p>
      <h1 className="prop-title">Property Transfer Report</h1>
      <div className="prop-meta">
        <p>Entity Name : <strong>{blank(settings.entityName, 'prop-blank-wide')}</strong></p>
        <p>Fund Cluster : <strong>{blank(settings.fundCluster)}</strong></p>
      </div>

      <div className="prop-ptr-box prop-ptr-parties">
        <p>From Accountable Officer/Agency/Fund Cluster : <strong>{blank(transfer.from.name, 'prop-blank-wide')}</strong></p>
        <p>PTR No. : <strong>{blank(transfer.ptrNo)}</strong></p>
        <p>To Accountable Officer/Agency/Fund Cluster : <strong>{blank(transfer.to.name, 'prop-blank-wide')}</strong></p>
        <p>Date : <strong>{blank(date)}</strong></p>
      </div>

      <div className="prop-ptr-box prop-ptr-types">
        <p>Transfer Type: (check only one)</p>
        <ul>
          {TYPE_ORDER.map((type) => (
            <li key={type}>
              <span className="prop-check" aria-hidden="true">{transfer.type === type ? '✓' : ''}</span>
              <span className="sr-only">{transfer.type === type ? 'Checked: ' : ''}</span>
              {type === 'Others' ? <>Others (Specify) <span className="prop-ptr-specify">{transfer.typeOther}</span></> : type}
            </li>
          ))}
        </ul>
      </div>

      <table className="prop-table prop-ptr-table">
        <colgroup>{COLUMNS.map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
        <thead>
          <tr><th>Date Acquired</th><th>Property No.</th><th>Description</th><th>Amount</th><th>Condition of PPE</th></tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td className="center">{slashDate(item.acquiredOn)}</td>
              <td className="center">{item.propertyNo}</td>
              <td>{describe(item)}</td>
              <td className="num">{money(item.unitCost * item.quantity, true)}</td>
              <td className="center">{item.transfer.condition || item.condition}</td>
            </tr>
          ))}
          {Array.from({ length: Math.max(0, MIN_ROWS - items.length) }, (_, index) => (
            <tr key={`blank-${index}`} className="prop-empty-row">{Array.from({ length: 5 }, (_, cell) => <td key={cell} />)}</tr>
          ))}
        </tbody>
      </table>

      <div className="prop-ptr-box prop-ptr-reason">
        <p><strong>Reason for Transfer:</strong></p>
        <p className="prop-ptr-line">{transfer.reason}</p>
        {Array.from({ length: REASON_LINES }, (_, index) => <p key={index} className="prop-ptr-line" />)}
      </div>

      <table className="prop-ptr-signs">
        <colgroup><col style={{ width: '15%' }} /><col style={{ width: '27%' }} /><col style={{ width: '30%' }} /><col style={{ width: '28%' }} /></colgroup>
        <thead>
          <tr><th scope="col" />{signers.map(({ role }) => <th key={role} scope="col">{role}</th>)}</tr>
        </thead>
        <tbody>
          <tr className="prop-ptr-sign-space"><th scope="row">Signature :</th>{signers.map(({ role }) => <td key={role} />)}</tr>
          <tr><th scope="row">Printed Name :</th>{signers.map(({ role, name }) => <td key={role}><strong>{name}</strong></td>)}</tr>
          <tr><th scope="row">Designation :</th>{signers.map(({ role, position }) => <td key={role}>{position}</td>)}</tr>
          <tr><th scope="row">Date :</th>{signers.map(({ role }) => <td key={role}>{slashDate(transfer.date)}</td>)}</tr>
          <tr className="prop-ptr-spacer" aria-hidden="true"><td colSpan={4} /></tr>
        </tbody>
      </table>
    </article>
  );
}
