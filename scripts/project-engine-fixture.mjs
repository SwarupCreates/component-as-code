const labels = { 'framer-motion': 'Framer Motion', animejs: 'Anime.js', css: 'CSS' };

export async function chooseProjectEngine(page, engine) {
  const button = name => page.getByRole('button', { name, exact: true });
  const files = button('My Files');
  const wasOpen = await files.getAttribute('aria-expanded') === 'true';
  if (!wasOpen) await files.click();
  await button('Change animation engine').click();
  const settings = page.getByRole('dialog', { name: 'Change animation engine' });
  const option = settings.getByRole('button', { name: labels[engine], exact: true });
  if (await option.getAttribute('aria-pressed') === 'true') await settings.getByRole('button', { name: 'Cancel' }).click();
  else {
    await option.click();
    await settings.getByRole('button', { name: 'Apply engine' }).click();
  }
  if (!wasOpen) await files.click();
}

export async function chooseExportProjectEngine(page, engine) {
  const exported = page.getByRole('dialog', { name: 'Export React Code' });
  await exported.waitFor();
  await exported.getByRole('button', { name: 'Close export modal' }).click();
  await exported.waitFor({ state: 'hidden' });
  await chooseProjectEngine(page, engine);
  await page.getByRole('button', { name: 'Export code', exact: true }).click();
  await exported.waitFor();
}
