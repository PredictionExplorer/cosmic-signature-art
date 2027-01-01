import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gravityViews, type GravitySet } from '@/lib/art/gravity';
import { en } from '@/lib/i18n/en';
import { catalogs } from '@/lib/i18n/messages';
import { locales, localizedPath } from '@/lib/i18n/routing';
import { words } from '@/lib/i18n/words';
import { GRAVITY_WORDS } from './gravity-viewer.words';
import { GravityViewer } from './gravity-viewer';

vi.mock('./motion-provider', () => ({ useMotion: () => ({ paused: false, reducedMotion: true }) }));
vi.mock('./sheets-store', () => ({ useOpenSheet: () => null }));
vi.mock('./room-ground', () => ({ useRoom: vi.fn() }));

const series: GravitySet = {
  id: 0,
  seed: '0x' + 'a'.repeat(64),
  cover: 'orbit',
  hashes: {},
  photos: gravityViews.map((name, step) => ({
    name,
    step,
    roll: 2,
    elevation: 7,
    yaw: 13,
    coverage: name === 'syzygy' ? [0.3, 0.7] : [],
    card: '/' + name + '-card.webp',
    preview: '/' + name + '-preview.webp',
    full: '/' + name + '.webp',
    print: '/' + name + '.png',
    wall: '/' + name + '-wall.png',
  })),
};
const props = {
  t: words(en, GRAVITY_WORDS),
  locale: 'en',
  ink: true,
  next: 1,
  initial: 'cover',
} as const;
const video = {
  url: '/35.mp4',
  mobile: '/12.mp4',
  master: '/master.mp4',
  apexFrame: 158,
  sameView: true,
  durationSeconds: 59,
};

