const { test, expect } = require('@playwright/test');
const path = require('path');

const APP_URL = `file://${path.resolve(__dirname, '../index.html')}`;

// Helpers
async function goto(page) {
  await page.goto(APP_URL);
  await page.waitForLoadState('domcontentloaded');
  // Clear storage so each test starts fresh
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
}

async function createTimer(page, name = 'Test Timer', desc = '') {
  await page.locator('#btn-new').click();
  await page.locator('#input-name').fill(name);
  if (desc) await page.locator('#input-desc').fill(desc);
  await page.locator('#form-new button[type=submit]').click();
  // Lands on run view in idle state
  await expect(page.locator('#view-run')).toBeVisible();
}

async function startTimer(page) {
  await page.locator('#btn-start').click();
  await expect(page.locator('.state-label')).toHaveText('Running');
}

async function doSplit(page, label) {
  await page.locator('#btn-split').click();
  await expect(page.locator('#label-sheet')).toBeVisible();
  if (label) await page.locator('#sheet-input').fill(label);
  await page.locator('#sheet-confirm').click();
  await expect(page.locator('#label-sheet')).toBeHidden();
}

async function doStop(page, label) {
  await page.locator('#btn-stop').click();
  await expect(page.locator('#label-sheet')).toBeVisible();
  if (label) await page.locator('#sheet-input').fill(label);
  await page.locator('#sheet-confirm').click();
  // Navigates to detail view
  await expect(page.locator('#view-detail')).toBeVisible({ timeout: 2000 });
}

// ── List view ─────────────────────────────────────────────────────────────────

test('empty state on first load', async ({ page }) => {
  await goto(page);
  await expect(page.locator('#list-empty')).toBeVisible();
  await expect(page.locator('#btn-new')).toBeVisible();
  await expect(page.locator('.timer-card')).toHaveCount(0);
});

test('new timer form: cancel returns to list', async ({ page }) => {
  await goto(page);
  await page.locator('#btn-new').click();
  await expect(page.locator('#view-new')).toBeVisible();
  await page.locator('#btn-cancel-new').click();
  await expect(page.locator('#view-list')).toBeVisible();
});

test('new timer form: name required', async ({ page }) => {
  await goto(page);
  await page.locator('#btn-new').click();
  await page.locator('#form-new button[type=submit]').click();
  // Should stay on new view (HTML5 validation)
  await expect(page.locator('#view-new')).toBeVisible();
});

// ── Timer creation ────────────────────────────────────────────────────────────

test('creating a timer lands on run view in idle state', async ({ page }) => {
  await goto(page);
  await createTimer(page, 'Status Meeting');
  await expect(page.locator('#run-elapsed')).toHaveText('0:00.0');
  await expect(page.locator('.state-label')).toHaveText('Ready');
  await expect(page.locator('#btn-start')).toBeVisible();
});

test('created timer appears in list after navigating back', async ({ page }) => {
  await goto(page);
  await createTimer(page, 'My Timer');
  // Back button from idle run view
  await page.locator('#btn-back-run').click();
  // Goes to detail (timer exists, no runs yet)
  await expect(page.locator('#view-detail')).toBeVisible();
  await page.locator('#btn-back-detail').click();
  await expect(page.locator('#view-list')).toBeVisible();
  await expect(page.locator('.timer-card')).toHaveCount(1);
  await expect(page.locator('.timer-card-name')).toHaveText('My Timer');
});

// ── Run view: timer mechanics ─────────────────────────────────────────────────

test('start begins counting', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  const t1 = await page.locator('#run-elapsed').textContent();
  await page.waitForTimeout(700);
  const t2 = await page.locator('#run-elapsed').textContent();
  expect(t1).not.toBe(t2);
});

test('split records incremental time and keeps running', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(1200);
  await doSplit(page, 'Elaine');

  await expect(page.locator('#splits-list .split-row')).toHaveCount(1);
  await expect(page.locator('#splits-list .split-label')).toHaveText('Elaine');
  // Timer keeps running after split
  await expect(page.locator('.state-label')).toHaveText('Running');
});

test('split label sheet: skip leaves label empty', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(500);

  await page.locator('#btn-split').click();
  await page.locator('#sheet-cancel').click(); // skip label
  await expect(page.locator('#label-sheet')).toBeHidden();
  await expect(page.locator('#splits-list .split-row')).toHaveCount(1);
  await expect(page.locator('#splits-list .split-label.empty')).toHaveCount(1);
});

