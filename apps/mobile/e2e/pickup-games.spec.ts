import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

async function expectNoHorizontalOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

async function expectVisibleKeyboardFocus(locator: Locator) {
  await expect(locator).toBeFocused();
  await expect.poll(() => locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== 'none';
  })).toBe(true);
}

async function expectAppShell(page: Page) {
  for (const tab of ['Games', 'Messages', 'Profile', 'Settings']) {
    await expect(page.getByRole('tab', { name: tab })).toBeVisible();
  }
  const artwork = page.getByRole('img', { name: /board game table/ });
  await expect(artwork).toHaveCount(6);
  await expect.poll(() => artwork.evaluateAll((images) => images.every((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0))).toBe(true);
  await expectNoHorizontalOverflow(page);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Games near you')).toBeVisible();
  await expectAppShell(page);
});

test('discovery has no serious or critical automated accessibility violations', async ({ page }) => {
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const blockingViolations = scan.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      targets: violation.nodes.map((node) => node.target),
    }));

  expect(blockingViolations).toEqual([]);
});

test('named discovery controls receive visible keyboard focus in reading order', async ({ page }) => {
  const controls = [
    page.getByRole('button', { name: 'Host a game' }),
    page.getByRole('textbox', { name: 'Search games' }),
    page.getByRole('button', { name: 'Open all filters' }),
    page.getByRole('button', { name: 'Saved' }),
    page.getByRole('button', { name: 'Tonight' }),
    page.getByRole('button', { name: 'Under 2 hr' }),
    page.getByRole('button', { name: 'Beginner' }),
    page.getByRole('button', { name: '2+ seats' }),
    page.getByRole('tab', { name: 'Soonest' }),
    page.getByRole('tab', { name: 'Closest' }),
    page.getByRole('tab', { name: 'Open seats' }),
  ];

  for (const control of controls) {
    await expect(control).toBeVisible();
    await page.keyboard.press('Tab');
    await expectVisibleKeyboardFocus(control);
  }

  for (const tab of ['Games', 'Messages', 'Profile', 'Settings']) {
    await expect(page.getByRole('tab', { name: tab })).toBeVisible();
  }
  await expect(page.getByRole('img', { name: 'Wingspan board game table' })).toBeVisible();
});

