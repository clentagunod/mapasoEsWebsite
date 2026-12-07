import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { PublicLayout } from '../components/layout/PublicLayout';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { Loading } from '../components/ui/Loading';
import { StatusPage } from '../components/ui/StatusPage';
import NotFoundPage from '../pages/NotFoundPage';
import AboutPage from '../pages/public/AboutPage';
import AnnouncementsPage from '../pages/public/AnnouncementsPage';
import AwardsPage from '../pages/public/AwardsPage';
import HomePage from '../pages/public/HomePage';
import { PageTemplate } from '../components/ui/PageTemplate';
import WebsitesPage from '../pages/public/WebsitesPage';
import { portalPages, type PortalPage } from '../config/portal';

const publicRoutes: RouteObject[] = [
  { index: true, element: <HomePage /> },
  { path: 'about', element: <AboutPage /> },
  { path: 'about/:slug', element: <AboutPage /> },
  { path: 'websites', element: <WebsitesPage /> },
  { path: 'announcements', element: <AnnouncementsPage /> },
  { path: 'awards', element: <AwardsPage /> },
  { path: 'issuance', element: <PageTemplate title="Issuances" /> },
  { path: '*', element: <NotFoundPage /> },
];

/**
 * Every portal screen is code-split so Firebase and the portal UI never load
 * on public pages.
 */
function portalRoute(page: PortalPage): RouteObject {
  let lazy: RouteObject['lazy'];
  if (page.path === 'school-reports' || page.path === 'school-materials') {
    const kind = page.path;
    lazy = async () => {
      const { SchoolDocumentsPage } = await import('../pages/portal/SchoolDocumentsPage');
      return { Component: () => <SchoolDocumentsPage kind={kind} /> };
    };
  } else if (page.path === 'hr-matters/personnel-records') {
    lazy = async () => ({ Component: (await import('../pages/portal/HrMattersPage')).HrMattersPage });
  } else if (page.path === 'hr-matters/leave-management') {
    lazy = async () => ({ Component: (await import('../pages/portal/leave/LeaveManagementPage')).LeaveManagementPage });
  } else if (page.path === 'property-custodian') {
    lazy = async () => ({ Component: (await import('../pages/portal/property/PropertyCustodianPage')).PropertyCustodianPage });
  } else if (page.path === 'settings') {
    lazy = async () => ({ Component: (await import('../pages/portal/SettingsPage')).SettingsPage });
  } else if (page.path === 'feedback') {
    lazy = async () => ({ Component: (await import('../pages/portal/FeedbackPage')).FeedbackPage });
  } else {
    lazy = async () => ({ Component: (await import('./PortalRoot')).createPortalPage(page) });
  }
  return page.path ? { path: page.path, lazy } : { index: true, lazy };
}

/** A sidebar group has no screen: its URL opens the first child, and each child gets its own route. */
function portalRoutes(page: PortalPage): RouteObject[] {
  if (!page.children?.length) return [portalRoute(page)];
  return [
    { path: page.path, element: <Navigate to={`/portal/${page.children[0].path}`} replace /> },
    ...page.children.map(portalRoute),
  ];
}

const errorElement = (
  <StatusPage icon="alert" title="Something went wrong" message="The page could not be loaded. Check your connection and try again.">
    <a className="button" href={import.meta.env.BASE_URL}>Back to home</a>
  </StatusPage>
);

export const router = createBrowserRouter(
  [
    { path: '/', element: <ErrorBoundary><PublicLayout /></ErrorBoundary>, errorElement, children: publicRoutes },
    {
      // Loaded on demand: this branch contains Firebase.
      lazy: async () => ({ Component: (await import('./AuthShell')).default }),
      HydrateFallback: Loading,
      errorElement,
      children: [
        { path: '/login', lazy: async () => ({ Component: (await import('../pages/portal/LoginPage')).default }) },
        {
          path: '/portal',
          lazy: async () => ({ Component: (await import('./PortalRoot')).PortalRoot }),
          children: [
            ...portalPages.flatMap(portalRoutes),
            { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
);
