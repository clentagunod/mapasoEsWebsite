/**
 * Posts to Apps Script using a form request, then reads its result through a
 * one-time JSONP response ticket. Apps Script HTML responses cannot reliably
 * be embedded in a cross-origin iframe, and ContentService responses are
 * opaque to fetch, so the POST itself only needs to save the ticket.
 */
import { randomUUID } from './randomId';

export function callAppsScript<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    const nonce = randomUUID();
    const callbackName = `__gasResponse_${nonce.replace(/-/g, '')}`;
    const frame = document.createElement('iframe');
    const form = document.createElement('form');
    const globalWindow = window as unknown as Record<string, (response: unknown) => void>;
    let pollScript: HTMLScriptElement | null = null;
    let pollTimer = 0;
    let timeout = 0;
    let settled = false;
    let callbackRanForPoll = false;
    let nextDelay = 600;

    frame.name = `gas-${nonce}`;
    frame.title = 'Apps Script request';
    frame.hidden = true;
    form.method = 'POST';
    form.action = endpoint;
    form.target = frame.name;
    form.hidden = true;

    const cleanup = () => {
      window.clearTimeout(timeout);
      window.clearTimeout(pollTimer);
      Reflect.deleteProperty(globalWindow, callbackName);
      pollScript?.remove();
      form.remove();
      frame.remove();
    };
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(message));
    };
    const schedulePoll = () => {
      if (settled) return;
      pollTimer = window.setTimeout(poll, nextDelay);
      nextDelay = Math.min(Math.round(nextDelay * 1.5), 4000);
    };
    const poll = () => {
      if (settled) return;
      try {
        const url = new URL(endpoint);
        url.searchParams.set('action', 'pollResponse');
        url.searchParams.set('nonce', nonce);
        url.searchParams.set('callback', callbackName);
        url.searchParams.set('_', String(Date.now()));
        callbackRanForPoll = false;
        pollScript = document.createElement('script');
        pollScript.async = true;
        pollScript.src = url.toString();
        pollScript.onerror = () => {
          pollScript?.remove();
          if (!callbackRanForPoll) schedulePoll();
        };
        pollScript.onload = () => {
          pollScript?.remove();
          // A blocked/expired deployment may load an HTML sign-in page instead
          // of invoking the JSONP callback. Keep polling until the timeout.
          if (!callbackRanForPoll) schedulePoll();
        };
        document.head.append(pollScript);
      } catch {
        fail('Invalid Apps Script URL. Check the deployed Web App URL in the site settings.');
      }
    };

    globalWindow[callbackName] = (response) => {
      if (settled) return;
      callbackRanForPoll = true;
      if (response && typeof response === 'object' && 'pending' in response && response.pending === true) {
        pollScript?.remove();
        schedulePoll();
        return;
      }
      settled = true;
      cleanup();
      resolve(response as T);
    };

    const values: Record<string, string> = { payload: JSON.stringify(payload), nonce };
    Object.entries(values).forEach(([key, value]) => {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = value;
      form.append(input);
    });

    timeout = window.setTimeout(() => {
      fail('Apps Script did not save a response. Deploy the updated Web App and confirm it is accessible to the site.');
    }, 60000);
    document.body.append(frame, form);
    form.submit();
    poll();
  });
}
