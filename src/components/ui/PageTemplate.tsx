import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { usePageTitle } from '../../lib/usePageTitle';
import { Icon } from './Icon';
import { Placeholder } from './Placeholder';

interface Props {
  title: string;
  description?: string;
  /** Renders a breadcrumb back to the parent page. */
  parent?: { label: string; to: string };
  /** Optional controls shown beside the title (portal pages). */
  actions?: ReactNode;
  children?: ReactNode;
}

/** Standard page layout. Without children it shows a "to be added" placeholder. */
export function PageTemplate({ title, description, parent, actions, children }: Props) {
  usePageTitle(title);
  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header-inner">
          <div>
            {parent && (
              <Link className="breadcrumb" to={parent.to}>
                <Icon name="chevronLeft" size={16} /> {parent.label}
              </Link>
            )}
            <h1>{title}</h1>
            {description && <p className="lead">{description}</p>}
          </div>
          {actions && <div className="page-actions">{actions}</div>}
        </div>
      </header>
      <div className="page-body">
        {children ?? <Placeholder>Content for this page will be added soon.</Placeholder>}
      </div>
    </div>
  );
}
