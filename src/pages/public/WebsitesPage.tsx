import { Icon } from '../../components/ui/Icon';
import { PageTemplate } from '../../components/ui/PageTemplate';
import { Placeholder } from '../../components/ui/Placeholder';
import { ZoomableImage } from '../../components/ui/ZoomableImage';
import { config } from '../../config/config';
import { asset } from '../../lib/asset';
import type { WebsiteEntry } from '../../types/school';

function hostOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return ''; }
}

/**
 * The screenshot enlarges on click; the rest of the card (title, description,
 * address) is one large link to the website.
 */
function WebsiteCard({ site }: { site: WebsiteEntry }) {
  return (
    <li className="site-card reveal">
      <ZoomableImage className="site-media" src={asset(site.snapshot)} alt={`Screenshot of ${site.name}`} />
      <div className="site-body">
        <h3>
          {site.url
            ? <a className="site-link" href={site.url} target="_blank" rel="noopener noreferrer">{site.name}<span className="sr-only"> (opens in a new tab)</span></a>
            : site.name}
        </h3>
        <p>{site.description}</p>
        <span className="site-footer">
          {site.url ? <>{hostOf(site.url)} <Icon name="external" size={15} /></> : 'Link to be added'}
        </span>
      </div>
    </li>
  );
}

export default function WebsitesPage() {
  return (
    <PageTemplate title="Websites" description="Quick access to school systems and official DepEd platforms.">
      {config.websiteGroups.map((group) => (
        <section key={group.title} className="site-group">
          <div className="site-group-heading">
            <h2>{group.title} websites</h2>
            <span className="count">{group.sites.length}</span>
          </div>
          {group.sites.length ? (
            <ul className="site-grid">
              {group.sites.map((site) => <WebsiteCard key={site.name} site={site} />)}
            </ul>
          ) : (
            <Placeholder icon="globe">No websites added yet.</Placeholder>
          )}
        </section>
      ))}
    </PageTemplate>
  );
}
