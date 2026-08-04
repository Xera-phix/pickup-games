import { createContext, type PropsWithChildren, useContext, useState } from 'react';

import type { EventFilters } from '@/domain/models';

type DiscoveryContextValue = {
  filters: EventFilters;
  setFilters: (filters: EventFilters) => void;
};

const DiscoveryContext = createContext<DiscoveryContextValue | null>(null);

export function DiscoveryProvider({ children }: PropsWithChildren) {
  const [filters, setFilters] = useState<EventFilters>({});
  return <DiscoveryContext.Provider value={{ filters, setFilters }}>{children}</DiscoveryContext.Provider>;
}

export function useDiscoveryFilters() {
  const value = useContext(DiscoveryContext);
  if (!value) {
    throw new Error('useDiscoveryFilters must be used inside DiscoveryProvider.');
  }
  return value;
}