beforeEach(() => {
  window.history.replaceState(null, '', '/art/0?expression=gravity');
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('the Gravity room', () => {
  it.each(locales)(
    'provides film and still links in the server HTML before hydration (%s)',
    (locale) => {
      const t = words(catalogs[locale], GRAVITY_WORDS);
      const address = localizedPath(locale, '/art/0');
      const markup = (initial: 'syzygy' | 'film', data: GravitySet) =>
        new DOMParser().parseFromString(
          renderToString(
            <GravityViewer {...props} series={data} locale={locale} t={t} initial={initial} />,
          ),
          'text/html',
        );
      const ready = { ...series, film: video };
      const label = (doc: Document, angle: string) =>
        Array.from(doc.querySelectorAll('a'))
          .filter((a) => a.getAttribute('href') === address + '?expression=gravity&angle=' + angle)
          .map((a) => a.textContent)
          .join(' ');
      const still = markup('syzygy', ready);
      expect(label(still, 'film')).toContain(t.film);
      expect(still.querySelector('video')).toBeNull();
      const movie = markup('film', ready);
      expect(movie.querySelector('video')?.getAttribute('preload')).toBe('none');
      expect(movie.querySelector('video')?.hasAttribute('controls')).toBe(true);
      expect(label(movie, 'syzygy')).toContain(t.still);
      expect(label(markup('syzygy', series), 'film')).toBe('');
    },
  );

  it('keeps high-resolution files, camera notes and the share URL together', () => {
    const { container } = render(<GravityViewer series={series} {...props} />);
    const rail = within(screen.getByRole('navigation', { name: en.gravityAllViews }));
    expect(rail.getAllByRole('link')).toHaveLength(6);
    expect(rail.getByRole('link', { name: en.gravityOrbit })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByText(en.gravityPending)).toBeVisible();
    expect(container.querySelector('video')).toBeNull();
    fireEvent.click(rail.getByRole('link', { name: en.gravitySyzygy }));
    expect(location.search).toBe('?expression=gravity&angle=syzygy');
    expect(screen.getByText('30% · 70%')).toBeVisible();
    expect(screen.getByRole('link', { name: /6912 × 4468/ })).toHaveAttribute(
      'href',
      '/syzygy-wall.png',
    );
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(rail.getByRole('link', { name: en.gravityEclipse })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('link', { name: /Next work/ })).toHaveAttribute(
      'href',
      '/art/1?expression=gravity&angle=eclipse',
    );
  });
  it('shows a full photograph that finished loading before hydration, with no later load event', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(1728);
    const { container } = render(<GravityViewer series={series} {...props} />);
    await waitFor(() =>
      expect(container.querySelector('img[srcset]')).toHaveAttribute('data-ready', 'true'),
    );
    expect(container.querySelector('img[srcset]')).toHaveAttribute('src', '/orbit-preview.webp');
  });
  it('uses the next mirror when the original failed before hydration', async () => {
    const primary = 'https://a1.cosmicsignature.com';
    const photos = series.photos.map((p) => ({
      ...p,
      preview: primary + p.preview,
      full: primary + p.full,
    }));
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockImplementation(function (
      this: HTMLImageElement,
    ) {
      return this.src;
    });
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockImplementation(function (
      this: HTMLImageElement,
    ) {
      return this.src.startsWith(primary) ? 0 : 1728;
    });
    const { container } = render(<GravityViewer series={{ ...series, photos }} {...props} />);
    await waitFor(() =>
      expect(container.querySelector('img[srcset]')).toHaveAttribute('data-ready', 'true'),
    );
    expect(container.querySelector('img[srcset]')).toHaveAttribute(
      'src',
      'https://a2.cosmicsignature.com/orbit-preview.webp',
    );
  });
  it('opens a direct link on a phone with a light, paused stream and a full-size file link', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { container, rerender } = render(
      <GravityViewer series={{ ...series, film: video }} {...props} initial="film" />,
    );
    const movie = container.querySelector('video')!;
    expect(movie).toHaveAttribute('src', video.mobile);
    expect(movie.preload).toBe('none');
    expect(movie.autoplay).toBe(false);
    expect(screen.getByRole('link', { name: /3456/ })).toHaveAttribute('href', video.url);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    rerender(<GravityViewer series={{ ...series, film: video }} {...props} initial="film" />);
    expect(container.querySelector('video')).toBe(movie);
    expect(movie).toHaveAttribute('src', video.mobile);
  });
  it('retains a cold eclipse seek across failed sources, then accepts a new one', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const mobile = 'https://a1.cosmicsignature.com/videos/web/gravity_mobile.mp4';
    const { container } = render(
      <GravityViewer
        {...props}
        series={{ ...series, film: { ...video, mobile } }}
        initial="film"
      />,
    );
    const freeze = screen.getByRole('button', { name: en.gravityFreeze });
    fireEvent.click(freeze);
    const original = container.querySelector('video')!;
    fireEvent.error(original);
    const fallback = container.querySelector('video')!;
    expect(fallback).toHaveAttribute('src', mobile);
    expect(fallback.preload).toBe('metadata');
    fireEvent.error(fallback);
    const mirror = container.querySelector('video')!;
    expect(mirror.src).toBe(mobile.replace('a1.', 'a2.'));
    expect(mirror.autoplay).toBe(false);
    fireEvent.loadedMetadata(mirror);
    expect(mirror.currentTime).toBeCloseTo(158.5 / 60);
    Object.defineProperty(mirror, 'readyState', { value: 3 });
    mirror.currentTime = 14;
    fireEvent.click(freeze);
    expect(mirror.currentTime).toBeCloseTo(158.5 / 60);
  });
  it('waits for an explicit movie request and releases the decoder on leaving', () => {
    const { container } = render(<GravityViewer series={{ ...series, film: video }} {...props} />);
    expect(container.querySelector('video')).toBeNull();
    const launch = screen.getByRole('link', { name: /^Film/ });
    let intercepted: boolean | undefined;
    document.addEventListener(
      'click',
      (event) => {
        intercepted = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    fireEvent.click(launch, { metaKey: true });
    expect(intercepted).toBe(false);
    expect(container.querySelector('video')).toBeNull();
    fireEvent.click(launch);
    const file = container.querySelector('video')!;
    expect(file.autoplay).toBe(false);
    expect(file.preload).toBe('none');
    fireEvent.click(screen.getByRole('button', { name: en.gravityFreeze }));
    expect(file.preload).toBe('metadata');
    expect(file.currentTime).toBe(0);
    fireEvent.loadedMetadata(file);
    expect(Math.floor(60 * file.currentTime)).toBe(158);
    file.currentTime = 8;
    fireEvent.loadedMetadata(file);
    expect(file.currentTime).toBe(8);
    fireEvent.click(screen.getByRole('link', { name: /Still/ }));
    expect(file.getAttribute('src')).toBeNull();
    expect(location.search).toBe('?expression=gravity&angle=syzygy');
    expect(container.querySelector('video')).toBeNull();
  });
});
