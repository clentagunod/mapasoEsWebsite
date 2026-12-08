import { useEffect, useMemo, useState } from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import { useAuth } from '../../features/auth/AuthContext';
import {
  watchFolders, watchSubmissions,
  type DocumentFolder, type DocumentKind, type SubmissionRecord,
} from '../../lib/documentStore';
import { usePortalPreferences } from '../../lib/usePortalPreferences';

const TRACKED_KINDS: DocumentKind[] = ['school-reports', 'school-materials'];
const kindLabel = (kind: DocumentKind) => (kind === 'school-reports' ? 'School reports' : 'Learning materials');

/** Replaces one kind's rows in a combined list, so each live query can update independently. */
const mergeKind = <T extends { kind: DocumentKind }>(kind: DocumentKind, rows: T[]) => (current: T[]) =>
  [...current.filter((row) => row.kind !== kind), ...rows];

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function SubmissionTracker() {
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [folders, setFolders] = useState<DocumentFolder[]>([]);
  const [error, setError] = useState('');
  const auth = useAuth();
  const { preferences } = usePortalPreferences(auth.status === 'signedIn' ? auth.profile.uid : undefined);
  const recentCount = preferences.dashboardRecentCount;

  useEffect(() => {
    const onError = (err: Error) => setError(err.message);
    const stops = TRACKED_KINDS.flatMap((kind) => [
      watchSubmissions(kind, (rows) => setSubmissions(mergeKind(kind, rows)), onError),
      watchFolders(kind, (rows) => setFolders(mergeKind(kind, rows)), onError),
    ]);
    return () => stops.forEach((stop) => stop());
  }, []);

  const { active, deletedCount, contributors, bars, recent } = useMemo(() => {
    const active = submissions.filter((item) => !item.deletedAt);
    const groups = new Map<string, { label: string; count: number; type: string }>();
    for (const item of active) {
      const key = `${item.kind}:${item.folderId}`;
      const group = groups.get(key) ?? { label: item.folderName, count: 0, type: kindLabel(item.kind) };
      group.count++;
      groups.set(key, group);
    }
    return {
      active,
      deletedCount: submissions.length - active.length,
      contributors: new Set(active.map((item) => item.submittedBy)).size,
      bars: [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 6),
      recent: [...submissions].sort((a, b) => (b.deletedAt ?? b.submittedAt) - (a.deletedAt ?? a.submittedAt)).slice(0, recentCount),
    };
  }, [submissions, recentCount]);
  const maxCount = Math.max(1, ...bars.map((bar) => bar.count));

  const stats: { label: string; value: number; icon: IconName }[] = [
    { label: 'Files submitted', value: active.length, icon: 'file' },
    { label: 'Contributors', value: contributors, icon: 'users' },
    { label: 'Folders', value: folders.length, icon: 'folder' },
    { label: 'Files removed', value: deletedCount, icon: 'trash' },
  ];

  return (
    <div className="tracker">
      {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}

      <div className="stat-grid">
        {stats.map((stat) => (
          <article className="stat" key={stat.label}>
            <span className="stat-icon"><Icon name={stat.icon} size={18} /></span>
            <strong>{stat.value.toLocaleString()}</strong>
            <span>{stat.label}</span>
          </article>
        ))}
      </div>

      <div className="tracker-panels">
        <section className="panel">
          <header className="panel-header">
            <h3>Most active folders</h3>
          </header>
          {bars.length ? (
            <ul className="bar-list">
              {bars.map((bar) => (
                <li key={bar.label + bar.type}>
                  <div className="bar-label"><span>{bar.label}</span><small>{bar.type}</small></div>
                  <div className="bar-track"><span style={{ width: `${(bar.count / maxCount) * 100}%` }} /></div>
                  <strong>{bar.count}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="panel-empty">Folder activity appears once staff upload files.</p>
          )}
        </section>

        <section className="panel">
          <header className="panel-header">
            <h3>Recent activity</h3>
          </header>
          {recent.length ? (
            <ul className="activity-list">
              {recent.map((item) => {
                const deleted = Boolean(item.deletedAt);
                const timestamp = item.deletedAt ?? item.submittedAt;
                return (
                  <li key={item.id} className={deleted ? 'is-deleted' : undefined}>
                    <span className="activity-icon"><Icon name={deleted ? 'trash' : 'upload'} size={16} /></span>
                    <div>
                      <strong title={item.fileName}>{item.fileName}</strong>
                      <small>
                        {deleted ? `Removed by ${item.deletedByName || 'an administrator'}` : item.submittedByName} · {item.folderName}
                      </small>
                    </div>
                    <time dateTime={new Date(timestamp).toISOString()}>{dateFormat.format(timestamp)}</time>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="panel-empty">No files have been submitted yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}
