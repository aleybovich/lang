// @ts-check
const { test, expect } = require('@playwright/test');

test('works offline once loaded: the service worker serves the app, progress comes from IndexedDB', async ({ page, context }) => {
    await page.goto('./');
    await expect(page.locator('#milestonesBtn')).toBeVisible();
    await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    });
    await page.evaluate(() => window.Store.markCrossed('0-5', true));

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#milestonesBtn')).toContainText('1 of 13 done');
    await page.click('#milestonesBtn');
    await page.click('#rung1');
    await expect(page.locator('.nm-num')).toHaveText('6');
});

test('offline on a first visit shows a message instead of a blank page', async ({ page }) => {
    await page.route('**/numbers.json', route => route.abort('internetdisconnected'));
    await page.goto('./');
    await expect(page.locator('.nm-notice')).toContainText("Couldn't load the numbers");
    await expect(page.locator('#primaryBtn')).toHaveText('All apps');
});

// One worker for this file: the update test changes what the shared server publishes.
test.describe.configure({ mode: 'serial' });

test('an update is picked up when the app comes back on screen, and applied on a menu, not mid-test', async ({ page, request }) => {
    const waitForController = () => page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    });
    await page.goto('./');
    await waitForController();
    const before = await page.locator('#version').textContent();

    // In a test, a new version comes out, and the app comes back on screen.
    await page.click('#milestonesBtn');
    await page.click('#rung0');
    await expect(page.locator('.nm-num')).toHaveText('0');
    try {
        await request.get('/__publish/999');
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        // It installs and takes over, but the test is not interrupted...
        await page.waitForFunction(() => caches.keys().then(k => k.includes('viet-numbers-v999')), null, { timeout: 15000 });
        await page.waitForTimeout(500);
        await expect(page.locator('.nm-num')).toHaveText('0');
        // ...until the learner is back on a menu: then the page reloads into the new version.
        await page.click('#closeBtn');
        await expect(page.locator('#version')).toHaveText('Version 999', { timeout: 10000 });
        expect(before).not.toBe('Version 999');
    } finally {
        await request.get('/__publish/0'); // anything but 999 for later runs
    }
});
