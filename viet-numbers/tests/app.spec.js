// @ts-check
const { test, expect } = require('@playwright/test');

// Reads the current test card and answers it right (or wrong), in the page, using the app's own readings.
// Most tests turn sound off first (no listening tests); the keypad tests stub speech instead.
async function answer(page, correct) {
    await page.evaluate(ok => {
        const C = window.NumbersCore, card = document.querySelector('.nm-card');
        const num = card.querySelector('.nm-num'), word = card.querySelector('.nm-word');
        // A listening card shows neither: then the words are what the speech stub heard (window.__said).
        const reading = word ? word.textContent : window.__said;
        let n = num ? +num.textContent.replace(/\D/g, '') : -1;
        for (let x = 0; n < 0 && x < 10000; x++) if (C.toWords(x) === reading || C.shortWords(x, 'tens') === reading) n = x;
        const opts = [...document.querySelectorAll('.nm-opt')];
        if (opts.length) {
            opts.find(b => (+b.dataset.n === n) === ok).click();
            return;
        }
        const words = ok ? C.toWords(n).split(' ') : [document.querySelector('.nm-bank .nm-tile').textContent];
        for (const w of words) [...document.querySelectorAll('.nm-bank .nm-tile:not(.used)')].find(b => b.textContent === w).click();
        document.getElementById('primaryBtn').click();
    }, correct);
}

// Goes through cards and tests, answering everything right, until the run ends.
async function finishRun(page) {
    for (let guard = 0; guard < 80; guard++) {
        const state = await page.locator('.nm-done, .nm-ask, .nm-eyebrow.new').first().evaluate(el =>
            el.classList.contains('nm-done') ? 'done' : el.classList.contains('nm-ask') ? 'test' : 'card');
        if (state === 'done') return;
        if (state === 'card') {
            await page.click('#primaryBtn');
        } else {
            await answer(page, true);
            await expect(page.locator('.nm-card.good')).toHaveCount(0, { timeout: 5000 }); // auto-advances
        }
    }
    throw new Error('run did not end');
}

const crossedInDb = page => page.evaluate(() => window.Store.crossed());

test.beforeEach(async ({ page }) => {
    await page.goto('./');
    await page.click('#soundBtn');
    await expect(page.locator('#soundBtn')).toHaveAttribute('aria-pressed', 'false');
});

test('menu: milestones open, Build a number locked until a milestone is crossed', async ({ page }) => {
    await expect(page.locator('.nm-bar-title')).toHaveText('Numbers');
    await expect(page.locator('#milestonesBtn')).toContainText('0 of 13 done');
    await expect(page.locator('#buildBtn')).toBeDisabled();
    await expect(page.locator('#buildBtn')).toContainText('Unlocks after your first milestone');
    await expect(page.locator('#version')).toHaveText(/^Version \d+$/);

    await page.click('#milestonesBtn');
    await expect(page.locator('.nm-rung')).toHaveCount(13);
    await expect(page.locator('#rung0')).toBeEnabled();
    await expect(page.locator('#rung1')).toBeDisabled();
    await expect(page.locator('#skip0')).toBeVisible();
});

test('learning a milestone crosses it and keeps it in IndexedDB across reloads', async ({ page }) => {
    await page.click('#milestonesBtn');
    await page.click('#rung0');
    await expect(page.locator('.nm-eyebrow')).toHaveText('New number');
    await expect(page.locator('.nm-num')).toHaveText('0');
    await expect(page.locator('.nm-word')).toHaveText('không');
    await finishRun(page);
    await expect(page.locator('.nm-done h2')).toHaveText('Milestone crossed: 0 – 5');

    expect((await crossedInDb(page)).map(c => [c.milestoneId, c.skipped])).toEqual([['0-5', false]]);

    await page.reload();
    await expect(page.locator('#milestonesBtn')).toContainText('1 of 13 done');
    await expect(page.locator('#buildBtn')).toBeEnabled();
    await expect(page.locator('#buildBtn')).toContainText('up to 5');
    await page.click('#milestonesBtn');
    await expect(page.locator('.nm-rung').nth(0)).toHaveClass(/is-done/);
    await expect(page.locator('#rung1')).toBeEnabled();
});

test('a skip test with every answer right crosses the milestone as skipped', async ({ page }) => {
    await page.click('#milestonesBtn');
    await page.click('#skip0');
    await expect(page.locator('.nm-eyebrow')).toHaveText('Skip test · 1 of 5');
    await finishRun(page);
    await expect(page.locator('.nm-done h2')).toHaveText('Milestone skipped: 0 – 5');
    expect((await crossedInDb(page)).map(c => [c.milestoneId, c.skipped])).toEqual([['0-5', true]]);
});

test('a miss in a skip test fails it and saves nothing', async ({ page }) => {
    await page.click('#milestonesBtn');
    await page.click('#skip0');
    await answer(page, false);
    await expect(page.locator('.nm-card.bad .nm-verdict')).toHaveText('Not quite. It is:');
    await page.click('#primaryBtn');
    await expect(page.locator('.nm-done h2')).toHaveText('Not skipped: 0 – 5');
    expect(await crossedInDb(page)).toEqual([]);
});

