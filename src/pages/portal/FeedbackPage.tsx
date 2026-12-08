import { useState, type FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { PageTemplate } from '../../components/ui/PageTemplate';
import { auth } from '../../lib/firebase';
import { callAppsScript } from '../../lib/gasTransport';

const TOPICS = ['School Reports', 'Learning Materials', 'HR Matters', 'Account access', 'Other'];
const RATINGS = [
  { value: 5, label: 'Excellent' },
  { value: 4, label: 'Good' },
  { value: 3, label: 'Fair' },
  { value: 2, label: 'Poor' },
  { value: 1, label: 'Very poor' },
];
const MAX_LENGTH = 2000;

export function FeedbackPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true); setError(''); setSent(false);
    try {
      const endpoint = import.meta.env.VITE_FEEDBACK_SCRIPT_URL as string | undefined;
      if (!endpoint) throw new Error('Feedback is not available yet. Please contact the school administrator.');
      const user = auth?.currentUser;
      if (!user) throw new Error('Your session has expired. Please sign in again.');
      const form = new FormData(formElement);
      const result = await callAppsScript<{ ok?: boolean; error?: string }>(endpoint, {
        action: 'submitFeedback',
        token: await user.getIdToken(),
        topic: form.get('topic'),
        rating: Number(form.get('rating')),
        message: message.trim(),
      });
      if (!result.ok) throw new Error(result.error || 'Could not save your feedback.');
      formElement.reset();
      setMessage('');
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your feedback.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageTemplate title="Feedback" description="Tell us what works well and what could be better in the staff portal.">
      <div className="feedback">
        {sent && (
          <p className="alert alert-success" role="status">
            <Icon name="check" size={18} />
            <span><strong>Thank you.</strong> Your feedback was received.</span>
            <button type="button" className="icon-button" onClick={() => setSent(false)}><Icon name="close" size={16} label="Dismiss" /></button>
          </p>
        )}
        <form className="panel feedback-form" onSubmit={submit}>
          <label className="field">
            <span>Topic</span>
            <select name="topic" required defaultValue="">
              <option value="" disabled>Choose a topic</option>
              {TOPICS.map((topic) => <option key={topic}>{topic}</option>)}
            </select>
          </label>

          <fieldset className="field">
            <legend>How would you rate your experience?</legend>
            <div className="rating">
              {RATINGS.map((rating) => (
                <label key={rating.value}>
                  <input type="radio" name="rating" value={rating.value} required />
                  <span><b>{rating.value}</b>{rating.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="field">
            <span>Comments</span>
            <textarea
              name="message"
              rows={6}
              maxLength={MAX_LENGTH}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="What worked well? What could be clearer?"
              required
            />
            <small className="field-hint field-count">{message.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()}</small>
          </label>

          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
          <div className="form-actions">
            <button className="button" disabled={busy || !message.trim()}>
              {busy ? <><span className="spinner spinner-small" aria-hidden="true" /> Sending…</> : <>Send feedback <Icon name="arrowRight" size={17} /></>}
            </button>
          </div>
        </form>
      </div>
    </PageTemplate>
  );
}
