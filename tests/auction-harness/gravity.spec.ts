import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '../e2e/fixtures';
import { imageLoaded, noHorizontalOverflow, standInFilm } from '../e2e/helpers';
import { WCAG_22_AA } from '../e2e/standard';
import { en } from '../../src/lib/i18n/en';

// Exercise a real 60 fps decoder with the venue's own small local clip.
// The live manifest and its hours-long render are independent of these tests.
const registry = JSON.parse(readFileSync('src/lib/art/plate-clips.json', 'utf8')) as {
  clips: { id: number; expression: string; kind: string; src: string }[];
};
const clip = registry.clips.find(
  (c) => c.id === 0 && c.expression === 'light' && c.kind === 'settling',
)!;
const base = '/fixture/0x' + '1'.repeat(64) + '/';
const film = /\/videos\/web\/gravity(?:_mobile)?\.mp4$/;

test.beforeEach(async ({ page }) => {
  await page.route('**/fixture/**/images/web/*.webp', (route) =>
    route.fulfill({ path: 'public/art/31-light-640.webp' }),
  );
  await standInFilm(page, film, 'public' + clip.src);
});

test('a shared film link waits for explicit playback, seeks and releases its source', async ({
  page,
  isMobile,
}) => {
  const movies: string[] = [];
  // WebKit can report a synthetic response with status 0 before contacting the server.
  // Check HTTP responses and the decoder buffer independently.
  page.on('response', (r) => {
    if (r.status() === 0) return;
    const path = new URL(r.url()).pathname;
    if (path.endsWith('.mp4')) movies.push(path);
  });
  await page.goto('/gravity.html?angle=film');
  const room = page.locator('[data-expression="gravity"]');
  const player = room.locator('video');
  const source = base + 'videos/web/' + (isMobile ? 'gravity_mobile.mp4' : 'gravity.mp4');
  await expect(player).toBeVisible();
  await expect(player).toHaveJSProperty('src', new URL(source, page.url()).href);
  await expect(player).toHaveAttribute('preload', 'none');
  await expect(player).toHaveJSProperty('paused', true);
  await expect(room.locator('a[href$="/videos/hq/gravity.mp4"]')).toBeVisible();
  await expect(room.locator('a[href$="/videos/web/gravity.mp4"]')).toBeVisible();
  expect(movies).toEqual([]);
  expect(
    await player.evaluate((v: HTMLVideoElement) => [
      v.readyState,
      v.buffered.length,
      v.currentTime,
    ]),
  ).toEqual([0, 0, 0]);
  await room.getByRole('button', { name: en.gravityFreeze }).click();
  await expect
    .poll(() =>
      player.evaluate(
        (v: HTMLVideoElement) =>
          v.paused && !v.seeking && v.readyState >= 2 && Math.floor(v.currentTime * 60),
      ),
    )
    .toBe(158);
  expect(new Set(movies)).toEqual(new Set([source]));
  const previous = await player.elementHandle();
  await player.evaluate((v: HTMLVideoElement) => v.play());
  await expect
    .poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(2.8);
  await room.getByRole('link', { name: en.gravityHorizon }).click();
  await expect(page).toHaveURL(/angle=horizon/);
  await expect(player).toHaveCount(0);
  await expect
    .poll(() => previous!.evaluate((v: HTMLVideoElement) => v.paused && !v.hasAttribute('src')))
    .toBe(true);
  await previous!.dispose();
  await imageLoaded(room.locator('img[srcset]'));
  await expect(room.locator('img[srcset]')).toHaveAttribute('data-ready', 'true');
  await noHorizontalOverflow(page);
});

test('a pending movie preserves six camera views and their full-resolution files', async ({
  page,
}) => {
  await page.goto('/gravity.html?pending&angle=film');
  const room = page.locator('[data-expression="gravity"]');
  const rail = room.getByRole('navigation', { name: en.gravityAllViews });
  await expect(room.getByText(en.gravityPending)).toBeVisible();
  await expect(room.locator('video')).toHaveCount(0);
  await expect(room.getByRole('link', { name: /^Film/ })).toHaveCount(0);
  await expect(rail.getByRole('link')).toHaveCount(6);
  await rail.getByRole('link', { name: en.gravitySyzygy }).click();
  await expect(page).toHaveURL(/angle=syzygy/);
  await expect(rail.getByRole('link', { name: en.gravitySyzygy })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(room.getByRole('link', { name: /6912 × 4468/ })).toHaveAttribute(
    'href',
    new URL(base + 'images/source/gravity_syzygy_wall.png', page.url()).href,
  );
  await expect(room.getByRole('link', { name: en.light, exact: true })).toHaveAttribute(
    'href',
    '/art/0?expression=light&view=still',
  );
  await expect(room.getByRole('link', { name: en.ink, exact: true })).toHaveAttribute(
    'href',
    '/art/0?expression=ink&view=still',
  );
  await noHorizontalOverflow(page);
  const result = await new AxeBuilder({ page }).include('main').withTags(WCAG_22_AA).analyze();
  expect(result.violations).toEqual([]);
});

test('choosing a film respects reduced motion and keeps all camera links', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/gravity.html?angle=syzygy');
  const room = page.locator('[data-expression="gravity"]');
  await expect(room.locator('video')).toHaveCount(0);
  const launch = room.getByRole('link', { name: /^Film/ });
  await expect(launch).toHaveAttribute('href', '/art/0?expression=gravity&angle=film');
  await launch.click();
  await expect(page).toHaveURL(/angle=film/);
  await expect(room.getByRole('link', { name: /Still/ })).toHaveAttribute(
    'href',
    '/art/0?expression=gravity&angle=syzygy',
  );
  await expect(room.locator('video')).toHaveJSProperty('autoplay', false);
  await expect(room.locator('video')).toHaveJSProperty('paused', true);
  await expect(
    room.getByRole('navigation', { name: en.gravityAllViews }).getByRole('link'),
  ).toHaveCount(6);
  await noHorizontalOverflow(page);
  const result = await new AxeBuilder({ page }).include('main').withTags(WCAG_22_AA).analyze();
  expect(result.violations).toEqual([]);
});
