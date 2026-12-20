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
