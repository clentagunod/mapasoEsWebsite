import { Link } from 'react-router';
import { config } from '../../config/config';
import { publicNav } from '../../config/navigation';
import { asset } from '../../lib/asset';
import { schoolName } from '../../lib/school';
import { ZoomableImage } from '../ui/ZoomableImage';

export function Footer() {
  const { logos, credit } = config.footer;
  const { school } = config;
  const year = new Date().getFullYear();
  // The school logo already appears beside the school name below.
  const partnerLogos = logos.filter((logo) => logo.src !== school.logo.src);

  return (
    <footer className="footer">
      <div className="footer-partners">
        <ul className="container footer-logos">
          {partnerLogos.map((logo) => (
            <li key={logo.src}>
              <ZoomableImage className="footer-logo" src={asset(logo.src)} alt={logo.alt} />
            </li>
          ))}
        </ul>
      </div>

      <div className="container footer-main">
        <div className="footer-brand">
          <ZoomableImage className="footer-brand-logo" src={asset(school.logo.src)} alt={school.logo.alt} />
          <div>
            <strong>{schoolName}</strong>
            <p>{school.motto}</p>
            <small>DepEd School ID {school.id}</small>
          </div>
        </div>

        <nav className="footer-links" aria-label="Footer">
          <h2>Explore</h2>
          <ul>
            {publicNav.filter((item) => item.to !== '/').map((item) => (
              <li key={item.to}><Link to={item.to}>{item.label}</Link></li>
            ))}
          </ul>
        </nav>

        <nav className="footer-links" aria-label="About the school">
          <h2>About</h2>
          <ul>
            {config.aboutPages.map((page) => (
              <li key={page.slug}><Link to={`/about/${page.slug}`}>{page.label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="container footer-bottom">
        <p>© {year} {schoolName}. All rights reserved.</p>
        <p>
          {credit.text}{' '}
          <a href={credit.url} target="_blank" rel="noopener noreferrer">{credit.linkLabel}</a>
        </p>
      </div>
    </footer>
  );
}
