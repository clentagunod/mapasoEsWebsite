import { useEffect } from 'react';
import { schoolName } from './school';

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${schoolName}` : schoolName;
  }, [title]);
}
