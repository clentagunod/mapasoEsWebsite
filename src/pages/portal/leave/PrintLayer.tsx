import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface PrintLayerProps {
  /** Used as the suggested PDF file name. */
  title: string;
  orientation: 'portrait' | 'landscape';
  children: ReactNode;
  /** Called after the print dialog closes. */
  onDone: () => void;
}

/**
 * Renders a printout outside the portal layout and opens the browser's print
 * dialog once its images have loaded. While it is mounted, print CSS hides
 * everything else on the page (see `.print-layer` in global.css).
 */
export function PrintLayer({ title, orientation, children, onDone }: PrintLayerProps) {
  const [container] = useState(() => {
    const element = document.createElement('div');
    element.className = 'print-layer';
    return element;
  });
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let cancelled = false;
    const previousTitle = document.title;
    const finish = () => done.current();
    document.body.appendChild(container);
    document.body.classList.add('is-printing');
    document.title = title;
    window.addEventListener('afterprint', finish);

    const images = Array.from(container.querySelectorAll('img'));
    void Promise.all(images.map((image) => (image.complete ? null : new Promise((resolve) => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    })))).then(() => {
      if (!cancelled) requestAnimationFrame(() => { if (!cancelled) window.print(); });
    });

    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', finish);
      document.body.classList.remove('is-printing');
      document.title = previousTitle;
      container.remove();
    };
  }, [container, title]);

  return createPortal(
    <>
      <style>{`@page { size: ${orientation}; margin: 10mm; }`}</style>
      {children}
    </>,
    container,
  );
}
