import { render } from '@testing-library/react-native';

import { ConversationListSkeleton, EventListSkeleton, LoadingState } from './LoadingState';

describe('LoadingState', () => {
  it('announces contextual progress without exposing decorative content', async () => {
    const screen = await render(<LoadingState label="Setting up game details" />);

    expect(screen.getByRole('progressbar', { name: 'Setting up game details' })).toBeOnTheScreen();
  });

  it('preserves requested event-row geometry', async () => {
    const screen = await render(<EventListSkeleton rows={3} />);

    expect(screen.getAllByTestId('event-loading-row', { includeHiddenElements: true })).toHaveLength(3);
    expect(screen.getByRole('progressbar', { name: 'Loading nearby games' })).toBeOnTheScreen();
  });

  it('preserves requested conversation-row geometry', async () => {
    const screen = await render(<ConversationListSkeleton rows={2} />);

    expect(screen.getAllByTestId('conversation-loading-row', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getByRole('progressbar', { name: 'Loading conversations' })).toBeOnTheScreen();
  });
});