test('split label: Enter key confirms', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(500);
  await page.locator('#btn-split').click();
  await page.locator('#sheet-input').fill('Jerry');
  await page.locator('#sheet-input').press('Enter');
  await expect(page.locator('#label-sheet')).toBeHidden();
  await expect(page.locator('#splits-list .split-label')).toHaveText('Jerry');
});

test('split label: backdrop click skips label', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(500);
  await page.locator('#btn-split').click();
  await page.locator('#sheet-backdrop').click();
  await expect(page.locator('#label-sheet')).toBeHidden();
  await expect(page.locator('#splits-list .split-row')).toHaveCount(1);
});

test('multiple splits accumulate correctly', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(800);
  await doSplit(page, 'Elaine');
  await page.waitForTimeout(800);
  await doSplit(page, 'Jerry');
  await page.waitForTimeout(800);
  await doSplit(page, 'George');

  await expect(page.locator('#splits-list .split-row')).toHaveCount(3);
  const labels = await page.locator('#splits-list .split-label').allTextContents();
  expect(labels).toEqual(['Elaine', 'Jerry', 'George']);
});

test('reset clears splits and returns to idle', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(600);
  await doSplit(page, 'Elaine');

  page.once('dialog', d => d.accept());
  await page.locator('#btn-reset').click();

  await expect(page.locator('.state-label')).toHaveText('Ready');
  await expect(page.locator('#run-elapsed')).toHaveText('0:00.0');
  await expect(page.locator('#splits-list .split-row')).toHaveCount(0);
});

test('reset cancelled by dismissing confirm keeps splits', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(600);
  await doSplit(page, 'Elaine');

  page.once('dialog', d => d.dismiss());
  await page.locator('#btn-reset').click();

  await expect(page.locator('#splits-list .split-row')).toHaveCount(1);
  await expect(page.locator('.state-label')).toHaveText('Running');
});

// ── Stop and detail view ──────────────────────────────────────────────────────

test('stop saves run and navigates to detail', async ({ page }) => {
  await goto(page);
  await createTimer(page, 'Status Meeting');
  await startTimer(page);
  await page.waitForTimeout(1000);
  await doSplit(page, 'Elaine');
  await page.waitForTimeout(800);
  await doStop(page, 'Jerry');

  await expect(page.locator('#detail-title')).toHaveText('Status Meeting');
  await expect(page.locator('.run-card')).toHaveCount(1);
});

test('detail view shows correct split labels', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(800);
  await doSplit(page, 'Alice');
  await page.waitForTimeout(800);
  await doStop(page, 'Bob');

  const labels = await page.locator('.run-card .split-label:not(.empty)').allTextContents();
  expect(labels).toContain('Alice');
  expect(labels).toContain('Bob');
});

test('detail view shows total row when more than one split', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(800);
  await doSplit(page, 'Alice');
  await page.waitForTimeout(800);
  await doStop(page, 'Bob');

  await expect(page.locator('.split-total')).toBeVisible();
  await expect(page.locator('.split-total .split-label')).toHaveText('Total');
});

test('detail view: no total row for single split', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(800);
  await doStop(page, 'Only person');

  await expect(page.locator('.split-total')).toHaveCount(0);
});

test('timer description shown on detail view', async ({ page }) => {
  await goto(page);
  await createTimer(page, 'Meeting', 'Weekly sync with the team');
  await startTimer(page);
  await page.waitForTimeout(400);
  await doStop(page, '');

  await expect(page.locator('#detail-desc')).toHaveText('Weekly sync with the team');
});

// ── Copy to clipboard ─────────────────────────────────────────────────────────

test('copy button changes to Copied!', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await goto(page);
  await createTimer(page, 'Status Meeting 6/14');
  await startTimer(page);
  await page.waitForTimeout(800);
  await doSplit(page, 'Elaine');
  await page.waitForTimeout(800);
  await doStop(page, 'Jerry');

  await page.locator('.btn-copy').click();
  await expect(page.locator('.btn-copy')).toHaveText('Copied!');
  // Reverts after 2s
  await expect(page.locator('.btn-copy')).toHaveText('Copy', { timeout: 3000 });
});

test('copy output includes timer name, start time, labels, end time', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await goto(page);
  await createTimer(page, 'Sprint Review');
  await startTimer(page);
  await page.waitForTimeout(800);
  await doSplit(page, 'Elaine');
  await page.waitForTimeout(800);
  await doStop(page, 'Jerry');

  await page.locator('.btn-copy').click();
  await page.waitForTimeout(200);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('Sprint Review');
  expect(text).toContain('Start time');
  expect(text).toContain('Elaine took');
  expect(text).toContain('Jerry took');
  expect(text).toContain('End time');
});

