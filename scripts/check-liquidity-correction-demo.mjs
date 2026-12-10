import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const entry = process.argv[2];
if (!entry) throw new Error('Pass the URL of the local static export.');
const origin = new URL(entry);
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1') throw new Error('This check only targets a loopback static export.');
const browser = await chromium.launch();
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    const unexpectedRequests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {
      const u = new URL(r.url());
      if (u.protocol === 'blob:') return;
      if (u.origin !== origin.origin || r.method() !== 'GET' || /\/api(?:\/|$)/.test(u.pathname)) unexpectedRequests.push(r.url());
    });
    await page.goto(entry);
    assert.equal(await page.getByRole('heading', { name: 'Who gets paid on time?' }).isVisible(), false);
    await page.getByRole('link', { name: 'Make the briefing call' }).press('Enter', { timeout: 5000 });
    const exercise = page.getByRole('region', { name: 'The CFO’s follow-up' });
    assert.equal(await exercise.getByText('Recommended brief', { exact: true }).count(), 0);
    await exercise.getByRole('button', { name: 'Open Treasury packet' }).press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'What would you tell the CFO?');
    await exercise.getByRole('radio', { name: 'Replace the original alert' }).check();
    await exercise.getByRole('button', { name: 'Check my recommendation' }).press('Enter');
    const outcome = exercise.getByRole('region', { name: 'Recommended brief' });
    await outcome.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Recommended brief');
    assert.match(await outcome.innerText(), /Reopen the review/);
    assert.match(await outcome.innerText(), /92%.*100%/s);
    assert.match(await outcome.innerText(), /not rewrite/i);
    assert.match(await outcome.innerText(), /erase what the CFO knew/i);
    const sourceDetails = outcome.getByText('Review the Treasury records');
    assert.equal(await outcome.getByText(/92m in 30-day outflows/).isVisible(), false);
    await sourceDetails.click();
    assert.equal(await outcome.getByText(/92m in 30-day outflows/).isVisible(), true);
    const downloading = page.waitForEvent('download');
    await outcome.getByRole('button', { name: 'Download draft brief' }).click();
    const note = await readFile(await (await downloading).path(), 'utf8');
    assert.match(note, /SYNTHETIC.*GOV-1042/);
    assert.match(note, /10:00 UTC.*92%.*OUT-14-v1/);
    assert.match(note, /10:10 UTC.*100%.*OUT-14-v2/);
    assert.match(note, /Not a funding instruction/);
    const pilot = outcome.getByText('What would make a pilot worthwhile?', { exact: true });
    await pilot.click();
    assert.match(await outcome.innerText(), /versioned worksheet/i);
    await page.getByText('Open the USD payment replay', { exact: true }).click();
    assert.equal(await page.getByRole('heading', { name: 'Who gets paid on time?' }).isVisible(), true);
    await exercise.getByLabel('Treasury packet').selectOption('conflict');
    assert.equal(await outcome.count(), 0);
    await exercise.getByRole('button', { name: 'Open Treasury packet' }).click();
    await exercise.getByRole('radio', { name: 'Ask Treasury to resolve the evidence' }).check();
    await exercise.getByRole('button', { name: 'Check my recommendation' }).click();
    assert.match(await outcome.innerText(), /No supported update/);
    assert.match(await outcome.innerText(), /competing revisions/i);
    const updatedDownload = page.waitForEvent('download');
    await outcome.getByRole('button', { name: 'Download draft brief' }).click();
    const updatedNote = await readFile(await (await updatedDownload).path(), 'utf8');
    assert.match(updatedNote, /10:10 UTC: No supported estimate/);
    assert.doesNotMatch(updatedNote, /10:10 UTC: 100%/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.CORRECTION_AXE_PATH) {
      await page.addScriptTag({ path: process.env.CORRECTION_AXE_PATH });
      const report = await page.evaluate(() => window.axe.run('#correction-brief', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }));
      assert.deepEqual(report.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), []);
    }
    if (process.env.CORRECTION_SCREENSHOT_DIR) await exercise.screenshot({ path: `${process.env.CORRECTION_SCREENSHOT_DIR}/brief-${width}.png` });
    await exercise.getByRole('button', { name: 'Try this packet again' }).click();
    assert.equal(await outcome.count(), 0);
    await page.getByRole('link', { name: 'Technical guide', exact: true }).click();
    await page.waitForURL(url => url.pathname === `${origin.pathname}workspace/`);
    await page.goto(`${entry}#payments-desk`);
    await page.getByRole('heading', { name: 'Who gets paid on time?' }).waitFor({ timeout: 3000 });
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpectedRequests, []);
    await page.close();
  }
  console.log('Funding brief: keyboard start/focus, feedback, live scoped comparison, real download, packet reset, mobile and technical link passed. No API or external requests.');
} finally {
  await browser.close();
}
