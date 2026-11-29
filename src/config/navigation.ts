import { config } from './config';

export interface NavItem {
  label: string;
  to: string;
  children?: { label: string; to: string }[];
}

/** Top navigation of the public site. */
export const publicNav: NavItem[] = [
  { label: 'Home', to: '/' },
  {
    label: 'About Us',
    to: '/about',
    children: config.aboutPages.map((p) => ({ label: p.label, to: `/about/${p.slug}` })),
  },
  { label: 'Announcements', to: '/announcements' },
  { label: 'Awards', to: '/awards' },
  { label: 'Issuances', to: '/issuance' },
  { label: 'Websites', to: '/websites' },
];
