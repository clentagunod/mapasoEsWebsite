import { Link } from 'react-router';
import { Icon } from '../../../components/ui/Icon';
import { hasVacationLeave, leaveGroupLabel, type LeaveApplication, type LeaveGroup } from '../../../features/leave/types';
import { formatRange, type Balances } from '../../../lib/leaveCredits';
import { daysText, leaveTypeText, StatusTag } from './shared';

interface LeaveStatusPanelProps {
  staffUid: string;
  group: LeaveGroup;
  balances: Balances;
  /** This person's applications, newest first. */
  applications: LeaveApplication[];
  loading: boolean;
  error: string;
}

const RECENT = 5;

/** Leave balances and the latest applications, shown under a staff profile. */
export function LeaveStatusPanel({ staffUid, group, balances, applications, loading, error }: LeaveStatusPanelProps) {
  const cardLink = `/portal/hr-matters/leave-management?tab=cards&staff=${encodeURIComponent(staffUid)}`;
  const listLink = `/portal/hr-matters/leave-management?staff=${encodeURIComponent(staffUid)}`;
  const pending = applications.filter((item) => item.status === 'Pending').length;

  return (
    <section className="leave-status" aria-labelledby={`leave-status-${staffUid}`}>
      <header className="leave-status-header">
        <h3 id={`leave-status-${staffUid}`}>Leave status</h3>
        <span className="muted">{leaveGroupLabel(group)} form</span>
      </header>

      {error ? (
        <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>
      ) : loading ? (
        <p className="panel-empty"><span className="spinner spinner-small" aria-hidden="true" /> Loading leave records…</p>
      ) : (
        <>
          <dl className="leave-balances">
            {hasVacationLeave(group) && <div><dt>Vacation Leave</dt><dd>{daysText(balances.vl)}<small> days</small></dd></div>}
            <div><dt>Sick Leave</dt><dd>{daysText(balances.sl)}<small> days</small></dd></div>
            <div><dt>Pending</dt><dd>{pending}<small> application{pending === 1 ? '' : 's'}</small></dd></div>
          </dl>
          {applications.length ? (
            <ul className="leave-recent">
              {applications.slice(0, RECENT).map((item) => (
                <li key={item.id}>
                  <span className="leave-recent-text">
                    <strong>{leaveTypeText(item)}</strong>
                    <small>{item.inclusiveDates || formatRange(item.from, item.to)} · {daysText(item.days)} day(s)</small>
                  </span>
                  <StatusTag status={item.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="panel-empty">No leave applications yet.</p>
          )}
          <p className="leave-status-links">
            <Link to={listLink}>All applications</Link>
            <Link to={cardLink}>Leave card</Link>
          </p>
        </>
      )}
    </section>
  );
}
