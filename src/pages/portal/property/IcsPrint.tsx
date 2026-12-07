import type { PropertyItem, PropertySettings } from '../../../features/property/types';
import { money, slashDate } from './propertyFormat';

interface IcsPrintProps {
  item: PropertyItem;
  settings: PropertySettings;
}

const BLANK_ROWS = 14;

/** Inventory Custodian Slip (Appendix 59), laid out like the ICS sheet of properties.xlsx. */
export function IcsPrint({ item, settings }: IcsPrintProps) {
  const holder = item.holder.name ? item.holder : { name: item.returned.holder, position: '' };
  const date = slashDate(item.issuedOn);
  return (
    <article className="prop-form">
      <p className="prop-appendix">Appendix 59</p>
      <h1 className="prop-title">Inventory Custodian Slip</h1>
      <div className="prop-meta">
        <p>Entity Name : <strong>{settings.entityName || <span className="prop-blank prop-blank-wide" />}</strong></p>
        <p />
        <p>Fund Cluster : <strong>{settings.fundCluster || <span className="prop-blank" />}</strong></p>
        <p>ICS No : <strong>{item.documents.ics || item.icsNo || item.propertyNo}</strong></p>
      </div>
      <table className="prop-table">
        <colgroup>
          <col style={{ width: '9%' }} /><col style={{ width: '8%' }} /><col style={{ width: '11%' }} /><col style={{ width: '11%' }} />
          <col style={{ width: '32%' }} /><col style={{ width: '17%' }} /><col style={{ width: '12%' }} />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2}>Quantity</th><th rowSpan={2}>Unit</th><th colSpan={2}>Amount</th>
            <th rowSpan={2}>Description</th><th rowSpan={2}>Inventory Item No.</th><th rowSpan={2}>Estimated Useful Life</th>
          </tr>
          <tr><th>Unit Cost</th><th>Total Cost</th></tr>
        </thead>
        <tbody>
          <tr>
            <td className="center">{item.quantity}</td>
            <td className="center">{item.unit}</td>
            <td className="num">{money(item.unitCost, true)}</td>
            <td className="num">{money(item.unitCost * item.quantity, true)}</td>
            <td>
              <strong>{item.article}</strong>
              {item.description && <span className="prop-line">{item.description}</span>}
              {item.serialNo && <span className="prop-line">SN: {item.serialNo}</span>}
            </td>
            <td className="center">{item.propertyNo}</td>
            <td className="center">{item.usefulLife}</td>
          </tr>
          {Array.from({ length: BLANK_ROWS }, (_, index) => (
            <tr key={index} className="prop-empty-row"><td /><td /><td /><td /><td /><td /><td /></tr>
          ))}
        </tbody>
      </table>
      <table className="prop-table prop-sign-table">
        <tbody>
          <tr>
            <td className="half">
              <p>Received from:</p>
              <div className="prop-sign">
                <strong>{settings.custodian.name}</strong><small>Signature Over Printed Name</small>
                <span>{settings.custodian.position}</span><small>Position/Office</small>
                <span>{date}</span><small>Date</small>
              </div>
            </td>
            <td className="half">
              <p>Received by:</p>
              <div className="prop-sign">
                <strong>{holder.name}</strong><small>Signature Over Printed Name</small>
                <span>{holder.position}</span><small>Position/Office</small>
                <span>{date}</span><small>Date</small>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  );
}
