import assert from 'node:assert/strict';

// This case runs only after the ordinary free-text review and retry checks.
export async function submitComparison(page, id) {
  await page.locator('.issue-row').filter({ hasText: id }).click();
  const action = name => page.getByRole('button', { name, exact: true });
  await action('Review').click();
  await action('Compare Treasury schedules').click();
  const values = {
    asOf: '2026-11-14', meeting: '2026-11-14T10:00', followUp: '2026-11-14T10:10',
    assetId: 'ASSET-5', assetAmount: '92', assetTime: '2026-11-14T09:30',
    originalId: 'OUT-1', originalAmount: '100', originalTime: '2026-11-14T09:40',
    firstId: 'OUT-2', firstAmount: '100', firstTime: '2026-11-14T10:04', firstPrevious: 'OUT-1',
  };
  await page.locator('select[name="currency"]').selectOption('EUR');
  for (const [name, value] of Object.entries(values)) await page.locator('input[name="' + name + '"]').fill(value);
  await action('Preview handoff').click();
  const preview = page.getByTestId('treasury-handoff');
  assert.match(await preview.innerText(), /Reopen the review/);
  await page.locator('input[name="firstPrevious"]').fill('UNKNOWN');
  assert.equal(await preview.count(), 0);
  await action('Preview handoff').click();
  assert.match(await preview.innerText(), /Withhold the update/);
  await page.locator('input[name="firstPrevious"]').fill('OUT-1');
  await action('Preview handoff').click();
  await action('Escalate with handoff').click();
  await page.locator('.saved-review').getByTestId('treasury-handoff').waitFor();
  await page.locator('.issue-row:enabled').first().waitFor();
}

export async function checkComparison(page) {
  await page.getByRole('button', { name: 'Review history', exact: true }).click();
  const record = page.getByTestId('treasury-handoff');
  const text = await record.innerText();
  assert.match(text, /Reviewer supplied/);
  assert.match(text, /OUT-1.*100m outflows.*OUT-2.*100m outflows/s);
  assert.match(text, /Reopen the review/);
  assert.doesNotMatch(text, /Northstar|GOV-1042/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}
