import { fireEvent, render } from '@testing-library/react-native';

import { SearchAndFilters } from './SearchAndFilters';

describe('SearchAndFilters', () => {
  it('sends search text and quick-filter changes to the discovery screen', async () => {
    const onQueryChange = jest.fn();
    const onFiltersChange = jest.fn();
    const screen = await render(
      <SearchAndFilters
        query=""
        filters={{}}
        onQueryChange={onQueryChange}
        onFiltersChange={onFiltersChange}
        onOpenFilters={jest.fn()}
      />,
    );

    await fireEvent.changeText(screen.getByPlaceholderText('Game, neighborhood, or host'), 'Wingspan');
    await fireEvent.press(screen.getByRole('button', { name: 'Tonight' }));

    expect(onQueryChange).toHaveBeenCalledWith('Wingspan');
    expect(onFiltersChange).toHaveBeenCalledWith({ dateWindow: 'tonight' });
  });

  it('opens the full filter controls from a named icon button', async () => {
    const onOpenFilters = jest.fn();
    const screen = await render(
      <SearchAndFilters
        query=""
        filters={{}}
        onQueryChange={jest.fn()}
        onFiltersChange={jest.fn()}
        onOpenFilters={onOpenFilters}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Open all filters' }));
    expect(onOpenFilters).toHaveBeenCalledTimes(1);
  });
});