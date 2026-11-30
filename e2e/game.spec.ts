import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function skipTutorial(page: Page) {
  await page.goto('/');
  await page.getByTestId('tutorial-skip').click();
  await page.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.getByTestId('home')).toBeVisible();
}

test('premier lancement : tutoriel guidé complet', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('intro')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.getByTestId('intro-skip').click();
  await page.getByTestId('name-input').fill('Testeur');
  await page.getByTestId('name-confirm').click();
  await page.getByTestId('tuto-next').click();
  // Formation : Auréon en première ligne, centre.
  await page.locator('[data-hero="sol_aureon"]').click();
  await page.locator('[data-slot="1"]').click();
  await page.getByTestId('tuto-next').click();
  // Premier combat avec un ordre tactique.
  await page.getByTestId('tuto-battle').click();
  await expect(page.getByTestId('battle-screen')).toBeVisible();
  await page.getByTestId('order-shield').click();
  await expect(page.getByTestId('battle-result')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Victoire', { exact: true })).toBeVisible();
  await page.getByTestId('result-continue').click();
  // Invocation de bienvenue clairement étiquetée.
  await page.getByTestId('tuto-summon').click();
  await expect(page.getByText(/résultat prédéfini/)).toBeVisible();
  await page.getByTestId('reveal-all').click();
  await page.getByTestId('reveal-done').click();
  // Synergie.
  await page.locator('[data-hero="sol_seraphine"]').click();
  await page.locator('[data-slot="0"]').click();
  await expect(page.getByText(/Synergie des Solariens activée/)).toBeVisible();
  await page.getByTestId('tuto-next').click();
  await page.getByTestId('tuto-finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByText('Testeur')).toBeVisible();
});

test('passer le tutoriel, persistance après rechargement et invocation gratuite', async ({ page }) => {
  await skipTutorial(page);
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.getByTestId('nav-summon').click();
  await expect(page.getByTestId('summon')).toBeVisible();
  await page.getByTestId('summon-free').click();
  await page.getByTestId('reveal-all').click();
  await page.getByTestId('reveal-done').click();
  await expect(page.getByTestId('summon-free')).toHaveCount(0);
  await page.reload();
  await page.getByTestId('nav-summon').click();
  await expect(page.getByTestId('summon-free')).toHaveCount(0);
});

test('navigation mobile entre les cinq onglets', async ({ page }) => {
  await skipTutorial(page);
  for (const [nav, screen] of [
    ['nav-battle', 'hub'],
    ['nav-summon', 'summon'],
    ['nav-collection', 'collection'],
    ['nav-profile', 'profile'],
    ['nav-home', 'home'],
  ] as const) {
    await page.getByTestId(nav).click();
    await expect(page.getByTestId(screen)).toBeVisible();
  }
  // Pas de défilement horizontal.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test('défi du jour : composer, combattre et obtenir un score', async ({ page }) => {
  test.setTimeout(180_000);
  await skipTutorial(page);
  await page.getByTestId('home-daily').click();
  await expect(page.getByTestId('daily')).toBeVisible();
  await page.getByTestId('daily-play').click();
  await expect(page.getByTestId('prebattle')).toBeVisible();
  await page.getByTestId('start-battle').click();
  await page.getByRole('button', { name: 'Vitesse de combat' }).click();
  await expect(page.getByTestId('battle-result')).toBeVisible({ timeout: 150_000 });
  await expect(page.getByText(/Score/)).toBeVisible();
  await page.getByTestId('result-continue').click();
  await expect(page.getByTestId('daily')).toBeVisible();
  await expect(page.getByTestId('daily').getByText(/Meilleur score/)).toBeVisible();
});

test('export puis import de la sauvegarde', async ({ page }, testInfo) => {
  await skipTutorial(page);
  await page.getByTestId('nav-profile').click();
  await page.getByRole('button', { name: /Sauvegarde/ }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-save').click()]);
  const path = testInfo.outputPath('save.json');
  await download.saveAs(path);
  const data = JSON.parse(readFileSync(path, 'utf8'));
  expect(data.game).toBe('nexoria');
  await page.getByTestId('import-file').setInputFiles(path);
  await page.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.getByText('Sauvegarde importée.')).toBeVisible();
  await expect(page.getByTestId('home')).toBeVisible();
  // Un fichier invalide est refusé sans rien modifier.
  await page.getByTestId('nav-profile').click();
  await page.getByRole('button', { name: /Sauvegarde/ }).click();
  await page.getByTestId('import-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
  await expect(page.getByText(/Fichier invalide/)).toBeVisible();
});
