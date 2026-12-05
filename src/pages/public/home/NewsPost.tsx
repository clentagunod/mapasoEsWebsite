import { Icon } from '../../../components/ui/Icon';
import { ZoomableImage } from '../../../components/ui/ZoomableImage';
import { config } from '../../../config/config';
import { asset } from '../../../lib/asset';
import type { FacebookPost } from '../../../lib/facebookFeed';
import { schoolName } from '../../../lib/school';

interface NewsPostProps {
  post: FacebookPost;
}

const postDate = new Intl.DateTimeFormat('en-PH', { dateStyle: 'long', timeStyle: 'short' });

/** One Facebook post in the homepage "Latest news" list. All text is rendered as plain text. */
export function NewsPost({ post }: NewsPostProps) {
  const imageAlt = post.caption ?? post.headline ?? `Photo from a ${schoolName} Facebook post`;

  return (
    <article className="news-post">
      <header className="news-post-meta">
        <img className="news-post-avatar" src={asset(config.school.logo.src)} alt="" width={40} height={40} />
        <div>
          <span className="news-post-page">{schoolName}</span>
          {post.createdTime && <time dateTime={post.createdTime.toISOString()}>{postDate.format(post.createdTime)}</time>}
        </div>
      </header>

      {post.headline && <h3 className="news-post-title">{post.headline}</h3>}
      {post.byline && <p className="news-post-byline">{post.byline}</p>}
      {post.body && <p className="news-post-body">{post.body}</p>}

      {post.picture && (
        <figure className="news-post-figure">
          <ZoomableImage className="news-post-image" src={post.picture} alt={imageAlt} />
          {post.caption && <figcaption>{post.caption}</figcaption>}
        </figure>
      )}

      <a className="text-link" href={post.permalinkUrl} target="_blank" rel="noopener noreferrer">
        See more on Facebook <Icon name="arrowRight" size={16} />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </article>
  );
}
