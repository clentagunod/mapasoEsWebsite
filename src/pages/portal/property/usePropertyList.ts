import { useEffect, useMemo, useState } from 'react';
import { propertyStatusLabel, type PropertyItem, type PropertyStatus } from '../../../features/property/types';
import {
  byPropertyNo, emptyFilters, filterOptions, matchesFilters, matchesSearch, parseSearch, type PropertyFilters,
} from '../../../lib/propertySearch';
import { useDebouncedValue } from '../../../lib/useDebouncedValue';

/** Rows shown before "Show more". */
export const PAGE_SIZE = 50;

export const FILTER_LABELS: Record<keyof PropertyFilters, string> = {
  article: 'Article', propertyType: 'Type of property', description: 'Item description', source: 'Transferred/Donated',
  condition: 'Condition', officer: 'Office/Officer', status: 'Status',
};

/** Search, dropdown filters, paging and row selection for the register table. */
export function usePropertyList(items: PropertyItem[]) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<PropertyFilters>(emptyFilters);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const query = useDebouncedValue(search);

  const filtered = useMemo(() => {
    const terms = parseSearch(query);
    return items.filter((item) => matchesFilters(item, filters) && matchesSearch(item, terms)).sort(byPropertyNo);
  }, [items, filters, query]);

  const options = useMemo(() => {
    const result = {} as Record<keyof PropertyFilters, string[]>;
    for (const key of Object.keys(FILTER_LABELS) as (keyof PropertyFilters)[]) result[key] = filterOptions(items, key);
    return result;
  }, [items]);

  // Forget selected rows that were deleted elsewhere.
  useEffect(() => {
    setSelected((current) => {
      const ids = new Set(items.map((item) => item.id));
      const kept = [...current].filter((id) => ids.has(id));
      return kept.length === current.size ? current : new Set(kept);
    });
  }, [items]);

  useEffect(() => { setLimit(PAGE_SIZE); }, [query, filters]);

  const activeFilters = (Object.keys(filters) as (keyof PropertyFilters)[]).filter((key) => filters[key]);

  /** Describes the current view, for the export heading, e.g. "Condition: Needs Repair; search "fan"". */
  const scope = [
    ...activeFilters.map((key) => `${FILTER_LABELS[key]}: ${key === 'status' ? propertyStatusLabel[filters[key] as PropertyStatus] : filters[key]}`),
    ...(query.trim() ? [`search "${query.trim()}"`] : []),
  ].join('; ') || 'All items';

  const selectedItems = filtered.filter((item) => selected.has(item.id));
  const allSelected = filtered.length > 0 && selectedItems.length === filtered.length;

  return {
    search, setSearch, filters, activeFilters, options, scope, filtered, shown: filtered.slice(0, limit),
    more: Math.max(0, filtered.length - limit),
    showMore: () => setLimit((value) => value + PAGE_SIZE),
    setFilter: (key: keyof PropertyFilters, value: string) => setFilters((current) => ({ ...current, [key]: value })),
    clearFilters: () => { setFilters(emptyFilters()); setSearch(''); },
    selected, selectedItems, allSelected,
    toggle: (id: string) => setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    }),
    toggleAll: () => setSelected(allSelected ? new Set() : new Set(filtered.map((item) => item.id))),
    clearSelection: () => setSelected(new Set()),
  };
}
