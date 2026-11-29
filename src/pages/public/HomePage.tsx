import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { Icon } from '../../components/ui/Icon';
import { Prose } from '../../components/ui/Prose';
import { ZoomableImage } from '../../components/ui/ZoomableImage';
import { config } from '../../config/config';
import { asset } from '../../lib/asset';
import { usePageTitle } from '../../lib/usePageTitle';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia(reducedMotionQuery).matches);
  useEffect(() => {
    const query = window.matchMedia(reducedMotionQuery);
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

function HeroCarousel() {
  const { school } = config;
  const images = school.heroImages;
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion || paused || images.length < 2) return;
    const timer = window.setTimeout(() => setActive((current) => (current + 1) % images.length), school.heroSlideIntervalMs);
    return () => window.clearTimeout(timer);
  }, [active, paused, reducedMotion, images.length, school.heroSlideIntervalMs]);

  if (images.length > 4) throw new RangeError('Configure no more than four school.heroImages.');
  if (!Number.isFinite(school.heroSlideIntervalMs) || school.heroSlideIntervalMs <= 0) {
    throw new RangeError('school.heroSlideIntervalMs must be a positive number.');
  }

  const go = (step: number) => setActive((active + step + images.length) % images.length);

  return (
    <section
      className="hero"
      aria-label="School highlights"
      aria-roledescription="carousel"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className="hero-slides" aria-hidden="true">
        {images.map((image, index) => (
          <div
            key={`${image}-${index}`}
            className={index === active ? 'hero-slide is-active' : 'hero-slide'}
            style={{ '--hero-image': `url("${asset(image)}")` } as CSSProperties}
          />
        ))}
      </div>

      <div className="container hero-content">
        <p className="hero-eyebrow">Welcome to</p>
        <h1>
          <span>{school.shortName}</span>
          <span>{school.nameSuffix}</span>
        </h1>
        <p className="motto">“{school.motto}”</p>
        <div className="hero-actions">
          <Link to="/about" className="button">
            Discover our school <Icon name="arrowRight" size={18} />
          </Link>
          <Link to="/websites" className="button button-ghost">Useful websites</Link>
        </div>
      </div>

      {images.length > 1 && (
        <div className="container hero-controls">
          <button type="button" className="hero-control" aria-label="Previous slide" onClick={() => go(-1)}>
            <Icon name="chevronLeft" />
          </button>
          <div className="hero-dots">
            {images.map((image, index) => (
              <button
                key={`${image}-dot-${index}`}
                type="button"
                className={index === active ? 'hero-dot is-active' : 'hero-dot'}
                aria-label={`Show slide ${index + 1} of ${images.length}`}
                aria-current={index === active}
                onClick={() => setActive(index)}
              />
            ))}
          </div>
          <button type="button" className="hero-control" aria-label="Next slide" onClick={() => go(1)}>
            <Icon name="chevronRight" />
          </button>
        </div>
      )}
    </section>
  );
}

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
      <HeroCarousel />

      <section className="container section intro reveal">
        <div className="intro-heading">
          <p className="eyebrow">Our community</p>
          <h2>Welcome to our school</h2>
        </div>
        <div className="intro-body">
          <Prose paragraphs={introduction} placeholder="School introduction to be added." />
          <dl className="facts">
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
        </div>
      </section>

      <section className="band">
        <div className="container section">
          <article className="head-message reveal">
            <ZoomableImage
              className="head-photo"
              src={asset(schoolHead.photo)}
              alt={schoolHead.name}
              loading="eager"
              fallbackSrc={asset(schoolHead.fallbackPhoto)}
            />
            <div className="head-copy">
              <p className="eyebrow">Message from the School Head</p>
              <blockquote>
                <Prose paragraphs={schoolHead.message} placeholder="School head's message to be added." />
              </blockquote>
              <p className="signature">
                <strong>{schoolHead.name}</strong>
                <span>{schoolHead.role}</span>
              </p>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
