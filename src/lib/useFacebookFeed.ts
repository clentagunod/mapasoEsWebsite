import { useCallback, useEffect, useState } from 'react';
import { loadFacebookFeed, type FacebookPost } from './facebookFeed';

export type FacebookFeedState =
  | { status: 'unconfigured' }
  | { status: 'loading' }
  | { status: 'ready'; posts: FacebookPost[] }
  | { status: 'error'; message: string };

const endpoint = import.meta.env.VITE_FACEBOOK_FEED_URL?.trim() || '';

/** Loads the latest Facebook posts once per mount, with a manual retry. */
export function useFacebookFeed(limit: number) {
  const [state, setState] = useState<FacebookFeedState>(endpoint ? { status: 'loading' } : { status: 'unconfigured' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!endpoint) return;
    setState({ status: 'loading' });
    const request = loadFacebookFeed(endpoint, limit);
    request.promise.then(
      (posts) => setState({ status: 'ready', posts }),
      (error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setState({ status: 'error', message: error instanceof Error ? error.message : 'The news feed is unavailable right now.' });
      },
    );
    return request.cancel;
  }, [limit, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, retry };
}
