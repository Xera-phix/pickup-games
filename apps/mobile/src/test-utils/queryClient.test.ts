import { createTestQueryClient } from './queryClient';

describe('createTestQueryClient', () => {
  it('does not schedule cache garbage collection that keeps Jest alive', () => {
    const queryClient = createTestQueryClient();

    queryClient.setQueryData(['test-query'], 'cached');
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationFn: async () => 'saved',
    });

    expect(queryClient.getQueryCache().find({ queryKey: ['test-query'] })?.options.gcTime).toBe(Infinity);
    expect(mutation.options.gcTime).toBe(Infinity);
  });
});
