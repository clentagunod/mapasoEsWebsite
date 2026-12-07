import { useMemo } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from '../../../components/ui/Icon';
import type { EmploymentStatus } from '../../../features/personnel/types';
import { formatRange, today } from '../../../lib/leaveCredits';
import { onLeaveToday, pendingLeaveCount, statusCounts, workingUids } from '../../../lib/staffOverview';
import type { DashboardData } from './useDashboardData';

const STATUS_CARDS: { status: EmploymentStatus; label: string; icon: IconName }[] = [
  { status: 'Active', label: 'Active', icon: 'users' },
  { status: 'Returned to service', label: 'Returned to service', icon: 'undo' },
  { status: 'Resigned', label: 'Resigned', icon: 'logout' },
  { status: 'Transferred', label: 'Transferred', icon: 'transfer' },
  { status: 'Deceased', label: 'Deceased', icon: 'info' },
];

/** Admin dashboard: staff by employment status, who is on leave today, and pending leave. */
export function StaffOverview({ data }: { data: DashboardData }) {
  const { people, personnel, applications, staffLoading, staffError } = data;
  const day = today();
  const { counts, leave, pending } = useMemo(() => {
    const uids = people.map((person) => person.uid);
    return {
      counts: statusCounts(uids, personnel),
      leave: onLeaveToday(applications, day, workingUids(uids, personnel)),
      pending: pendingLeaveCount(applications),
    };
  }, [people, personnel, applications, day]);

  if (staffError) return <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{staffError}</span></p>;
  if (staffLoading) return <p className="panel-empty" role="status"><span className="spinner spinner-small" aria-hidden="true" /> Loading staff…</p>;

  return (
    <div className="staff-overview">
      <div className="stat-grid staff-stat-grid">
        {STATUS_CARDS.map(({ status, label, icon }) => (
          <article className="stat" key={status}>
            <span className="stat-icon"><Icon name={icon} size={18} /></span>
            <strong>{counts[status].toLocaleString()}</strong>
            <span>{label}</span>
          </article>
        ))}
        <article className="stat stat-accent">
          <span className="stat-icon"><Icon name="calendar" size={18} /></span>
          <strong>{leave.total}</strong>
          <span>On leave today</span>
        </article>
        <Link className="stat stat-link" to="/portal/hr-matters/leave-management">
          <span className="stat-icon"><Icon name="clock" size={18} /></span>
          <strong>{pending}</strong>
          <span>Leave pending <Icon name="arrowRight" size={14} /></span>
        </Link>
      </div>

      <details className="panel on-leave">
        <summary>
          <span className="on-leave-title"><Icon name="calendar" size={18} /> On leave today</span>
          <span className="on-leave-chips">
            {leave.byType.length
              ? leave.byType.map((group) => <span className="tag" key={group.type}>{group.type} · {group.people.length}</span>)
              : <span className="muted">No one</span>}
          </span>
          <Icon name="chevronDown" size={18} />
        </summary>
        {leave.byType.length ? (
          <div className="on-leave-groups">
            {leave.byType.map((group) => (
              <section key={group.type}>
                <h4>{group.type} <span className="count">{group.people.length}</span></h4>
                <ul>
                  {group.people.map((entry) => (
                    <li key={`${entry.uid}-${entry.from}`}>
                      <strong>{entry.name}</strong>
                      <small>{formatRange(entry.from, entry.to)}</small>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className="panel-empty">No approved leave covers today.</p>
        )}
      </details>
    </div>
  );
}
