import { Icon } from '../../../components/ui/Icon';
import { googleDriveReady } from '../../../lib/googleDrive';

/** Shown on document pages when the Google OAuth client ID is missing. */
export function DriveSetupNotice() {
  if (googleDriveReady) return null;
  return (
    <p className="alert alert-warning">
      <Icon name="alert" size={18} />
      <span>
        Google Drive access is not configured, so files cannot be opened or uploaded.
        {import.meta.env.DEV && <> Add <code>VITE_GOOGLE_CLIENT_ID</code> to <code>.env.local</code>.</>}
      </span>
    </p>
  );
}
