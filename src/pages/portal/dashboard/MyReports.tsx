import { useMemo } from 'react';
import { Link } from 'react-router';
import { Icon } from '../../../components/ui/Icon';
import { today } from '../../../lib/leaveCredits';
import { reportProgress } from '../../../lib/reportProgress';
import { ReportChip } from './ReportChip';
import type { DashboardData } from './useDashboardData';

/** Staff dashboard: the signed-in person's required reports for the current period. */
export function MyReports({ data }: { data: DashboardData }) {
  const { people, folders, submissions, reportsLoading, reportsError } = data;
  const day = today();
  const mine = useMemo(() => reportProgress(folders, people, submissions, day).people[0], [folders, people, submissions, day]);

  if (reportsError) return <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{reportsError}</span></p>;
  if (reportsLoading) return <p className="panel-empty" role="status"><span className="spinner spinner-small" aria-hidden="true" /> Loading your reports…</p>;
  if (!mine) return <p className="panel-empty"><Icon name="check" size={18} /> No reports are required of you right now.</p>;

  return (
    <section className="panel my-reports" aria-labelledby="my-reports-title">
      <header className="panel-header">
        <h3 id="my-reports-title">{mine.turnedIn} of {mine.total} submitted</h3>
        <Link className="button button-small button-outline" to="/portal/school-reports"><Icon name="upload" size={16} /> Go to School Reports</Link>
      </header>
      <div className="bar-track" role="img" aria-label={`${mine.turnedIn} of ${mine.total} reports submitted`}>
        <span style={{ width: `${(mine.turnedIn / mine.total) * 100}%` }} />
      </div>
      <ul className="report-chips">{mine.cells.map((cell) => <ReportChip key={cell.folder.id} cell={cell} detailed />)}</ul>
    </section>
  );
}
