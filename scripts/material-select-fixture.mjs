export async function chooseField(field, choice) {
  if (await field.getAttribute('role') === 'group') {
    await field.locator('[data-option-value=' + JSON.stringify(choice) + ']').click();
    return;
  }
  const id = await field.getAttribute('aria-controls');
  await field.click();
  const menu = field.page().locator('[id=' + JSON.stringify(id) + '][role="listbox"]');
  const option = typeof choice === 'string'
    ? menu.locator('[data-option-value=' + JSON.stringify(choice) + ']')
    : menu.getByRole('option', { name: choice.label, exact: true });
  await option.click();
}

export async function fieldValue(field) {
  if (await field.getAttribute('role') === 'group') {
    return field.locator('[aria-pressed="true"]').getAttribute('data-option-value');
  }
  return field.getAttribute('data-select-value');
}
