import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

interface ZoomableImageProps {
  src: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  fallbackSrc?: string;
}

export function ZoomableImage({ src, alt, className, loading = 'lazy', fallbackSrc }: ZoomableImageProps) {
  const [open, setOpen] = useState(false);
  const [displaySrc, setDisplaySrc] = useState(src);
  const closeButton = useRef<HTMLButtonElement>(null);
  const triggerButton = useRef<HTMLButtonElement>(null);

  useEffect(() => setDisplaySrc(src), [src]);

  useEffect(() => {
    if (!open) return;
    const trigger = triggerButton.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
      // Keep keyboard focus inside the lightbox; the close button is its only control.
      if (event.key === 'Tab') { event.preventDefault(); closeButton.current?.focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      trigger?.focus();
    };
  }, [open]);

  const onError = fallbackSrc && displaySrc !== fallbackSrc ? () => setDisplaySrc(fallbackSrc) : undefined;

  return <>
    <button
      ref={triggerButton}
      className={className ? `zoomable-image ${className}` : 'zoomable-image'}
      type="button"
      onClick={() => setOpen(true)}
      aria-label={alt ? `Enlarge image: ${alt}` : 'Enlarge image'}
    >
      <img src={displaySrc} alt={alt} loading={loading} decoding="async" onError={onError} />
      <span className="zoom-hint" aria-hidden="true"><Icon name="eye" size={14} /> View</span>
    </button>
    {open && createPortal(
      <div className="image-lightbox" role="dialog" aria-modal="true" aria-label={alt || 'Enlarged photo'} onClick={() => setOpen(false)}>
        <button ref={closeButton} className="lightbox-close" type="button" onClick={() => setOpen(false)} aria-label="Close enlarged photo">
          <Icon name="close" size={22} />
        </button>
        <figure className="lightbox-figure" onClick={(event) => event.stopPropagation()}>
          <img src={displaySrc} alt={alt} />
          {alt && <figcaption>{alt}</figcaption>}
        </figure>
      </div>,
      document.body,
    )}
  </>;
}