test('a miss in a milestone comes back as "One more time"', async ({ page }) => {
    await page.click('#milestonesBtn');
    await page.click('#rung0');
    while (!(await page.locator('.nm-ask').count())) await page.click('#primaryBtn');
    await answer(page, false);
    await page.click('#primaryBtn');
    // The retry comes a few tests later, before any new card: answer right until it shows.
    for (let i = 0; i < 4 && !(await page.locator('.nm-eyebrow.retry').count()); i++) {
        await answer(page, true);
        await expect(page.locator('.nm-card.good')).toHaveCount(0, { timeout: 5000 });
    }
    await expect(page.locator('.nm-eyebrow.retry')).toHaveText('One more time');
});

test('Build a number runs a batch of 10 once a milestone is crossed', async ({ page }) => {
    // Without speech every exercise is "see" (digits shown), so the answer can be read off the card.
    await page.addInitScript(() => { delete window.speechSynthesis; });
    await page.evaluate(async () => { for (const id of ['0-5', '6-9', '10-19']) await window.Store.markCrossed(id, false); });
    await page.reload();
    await expect(page.locator('.nm-notice')).toContainText('no speech synthesis');
    await page.click('#soundBtn');
    await page.click('#buildBtn');
    await expect(page.locator('.nm-eyebrow')).toHaveText('Build a number');
    await expect(page.locator('.nm-bank.many .nm-tile').first()).toBeVisible();
    await finishRun(page);
    await expect(page.locator('.nm-done h2')).toHaveText('10 numbers built');
    await page.click('#homeBtn');
    await expect(page.locator('#milestonesBtn')).toBeVisible();
    expect(await crossedInDb(page)).toHaveLength(3); // practice never crosses a milestone
});

test('the close button on the numbers menu goes back to the app list', async ({ page }) => {
    await page.click('#closeBtn');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('h1')).toContainText('Lang');
});

test('practice: hear and type on the keypad, grouped with spaces; never "Which word did you hear?"', async ({ page }) => {
    // Speech stub: records what is said and ends at once, so the answer is known.
    await page.addInitScript(() => {
        const proto = SpeechSynthesis.prototype;
        proto.speak = u => { window.__said = u.text; setTimeout(() => u.onend && u.onend(), 10); };
        proto.cancel = () => {};
    });
    await page.evaluate(async () => { for (const id of ['0-5', '6-9', '10-19', '20-99']) await window.Store.markCrossed(id, false); });
    await page.reload();
    await page.click('#milestonesBtn');
    await page.click('#practiceBtn');
    let typed = 0;
    for (let i = 0; i < 60 && typed < 2; i++) {
        if (await page.locator('.nm-done').count()) { await page.click('#primaryBtn'); continue; }
        await expect(page.locator('.nm-ask')).not.toHaveText('Which word did you hear?');
        if (await page.locator('#key0').count()) {
            await expect(page.locator('.nm-ask')).toHaveText('Type the number you hear');
            await expect(page.locator('#primaryBtn')).toBeDisabled();
            for (const k of '12345') await page.click('#key' + k);
            await expect(page.locator('#typed')).toHaveText('12\u00a0345');
            for (let d = 0; d < 5; d++) await page.click('#keyDel');
            await expect(page.locator('#typed')).toHaveText('');
            const n = await page.evaluate(() => {
                const C = window.NumbersCore;
                for (let x = 0; x < 100; x++) if (C.toWords(x) === window.__said || C.shortWords(x, 'tens') === window.__said) return x;
            });
            for (const k of String(n)) await page.click('#key' + k);
            await page.click('#primaryBtn');
            await expect(page.locator('.nm-typed.good')).toBeVisible();
            await expect(page.locator('.nm-keypad')).toHaveCount(0);
            await expect(page.locator('.nm-card.good')).toHaveCount(0, { timeout: 5000 });
            typed++;
        } else {
            await answer(page, true);
            await expect(page.locator('.nm-card.good')).toHaveCount(0, { timeout: 5000 });
        }
    }
    expect(typed).toBe(2);
});

test('keypad: digits and Backspace on the keyboard, Enter checks, a miss stays on the answer', async ({ page }) => {
    await page.addInitScript(() => {
        const proto = SpeechSynthesis.prototype;
        proto.speak = u => { window.__said = u.text; setTimeout(() => u.onend && u.onend(), 10); };
        proto.cancel = () => {};
    });
    await page.evaluate(async () => { for (const id of ['0-5', '6-9', '10-19', '20-99']) await window.Store.markCrossed(id, false); });
    await page.reload();
    await page.click('#milestonesBtn');
    await page.click('#practiceBtn');
    for (let i = 0; i < 60 && !(await page.locator('#key0').count()); i++) {
        if (await page.locator('.nm-done').count()) { await page.click('#primaryBtn'); continue; }
        await answer(page, true);
        await expect(page.locator('.nm-card.good')).toHaveCount(0, { timeout: 5000 });
    }
    for (const k of '1234567') await page.keyboard.press(k);
    await page.keyboard.press('Backspace');
    await expect(page.locator('#typed')).toHaveText('123\u00a0456');
    await page.keyboard.press('Enter');
    await expect(page.locator('.nm-card.bad .nm-verdict')).toHaveText('Not quite. It is:');
    await expect(page.locator('.nm-typed.bad')).toHaveText('123\u00a0456');
    await expect(page.locator('#primaryBtn')).toHaveText('Continue'); // the same Enter did not skip the answer
});
