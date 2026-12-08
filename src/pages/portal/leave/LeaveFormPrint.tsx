import type { ReactNode } from 'react';
import { config } from '../../../config/config';
import {
  LEAVE_TYPE_BASIS, LEAVE_TYPES,
  type LeaveApplication, type LeaveSignatories, type SignatoryKey,
} from '../../../features/leave/types';
import { asset } from '../../../lib/asset';
import { formatDay, formatRange, signatoryChain } from '../../../lib/leaveCredits';
import { middleNameText } from '../../../lib/personName';
import { schoolName } from '../../../lib/school';
import { daysText } from './shared';

/**
 * "Republic of the Philippines / Department of Education / place" block used on
 * DepEd forms. The empty third column mirrors the logo column, so the text sits
 * on the page's center line, in line with the centered form title below it.
 */
export function DepEdFormHeader({ place }: { place: string }) {
  return (
    <header className="print-header">
      <img src={asset(config.deped.formLogo)} alt="" />
      <div className="print-header-text">
        <p>Republic of the Philippines</p>
        <p className="print-agency">Department of Education</p>
        {place && <p>{place}</p>}
      </div>
      <span aria-hidden="true" />
    </header>
  );
}

/** Name over a line, then position and role. Names print as entered, e.g. "…, EdD". */
export function SignatureBlock({ name, position, role }: { name: string; position: string; role?: string }) {
  return (
    <div className="print-signature">
      <strong>{name || ' '}</strong>
      <span>{position || ' '}</span>
      {role && <small>{role}</small>}
    </div>
  );
}

const Box = ({ checked }: { checked: boolean }) => <span className="cs6-box" aria-hidden="true">{checked ? '✓' : ''}</span>;

function Check({ checked, children }: { checked: boolean; children: ReactNode }) {
  return <p className="cs6-check"><Box checked={checked} /><span>{children}</span></p>;
}

const Line = ({ value, wide }: { value: string; wide?: boolean }) => <span className={wide ? 'cs6-line cs6-line-wide' : 'cs6-line'}>{value}</span>;

interface LeaveFormPrintProps {
  application: LeaveApplication;
  signatories: LeaveSignatories;
}

/** A blank ruled line the full width of its box, for handwritten text. */
const Rule = ({ value = '' }: { value?: string }) => <span className="cs6-rule">{value}</span>;

/**
 * CS Form No. 6 (Revised 2020), filled in from one application. Section 7.A is
 * left blank on purpose: the authorized officer certifies credits by hand.
 */