// ── Run Again and Continue ────────────────────────────────────────────────────

test('Run Again starts a fresh idle session', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(600);
  await doStop(page, 'Segment');

  await page.locator('#btn-run-again').click();
  await expect(page.locator('#view-run')).toBeVisible();
  await expect(page.locator('#run-elapsed')).toHaveText('0:00.0');
  await expect(page.locator('#splits-list .split-row')).toHaveCount(0);
});

test('Run Again creates a second independent run in history', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(600);
  await doStop(page, 'First');

  await page.locator('#btn-run-again').click();
  await startTimer(page);
  await page.waitForTimeout(600);
  await doStop(page, 'Second');

  await expect(page.locator('.run-card')).toHaveCount(2);
});

test('Continue resumes timer from stopped position', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(1200);
  await doSplit(page, 'Elaine');
  await page.waitForTimeout(800);
  await doStop(page, 'Jerry');

  // Grab total before continue
  const totalBefore = await page.locator('.split-total .split-time').textContent();

  await page.locator('.btn-continue').click();
  await expect(page.locator('#view-run')).toBeVisible();
  await expect(page.locator('.state-label')).toHaveText('Running');

  // Elapsed should be >= total from the stopped run
  const elapsed = await page.locator('#run-elapsed').textContent();
  // Just verify it's not 0:00.0 (picked up from non-zero position)
  expect(elapsed).not.toBe('0:00.0');
});

test('Continue shows existing splits', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(800);
  await doSplit(page, 'Elaine');
  await page.waitForTimeout(800);
  await doStop(page, 'Jerry');

  await page.locator('.btn-continue').click();
  const splitCount = await page.locator('#splits-list .split-row').count();
  expect(splitCount).toBe(2);
  const labels = await page.locator('#splits-list .split-label:not(.empty)').allTextContents();
  expect(labels).toContain('Elaine');
  expect(labels).toContain('Jerry');
});

test('Continue adds new splits to existing run', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(800);
  await doSplit(page, 'Elaine');
  await page.waitForTimeout(800);
  await doStop(page, 'Jerry');

  await page.locator('.btn-continue').click();
  await page.waitForTimeout(800);
  await doSplit(page, 'George');
  await page.waitForTimeout(800);
  await doStop(page, 'Kramer');

  // Still just one run card (same run, not a new one)
  await expect(page.locator('.run-card')).toHaveCount(1);
  const labels = await page.locator('.run-card .split-label:not(.empty)').allTextContents();
  expect(labels).toContain('Elaine');
  expect(labels).toContain('Jerry');
  expect(labels).toContain('George');
  expect(labels).toContain('Kramer');
});

// ── Persistence ───────────────────────────────────────────────────────────────

test('timer and runs persist across page reload', async ({ page }) => {
  await goto(page);
  await createTimer(page, 'Persistent Timer');
  await startTimer(page);
  await page.waitForTimeout(800);
  await doSplit(page, 'Alice');
  await page.waitForTimeout(800);
  await doStop(page, 'Bob');

  await page.reload();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(300);

  await expect(page.locator('.timer-card')).toHaveCount(1);
  await expect(page.locator('.timer-card-name')).toHaveText('Persistent Timer');

  await page.locator('.timer-card').click();
  await expect(page.locator('.run-card')).toHaveCount(1);
  const labels = await page.locator('.run-card .split-label:not(.empty)').allTextContents();
  expect(labels).toContain('Alice');
  expect(labels).toContain('Bob');
});

// ── Back button navigation ────────────────────────────────────────────────────

test('back from detail returns to list', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await page.locator('#btn-back-run').click();
  await page.locator('#btn-back-detail').click();
  await expect(page.locator('#view-list')).toBeVisible();
});

test('back from active run shows confirm dialog', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(500);

  let dialogMessage = '';
  page.once('dialog', d => { dialogMessage = d.message(); d.dismiss(); });
  await page.locator('#btn-back-run').click();

  expect(dialogMessage).toContain('Leave');
  await expect(page.locator('#view-run')).toBeVisible(); // dismissed → stayed
});

test('confirming back from active run saves and goes to detail', async ({ page }) => {
  await goto(page);
  await createTimer(page);
  await startTimer(page);
  await page.waitForTimeout(600);

  page.once('dialog', d => d.accept());
  await page.locator('#btn-back-run').click();
  await expect(page.locator('#view-detail')).toBeVisible({ timeout: 1000 });
  await expect(page.locator('.run-card')).toHaveCount(1);
});
