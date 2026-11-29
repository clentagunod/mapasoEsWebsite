import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface Props {
  icon: IconName;
  title: string;
  message?: string;
  children?: ReactNode;
}

/** Full-width message for errors, missing pages, and access problems. */
export function StatusPage({ icon, title, message, children }: Props) {
  return (
    <div className="status-page" role="alert">
      <span className="status-icon"><Icon name={icon} size={28} /></span>
      <h1>{title}</h1>
      {message && <p>{message}</p>}
      {children && <div className="status-actions">{children}</div>}
    </div>
  );
}
