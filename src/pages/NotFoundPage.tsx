import { Link } from 'react-router';
import { StatusPage } from '../components/ui/StatusPage';
import { usePageTitle } from '../lib/usePageTitle';

export default function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <StatusPage icon="mapPin" title="Page not found" message="The page you are looking for may have moved or no longer exists.">
      <Link to="/" className="button">Back to home</Link>
    </StatusPage>
  );
}
