import { chooseField } from './material-select-fixture.mjs';

export async function selectVariant(page, name, workspace = 'Design') {
  const tab = page.getByRole('tab', {name: workspace, exact: true});
  if (await tab.getAttribute('aria-selected') !== 'true') await tab.click();
  if (workspace === 'Prototype') {
    await page.locator('.graph-node').filter({has:page.getByTitle('Rename '+name,{exact:true})}).click();
  } else {
    await chooseField(page.getByRole('combobox',{name:'Design variant'}),{label:name});
  }
}

export async function variantNames(page) {
  if (await page.locator('.graph-board').count()) return page.locator('.graph-title button:nth-child(2)').allTextContents();
  const picker = page.getByRole('combobox',{name:'Design variant'});
  await picker.click();
  const names = await page.getByRole('listbox',{name:'Design variant options'}).locator('[role=option] > span:first-child').evaluateAll(nodes => nodes.map(n=>n.lastChild.textContent));
  await page.keyboard.press('Escape');
  return names;
}
