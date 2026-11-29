import type { CSSProperties } from 'react';
import { Link, useParams } from 'react-router';
import { Icon, type IconName } from '../../components/ui/Icon';
import { PageTemplate } from '../../components/ui/PageTemplate';
import { Placeholder } from '../../components/ui/Placeholder';
import { ZoomableImage } from '../../components/ui/ZoomableImage';
import { config } from '../../config/config';
import { asset } from '../../lib/asset';
import { schoolName } from '../../lib/school';
import type { PageLink, StaffMember } from '../../types/school';
import NotFoundPage from '../NotFoundPage';

const aboutParent = { label: 'About Us', to: '/about' };

const aboutIcons: Record<string, IconName> = {
  'vision-mission-core-values': 'award',
  'school-logo': 'globe',
  'school-map': 'mapPin',
  'school-directory': 'users',
  'school-history': 'clock',
  'citizens-charter': 'reports',
};

function AboutIndex() {
  return (
    <PageTemplate title="About Us" description="Get to know our school, the people behind it, and the values that guide us.">
      <ul className="link-list">
        {config.aboutPages.map((page) => (
          <li key={page.slug} className="reveal">
            <Link to={`/about/${page.slug}`}>
              <span className="link-list-icon"><Icon name={aboutIcons[page.slug] ?? 'file'} /></span>
              <span className="link-list-text">
                <strong>{page.label}</strong>
                <span>{page.description}</span>
              </span>
              <Icon name="arrowRight" size={18} className="link-list-arrow" />
            </Link>
          </li>
        ))}
      </ul>
    </PageTemplate>
  );
}

