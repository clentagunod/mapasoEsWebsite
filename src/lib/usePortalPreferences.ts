import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_PREFERENCES, type PortalPreferences } from '../features/auth/types';
import { savePreferences, watchPreferences } from './userStore';

/**
 * The signed-in user's live portal preferences. The defaults apply while
 * loading, when nothing is saved yet, and if the read fails, because
 * preferences must never block portal work.
 */
export function usePortalPreferences(uid: string | undefined) {
  const [preferences, setPreferences] = useState<PortalPreferences>(DEFAULT_PREFERENCES);
  const [loading, setLoading] = useState(Boolean(uid));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!uid) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      return watchPreferences(uid, (item) => { setPreferences(item); setLoading(false); setError(''); }, (err) => {
        setError(err.message || 'Could not load your preferences.');
        setLoading(false);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your preferences.');
      setLoading(false);
      return undefined;
    }
  }, [uid]);

  const save = useCallback(async (next: PortalPreferences) => {
    if (!uid) throw new Error('Your session has expired. Sign in again.');
    await savePreferences(uid, next);
  }, [uid]);

  return { preferences, loading, error, save };
}
