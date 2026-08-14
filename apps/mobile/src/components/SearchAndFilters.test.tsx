import { fireEvent, render } from '@testing-library/react-native';

import { SearchAndFilters } from './SearchAndFilters';

describe('SearchAndFilters', () => {
  it('sends search text and quick-filter changes to the discovery screen', async () => {
    const onQueryChange = jest.fn();
    const onFiltersChange = jest.fn();
    const onSortChange = jest.fn();
    const onSavedOnlyChange = jest.fn();
    const screen = await render(
      <SearchAndFilters
        query=""
        filters={{}}
        sort="soonest"
        savedOnly={false}
        resultCount={6}
        activeFilterCount={0}
        onQueryChange={onQueryChange}
        onFiltersChange={onFiltersChange}
        onSortChange={onSortChange}
        onSavedOnlyChange={onSavedOnlyChange}
        onOpenFilters={jest.fn()}
      />,
    );

    await fireEvent.changeText(screen.getByPlaceholderText('Game, neighborhood, or host'), 'Wingspan');
    await fireEvent.press(screen.getByRole('button', { name: 'Tonight' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Saved' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Closest' }));

    expect(onQueryChange).toHaveBeenCalledWith('Wingspan');
    expect(onFiltersChange).toHaveBeenCalledWith({ dateWindow: 'tonight' });
    expect(onSavedOnlyChange).toHaveBeenCalledWith(true);
    expect(onSortChange).toHaveBeenCalledWith('closest');
    expect(screen.getByText('6 games')).toBeTruthy();
  });

  it('opens the full filter controls from a named icon button', async () => {
    const onOpenFilters = jest.fn();
    const screen = await render(
      <SearchAndFilters
        query=""
        filters={{ dateWindow: 'tonight' }}
        sort="soonest"
        savedOnly={false}
        resultCount={2}
        activeFilterCount={1}
        onQueryChange={jest.fn()}
        onFiltersChange={jest.fn()}
        onSortChange={jest.fn()}
        onSavedOnlyChange={jest.fn()}
        onOpenFilters={onOpenFilters}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Open all filters, 1 active' }));
    expect(onOpenFilters).toHaveBeenCalledTimes(1);
  });
});