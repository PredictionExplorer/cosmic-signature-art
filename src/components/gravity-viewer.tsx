'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react';
import type { GravityPhoto, GravitySet, GravityView } from '@/lib/art/gravity';
import { gravityPhoto } from '@/lib/art/gravity';
import { ART_MEDIA_ORIGINS } from '@/lib/art/constants';
import { workFolio, workNumber } from '@/lib/art/number';
import { localizedPath, type Locale } from '@/lib/i18n/routing';
import { useMotion } from './motion-provider';
import { useRoom } from './room-ground';
import { useOpenSheet } from './sheets-store';
import { PreviewImage } from './preview-image';
import { GRAVITY_LABELS, type GravityWords } from './gravity-viewer.words';
import styles from './gravity.module.css';

interface Props {
  series: GravitySet;
  t: GravityWords;
  locale: Locale;
  initial: GravityView;
  previous?: number;
  next?: number;
  ink: boolean;
}

function link(locale: Locale, id: number, angle: GravityView) {
  return localizedPath(
    locale,
    `/art/${id}?expression=gravity${angle === 'cover' ? '' : '&angle=' + angle}`,
  );
}

function alternate(file: string, attempt: number) {
  const next = ART_MEDIA_ORIGINS[attempt];
  return next && file.startsWith(ART_MEDIA_ORIGINS[0] + '/')
    ? next + file.slice(ART_MEDIA_ORIGINS[0].length)
    : file;
}

const noSubscription = () => () => {};
const desktopSnapshot = () => false;

function exposureTime(frame: number) {
  return (frame + 0.5) / 60;
}

/** A separate clock from the two films of the paired room. No file is opened
 * until a visitor chooses the film. Pausing the venue takes precedence. */
