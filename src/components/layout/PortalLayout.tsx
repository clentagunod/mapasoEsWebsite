import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { portalPages, roleLabel, type PortalPage } from '../../config/portal';
import { useAuth } from '../../features/auth/AuthContext';
import { logout } from '../../features/auth/authService';
import { recordAuditEvent } from '../../lib/auditService';
import { googleDriveReady, loadGoogleIdentity } from '../../lib/googleDrive';
import { Brand } from '../ui/Brand';
import { Icon } from '../ui/Icon';
import { ZoomableImage } from '../ui/ZoomableImage';

function SidebarLink({ page }: { page: PortalPage }) {
  return (
    <NavLink to={`/portal/${page.path}`} end={page.path === ''} className="sidebar-link">
      <Icon name={page.icon} size={19} />
      <span>{page.label}</span>
    </NavLink>
  );
}

export function PortalLayout() {
  const state = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);

  // Load Google sign-in ahead of time so Drive consent opens directly from a click.
  useEffect(() => {
    if (googleDriveReady) void loadGoogleIdentity().catch(() => { /* Reported when Drive is used. */ });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (state.status !== 'signedIn') return null;
  const { profile } = state;
  const pages = portalPages.filter((page) => page.roles.includes(profile.role));
  const current = pages.find((page) => pathname.replace(/\/$/, '') === `/portal${page.path ? `/${page.path}` : ''}`);
  const initial = profile.displayName.trim().charAt(0).toUpperCase() || 'S';

  function handleLogout() {
    // Start the audit request while Firebase still has the signed-in user,
    // but never make signing out wait on the external Apps Script service.
    void recordAuditEvent('LOGOUT', { sheet: 'users', recordId: profile.uid });
    void logout();
  }

  return (
    <div className="portal">
      <a href="#portal-main" className="skip-link">Skip to content</a>
      <aside className={open ? 'sidebar open' : 'sidebar'} aria-label="Portal navigation">
        <div className="sidebar-top">
          <Brand />
          <button type="button" className="icon-button sidebar-close" onClick={() => setOpen(false)}>
            <Icon name="close" label="Close menu" />
          </button>
        </div>
        <nav className="sidebar-nav" aria-label="Portal">
          <p className="sidebar-label">Workspace</p>
          {pages.filter((page) => !page.utility).map((page) => <SidebarLink key={page.path} page={page} />)}
          <div className="sidebar-utilities">
            {pages.filter((page) => page.utility).map((page) => <SidebarLink key={page.path} page={page} />)}
            <Link to="/" className="sidebar-link">
              <Icon name="globe" size={19} />
              <span>Public website</span>
            </Link>
          </div>
        </nav>
      </aside>
      {open && <button type="button" className="sidebar-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}

      <div className="portal-body">
        <header className="portal-bar">
          <button type="button" className="icon-button portal-menu" aria-expanded={open} onClick={() => setOpen(true)}>
            <Icon name="menu" label="Open menu" />
          </button>
          <p className="portal-crumb">
            <span>Staff portal</span>
            {current && <><Icon name="chevronRight" size={14} /><strong>{current.label}</strong></>}
          </p>
          <div className="portal-account">
            {profile.photoURL
              ? <span className="avatar"><ZoomableImage src={profile.photoURL} alt={`Photo of ${profile.displayName}`} /></span>
              : <span className="avatar" aria-hidden="true">{initial}</span>}
            <span className="portal-account-name">
              <strong>{profile.displayName}</strong>
              <small>{roleLabel(profile.role)}</small>
            </span>
            <button type="button" className="icon-button portal-logout" onClick={handleLogout} title="Log out">
              <Icon name="logout" label="Log out" />
            </button>
          </div>
        </header>
        <main id="portal-main" className="portal-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <ScrollRestoration />
    </div>
  );
}
