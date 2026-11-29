import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface Props {
  children: ReactNode;
  title?: string;
  icon?: IconName;
}

/** Empty state used wherever content has not been added yet. */
export function Placeholder({ children, title, icon = 'info' }: Props) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon"><Icon name={icon} /></span>
      <div>
        {title && <h2>{title}</h2>}
        <p>{children}</p>
      </div>
    </div>
  );
}