function Projection({
  series,
  t,
  poster,
  stillHref,
  onPhoto,
  play,
}: {
  series: GravitySet;
  t: GravityWords;
  poster: GravityPhoto;
  stillHref: string;
  onPhoto: (e: MouseEvent<HTMLAnchorElement>) => void;
  play: boolean;
}) {
  const film = series.film!;
  const { paused, reducedMotion } = useMotion();
  const sheet = useOpenSheet();
  const [attempt, setAttempt] = useState(0);
  // A direct film link arrives with playback paused and no media preloaded.
  // Match the server during hydration, then take one viewport reading for this
  // viewing. Rotating a phone mid-film must never replace the playing source.
  const [narrow] = useState(
    () =>
      typeof window !== 'undefined' && Boolean(window.matchMedia?.('(max-width:640px)').matches),
  );
  const mobile = useSyncExternalStore(noSubscription, () => narrow, desktopSnapshot);
  const [fallback, setFallback] = useState(false);
  const small = mobile || fallback;
  const player = useRef<HTMLVideoElement | null>(null);
  // WebKit can discard a seek issued before the timeline is known. Retain the
  // requested position across source failover and consume it once metadata arrives.
  const pendingSeek = useRef<number | undefined>(undefined);
  const failed = attempt >= ART_MEDIA_ORIGINS.length;
  const url = alternate(small ? film.mobile : film.url, attempt);
  const attach = useCallback(
    (video: HTMLVideoElement | null) => {
      if (!video) return;
      player.current = video;
      if (video.getAttribute('src') !== url) video.src = url;
      let visible = true;
      const pause = () => {
        if (document.hidden || !visible) video.pause();
      };
      const observer =
        typeof IntersectionObserver === 'undefined'
          ? null
          : new IntersectionObserver(([entry]) => {
              if (!entry) return;
              visible = entry.isIntersecting;
              pause();
            });
      observer?.observe(video);
      video.addEventListener('play', pause);
      document.addEventListener('visibilitychange', pause);
      return () => {
        video.removeEventListener('play', pause);
        observer?.disconnect();
        document.removeEventListener('visibilitychange', pause);
        video.pause();
        video.removeAttribute('src');
        video.load();
        player.current = null;
      };
    },
    [url],
  );
  useEffect(() => {
    const video = player.current;
    if (!video) return;
    if (paused || sheet) video.pause();
  }, [paused, sheet]);
  function freeze() {
    const video = player.current;
    if (!video) return;
    video.pause();
    const time = exposureTime(film.apexFrame);
    if (video.readyState === 0) {
      pendingSeek.current = time;
      video.preload = 'metadata';
    } else {
      pendingSeek.current = undefined;
      video.currentTime = time;
    }
  }
  const go = play && !paused && !reducedMotion && !sheet && attempt === 0 && !fallback;
  return (
    <>
      <div className={styles.gate}>
        {failed ? (
          <p role="status">{t.gravityMissing}</p>
        ) : (
          <video
            src={url}
            key={attempt + '-' + small}
            ref={attach}
            controls
            playsInline
            muted
            autoPlay={go}
            preload={go || fallback || attempt > 0 ? 'metadata' : 'none'}
            poster={poster.preview}
            width={3456}
            height={2234}
            aria-label={workNumber(series.id) + ' · ' + t.gravityLabel + ' · ' + t.film}
            onLoadedMetadata={(e) => {
              const time = pendingSeek.current;
              if (time !== undefined) {
                pendingSeek.current = undefined;
                e.currentTarget.pause();
                e.currentTarget.currentTime = time;
              }
            }}
            onError={(e) => {
              pendingSeek.current ??= e.currentTarget.currentTime;
              if (!small) {
                setFallback(true);
                setAttempt(0);
              } else setAttempt((i) => i + 1);
            }}
          />
        )}
      </div>
      <div className={styles.transport}>
        <a href={stillHref} onClick={onPhoto}>
          ← {t.still}
        </a>
        <span className={styles.reading}>{film.durationSeconds} s · 60 fps</span>
        {!failed && (
          <button type="button" onClick={freeze}>
            {t.gravityFreeze}
          </button>
        )}
        <a target="_blank" href={film.url} rel="noreferrer">
          {t.film} · 3456 ↗
        </a>
        <a target="_blank" href={film.master} rel="noreferrer">
          {t.gravityMaster} · HEVC ↗
        </a>
      </div>
    </>
  );
}

