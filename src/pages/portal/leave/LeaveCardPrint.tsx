import { hasVacationLeave, leaveGroupLabel, type LeaveProfile, type LeaveSignatories } from '../../../features/leave/types';
import { formatDay, today, type LedgerRow } from '../../../lib/leaveCredits';
import { schoolName } from '../../../lib/school';
import { LeaveCardTable } from './LeaveCardTable';
import { DepEdFormHeader, SignatureBlock } from './LeaveFormPrint';
import type { LeavePerson } from './shared';

interface LeaveCardPrintProps {
  person: LeavePerson;
  profile: LeaveProfile;
  rows: LedgerRow[];
  signatories: LeaveSignatories;
}

/** The employee's leave card on landscape paper. */
export function LeaveCardPrint({ person, profile, rows, signatories }: LeaveCardPrintProps) {
  return (
    <article className="leave-card-print">
      <DepEdFormHeader place={signatories.headerPlace} />
      <h1 className="cs6-title">Employee's Leave Card</h1>
      <dl className="leave-card-print-meta">
        <div><dt>Name</dt><dd>{person.displayName.toUpperCase()}</dd></div>
        <div><dt>Position</dt><dd>{person.position || leaveGroupLabel(profile.group)}</dd></div>
        <div><dt>School</dt><dd>{schoolName}</dd></div>
        <div><dt>As of</dt><dd>{formatDay(today())}</dd></div>
      </dl>
      <LeaveCardTable rows={rows} showVacation={hasVacationLeave(profile.group)} print />
      <div className="leave-card-print-signers">
        <div><p>Prepared by:</p><SignatureBlock name={signatories.schoolAo.name} position={signatories.schoolAo.position} /></div>
        <div><p>Certified correct:</p><SignatureBlock name={signatories.schoolHead.name} position={signatories.schoolHead.position} /></div>
      </div>
    </article>
  );
}
