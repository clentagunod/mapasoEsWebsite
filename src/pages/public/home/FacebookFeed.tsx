import { Icon } from '../../../components/ui/Icon';
import { config } from '../../../config/config';
import { asset } from '../../../lib/asset';
import { schoolName } from '../../../lib/school';
import { useFacebookFeed } from '../../../lib/useFacebookFeed';
import { NewsPost } from './NewsPost';

const MAX_POSTS = 10;

/** "Latest news" pulled automatically from the school's Facebook page. See FACEBOOK-SETUP.md. */
export function FacebookFeed() {
  const { school } = config;
  const limit = Math.min(MAX_POSTS, Math.max(1, Math.floor(school.newsPostLimit) || 5));
  const pageUrl = school.facebookPageUrl.trim();
  const { state, retry } = useFacebookFeed(limit);

  // Nothing to show or link to yet: keep the homepage clean.
  if (state.status === 'unconfigured' && !pageUrl) return null;

  const pageLink = pageUrl && (
    <a className="button button-outline" href={pageUrl} target="_blank" rel="noopener noreferrer">
      Visit our Facebook page <Icon name="external" size={16} />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );

  return (
    <section className="news" aria-labelledby="news-title">
      <div className="news-page">
        <img className="news-page-logo" src={asset(school.logo.src)} alt="" width={56} height={56} />
        <div className="news-page-text">
          <strong>{schoolName}</strong>
          <span>Official page · news from Facebook</span>
        </div>
        {pageLink}
      </div>

      <h2 id="news-title" className="news-title">Latest news</h2>

      <div aria-live="polite" aria-busy={state.status === 'loading'}>
        {state.status === 'loading' && (
          <ul className="news-list" aria-label="Loading latest news">
            {[0, 1].map((key) => (
              <li key={key} className="news-skeleton" aria-hidden="true">
                <span className="news-skeleton-meta" />
                <span className="news-skeleton-title" />
                <span /><span /><span />
              </li>
            ))}
          </ul>
        )}

        {state.status === 'unconfigured' && (
          <div className="empty-state">
            <span className="empty-state-icon"><Icon name="megaphone" /></span>
            <div>
              <h3>Follow us on Facebook</h3>
              <p>School news, announcements and photos are posted on our official Facebook page.</p>
            </div>
          </div>
        )}

        {state.status === 'error' && (
          <div className="empty-state">
            <span className="empty-state-icon"><Icon name="alert" /></span>
            <div className="news-state-body">
              <h3>We couldn’t load the latest news</h3>
              <p>{state.message} {pageUrl && 'You can still read our posts on Facebook.'}</p>
              <button type="button" className="button button-soft" onClick={retry}>Try again</button>
            </div>
          </div>
        )}

        {state.status === 'ready' && state.posts.length === 0 && (
          <div className="empty-state">
            <span className="empty-state-icon"><Icon name="megaphone" /></span>
            <div>
              <h3>No news yet</h3>
              <p>New posts on our Facebook page will appear here automatically.</p>
            </div>
          </div>
        )}

        {state.status === 'ready' && state.posts.length > 0 && (
          <ol className="news-list">
            {state.posts.map((post) => <li key={post.id}><NewsPost post={post} /></li>)}
          </ol>
        )}
      </div>
    </section>
  );
}
