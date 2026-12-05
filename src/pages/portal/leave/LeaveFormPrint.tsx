import type { ReactNode } from 'react';
import { config } from '../../../config/config';
import {
  LEAVE_TYPE_BASIS, LEAVE_TYPES, hasVacationLeave,
  type LeaveApplication, type LeaveCardEntry, type LeaveProfile, type LeaveSignatories, type SignatoryKey,
} from '../../../features/leave/types';
import { asset } from '../../../lib/asset';
import { certifyCredits, formatDay, formatRange, signatoryChain } from '../../../lib/leaveCredits';
import { schoolName } from '../../../lib/school';
import { daysText } from './shared';

/** "Republic of the Philippines / Department of Education / place" block used on DepEd forms. */
export function DepEdFormHeader({ place }: { place: string }) {
  return (
    <header className="print-header">
      <img src={asset(config.deped.seal)} alt="" />
      <div>
        <p>Republic of the Philippines</p>
        <p className="print-agency">Department of Education</p>
        {place && <p>{place}</p>}
      </div>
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
  profile: LeaveProfile;
  applications: LeaveApplication[];
  entries: LeaveCardEntry[];
  signatories: LeaveSignatories;
}

/** CS Form No. 6 (Revised 2020), filled in from one application. */
export function LeaveFormPrint({ application: app, profile, applications, entries, signatories }: LeaveFormPrintProps) {
  const chain = signatoryChain(app.group, app.days);
  const signer = (key: SignatoryKey) => signatories[key];
  const credits = certifyCredits(app, profile, applications, entries);
  const showVl = hasVacationLeave(app.group);
  const othersText = app.type === 'Wellness Leave' ? `Wellness Leave (${LEAVE_TYPE_BASIS['Wellness Leave']})` : app.type === 'Others' ? app.othersType : '';
  const listedTypes = LEAVE_TYPES.filter((type) => type !== 'Wellness Leave' && type !== 'Others');
  const vacation = app.type === 'Vacation Leave' || app.type === 'Special Privilege Leave';
  const approved = app.status === 'Approved';
  const disapproved = app.status === 'Disapproved';
  const creditCell = (value: number, applies: boolean) => (applies ? daysText(value) : '');

  return (
    <article className="cs6">
      <p className="cs6-formno"><strong>Civil Service Form No. 6</strong><br />Revised 2020</p>
      <DepEdFormHeader place={signatories.headerPlace} />
      <h1 className="cs6-title">Application for Leave</h1>

      <table className="cs6-table">
        <tbody>
          <tr>
            <td className="cs6-w40"><span className="cs6-label">1. Office/Department</span><strong className="cs6-value">{schoolName}</strong></td>
            <td colSpan={2}><span className="cs6-label">2. Name</span><strong className="cs6-value">{app.staffName.toUpperCase()}</strong></td>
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
          <tr>
            <td className="cs6-half">
              <p className="cs6-label">7.A Certification of leave credits</p>
              <p className="cs6-center">As of <Line value={formatDay(credits.asOf)} /></p>
              <table className="cs6-credits">
                <thead><tr><th aria-label="Item" /><th scope="col">Vacation Leave</th><th scope="col">Sick Leave</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Total Earned</th><td>{creditCell(credits.vl.total, showVl)}</td><td>{creditCell(credits.sl.total, true)}</td></tr>
                  <tr><th scope="row">Less this application</th><td>{creditCell(credits.vl.less, showVl && credits.vl.less > 0)}</td><td>{creditCell(credits.sl.less, credits.sl.less > 0)}</td></tr>
                  <tr><th scope="row">Balance</th><td>{creditCell(credits.vl.balance, showVl)}</td><td>{creditCell(credits.sl.balance, true)}</td></tr>
                </tbody>
              </table>
              <SignatureBlock name={signer(chain.certify).name} position={signer(chain.certify).position} role="(Authorized Officer)" />
            </td>
            <td>
              <p className="cs6-label">7.B Recommendation</p>
              <Check checked={approved}>For approval</Check>
              <Check checked={disapproved}>For disapproval due to <Line value={disapproved ? app.disapprovalReason : ''} wide /></Check>
              <SignatureBlock name={signer(chain.recommend).name} position={signer(chain.recommend).position} role="(Authorized Officer)" />
            </td>
          </tr>
          <tr>
            <td>
              <p className="cs6-label">7.C Approved for:</p>
              <p className="cs6-check"><Line value={approved ? app.payDays : ''} /> days with pay</p>
              <p className="cs6-check"><Line value={approved ? app.noPayDays : ''} /> days without pay</p>
              <p className="cs6-check"><Line value={approved ? app.otherDays : ''} /> others (Specify)</p>
            </td>
            <td>
              <p className="cs6-label">7.D Disapproved due to:</p>
              <p className="cs6-fill">{disapproved ? app.disapprovalReason : ''}</p>
            </td>
          </tr>
        </tbody>
      </table>
      <div className="cs6-final">
        <SignatureBlock name={signer(chain.approve).name} position={signer(chain.approve).position} role="(Authorized Official)" />
      </div>
    </article>
  );
}
