import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const baseURL = process.env.RELEASE_BASE_URL || 'http://127.0.0.1:5173';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
await mkdir('outputs/first-release', { recursive: true });
test.after(() => browser.close());

async function setup(width = 1280, storageBlocked = false) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  if (storageBlocked) await context.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new Error('Storage disabled'); };
  });
  const errors = [];
  const games = [
    { id: 1, homeTeam: 'Texas', awayTeam: 'Rice', completed: true, homePoints: 24, awayPoints: 0, startDate: '2020-10-01T18:00:00Z', venueId: 1 },
    { id: 2, homeTeam: 'Alabama', awayTeam: 'Texas', completed: false, startDate: '2099-10-01T18:00:00Z', venueId: 3657, venue: 'Bryant-Denny Stadium', isAwayGame: true },
  ];
  await context.route('http://localhost:5001/**', async route => {
    const url = new URL(route.request().url()); let data = [];
    if (url.pathname === '/football/teams') data = [{ id: 1, school: 'Texas', mascot: 'Longhorns' }, { id: 2, school: 'Alabama', mascot: 'Crimson Tide' }];
    if (url.pathname === '/football/games') { assert.equal(url.searchParams.get('awayOnly'), null); data = games; }
    if (url.pathname === '/football/venues/3657') data = { id: 3657, name: 'Bryant-Denny Stadium', city: 'Tuscaloosa', state: 'AL', latitude: 33.208, longitude: -87.550 };
    if (url.pathname === '/weather') data = { temperatureF: 0, description: 'Clear', observedAt: new Date().toISOString(), station: 'Tuscaloosa Regional Airport' };
    if (url.pathname === '/geocode') data = { latitude: 33.2, longitude: -87.5 };
    if (url.pathname === '/route') data = { geometry: [[41.87,-87.62],[33.2,-87.5]], distanceMeters: 1200000, durationSeconds: 44000 };
    if (url.pathname.endsWith('/places')) data = { places: [], venue: { name: 'Bryant-Denny Stadium', latitude: 33.2, longitude: -87.5, city: 'Tuscaloosa', state: 'AL' } };
    if (url.pathname.endsWith('/featured-partner')) data = null;
    if (url.pathname.endsWith('/game-day-guide')) data = { venueName: 'Bryant-Denny Stadium', homeTeam: 'Alabama' };
    if (url.pathname === '/football/along-the-way') data = { places: [] };
    await route.fulfill({ json: data });
  });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  return { context, page, errors };
}

