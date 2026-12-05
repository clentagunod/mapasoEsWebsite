import { FirebaseError } from 'firebase/app';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { Icon } from '../../components/ui/Icon';
import { config } from '../../config/config';
import { useAuth } from '../../features/auth/AuthContext';
import { login } from '../../features/auth/authService';
import { asset } from '../../lib/asset';
import { isFirebaseConfigured } from '../../lib/firebase';
import { schoolName } from '../../lib/school';
import { usePageTitle } from '../../lib/usePageTitle';

function messageFor(error: unknown) {
  const code = error instanceof FirebaseError ? error.code : '';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a few minutes and try again.';
  if (code === 'auth/network-request-failed') return 'Network problem. Check your connection and try again.';
  if (code === 'auth/user-disabled') return 'This account has been disabled. Contact the school administrator.';
  return 'The email or password is incorrect.';
}

/** Only same-site portal paths are accepted as a post-login destination. */
function safeRedirect(from: unknown) {
  return typeof from === 'string' && /^\/portal(\/[\w-]*)*$/.test(from) ? from : '/portal';
}

export default function LoginPage() {
  usePageTitle('Staff login');
  const state = useAuth();
  const location = useLocation();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (state.status === 'signedIn') return <Navigate to={safeRedirect(location.state?.from)} replace />;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      await login(String(form.get('email')), String(form.get('password')));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  const working = busy || state.status === 'loading';
  const shownError = error || (state.status === 'signedOut' ? state.error : '');
  const backdrop = config.school.heroImages[0]?.src;

  return (
    <main className="login">
      <aside
        className="login-aside"
        style={backdrop ? { '--login-image': `url("${asset(backdrop)}")` } as CSSProperties : undefined}
      >
        <Link to="/" className="login-aside-brand">
          <img src={asset(config.school.logo.src)} alt="" width={64} height={64} />
          <span>{schoolName}</span>
        </Link>
        <div className="login-aside-copy">
          <p className="eyebrow">Staff portal</p>
          <h2>School records, reports, and resources in one place.</h2>
          <p>“{config.school.motto}”</p>
        </div>
      </aside>

      <section className="login-panel">
        {/* The form stays mounted while the profile loads, so typed text is not lost. */}
        <form className="login-form" onSubmit={onSubmit}>
          <Link to="/" className="login-mobile-brand">
            <img src={asset(config.school.logo.src)} alt="" width={48} height={48} />
            <span>{schoolName}</span>
          </Link>

          <div className="login-heading">
            <h1>Sign in</h1>
            <p>Use the account provided by your school administrator.</p>
          </div>

          {!isFirebaseConfigured && (
            <p className="alert alert-warning">
              <Icon name="alert" size={18} />
              <span>
                Sign-in is temporarily unavailable.
                {import.meta.env.DEV && <> Add the Firebase keys to <code>.env.local</code> (see README).</>}
              </span>
            </p>
          )}

          <label className="field">
            <span>Email address</span>
            <span className="input-icon">
              <Icon name="mail" size={18} />
              <input name="email" type="email" autoComplete="username" inputMode="email" required />
            </span>
          </label>

          <label className="field">
            <span>Password</span>
            <span className="input-icon">
              <Icon name="lock" size={18} />
              <input name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required />
              <button
                type="button"
                className="input-action"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </span>
          </label>

          {shownError && (
            <p className="alert alert-error" role="alert">
              <Icon name="alert" size={18} /><span>{shownError}</span>
            </p>
          )}

          <button className="button button-block" disabled={!isFirebaseConfigured || working}>
            {working ? <><span className="spinner spinner-small" aria-hidden="true" /> Signing in…</> : 'Sign in'}
          </button>

          <Link to="/" className="login-back">
            <Icon name="arrowLeft" size={16} /> Back to website
          </Link>
        </form>
      </section>
    </main>
  );
}
