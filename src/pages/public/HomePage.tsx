import { Link } from 'react-router';
import { Icon } from '../../components/ui/Icon';
import { Prose } from '../../components/ui/Prose';
import { ZoomableImage } from '../../components/ui/ZoomableImage';
import { config } from '../../config/config';
import { asset } from '../../lib/asset';
import { schoolName } from '../../lib/school';
import { usePageTitle } from '../../lib/usePageTitle';
import { FacebookFeed } from './home/FacebookFeed';
import { PublicationCarousel } from './home/PublicationCarousel';

export default function HomePage() {
  usePageTitle();
  const { school, schoolHead, introduction, schoolDirectory, schoolHistory } = config;
  const personnel = 1 + schoolDirectory.departments.reduce((total, department) => total + department.members.length, 0);
  const facts = [
    schoolHistory.foundedYear && { label: 'Established', value: schoolHistory.foundedYear },
    { label: 'DepEd School ID', value: school.id },
    { label: 'School personnel', value: String(personnel) },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact));

  return (
    <>
      <section className="welcome" aria-labelledby="welcome-title">
        <div className="container home-wide welcome-inner">
          {school.bannerLogos.length > 0 && (
            <ul className="welcome-logos">
              {school.bannerLogos.map((logo) => (
                <li key={logo.src}>
                  <img src={asset(logo.src)} alt={logo.alt} width={132} height={132} />
                </li>
              ))}
            </ul>
          )}
          <div className="welcome-copy">
            <p className="welcome-eyebrow">Welcome to</p>
            <h1 id="welcome-title">{schoolName}</h1>
            <p className="welcome-motto">“{school.motto}”</p>
            <div className="welcome-actions">
              <Link to="/about" className="button">
                Discover our school <Icon name="arrowRight" size={16} />
              </Link>
              <Link to="/websites" className="button button-ghost">Useful websites</Link>
            </div>
          </div>
        </div>
      </section>

      <div className="container home-wide home-layout">
        <div className="home-main">
          <PublicationCarousel />
          <FacebookFeed />
        </div>

        <aside className="home-aside" aria-label="About our school">
          <section className="side-card" aria-labelledby="head-corner-title">
            <h2 id="head-corner-title">School Head’s Corner</h2>
            <ZoomableImage
              className="side-head-photo"
              src={asset(schoolHead.photo)}
              alt={schoolHead.name}
              loading="eager"
              fallbackSrc={asset(schoolHead.fallbackPhoto)}
            />
            <p className="side-head-name">
              <strong>{schoolHead.name}</strong>
              <span>{schoolHead.role}</span>
            </p>
          </section>

          <section className="side-card" aria-labelledby="head-message-title">
            <h2 id="head-message-title">Message from the School Head</h2>
            <blockquote className="side-message">
              <Prose paragraphs={schoolHead.message} placeholder="School head's message to be added." />
            </blockquote>
          </section>

          <section className="side-card" aria-labelledby="community-title">
            <h2 id="community-title">Our Community</h2>
            <div className="side-prose">
              <Prose paragraphs={introduction} placeholder="School introduction to be added." />
            </div>
            <dl className="side-facts">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
            <Link to="/about/school-history" className="text-link">
              Read our history <Icon name="arrowRight" size={16} />
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
