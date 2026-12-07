import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../../../components/ui/Icon';
import { formatDay, today } from '../../../lib/leaveCredits';
import { personnelOf } from '../../../lib/personnelStore';
import { percent, reportProgress, type PersonProgress } from '../../../lib/reportProgress';
import { isWorking } from '../../../features/personnel/types';
import { ReportChip } from './ReportChip';
import type { DashboardData } from './useDashboardData';

type SortKey = 'least' | 'name';
const SORTS: Record<SortKey, (a: PersonProgress, b: PersonProgress) => number> = {
  least: (a, b) => a.turnedIn / a.total - b.turnedIn / b.total || a.person.displayName.localeCompare(b.person.displayName),
  name: (a, b) => a.person.displayName.localeCompare(b.person.displayName),
};

/** Admin dashboard: submission rate of required School Reports and each employee's progress. */
export function ReportProgressPanel({ data }: { data: DashboardData }) {
  const { people, personnel, folders, submissions, reportsLoading, reportsError, staffLoading } = data;
  const [sort, setSort] = useState<SortKey>('least');
  const day = today();
  const progress = useMemo(() => {
    // Only people still working at the school are expected to submit.
    const working = people.filter((person) => isWorking(personnelOf(personnel, person.uid).status));
    return reportProgress(folders, working, submissions, day);
  }, [people, personnel, folders, submissions, day]);
  const rows = useMemo(() => [...progress.people].sort(SORTS[sort]), [progress.people, sort]);

  if (reportsError) return <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{reportsError}</span></p>;
  if (reportsLoading || staffLoading) return <p className="panel-empty" role="status"><span className="spinner spinner-small" aria-hidden="true" /> Loading reports…</p>;
  if (!progress.reports.length) {
    return (
      <p className="panel-empty">
        <Icon name="info" size={18} />
        <span>No required reports yet. In <Link to="/portal/school-reports">School Reports</Link>, edit a folder and tick “Required report”.</span>
      </p>
    );
  }

  return (
    <div className="report-progress">
      <section className="panel" aria-labelledby="submission-rate-title">
        <header className="panel-header">
          <h3 id="submission-rate-title">Submission rate</h3>
        </header>
        <div className="rate-summary">
          <strong className="rate-value">{percent(progress.rate)}</strong>
          <div className="rate-text">
            <div className="bar-track" role="img" aria-label={`${percent(progress.rate)} submitted`}>
              <span style={{ width: `${progress.rate * 100}%` }} />
            </div>
            <p className="muted">
              {progress.turnedIn} of {progress.expected} submitted{progress.late ? ` · ${progress.late} late` : ''}
            </p>
          </div>
        </div>
        <ul className="bar-list rate-list">
          {progress.reports.map(({ folder, expected, turnedIn, late }) => (
            <li key={folder.id}>
              <div className="bar-label">
                <span>{folder.name}</span>
                <small>{folder.dueDate ? `Due ${formatDay(folder.dueDate)}` : 'No due date'}{late ? ` · ${late} late` : ''}</small>
              </div>
              <div className="bar-track"><span style={{ width: `${expected ? (turnedIn / expected) * 100 : 0}%` }} /></div>
              <strong>{turnedIn}/{expected}</strong>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-labelledby="employee-progress-title">
        <header className="panel-header employee-progress-header">
          <h3 id="employee-progress-title">Progress per employee</h3>
          <label className="field employee-sort">
            <span className="sr-only">Sort employees</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
              <option value="least">Least complete first</option>
              <option value="name">By name</option>
            </select>
          </label>
        </header>
        {rows.length ? (
          <ul className="employee-progress">
            {rows.map((row) => (
              <li key={row.person.uid}>
                <div className="employee-progress-head">
                  <div className="employee-progress-name">
                    <strong>{row.person.displayName}</strong>
                    {row.person.position && <small>{row.person.position}</small>}
                  </div>
                  <div className="bar-track" role="img" aria-label={`${row.turnedIn} of ${row.total} reports submitted`}>
                    <span style={{ width: `${(row.turnedIn / row.total) * 100}%` }} />
                  </div>
                  <span className="employee-progress-count">{row.turnedIn}/{row.total}</span>
                </div>
                <ul className="report-chips">{row.cells.map((cell) => <ReportChip key={cell.folder.id} cell={cell} />)}</ul>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel-empty">No working staff are expected to submit these reports.</p>
        )}
      </section>
    </div>
  );
}