function VisionMissionPage({ page }: { page: PageLink }) {
  const { vision, mission, coreValues } = config.deped;
  return (
    <PageTemplate title={page.label} parent={aboutParent} description="The shared commitments that guide public education and our school community.">
      <div className="values-page">
        <section className="vision-card reveal">
          <p className="eyebrow">Vision</p>
          <p className="vision-text">{vision}</p>
        </section>

        <section>
          <div className="section-heading">
            <p className="eyebrow">Mission</p>
            <h2>Our commitment</h2>
            <p className="muted">To protect and promote the right of every Filipino to quality, equitable, culture-based, and complete basic education where:</p>
          </div>
          <div className="mission-grid">
            {mission.map((item, index) => (
              <article className="mission-card reveal" key={item.group}>
                <span className="mission-index">{String(index + 1).padStart(2, '0')}</span>
                <h3>{item.group}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section>
          <div className="section-heading">
            <p className="eyebrow">Core values</p>
            <h2>What we stand for</h2>
          </div>
          <div className="core-grid">
            {coreValues.map((value) => (
              <article className="value-card reveal" key={value.name}>
                <h3>{value.name}</h3>
                <p className="value-descriptor">{value.descriptor}</p>
                <p>{value.meaning}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </PageTemplate>
  );
}

function SchoolLogoPage({ page }: { page: PageLink }) {
  const { logo } = config.school;
  return (
    <PageTemplate title={page.label} parent={aboutParent} description="The symbols in our school mark and what they mean.">
      <div className="logo-story">
        <figure className="logo-display">
          <ZoomableImage src={asset(logo.src)} alt={logo.alt} loading="eager" />
          <figcaption>{schoolName}</figcaption>
        </figure>
        <ol className="logo-meanings">
          {(logo.meanings ?? []).map((item) => (
            <li className="meaning-row reveal" key={item.symbol}>
              <h2>{item.symbol}</h2>
              <p>{item.meaning}</p>
            </li>
          ))}
        </ol>
      </div>
    </PageTemplate>
  );
}

function SchoolMapPage({ page }: { page: PageLink }) {
  const { latitude, longitude, label, zoom } = config.schoolMap;
  const delta = 0.008;
  const bbox = [longitude - delta, latitude - delta, longitude + delta, latitude + delta].join(',');
  const embed = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude},${longitude}`;
  const directions = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=${zoom}/${latitude}/${longitude}`;
  return (
    <PageTemplate title={page.label} parent={aboutParent} description="Find our campus and plan your visit.">
      <section className="map-panel">
        <div className="map-details">
          <span className="map-icon"><Icon name="mapPin" size={22} /></span>
          <h2>{schoolName}</h2>
          <p>{label}</p>
          <a className="button" href={directions} target="_blank" rel="noopener noreferrer">
            Open in OpenStreetMap <Icon name="external" size={16} />
          </a>
        </div>
        <iframe title={`Map showing ${label}`} src={embed} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
      </section>
    </PageTemplate>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join('');

function StaffCard({ member, featured = false }: { member: StaffMember; featured?: boolean }) {
  return (
    <article className={featured ? 'person person-featured' : 'person'}>
      {member.photo
        ? <ZoomableImage className="person-photo" src={asset(member.photo)} alt={`Portrait of ${member.name}`} />
        : <span className="person-photo person-initials" aria-hidden="true">{initials(member.name)}</span>}
      <div>
        <h3>{member.name}</h3>
        {member.role && <p>{member.role}</p>}
        <div className="person-tags">
          {member.rank && <span className="tag">{member.rank}</span>}
          {member.advisory && <span className="tag tag-accent">{member.advisory}</span>}
        </div>
      </div>
    </article>
  );
}

function SchoolDirectoryPage({ page }: { page: PageLink }) {
  const { leader, departments } = config.schoolDirectory;
  return (
    <PageTemplate title={page.label} parent={aboutParent} description="Meet the people who support learning at our school.">
      <div className="directory">
        <div className="directory-leader reveal"><StaffCard member={leader} featured /></div>
        <div className="directory-departments" style={{ '--dept-count': departments.length } as CSSProperties}>
          {departments.map((department, index) => (
            <section className="directory-department reveal" key={`${department.title}-${index}`}>
              <header>
                <h2>{department.title}</h2>
                <span className="count">{department.members.length}</span>
              </header>
              {department.members.length ? (
                <div className="directory-people">
                  {department.members.map((member, memberIndex) => <StaffCard key={`${member.name}-${memberIndex}`} member={member} />)}
                </div>
              ) : (
                <p className="muted">Staff details will be added soon.</p>
              )}
            </section>
          ))}
        </div>
      </div>
    </PageTemplate>
  );
}

function SchoolHistoryPage({ page }: { page: PageLink }) {
  const { introduction, foundedYear, heads } = config.schoolHistory;
  return (
    <PageTemplate title={page.label} parent={aboutParent} description="The people and milestones that shaped our school.">
      <div className="history-page">
        <section className="history-intro reveal">
          <div className="history-copy">
            <h2>Rooted in community, growing through education</h2>
            {introduction.length
              ? introduction.map((paragraph, index) => <p key={index}>{paragraph}</p>)
              : <p className="muted">Our school history will be published soon.</p>}
          </div>
          <aside className="history-aside" aria-label="School history at a glance">
            <div className="history-seal">
              <ZoomableImage src={asset(config.school.logo.src)} alt={config.school.logo.alt} />
            </div>
            <p className="eyebrow">Established</p>
            <p className="history-year">{foundedYear || '—'}</p>
            <p className="history-school-name">{schoolName}</p>
            <p className="history-motto">{config.school.motto}</p>
          </aside>
        </section>

        <section>
          <div className="section-heading">
            <p className="eyebrow">Leadership through the years</p>
            <h2>School heads</h2>
          </div>
          {heads.length ? (
            <ol className="timeline">
              {heads.map((head, index) => (
                <li className="timeline-entry reveal" key={`${head.name}-${head.year}-${index}`}>
                  <span className="timeline-year">{head.year}</span>
                  <article className="timeline-card">
                    <ZoomableImage className="timeline-photo" src={asset(head.photo)} alt={`Portrait of ${head.name}`} />
                    <div>
                      <h3>{head.name}</h3>
                      <p>{head.role}</p>
                    </div>
                  </article>
                </li>
              ))}
            </ol>
          ) : (
            <Placeholder icon="clock">The list of school heads will be added soon.</Placeholder>
          )}
        </section>
      </div>
    </PageTemplate>
  );
}

/** Serves /about and every /about/<slug> listed in config.aboutPages. */
export default function AboutPage() {
  const { slug } = useParams();
  if (!slug) return <AboutIndex />;

  const page = config.aboutPages.find((item) => item.slug === slug);
  if (!page) return <NotFoundPage />;

  switch (slug) {
    case 'vision-mission-core-values': return <VisionMissionPage page={page} />;
    case 'school-logo': return <SchoolLogoPage page={page} />;
    case 'school-map': return <SchoolMapPage page={page} />;
    case 'school-directory': return <SchoolDirectoryPage page={page} />;
    case 'school-history': return <SchoolHistoryPage page={page} />;
    default: return <PageTemplate title={page.label} parent={aboutParent} description={page.description} />;
  }
}
