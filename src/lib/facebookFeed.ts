/**
 * Reads the school's latest Facebook posts from the FacebookFeed Apps Script
 * (gscripts/FacebookFeed.gs). The script holds the Page access token, so the
 * browser never sees it. Apps Script responses are opaque to fetch, so this
 * uses a one-off JSONP request. See FACEBOOK-SETUP.md.
 */

import { randomUUID } from './randomId';

export interface FacebookPost {
  id: string;
  /** First line of the post, when it is short enough to be a headline. */
  headline: string | null;
  /** A "By …" / "Photos by …" line near the top of the post. */
  byline: string | null;
  /** The rest of the post text, with line breaks kept. */
  body: string;
  createdTime: Date | null;
  permalinkUrl: string;
  picture: string | null;
  caption: string | null;
}

const REQUEST_TIMEOUT_MS = 15000;
const HEADLINE_MAX_LENGTH = 120;
const BYLINE_PATTERN = /^(?:by|written by|words by|story by|photos? by|photo credits?)\b\s*[:\-–]?\s*\S/i;

/** Splits a post's text into headline, byline and body for display. */
export function parsePostMessage(message: string): Pick<FacebookPost, 'headline' | 'byline' | 'body'> {
  const lines = message.replace(/\r\n?/g, '\n').split('\n');
  const firstIndex = lines.findIndex((line) => line.trim() !== '');
  if (firstIndex === -1) return { headline: null, byline: null, body: '' };

  const first = lines[firstIndex].trim();
  const headline = first.length <= HEADLINE_MAX_LENGTH ? first : null;
  const rest = headline ? lines.slice(firstIndex + 1) : lines.slice(firstIndex);

  // Look for a byline among the first three non-empty lines after the headline.
  let byline: string | null = null;
  let seen = 0;
  for (let index = 0; index < rest.length && seen < 3; index += 1) {
    const line = rest[index].trim();
    if (!line) continue;
    seen += 1;
    if (line.length <= HEADLINE_MAX_LENGTH && BYLINE_PATTERN.test(line)) {
      byline = line;
      rest.splice(index, 1);
      break;
    }
  }

  const body = rest.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { headline, byline, body };
}

const isFacebookUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'facebook.com' || url.hostname.endsWith('.facebook.com'));
  } catch {
    return false;
  }
};

const isHttpsUrl = (value: string) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

/** Checks one post from the script and turns it into display data. Returns null for unusable posts. */
function toPost(raw: unknown): FacebookPost | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = text(item.id, 100);
  const permalinkUrl = text(item.permalinkUrl, 2000);
  if (!id || !isFacebookUrl(permalinkUrl)) return null;

  const picture = text(item.picture, 4000);
  const caption = text(item.caption, 300).trim();
  const created = new Date(text(item.createdTime, 40));
  const parsed = parsePostMessage(text(item.message, 5000));
  if (!parsed.headline && !parsed.body && !isHttpsUrl(picture)) return null;

  return {
    id,
    ...parsed,
    createdTime: Number.isNaN(created.getTime()) ? null : created,
    permalinkUrl,
    picture: isHttpsUrl(picture) ? picture : null,
    caption: caption || null,
  };
}

/** Validates the script response. Throws with a readable message when the feed reports a problem. */
export function readFeedResponse(response: unknown, limit: number): FacebookPost[] {
  if (!response || typeof response !== 'object') throw new Error('The news feed sent an unexpected response.');
  const body = response as Record<string, unknown>;
  if (body.ok !== true) throw new Error(text(body.error, 200) || 'The news feed is unavailable right now.');
  if (!Array.isArray(body.posts)) throw new Error('The news feed sent an unexpected response.');
  return body.posts.map(toPost).filter((post): post is FacebookPost => post !== null).slice(0, limit);
}

/** Loads the feed through a JSONP script tag. Call the returned `cancel` to ignore a late response. */
export function loadFacebookFeed(endpoint: string, limit: number): { promise: Promise<FacebookPost[]>; cancel: () => void } {
  const callbackName = `__fbFeed_${randomUUID().replace(/-/g, '')}`;
  const globalWindow = window as unknown as Record<string, ((response: unknown) => void) | undefined>;
  const script = document.createElement('script');
  let timer = 0;
  let settled = false;
  let cancel = () => {};

  const promise = new Promise<FacebookPost[]>((resolve, reject) => {
    const finish = (outcome: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      // Keep a no-op callback until the script finishes so a late response does not throw.
      globalWindow[callbackName] = () => {};
      outcome();
    };
    const removeScript = () => {
      script.remove();
      Reflect.deleteProperty(globalWindow, callbackName);
    };

    cancel = () => finish(() => reject(new DOMException('Cancelled', 'AbortError')));

    globalWindow[callbackName] = (response) => finish(() => {
      try {
        resolve(readFeedResponse(response, limit));
      } catch (error) {
        reject(error);
      }
    });

    let url: URL;
    try {
      url = new URL(endpoint);
    } catch {
      finish(() => reject(new Error('The news feed address is not a valid URL.')));
      return;
    }
    url.searchParams.set('callback', callbackName);

    script.async = true;
    script.src = url.toString();
    // A script that loads without calling back is usually a Google sign-in page: the deployment is not public.
    script.onload = () => {
      finish(() => reject(new Error('The news feed did not respond. Check that the Apps Script is deployed for "Anyone".')));
      removeScript();
    };
    script.onerror = () => {
      finish(() => reject(new Error('The news feed could not be reached.')));
      removeScript();
    };
    timer = window.setTimeout(() => finish(() => reject(new Error('The news feed took too long to respond.'))), REQUEST_TIMEOUT_MS);
    document.head.append(script);
  });

  return { promise, cancel };
}
