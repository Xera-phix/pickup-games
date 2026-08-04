import { QueryClient, type QueryClientConfig } from '@tanstack/react-query';

export function createTestQueryClient(config: QueryClientConfig = {}) {
  return new QueryClient({
    ...config,
    defaultOptions: {
      ...config.defaultOptions,
      queries: {
        ...config.defaultOptions?.queries,
        gcTime: Infinity,
      },
      mutations: {
        ...config.defaultOptions?.mutations,
        gcTime: Infinity,
      },
    },
  });
}
