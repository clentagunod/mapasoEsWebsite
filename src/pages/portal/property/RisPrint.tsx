import type { PropertyItem, PropertySettings } from '../../../features/property/types';
import { slashDate } from './propertyFormat';

interface RisPrintProps {
  item: PropertyItem;
  settings: PropertySettings;
}

/** Empty rows under the item, as on the RIS sheet. */
const BLANK_ROWS = 16;
const blank = (value: string, width = '') => value || <span className={`prop-blank ${width}`} />;

/** Requisition and Issue Slip (Appendix 63), laid out like the RIS sheet of properties.xlsx. */
export function RisPrint({ item, settings }: RisPrintProps) {
  const holder = item.holder.name ? item.holder : { name: item.returned.holder, position: '' };
  const date = slashDate(item.issuedOn);
  const signers = [
    { role: 'Requested by:', name: holder.name, position: holder.position },
    { role: 'Approved by:', name: settings.schoolHead.name, position: settings.schoolHead.position },
    { role: 'Issued by:', name: settings.custodian.name, position: settings.custodian.position },
    { role: 'Received by:', name: holder.name, position: holder.position },
  ];
  return (
    <article className="prop-form">
      <p className="prop-appendix">Appendix 63</p>
      <h1 className="prop-title">Requisition and Issue Slip</h1>
      <div className="prop-meta">
        <p>Entity Name : <strong>{blank(settings.entityName, 'prop-blank-wide')}</strong></p>
        <p>Fund Cluster : <strong>{blank(settings.fundCluster)}</strong></p>
        <p>Division : <strong>{blank(settings.division)}</strong></p>
        <p>Responsibility Center Code : <span className="prop-blank" /></p>
        <p>Office : <strong>{blank(settings.office)}</strong></p>
        <p>RIS No. : <strong>{blank(item.documents.ris)}</strong></p>
      </div>
      <table className="prop-table">
        <colgroup>
          <col style={{ width: '17%' }} /><col style={{ width: '8%' }} /><col style={{ width: '31%' }} /><col style={{ width: '9%' }} />
          <col style={{ width: '6%' }} /><col style={{ width: '6%' }} /><col style={{ width: '9%' }} /><col style={{ width: '14%' }} />
        </colgroup>
        <thead>
          <tr><th colSpan={4}>Requisition</th><th colSpan={2}>Stock Available?</th><th colSpan={2}>Issue</th></tr>
          <tr><th>Stock No.</th><th>Unit</th><th>Description</th><th>Quantity</th><th>Yes</th><th>No</th><th>Quantity</th><th>Remarks</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>{item.propertyNo}</td>
            <td className="center">{item.unit}</td>
            <td>{item.article}{item.description ? ` — ${item.description}` : ''}{item.serialNo ? ` (SN: ${item.serialNo})` : ''}</td>
            <td className="center">{item.quantity}</td>
            <td className="center">✓</td>
            <td />
            <td className="center">{item.quantity}</td>
            <td />
          </tr>
          {Array.from({ length: BLANK_ROWS }, (_, index) => (
            <tr key={index} className="prop-empty-row"><td /><td /><td /><td /><td /><td /><td /><td /></tr>
          ))}
          <tr><td colSpan={8} className="prop-purpose">Purpose: <strong>{settings.risPurpose}</strong></td></tr>
        </tbody>
      </table>
      <table className="prop-table prop-sign-table">
        <colgroup><col style={{ width: '16%' }} /><col /><col /><col /><col /></colgroup>
        <tbody>
          <tr><td />{signers.map((signer) => <td key={signer.role}><strong>{signer.role}</strong></td>)}</tr>
          <tr><td>Signature :</td>{signers.map((signer) => <td key={signer.role} className="prop-sign-space" />)}</tr>
          <tr><td>Printed Name :</td>{signers.map((signer) => <td key={signer.role} className="center"><strong>{signer.name}</strong></td>)}</tr>
          <tr><td>Designation :</td>{signers.map((signer) => <td key={signer.role} className="center">{signer.position}</td>)}</tr>
          <tr><td>Date :</td>{signers.map((signer) => <td key={signer.role} className="center">{date}</td>)}</tr>
        </tbody>
      </table>
    </article>
  );
}
