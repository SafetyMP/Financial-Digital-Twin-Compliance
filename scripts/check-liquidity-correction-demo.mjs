import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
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
    const opening = page.locator('[data-case-opening="finance"]');
    assert.match(await opening.innerText(), /independent risk reviewer.*€8 million shortfall/s);
    assert.match(await opening.innerText(), /€92 million.*€100 million.*30 days of stress/s);
    assert.match(await opening.innerText(), /delay payments/);
    assert.match(await opening.innerText(), /€100m.*€8m.*€92m.*€0m.*€110m.*€18m/s);
    assert.doesNotMatch(await opening.innerText(), /OUT-14-/);
    const propose = name => opening.getByRole('button', { name, exact: true });
    const start = await propose('€18m').boundingBox();
    assert.ok(start && start.y >= 0 && start.y + start.height <= 844, 'Briefing action fits the opening viewport');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.getByRole('heading', { name: 'Who gets paid on time?' }).isVisible(), false);
    const status = opening.getByRole('status');
    for (const [scenario, amount, feedback, count, outflows] of [
      [null, '€18m', /Withheld.*Revise the brief/s, 2, null],
      [/What if/, '€18m', /Your brief holds up/s, 2, 110],
      [/First update/, '€0m', /Your brief holds up/s, 1, 92],
    ]) {
      if (scenario) await opening.getByRole('button', { name: scenario }).press('Enter');
      assert.equal(await status.innerText(), '');
      await propose(amount).press('Enter');
      await status.getByText(/Your brief holds up|Revise the brief/).waitFor({ timeout: 3000 });
      assert.match(await status.innerText(), feedback);
      await opening.getByText('Inspect and download the handoff').press('Enter');
      const download = page.waitForEvent('download');
      await opening.getByRole('button', { name: 'Download handoff JSON' }).press('Enter');
      const input = await readFile(await (await download).path());
      const replay = JSON.parse(execFileSync(process.execPath, [
        '--experimental-strip-types', 'apps/governance-console/scripts/replay-handoff.mjs',
      ], { input, encoding: 'utf8' }));
      const record = await status.innerText();
      assert.ok(record.includes(replay.owner) && record.includes(replay.decision));
      assert.match(record, /10:00 meeting’s €8m gap/);
      if (outflows === null) assert.match(record, /newest email.*Escalate the conflict to Treasury/s);
      assert.equal(replay.input.arrivals.length, count);
      assert.equal(replay.review.meeting.outflows.amount, 100);
      assert.equal(replay.review.followUp.outflows?.amount ?? null, outflows);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await opening.getByRole('button', { name: /Second update/ }).press('Enter');
    await propose('Withhold figure').press('Enter');
    assert.match(await status.innerText(), /Withheld.*Your brief holds up/s);
    if (process.env.CORRECTION_AXE_PATH) {
      await page.addScriptTag({ path: process.env.CORRECTION_AXE_PATH });
      const report = await page.evaluate(() => window.axe.run('[data-case-opening="finance"]', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }));
      assert.deepEqual(report.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), []);
    }
    assert.equal(page.url(), entry);
    assert.equal(await page.locator('main a, #correction-brief, #payments-desk').count(), 0);
    await opening.getByText('Inspect and download the handoff').click();
    await opening.getByText('Trace each source').click();
    assert.match(await opening.innerText(), /OUT-14-v2B/);
    assert.equal(page.url(), entry);
    const back = page.getByRole('link', { name: 'Back to CFO briefing' });
    await page.goto(entry + '#correction-brief');
    await back.waitFor();
    assert.equal(await opening.count(), 0);
    assert.match(await page.getByRole('heading', { level: 1 }).innerText(), /Training archive/);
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
    const receiver = outcome.getByRole('region', { name: 'Take the next reviewer’s seat' });
    await receiver.getByRole('button', { name: 'OUT-14-v2', exact: true }).click();
    assert.match(await receiver.innerText(), /Check the source again/);
    await receiver.getByRole('button', { name: 'Withhold the update', exact: true }).click();
    assert.match(await receiver.innerText(), /Supported\./);
    await receiver.getByText('Trace each source').click();
    const handoffDownload = page.waitForEvent('download');
    await receiver.getByRole('button', { name: 'Download handoff JSON' }).click();
    const handoff = JSON.parse(await readFile(await (await handoffDownload).path(), 'utf8'));
    assert.equal(handoff.source, 'exercise');
    assert.equal(handoff.owner, 'Treasury analyst');
    assert.deepEqual(handoff.input.arrivals.map(row => row.id), ['OUT-14-v2', 'OUT-14-v2B']);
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
    await page.getByRole('link', { name: 'Open the technical guide', exact: true }).click();
    await page.waitForURL(url => url.pathname === `${origin.pathname}workspace/`);
    await back.click();
    await opening.waitFor();
    assert.equal(page.url(), entry);
    await page.goto(`${entry}#correction-brief`);
    assert.match(await exercise.innerText(), /Northstar Bank.*€92 million.*€100 million.*funding/s);
    await page.goto(`${entry}#payments-desk`);
    await page.getByRole('heading', { name: 'Who gets paid on time?' }).waitFor({ timeout: 3000 });
    const desk = page.locator('#payments-desk');
    assert.match(await desk.innerText(), /payments desk.*\$30 million.*\$40 million by 09:30/s);
    await desk.getByRole('button', { name: 'Release at 09:10' }).press('Enter');
    await desk.getByText('The clearinghouse had to wait for funding.', { exact: false }).waitFor({ timeout: 3000 });
    await desk.getByRole('button', { name: 'Hold until 10:00' }).press('Enter');
    await desk.getByText('The clearinghouse received its payment on time.', { exact: false }).waitFor({ timeout: 3000 });
    await page.goto(entry + '#handoff-title');
    await page.getByText('What is behind Northstar’s liquidity alert?', { exact: true }).waitFor();
    await back.click();
    await opening.waitFor();
    assert.equal(page.url(), entry);
    assert.equal(await page.locator('#correction-brief, #payments-desk').count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpectedRequests, []);
    await page.close();
  }
  console.log('Funding brief: keyboard start/focus, feedback, live scoped comparison, real download, packet reset, mobile and technical link passed. No API or external requests.');
} finally {
  await browser.close();
}
