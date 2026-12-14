import assert from 'node:assert/strict';

export async function checkDesk(page, issueId) {
  await page.getByRole('button', {name:'Investigation desk', exact:true}).click();
  const desk = page.getByRole('region', {name:'Investigate loaded alerts'});
  const consoles = page.getByRole('region', {name:'Specialist consoles'});
  const links = consoles.getByRole('link');
  assert.deepEqual(await links.evaluateAll(nodes => nodes.map(link=>link.href)),
    [3000,3002,3003,3004,3005].map(port=>'http://localhost:'+port+'/'));
  assert.ok(await links.evaluateAll(nodes => nodes.every(link => link.target === '_blank' && link.rel === 'noopener noreferrer')));
  assert.match(await consoles.innerText(), /Reference.*Scenario fixture.*Experimental/s);
  await desk.getByRole('button', {name:/Treasury schedules/}).press('Enter');
  assert.equal(await desk.getByRole('article').count(),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  await desk.getByRole('article').filter({hasText:issueId}).getByRole('button',{name:'Inspect evidence'}).click();
  await page.getByText('Linked audit ledger record', {exact:true}).waitFor();
  assert.ok((await page.locator('.detail-header').innerText()).includes(issueId));
}

export async function checkDeskHandoff(page, issueId) {
  await page.getByRole('button', {name:'Investigation desk', exact:true}).click();
  await page.getByRole('button', {name:/Latest handoffs/}).click();
  const record = page.getByRole('article').filter({hasText:issueId});
  assert.match(await record.innerText(), /Reopen the review.*Independent liquidity risk/s);
  await record.getByRole('button', {name:'Open review'}).click();
  await page.locator('.saved-review').getByTestId('treasury-handoff').waitFor();
}
