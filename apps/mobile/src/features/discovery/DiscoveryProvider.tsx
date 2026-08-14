import { createContext, type PropsWithChildren, useContext, useState } from 'react';

import type { EventFilters, EventSort } from '@/domain/models';

type DiscoveryContextValue = {
  filters: EventFilters;
  setFilters: (filters: EventFilters) => void;
  sort: EventSort;
  setSort: (sort: EventSort) => void;
  savedOnly: boolean;
  setSavedOnly: (savedOnly: boolean) => void;
};

const DiscoveryContext = createContext<DiscoveryContextValue | null>(null);

export function DiscoveryProvider({ children }: PropsWithChildren) {
  const [filters, setFilters] = useState<EventFilters>({});
  const [sort, setSort] = useState<EventSort>('soonest');
  const [savedOnly, setSavedOnly] = useState(false);
  return <DiscoveryContext.Provider value={{ filters, setFilters, sort, setSort, savedOnly, setSavedOnly }}>{children}</DiscoveryContext.Provider>;
}

export function useDiscoveryFilters() {
  const value = useContext(DiscoveryContext);
  if (!value) {
    throw new Error('useDiscoveryFilters must be used inside DiscoveryProvider.');
  }
  return value;
}