function Camera({ photo, t, locale }: { photo: GravityPhoto; t: GravityWords; locale: Locale }) {
  const degrees = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const percentage = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const facts = [
    [t.gravityStep, new Intl.NumberFormat(locale).format(photo.step)],
    [t.gravityElevation, degrees.format(photo.elevation) + '°'],
    [t.gravityAzimuth, degrees.format(photo.yaw) + '°'],
    [t.gravityRoll, degrees.format(photo.roll) + '°'],
    ...(photo.coverage.length
      ? [[t.gravityCoverage, photo.coverage.map((v) => percentage.format(v)).join(' · ')]]
      : []),
  ];
  return (
    <div className={styles.specs}>
      <div>
        <h2>{t.gravityCamera}</h2>
        <p>{t.gravityDescription}</p>
      </div>
      <dl>
        {facts.map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h2>{t.gravityFiles}</h2>
        <nav aria-label={t.gravityFiles}>
          {[
            [photo.full, 'WebP', '3456 × 2234'],
            [photo.print, 'PNG', '3456 × 2234'],
            [photo.wall, 'PNG', '6912 × 4468'],
          ].map(([href, kind, size]) => (
            <a key={href} target="_blank" rel="noreferrer" href={href}>
              <span>{kind}</span>
              <span>{size} ↗</span>
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
}

export function GravityViewer({ series, t, locale, initial, previous, next, ink }: Props) {
  useRoom('night');
  const sheet = useOpenSheet();
  const [selected, setSelected] = useState<GravityView>(initial);
  const [play, setPlay] = useState(false);
  const [origin, setOrigin] = useState(0);
  const [decoded, setDecoded] = useState('');
  const presentation = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [focused, setFocused] = useState(false);
  const open = () => {
    setFocused(true);
    dialog.current?.showModal();
  };
  const photo = gravityPhoto(series, selected);
  const moving = selected === 'film' && !!series.film;
  const label = t[GRAVITY_LABELS[photo.name]];
  const number = workNumber(series.id);
  const alt = [number, t.gravityLabel, label].join(' · ');
  const address = (id: number) => localizedPath(locale, '/art/' + id);
  const choose = useCallback((next: GravityView) => {
    setSelected(next);
    setOrigin(0);
    setPlay(next === 'film');
    const url = new URL(location.href);
    url.searchParams.set('angle', next);
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, []);
  // The server sends a working address even before the player is interactive.
  // After hydration only an ordinary activation switches the view in place.
  function selectView(e: MouseEvent<HTMLAnchorElement>, view: GravityView) {
    if (e.defaultPrevented || e.button !== 0 || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey)
      return;
    e.preventDefault();
    choose(view);
    // At the file notes the picture can be mostly above the viewport.
    // Bring it back without stealing keyboard focus from the chosen view.
    const node = presentation.current;
    if (node && node.getBoundingClientRect().top < -64)
      node.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  const move = useCallback(
    (d: number) => {
      const i = series.photos.indexOf(photo);
      choose(series.photos[(i + d + series.photos.length) % series.photos.length].name);
    },
    [series.photos, photo, choose],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!dialog.current?.open && (presentation.current?.getBoundingClientRect().bottom ?? 0) < 0)
        return;
      if (sheet || moving || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey)
        return;
      if (
        (e.target as HTMLElement)?.closest?.('input,select,textarea,video,[contenteditable=true]')
      )
        return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        move(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [move, moving, sheet]);
  const shot = (n: number) => link(locale, n, moving ? 'cover' : photo.name);
  const work = address(series.id);
  const failed = origin >= ART_MEDIA_ORIGINS.length;
  const full = alternate(photo.full, origin);
  const preview = alternate(photo.preview, origin);
  // WebKit can finish a cached image before React attaches, with no second
  // load event. Observe first, then check its current state. An old camera
  // or failed mirror can no longer reveal itself after the viewer has moved.
  const watchPrint = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return;
      let active = true;
      const lost = () => {
        if (!active) return;
        active = false;
        setOrigin((current) => (current === origin ? current + 1 : current));
      };
      const reveal = () => {
        if (active && img.isConnected && img.complete && img.naturalWidth) setDecoded(preview);
      };
      const loaded = () => {
        if (typeof img.decode === 'function') void img.decode().then(reveal, reveal);
        else reveal();
      };
      img.addEventListener('load', loaded);
      img.addEventListener('error', lost);
      if (img.complete && img.naturalWidth) loaded();
      else if (img.complete && img.currentSrc) queueMicrotask(lost);
      return () => {
        active = false;
        img.removeEventListener('load', loaded);
        img.removeEventListener('error', lost);
      };
    },
    [origin, preview],
  );
  return (
    <section
      ref={presentation}
      className={styles.room}
      aria-label={t.gravityLabel}
      data-expression="gravity"
      data-gravity-view={moving ? 'film' : photo.name}
    >
      {moving ? (
        <Projection
          series={series}
          t={t}
          poster={photo}
          stillHref={link(locale, series.id, 'syzygy')}
          onPhoto={(e) => selectView(e, 'syzygy')}
          play={play}
        />
      ) : (
        <div className={styles.gate}>
          {failed ? (
            <p role="status">{t.gravityMissing}</p>
          ) : (
            <button
              type="button"
              className={styles.enlarge}
              aria-label={t.fullScreen + ' · ' + alt}
              onClick={open}
            >
              <PreviewImage
                key={photo.name}
                src={alternate(photo.card, origin)}
                width={864}
                height={559}
                className={styles.contact}
                alt=""
                aria-hidden="true"
                fetchPriority="high"
              />
              <img
                key={preview}
                className={styles.finished}
                data-ready={decoded === preview ? 'true' : undefined}
                ref={watchPrint}
                src={preview}
                srcSet={preview + ' 1728w, ' + full + ' 3456w'}
                sizes="(max-aspect-ratio: 3/2) 100vw, 150svh"
                width={3456}
                height={2234}
                fetchPriority="high"
                alt={alt}
              />
            </button>
          )}
        </div>
      )}
      <div className={styles.caption}>
        <span className={styles.numeral}>{workFolio(series.id)}</span>
        <p aria-live="polite">
          <em>{t.gravityLabel}</em>
          <span aria-hidden> · </span>
          {moving ? t.film : label}
        </p>
        <nav aria-label={t.ways} className={styles.ways}>
          <Link prefetch={false} href={work + '?expression=light&view=still'}>
            {t.light}
          </Link>
          {ink ? (
            <Link prefetch={false} href={work + '?expression=ink&view=still'}>
              {t.ink}
            </Link>
          ) : null}
          <span aria-current="page">{t.gravityLabel}</span>
          {!moving && series.film ? (
            <a href={link(locale, series.id, 'film')} onClick={(e) => selectView(e, 'film')}>
              {t.film} ▷
            </a>
          ) : null}
          {!moving ? (
            <button type="button" onClick={open}>
              {t.fullScreen}
            </button>
          ) : null}
        </nav>
      </div>
      <div className={styles.sheet}>
        <nav aria-label={t.gravityAllViews} className={styles.angles}>
          {series.photos.map((p, i) => (
            <a
              key={p.name}
              href={link(locale, series.id, p.name)}
              onClick={(e) => selectView(e, p.name)}
              aria-current={!moving && photo.name === p.name ? 'true' : undefined}
            >
              <PreviewImage src={p.card} width={864} height={559} loading="lazy" decoding="async" />
              <span>
                <i aria-hidden>0{i + 1}</i>
                {t[GRAVITY_LABELS[p.name]]}
              </span>
            </a>
          ))}
        </nav>
        {!series.film ? <p className={styles.pending}>{t.gravityPending}</p> : null}
        {!moving ? <Camera photo={photo} t={t} locale={locale} /> : null}
        <nav className={styles.between} aria-label={t.collection}>
          {previous != null ? (
            <Link
              prefetch={false}
              href={shot(previous)}
              aria-label={t.previousWork + ' · ' + workNumber(previous)}
            >
              ← {workFolio(previous)}
            </Link>
          ) : (
            <span />
          )}
          <Link prefetch={false} href={localizedPath(locale, '/collection?expression=gravity')}>
            {t.gravityBack}
          </Link>
          {next != null ? (
            <Link
              prefetch={false}
              href={shot(next)}
              aria-label={t.nextWork + ' · ' + workNumber(next)}
            >
              {workFolio(next)} →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </div>
      <dialog
        className={styles.focus}
        ref={dialog}
        aria-label={alt}
        onClose={() => setFocused(false)}
      >
        <button
          type="button"
          className={styles.closeImage}
          onClick={() => dialog.current?.close()}
          aria-label={t.exitFullScreen}
        >
          {focused ? (
            <img src={full} width={3456} height={2234} alt={alt} decoding="async" />
          ) : null}
        </button>
        <div>
          <button type="button" onClick={() => move(-1)} aria-label={t.previousPhoto}>
            ←
          </button>
          <span>{label}</span>
          <button type="button" onClick={() => move(1)} aria-label={t.nextPhoto}>
            →
          </button>
          <button type="button" onClick={() => dialog.current?.close()}>
            {t.close} ×
          </button>
        </div>
      </dialog>
    </section>
  );
}