test('discovery remains usable at 200% text zoom', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setEmulatedOSTextScale', { scale: 2 });
  await page.reload();

  await expect(page.getByText('Games near you')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Host a game' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Search games' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View Wingspan at Snakes & Lattes' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Messages' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('discovery reflows without overlap at 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.reload();
  await expectAppShell(page);

  const titleBox = await page.getByText('Games near you').boundingBox();
  const hostBox = await page.getByRole('button', { name: 'Host a game' }).boundingBox();
  expect(titleBox).not.toBeNull();
  expect(hostBox).not.toBeNull();
  expect(titleBox!.x + titleBox!.width).toBeLessThanOrEqual(hostBox!.x);
});

test('long player and table names stay readable at 320 pixels', async ({ page }) => {
  const longName = 'Alexandria-Montgomery Very Long Player Name From Roncesvalles';
  const longTitle = 'Castles of Burgundy with an intentionally long table name for neighbours across Roncesvalles';
  await page.setViewportSize({ width: 320, height: 800 });

  await page.getByRole('tab', { name: 'Profile' }).click();
  await expect(page.getByText('Your public player card')).toBeVisible();
  await page.getByRole('button', { name: 'Edit profile' }).click();
  await page.getByRole('textbox', { name: 'Display name' }).fill(longName);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText(longName, { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole('tab', { name: 'Games' }).click();
  await expect(page.getByText('Games near you')).toBeVisible();
  await page.getByRole('button', { name: 'Host a game' }).click();
  await page.getByRole('textbox', { name: 'Game', exact: true }).fill('The Castles of Burgundy');
  await page.getByLabel('Table name').fill(longTitle);
  await page.getByLabel('What should players expect?').fill('A relaxed table with a complete teach for anyone playing for the first time.');
  await page.getByLabel('Venue').fill('High Park Library');
  await page.getByLabel('Exact meeting address').fill('228 Roncesvalles Ave');
  await page.getByRole('button', { name: 'Publish game' }).click();

  const visibleTitle = page.getByText(longTitle, { exact: true }).filter({ visible: true });
  await expect(visibleTitle).toBeVisible();
  await expect.poll(() => visibleTitle.evaluate((element) => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight)).toBe(true);
  await expect(page.getByText(`Hosted by ${longName}`, { exact: true }).filter({ visible: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('press feedback begins without a platform delay', async ({ page }) => {
  const card = page.getByRole('button', { name: 'View Wingspan at Snakes & Lattes' });
  const box = await card.boundingBox();
  expect(box).not.toBeNull();

  await card.evaluate((element) => {
    const cardElement = element as HTMLElement;
    let pressedAt = 0;
    cardElement.addEventListener('mousedown', () => {
      pressedAt = performance.now();
    }, { once: true });
    const observer = new MutationObserver(() => {
      if (pressedAt > 0 && getComputedStyle(cardElement).transform !== 'matrix(1, 0, 0, 1, 0, 0)') {
        cardElement.dataset.pressFeedbackDelay = String(performance.now() - pressedAt);
        observer.disconnect();
      }
    });
    observer.observe(cardElement, { attributes: true, attributeFilter: ['style'] });
  });

  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await expect.poll(() => card.evaluate((element) => (element as HTMLElement).dataset.pressFeedbackDelay ?? null)).not.toBeNull();
  const feedbackDelay = await card.evaluate((element) => Number((element as HTMLElement).dataset.pressFeedbackDelay));
  expect(feedbackDelay).toBeLessThan(45);

  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(card).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
});

test('tab and detail navigation stays responsive with reduced motion support', async ({ page }) => {
  const destinations = [
    { tab: 'Messages', marker: 'Confirmed game chats' },
    { tab: 'Profile', marker: 'Your public player card' },
    { tab: 'Settings', marker: 'Discovery and reminders' },
    { tab: 'Games', marker: 'Toronto · within 5 km' },
  ];

  for (const destination of destinations) {
    const tab = page.getByRole('tab', { name: destination.tab });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(destination.marker)).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }

  await page.getByRole('button', { name: 'View Wingspan at Snakes & Lattes' }).click();
  await expect(page.getByText('Exact address protected')).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByText('Games near you')).toBeVisible();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  const messagesTab = page.getByRole('tab', { name: 'Messages' });
  await messagesTab.click();
  await expect(messagesTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Confirmed game chats')).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('search, commitment, and protected details work together', async ({ page }) => {
  await page.getByPlaceholder('Game, neighborhood, or host').fill('Wingspan');
  await expect(page.getByText('Wingspan at Snakes & Lattes')).toBeVisible();
  await page.getByRole('button', { name: 'View Wingspan at Snakes & Lattes' }).click();

  await expect(page.getByText('Exact address protected')).toBeVisible();
  await expect(page.getByText('600 Bloor St W')).toHaveCount(0);
  await page.getByRole('button', { name: 'Join game' }).click();

  await expect(page.getByText("You're in")).toBeVisible();
  await expect(page.getByText(/600 Bloor St W/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open chat' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('a host can publish a complete table', async ({ page }) => {
  await page.getByRole('button', { name: 'Host a game' }).click();
  await page.getByRole('textbox', { name: 'Game', exact: true }).fill('Carcassonne');
  await page.getByLabel('Table name').fill('Carcassonne after work');
  await page.getByLabel('What should players expect?').fill('A relaxed base-game table with a full teach.');
  await page.getByLabel('Venue').fill('The Common');
  await page.getByLabel('Exact meeting address').fill('1071 College St');
  await page.getByRole('button', { name: 'Publish game' }).click();

  await expect(page.getByText('Carcassonne after work').last()).toBeVisible();
  await expect(page.getByText(/1071 College St/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Manage game' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('a host can approve a request and cancel the table', async ({ page }) => {
  await page.getByPlaceholder('Game, neighborhood, or host').fill('Cascadia');
  await page.getByRole('button', { name: 'View Cascadia after work' }).click();
  await page.getByRole('button', { name: 'Manage game' }).click();

  await expect(page.getByText('Priya Shah')).toBeVisible();
  await page.getByRole('button', { name: 'Approve Priya Shah' }).click();
  await expect(page.getByText('Confirmed · 3')).toBeVisible();

  await page.getByRole('button', { name: 'Cancel game' }).click();
  await expect(page.getByText('Cancel for everyone?')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel game' }).click();
  await expect(page.getByText('Game cancelled')).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('renaming a profile updates existing hosted games', async ({ page }) => {
  await page.getByRole('tab', { name: 'Profile' }).click();
  await page.getByRole('button', { name: 'Edit profile' }).click();
  await page.getByRole('textbox', { name: 'Display name' }).fill('Luke');
  await page.getByRole('button', { name: 'Save profile' }).click();

  await expect(page.getByText('Luke', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Games' }).click();
  await page.getByPlaceholder('Game, neighborhood, or host').fill('Cascadia');
  await page.getByRole('button', { name: 'View Cascadia after work' }).click();

  await expect(page.getByText('Hosted by Luke')).toBeVisible();
});

test('safety and account controls complete their guarded workflows', async ({ page }) => {
  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.getByText('Unavailable in this beta')).toHaveCount(2);
  await expect(page.getByRole('switch', { name: 'Push reminders' })).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'Weekly email' })).toBeDisabled();
  await page.getByRole('button', { name: 'Open safety controls' }).click();

  await expect(page.getByText('Private player controls')).toBeVisible();
  await page.getByLabel('Player ID to block').fill('maya');
  await page.getByRole('button', { name: 'Block player' }).click();
  await expect(page.getByText('Player blocked')).toBeVisible();
  await expect(page.getByText('Maya Chen')).toBeVisible();
  await page.getByRole('button', { name: 'Unblock Maya Chen' }).click();
  await expect(page.getByText('Player unblocked')).toBeVisible();
  await expect(page.getByText('No blocked players')).toBeVisible();
  await expect(page.getByText('Maya Chen')).not.toBeVisible();

  await page.getByLabel('Player ID to report').fill('maya');
  await page.getByLabel('What happened?').fill('Repeated hostile comments during the game.');
  await page.getByRole('button', { name: 'Send private report' }).click();
  await expect(page.getByText('Report received')).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole('button', { name: 'Go back' }).click();
  await page.getByRole('button', { name: 'Open account controls' }).click();
  await expect(page.getByText('Session and data')).toBeVisible();
  await page.getByRole('button', { name: 'Request account deletion' }).click();
  await expect(page.getByText('Send a deletion request?')).toBeVisible();
  await page.getByRole('button', { name: 'Send deletion request' }).click();
  await expect(page.getByText('Deletion request received')).toBeVisible();
  await expectNoHorizontalOverflow(page);
});