for (const width of [1280, 390, 320]) {
  test(`homepage, schedule results, guest recovery and private sharing at ${width}px`, async () => {
    const { context, page, errors } = await setup(width);
    try {
      await page.goto(baseURL);
      await expect(page.getByRole('heading', { name: 'Chicago to Tuscaloosa' })).toBeVisible();
      await page.screenshot({ path: `outputs/first-release/home-${width}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Choose Your Team' }).click();
      await page.getByRole('button', { name: /Texas Longhorns/ }).click();
      await expect(page.locator('.team-schedule summary')).toBeInViewport();
      await expect(page.locator('.team-schedule summary')).toContainText('View schedule');
      const scheduleBox = await page.locator('.team-schedule').boundingBox();
      const pickerHeadingBox = await page.locator('.choose-game-heading').boundingBox();
      assert.ok(scheduleBox.y < pickerHeadingBox.y, 'schedule access appears before game selection');
      await page.screenshot({ path: `outputs/first-release/schedule-picker-${width}.png`, fullPage: true });
      await page.locator('.team-schedule summary').click();
      await expect(page.getByRole('cell', { name: 'W 24–0 · Final' })).toBeVisible();
      await page.getByRole('button', { name: /Choose this game/ }).click();
      await page.getByPlaceholder('e.g., Houston, TX').fill('123 Private Street');
      await page.getByRole('button', { name: 'Plan My Road Trip' }).click();
      await expect(page.getByRole('heading', { name: 'Texas @ Alabama' })).toBeVisible();
      await expect(page.locator('.destination-weather')).toContainText('0°F');
      await expect(page.locator('.destination-weather-heading')).toBeInViewport();
      const weatherBox = await page.locator('.destination-weather').boundingBox();
      const gatewaysBox = await page.locator('.trip-hq-gateways').boundingBox();
      assert.ok(weatherBox.y < gatewaysBox.y, 'destination weather appears before planning navigation');
      await page.getByPlaceholder('Stop name (e.g., Dallas, TX)').fill('Memphis, TN');
      await page.getByPlaceholder('Notes (optional)').first().fill('PRIVATE STOP NOTE');
      await page.getByRole('button', { name: 'Add Stop', exact: true }).click();
      await expect(page.locator('.trip-stops-section')).toContainText('Memphis, TN');
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Texas @ Alabama' })).toBeVisible();
      await expect(page.locator('.trip-stops-section')).toContainText('PRIVATE STOP NOTE');
      await page.getByRole('button', { name: 'Share this trip' }).click();
      await page.getByRole('textbox', { name: 'Starting city to share' }).fill('Chicago, IL');
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Create trip link' }).click();
      const link = await page.getByRole('textbox', { name: 'Trip link', exact: true }).inputValue();
      const decoded = Buffer.from(new URLSearchParams(new URL(link).hash.split('?')[1]).get('trip'), 'base64url').toString('utf8');
      assert.doesNotMatch(decoded, /123 Private Street|PRIVATE STOP NOTE|roadtrip_auth/);
      await page.screenshot({ path: `outputs/first-release/trip-share-${width}.png`, fullPage: true });
      const recipient = await context.newPage(); await recipient.goto(link);
      await expect(recipient.getByRole('heading', { name: 'Texas @ Alabama' })).toBeVisible();
      await expect(recipient.locator('.trip-hq-journey')).toContainText('Chicago, IL');
      await expect(recipient.locator('.trip-stops-section')).toContainText('Memphis, TN');
      await expect(recipient.locator('.trip-stops-section')).not.toContainText('PRIVATE STOP NOTE');
      await recipient.reload();
      await expect(recipient.locator('.trip-stops-section')).toContainText('Memphis, TN');
      await recipient.goto(`${baseURL}/#/home`);
      await expect(recipient.getByRole('button', { name: 'Continue your trip' })).toBeVisible();
      await recipient.getByRole('button', { name: 'Explore this sample trip' }).click();
      await expect(recipient.getByRole('heading', { name: 'Chicago to Tuscaloosa · Sample trip' })).toBeVisible();
      await recipient.goto(`${baseURL}/#/home`);
      await expect(recipient.locator('.home-resume')).toContainText('Texas @ Alabama');
      await recipient.getByRole('button', { name: 'Continue your trip' }).click();
      await expect(recipient.locator('.trip-stops-section')).toContainText('Memphis, TN');
      assert.ok(await recipient.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page fits viewport');
      await recipient.goto(`${baseURL}/#/home`);
      await recipient.getByRole('button', { name: 'Discard guest trip' }).click();
      await recipient.reload();
      await expect(recipient.locator('.home-resume')).toHaveCount(0);
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  });
}

test('weather failures and unavailable storage keep the guest planner usable', async () => {
  const { context, page, errors } = await setup(390, true);
  try {
    await context.route('http://localhost:5001/weather?**', route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
    await page.goto(`${baseURL}/#/home`);
    await page.getByRole('button', { name: 'Choose Your Team' }).click();
    await page.getByRole('button', { name: /Texas Longhorns/ }).click();
    await page.getByRole('button', { name: /Choose this game/ }).click();
    await page.getByPlaceholder('e.g., Houston, TX').fill('Chicago, IL');
    await page.getByRole('button', { name: 'Plan My Road Trip' }).click();
    await expect(page.locator('.destination-weather')).toContainText('Current weather is unavailable');
    await expect(page.locator('.trip-sharing')).toContainText('could not save your trip');
    await page.getByRole('button', { name: 'Share this trip' }).click();
    await expect(page.getByRole('textbox', { name: 'Starting city to share' })).toBeVisible();
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('share links also import through same-tab hash navigation and reject broken links safely', async () => {
  const { context, page, errors } = await setup();
  try {
    const { createShareUrl } = await import('../../src/lib/guestTrips.js');
    const link = createShareUrl(baseURL, { title: 'Shared weekend', end: 'Tuscaloosa, AL', venueId: '3657' }, [], '6', 'Chicago, IL');
    await page.goto(baseURL);
    await page.evaluate(hash => { window.location.hash = hash; }, new URL(link).hash);
    await expect(page.getByRole('heading', { name: 'Shared weekend' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Shared weekend' })).toBeVisible();
    await page.evaluate(() => { window.location.hash = '#/trip-hq?trip=invalid'; });
    await expect(page.locator('.release-notice')).toContainText('could not be opened');
    await expect(page.getByRole('heading', { name: 'Shared weekend' })).toBeVisible();
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('returning from an account trip restores the guest draft without late account responses replacing its places', async () => {
  const { context, page, errors } = await setup();
  try {
    await context.addInitScript(() => {
      localStorage.setItem('roadtrip_auth', JSON.stringify({ token: 'fixture', user: { email: 'review@example.com' } }));
      localStorage.setItem('kickoff_miles_guest_trip_v1', JSON.stringify({ version: 1, trip: { id: null, title: 'Guest weekend', start: 'Chicago, IL', end: 'Tuscaloosa, AL', venueId: '3657', isPreview: true }, stops: [{ id: 'guest-1', name: 'Guest place', latitude: 33.2, longitude: -87.5, is_route_stop: false }], dailyDriveHours: '6' }));
    });
    await context.route('http://localhost:5001/trips', route => route.fulfill({ json: [{ id: 1, title: 'Saved account trip', start_location: 'Austin, TX', end_location: 'Tuscaloosa, AL', venue_id: 3657 }] }));
    await context.route('http://localhost:5001/trips/1/stops', async route => {
      await new Promise(resolve => setTimeout(resolve, 700));
      await route.fulfill({ json: [{ id: 1, name: 'Account place', latitude: 33.2, longitude: -87.5, is_route_stop: false }] });
    });
    await page.goto(baseURL);
    await page.locator('.home-account-access summary').click();
    await page.getByText('Saved account trip', { exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Saved account trip' })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Continue your trip' }).click();
    await expect(page.getByRole('heading', { name: 'Guest weekend' })).toBeVisible();
    await page.waitForTimeout(900);
    await expect(page.locator('.trip-stops-section')).toContainText('Guest place');
    await expect(page.locator('.trip-stops-section')).not.toContainText('Account place');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});
