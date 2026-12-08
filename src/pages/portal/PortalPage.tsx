import { Icon } from '../../components/ui/Icon';
import { PageTemplate } from '../../components/ui/PageTemplate';
import { Placeholder } from '../../components/ui/Placeholder';
import { roleLabel, type PortalPage as PortalPageInfo } from '../../config/portal';
import { useAuth } from '../../features/auth/AuthContext';
import type { UserProfile } from '../../features/auth/types';
import { usePageTitle } from '../../lib/usePageTitle';
import { MyReports } from './dashboard/MyReports';
import { ReportProgressPanel } from './dashboard/ReportProgressPanel';
import { StaffOverview } from './dashboard/StaffOverview';
import { useDashboardData } from './dashboard/useDashboardData';
import { SubmissionTracker } from './SubmissionTracker';

function greeting(date: Date) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function Dashboard() {
  usePageTitle('Dashboard');
  const auth = useAuth();
  if (auth.status !== 'signedIn') return null;
  return <DashboardContent profile={auth.profile} />;
}

function DashboardContent({ profile }: { profile: UserProfile }) {
  const isAdmin = profile.role === 'school_admin' || profile.role === 'developer';
  const data = useDashboardData(profile, isAdmin);
  const now = new Date();
  const firstName = profile.displayName.trim().split(/\s+/)[0] || 'there';

  return (
    <div className="dashboard">
      <header className="dashboard-hero">
        <div>
          <p className="dashboard-date">
            <Icon name="calendar" size={16} />
            {now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
          </p>
          <h1>{greeting(now)}, {firstName}</h1>
          <p>Signed in as {roleLabel(profile.role).toLowerCase()}.</p>
        </div>
      </header>

      {isAdmin ? (
        <>
          <section className="dashboard-section" aria-labelledby="staff-title">
            <div className="section-title">
              <h2 id="staff-title">Staff</h2>
              <p>Employment status, who is on leave today, and applications waiting for action.</p>
            </div>
            <StaffOverview data={data} />
          </section>
          <section className="dashboard-section" aria-labelledby="reports-title">
            <div className="section-title">
              <h2 id="reports-title">Required reports</h2>
              <p>Submissions to required School Reports folders for the current period.</p>
            </div>
            <ReportProgressPanel data={data} />
          </section>
        </>
      ) : (
        <section className="dashboard-section" aria-labelledby="my-reports-section">
          <div className="section-title">
            <h2 id="my-reports-section">My required reports</h2>
            <p>Reports you need to upload to School Reports for the current period.</p>
          </div>
          <MyReports data={data} />
        </section>
      )}

      <section className="dashboard-section" aria-labelledby="tracker-title">
        <div className="section-title">
          <h2 id="tracker-title">Submission tracker</h2>
          <p>School reports and learning materials activity across all folders.</p>
        </div>
        <SubmissionTracker />
      </section>
    </div>
  );
}

/** Portal landing page and placeholders for sections that have no screen yet. */
export function PortalPage({ page }: { page: PortalPageInfo }) {
  if (page.path === '') return <Dashboard />;
  return (
    <PageTemplate title={page.label} description={page.description}>
      <Placeholder icon={page.icon} title="Coming soon">This section is being prepared and will be available in a future update.</Placeholder>
    </PageTemplate>
  );
}