export function LeaveFormPrint({ application: app, signatories }: LeaveFormPrintProps) {
  const chain = signatoryChain(app.group, app.days);
  const signer = (key: SignatoryKey) => signatories[key];
  const name = app.staffNameParts;
  const othersText = app.type === 'Wellness Leave' ? `Wellness Leave (${LEAVE_TYPE_BASIS['Wellness Leave']})` : app.type === 'Others' ? app.othersType : '';
  const listedTypes = LEAVE_TYPES.filter((type) => type !== 'Wellness Leave' && type !== 'Others');
  const vacation = app.type === 'Vacation Leave' || app.type === 'Special Privilege Leave';
  const approved = app.status === 'Approved';
  const disapproved = app.status === 'Disapproved';

  return (
    <article className="cs6">
      <p className="cs6-formno"><strong>Civil Service Form No. 6</strong><br />Revised 2020</p>
      <DepEdFormHeader place={signatories.headerPlace} />
      <h1 className="cs6-title">Application for Leave</h1>

      <table className="cs6-table">
        <tbody>
          <tr>
            <td className="cs6-w40"><span className="cs6-label">1. Office/Department</span><strong className="cs6-value">{schoolName}</strong></td>
            <td colSpan={2}>
              <span className="cs6-label">2. Name</span>
              <div className="cs6-name">
                <span><small>(Last)</small><strong>{name.lastName.toUpperCase()}</strong></span>
                <span><small>(First)</small><strong>{name.firstName.toUpperCase()}</strong></span>
                <span><small>(Middle)</small><strong>{middleNameText(name)}</strong></span>
              </div>
            </td>
          </tr>
          <tr>
            <td><span className="cs6-label">3. Date of filing</span> <Line value={formatDay(app.dateFiled)} /></td>
            <td><span className="cs6-label">4. Position</span> <Line value={app.position} /></td>
            <td><span className="cs6-label">5. Salary</span> <Line value={app.salary} /></td>
          </tr>
        </tbody>
      </table>

      <h2 className="cs6-band">6. Details of application</h2>
      <table className="cs6-table">
        <tbody>
          <tr>
            <td className="cs6-half">
              <p className="cs6-label">6.A Type of leave to be availed of</p>
              {listedTypes.map((type) => (
                <Check key={type} checked={app.type === type}>{type} <small>({LEAVE_TYPE_BASIS[type]})</small></Check>
              ))}
              <Check checked={Boolean(othersText)}><em>Others:</em> <Line value={othersText} wide /></Check>
            </td>
            <td>
              <p className="cs6-label">6.B Details of leave</p>
              <p className="cs6-sub">In case of Vacation/Special Privilege Leave:</p>
              <Check checked={vacation && app.where === 'Within the Philippines'}>Within the Philippines <Line value={vacation && app.where === 'Within the Philippines' ? app.place : ''} /></Check>
              <Check checked={vacation && app.where === 'Abroad'}>Abroad (Specify) <Line value={vacation && app.where === 'Abroad' ? app.place : ''} /></Check>
              <p className="cs6-sub">In case of Sick Leave:</p>
              <Check checked={app.sickWhere === 'In Hospital'}>In Hospital (Specify Illness) <Line value={app.sickWhere === 'In Hospital' ? app.illness : ''} /></Check>
              <Check checked={app.sickWhere === 'Out Patient'}>Out Patient (Specify Illness) <Line value={app.sickWhere === 'Out Patient' ? app.illness : ''} /></Check>
              <p className="cs6-sub">In case of Special Leave Benefits for Women:</p>
              <p className="cs6-check">(Specify Illness) <Line value={app.womenIllness} wide /></p>
              <p className="cs6-sub">In case of Study Leave:</p>
              <Check checked={app.studyType === "Completion of Master's Degree"}>Completion of Master's Degree</Check>
              <Check checked={app.studyType === 'BAR/Board Examination Review'}>BAR/Board Examination Review</Check>
              <p className="cs6-sub">Other purpose:</p>
              <Check checked={app.otherPurpose === 'Monetization of Leave Credits'}>Monetization of Leave Credits</Check>
              <Check checked={app.otherPurpose === 'Terminal Leave'}>Terminal Leave</Check>
              {app.remarks && <p className="cs6-remarks"><strong>Remarks:</strong> {app.remarks}</p>}
            </td>
          </tr>
          <tr>
            <td>
              <p className="cs6-label">6.C Number of working days applied for</p>
              <p className="cs6-fill">{daysText(app.days)} DAY{app.days === 1 ? '' : 'S'}</p>
              <p className="cs6-label">Inclusive dates</p>
              <p className="cs6-fill">{app.inclusiveDates || formatRange(app.from, app.to)}</p>
            </td>
            <td>
              <p className="cs6-label">6.D Commutation</p>
              <Check checked={app.commutation === 'Not Requested'}>Not Requested</Check>
              <Check checked={app.commutation === 'Requested'}>Requested</Check>
              <SignatureBlock name={app.staffName.toUpperCase()} position="(Signature of Applicant)" />
            </td>
          </tr>
        </tbody>
      </table>

      <h2 className="cs6-band">7. Details of action on application</h2>
      <table className="cs6-table">
        <tbody>
          {/* 7.A and 7.B content, then their signatures in a row of their own so both lines align. */}
          <tr>
            <td className="cs6-half cs6-open-bottom">
              <p className="cs6-label">7.A Certification of leave credits</p>
              <p className="cs6-asof">As of <Line value="" /></p>
              <table className="cs6-credits">
                <thead>
                  <tr><th aria-label="Item" /><th scope="col">Vacation Leave</th><th scope="col">Sick Leave</th><th scope="col">Total</th></tr>
                </thead>
                <tbody>
                  {['Total Earned', 'Less this application', 'Balance'].map((row) => (
                    <tr key={row}><th scope="row">{row}</th><td /><td /><td /></tr>
                  ))}
                </tbody>
              </table>
            </td>
            <td className="cs6-open-bottom">
              <p className="cs6-label">7.B Recommendation</p>
              <Check checked={approved}>For approval</Check>
              <Check checked={disapproved}>For disapproval due to:</Check>
              <div className="cs6-rules">
                <Rule value={disapproved ? app.disapprovalReason : ''} />
                <Rule />
                <Rule />
              </div>
            </td>
          </tr>
          <tr>
            <td className="cs6-open-top">
              <SignatureBlock name={signer(chain.certify).name} position={signer(chain.certify).position} role="(Authorized Officer)" />
            </td>
            <td className="cs6-open-top">
              <SignatureBlock name={signer(chain.recommend).name} position={signer(chain.recommend).position} role="(Authorized Officer)" />
            </td>
          </tr>
          {/* 7.C, 7.D and the final signature share one box, as on the printed form. */}
          <tr>
            <td className="cs6-open-bottom">
              <p className="cs6-label">7.C Approved for:</p>
              <p className="cs6-check"><Line value={approved ? app.payDays : ''} /> days with pay</p>
              <p className="cs6-check"><Line value={approved ? app.noPayDays : ''} /> days without pay</p>
              <p className="cs6-check"><Line value={approved ? app.otherDays : ''} /> others (Specify)</p>
            </td>
            <td className="cs6-open-bottom">
              <p className="cs6-label">7.D Disapproved due to:</p>
              <p className="cs6-fill">{disapproved ? app.disapprovalReason : ''}</p>
            </td>
          </tr>
          <tr>
            <td colSpan={2} className="cs6-open-top cs6-final">
              <SignatureBlock name={signer(chain.approve).name} position={signer(chain.approve).position} role="(Authorized Official)" />
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  );
}
