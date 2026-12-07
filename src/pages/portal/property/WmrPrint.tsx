import { isSale, type PropertyItem, type PropertySettings } from '../../../features/property/types';
import { formatDay, today } from '../../../lib/leaveCredits';
import { money, slashDate, wmrSummary } from './propertyFormat';

interface WmrPrintProps {
  items: PropertyItem[];
  settings: PropertySettings;
}

/** Numbered rows on the sheet; more items keep extending the table. */
const MIN_ROWS = 10;
const blank = (value: string, width = '') => value || <span className={`prop-blank ${width}`} />;

/** Item, quantity, unit, description and Record of Sales (No., Date, Amount): widths of columns A–I of the WMR sheet. */
const COLUMNS = ['8.2%', '12.4%', '12%', '27.1%', '13.6%', '12.4%', '14.3%'];

const describe = (item: PropertyItem) => [
  [item.article, item.description].filter(Boolean).join(', '),
  item.propertyNo && `Property No. ${item.propertyNo}`,
  item.serialNo && `SN ${item.serialNo}`,
].filter(Boolean).join('; ');

/** Waste Materials Report (Appendix 65), laid out like the WMR sheet of disposal.xls. */
export function WmrPrint({ items, settings }: WmrPrintProps) {
  const { rows, total, numbers, agencies } = wmrSummary(items);
  const certificate = [
    { label: 'Destroyed', numbers: numbers.Destroyed },
    { label: 'Sold at private sale', numbers: numbers['Sold at private sale'] },
    { label: 'Sold at public auction', numbers: numbers['Sold at public auction'] },
  ];
  return (
    <article className="prop-form prop-wmr">
      <p className="prop-appendix">Appendix 65</p>
      <h1 className="prop-title">Waste Materials Report</h1>
      <div className="prop-meta">
        <p>Entity Name : <strong>{blank(settings.entityName, 'prop-blank-wide')}</strong></p>
        <p>Fund Cluster : <strong>{blank(settings.fundCluster)}</strong></p>
      </div>

      <div className="prop-wmr-band">
        <p>Place of Storage : <strong>{blank(settings.storagePlace, 'prop-blank-wide')}</strong></p>
        <p>Date : <strong>{formatDay(today())}</strong></p>
        <p className="prop-wmr-section">Items for Disposal</p>
      </div>
      <table className="prop-table prop-wmr-table">
        <colgroup>{COLUMNS.map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
        <thead>
          <tr>
            <th rowSpan={3}>Item</th><th rowSpan={3}>Quantity</th><th rowSpan={3}>Unit</th><th rowSpan={3}>Description</th>
            <th colSpan={3}>Record of Sales</th>
          </tr>
          <tr><th colSpan={3} className="prop-wmr-sub">Official Receipt</th></tr>
          <tr><th className="prop-wmr-sub">No.</th><th className="prop-wmr-sub">Date</th><th className="prop-wmr-sub">Amount</th></tr>
        </thead>
        <tbody>
          {rows.map(({ no, item, quantity }) => {
            const sale = isSale(item.disposal.method);
            return (
              <tr key={item.id}>
                <td className="center">{no}</td>
                <td className="center">{quantity}</td>
                <td className="center">{item.unit}</td>
                <td>{describe(item)}</td>
                <td className="center">{sale ? item.disposal.orNo : ''}</td>
                <td className="center">{sale ? slashDate(item.disposal.orDate) : ''}</td>
                <td className="num">{sale ? money(item.disposal.amount, true) : ''}</td>
              </tr>
            );
          })}
          {Array.from({ length: Math.max(0, MIN_ROWS - rows.length) }, (_, index) => (
            <tr key={`blank-${index}`} className="prop-empty-row">
              <td className="center">{rows.length + index + 1}</td>
              {Array.from({ length: 6 }, (_, cell) => <td key={cell} />)}
            </tr>
          ))}
          <tr className="prop-wmr-total">
            <td /><td /><td />
            <td className="center"><strong>TOTAL</strong></td>
            <td /><td />
            <td className="num"><strong>{money(total, true)}</strong></td>
          </tr>
        </tbody>
      </table>

      <section className="prop-wmr-box" aria-label="Signatures and certificate of inspection">
        <div className="prop-wmr-pair">
          <div>
            <span>Certified Correct :</span>
            <div className="prop-sign"><strong>{settings.custodian.name}</strong><small>Signature over Printed Name of Supply and/or Property Custodian</small></div>
          </div>
          <div>
            <span>Disposal Approved :</span>
            <div className="prop-sign"><strong>{settings.schoolHead.name}</strong><small>Signature over Printed Name of Head of Agency/Entity or his/her Authorized Representative</small></div>
          </div>
        </div>

        <p className="prop-wmr-section">Certificate of Inspection</p>
        <p className="prop-wmr-cert">I hereby certify that the property enumerated above was disposed of as follows:</p>
        <ul className="prop-wmr-methods">
          {certificate.map(({ label, numbers: list }) => (
            <li key={label}>Item <span className="prop-wmr-fill">{list}</span> {label}</li>
          ))}
          <li>
            Item <span className="prop-wmr-fill">{numbers['Transferred without cost']}</span> Transferred without cost to{' '}
            <span className="prop-wmr-agency">{agencies || '(Name of the Agency/Entity)'}</span>
          </li>
        </ul>

        <div className="prop-wmr-pair prop-wmr-witness">
          <div>
            <span>Certified Correct :</span>
            <div className="prop-sign"><strong /><small>Signature over Printed Name of Inspection Officer</small></div>
          </div>
          <div>
            <span>Witness to Disposal :</span>
            <div className="prop-sign"><strong /><small>Signature over Printed Name of Witness</small></div>
          </div>
        </div>
      </section>
    </article>
  );
}
