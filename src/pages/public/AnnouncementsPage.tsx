import { Icon } from '../../components/ui/Icon';
import { PageTemplate } from '../../components/ui/PageTemplate';
import { Placeholder } from '../../components/ui/Placeholder';
import { ZoomableImage } from '../../components/ui/ZoomableImage';
import { config } from '../../config/config';
import { asset } from '../../lib/asset';

const isExternal = (url: string) => /^https?:\/\//i.test(url);

export default function AnnouncementsPage() {
  const { announcements } = config;
  return (
    <PageTemplate title="Announcements" description="Notices, updates, and important dates from our school.">
      {announcements.length ? (
        <div className="editorial-grid">
          {announcements.map((item, index) => (
            <article className={item.snapshot ? 'editorial-card reveal' : 'editorial-card editorial-card-text reveal'} key={`${item.title}-${index}`}>
              {item.snapshot && <ZoomableImage className="editorial-media" src={asset(item.snapshot)} alt={item.title} />}
              <div className="editorial-content">
                <p className="editorial-meta"><Icon name="calendar" size={16} /> {item.date}</p>
                <h2>{item.title}</h2>
                <p>{item.description}</p>
                {item.link && (
                  <a
                    className="text-link"
                    href={item.link}
                    {...(isExternal(item.link) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  >
                    Read more <Icon name="arrowRight" size={16} />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Placeholder icon="megaphone" title="No announcements yet">
          School notices and updates will be posted here. Please check back soon.
        </Placeholder>
      )}
    </PageTemplate>
  );
}
