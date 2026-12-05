import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { ZoomableImage } from '../../../components/ui/ZoomableImage';
import { config } from '../../../config/config';
import { asset } from '../../../lib/asset';
import { usePrefersReducedMotion } from '../../../lib/usePrefersReducedMotion';

/** Homepage banner for publication materials and photos (config.school.heroImages). */
export function PublicationCarousel() {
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
  if (images.length === 0) return null;

  const go = (step: number) => setActive((active + step + images.length) % images.length);
  const rotating = images.length > 1 && !reducedMotion && !paused;

  return (
    <section
      className="pub-banner"
      aria-label="Publication materials"
      aria-roledescription="carousel"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className="pub-banner-slides" aria-live={rotating ? 'off' : 'polite'}>
        {images.map((image, index) => (
          <div
            key={`${image.src}-${index}`}
            className={index === active ? 'pub-banner-slide is-active' : 'pub-banner-slide'}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${images.length}`}
            aria-hidden={index !== active}
            inert={index !== active}
          >
            {/* Eager so the next slide is ready when it fades in; there are at most four. */}
            <ZoomableImage src={asset(image.src)} alt={image.alt} loading="eager" />
          </div>
        ))}
      </div>

      {images.length > 1 && (
        <div className="pub-banner-controls">
          <button type="button" className="pub-banner-control" aria-label="Previous slide" onClick={() => go(-1)}>
            <Icon name="chevronLeft" />
          </button>
          <div className="pub-banner-dots">
            {images.map((image, index) => (
              <button
                key={`${image.src}-dot-${index}`}
                type="button"
                className={index === active ? 'pub-banner-dot is-active' : 'pub-banner-dot'}
                aria-label={`Show slide ${index + 1} of ${images.length}`}
                aria-current={index === active}
                onClick={() => setActive(index)}
              />
            ))}
          </div>
          <button type="button" className="pub-banner-control" aria-label="Next slide" onClick={() => go(1)}>
            <Icon name="chevronRight" />
          </button>
        </div>
      )}
    </section>
  );
}
