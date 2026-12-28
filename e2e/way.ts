import type { Page } from '@playwright/test';

import { expect } from './fixtures';

/** From the genres already picked to the playlist: the artist typed if any and no other detail, from sad to calm. */
export const pickMoods = async (page: Page, artist?: string): Promise<void> => {
  await page.getByTestId('next').click();
  await expect(page).toHaveURL(/\/details$/);
  if (artist === undefined) {
    await page.getByTestId('skip').click();
  } else {
    await page.getByTestId('artist').fill(artist);
    await page.getByTestId('add-artist').click();
    await expect(page.getByTestId('artist-0')).toHaveText(artist);
    await page.getByTestId('next').click();
  }
  await expect(page).toHaveURL(/\/feel$/);
  await page.getByTestId('face-sadness').click();
  await page.getByTestId('face-sadness').click();
  await page.getByTestId('next').click();
  await expect(page).toHaveURL(/\/goal$/);
  await page.getByTestId('face-peace').click();
  await page.getByTestId('face-peace').click();
  await page.getByTestId('next').click();
  await expect(page).toHaveURL(/\/playlist$/);
};

/**
 * From the genres to the playlist: a genre of rock, or all of rock, the artist typed if any and no other detail, from
 * sad to calm.
 */
export const pickTastesAndMoods = async (
  page: Page,
  { style = 'genres.style.grunge', artist }: { style?: string; artist?: string } = {},
): Promise<void> => {
  await expect(page).toHaveURL(/\/genres$/);
  await page.getByTestId('family-rock').click();
  await page.getByTestId(`style-${style}`).click();
  await pickMoods(page, artist);
};
