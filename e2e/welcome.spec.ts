import { expect, test } from './fixtures';

import { textsOf } from './translations';

test.describe('Given the welcome screen', { tag: '@smoke' }, () => {
  test('Then it opens without errors, and every file it asks for exists', async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', error => problems.push(`page error: ${error.message}`));
    page.on('console', message => {
      if (message.type() === 'error') {
        problems.push(`console error: ${message.text()}`);
      }
    });
    page.on('response', response => {
      if (response.status() >= 400) {
        problems.push(`${response.status()} ${response.url()}`);
      }
    });

    const response = await page.goto('./');

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/^Glissando/);
    await expect(page.getByTestId('title')).toHaveText('Glissando');
    await expect(page.getByTestId('lead')).not.toBeEmpty();
    await expect(page.getByTestId('start')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(problems).toEqual([]);
  });

  test.describe('When the browser asks for German', () => {
    test.use({ locale: 'de-DE' });

    test('Then the page speaks German', async ({ page }) => {
      await page.goto('./');

      await expect(page.getByTestId('lead')).toHaveText(textsOf('de')['welcome.text'] ?? '');
      await expect(page.locator('html')).toHaveAttribute('lang', 'de');
      await expect(page).toHaveTitle(textsOf('de')['page.title'] ?? '');
    });
  });

  test.describe('When the browser asks for a language the page does not speak', () => {
    test.use({ locale: 'pt-BR' });

    test('Then the page speaks English', async ({ page }) => {
      await page.goto('./');

      await expect(page.getByTestId('lead')).toHaveText(textsOf('en')['welcome.text'] ?? '');
    });
  });

  test.describe('When another language is picked in the menu', () => {
    test.use({ locale: 'en-US' });

    test('Then the page switches, and stays in it on the next visit', async ({ page }) => {
      await page.goto('./');

      await page.getByTestId('language-menu').selectOption('it');

      await expect(page.getByTestId('lead')).toHaveText(textsOf('it')['welcome.text'] ?? '');
      await page.reload();
      await expect(page.getByTestId('lead')).toHaveText(textsOf('it')['welcome.text'] ?? '');
      await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    });
  });
});

test.describe('Given the line that joins the faces', () => {
  test('Then nothing of it shows before it starts to draw itself', async ({ page }) => {
    await page.goto('./');
    const hero = page.locator('.hero:visible');
    const line = hero.locator('.glissando');
    await expect(line).toBeAttached();

    // A gap too short in the dashes leaves a round dot where the line ends, in Chrome, until the line starts.
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        animation.pause();
        animation.currentTime = 0;
      }
    });
    const waiting = await hero.screenshot();
    await line.evaluate(path => path.setAttribute('visibility', 'hidden'));
    const without = await hero.screenshot();
    await line.evaluate(path => path.removeAttribute('visibility'));
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        animation.finish();
      }
    });
    const drawn = await hero.screenshot();

    expect(waiting.equals(without), 'the page looks the same with and without the line').toBe(true);
    expect(drawn.equals(without), 'the line shows once drawn, so the comparison sees it').toBe(false);
  });
});
