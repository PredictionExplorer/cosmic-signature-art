import type { ReactNode } from 'react';
import Link from 'next/link';
import type { ArtFilm, ArtInterpretation, Artwork } from '@/lib/art/types';
import type { Messages } from '@/lib/i18n/en';
import { expressionWord, filmLabel, formatBytes } from '@/lib/i18n/format';
import { localizedPath, type Locale } from '@/lib/i18n/routing';
import { words } from '@/lib/i18n/words';
import { indexedAssetUrl, indexedWork, type IndexedWork } from '@/lib/art/collection-index';
import { workOrbit } from '@/lib/art/orbit-records';
import { NBSP, SEPARATOR, unbroken } from '@/lib/typography';
import { GRAVITY_LABELS } from './gravity-viewer.words';
import { CopyButton } from './copy-button';
import { VerifyDownload, type VerifiableFile } from './verify-download';
import { VERIFY_DOWNLOAD_WORDS } from './verify-download.words';
import styles from './artwork-record.module.css';

export function RecordRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** `0x7406…6c6c` with the whole address in the accessible name; the full form when asked. */
export function compactAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function ChainAddress({
  address,
  compact = false,
  copy,
}: {
  address: string;
  compact?: boolean;
  /** Offer one word that copies the full address; the labels are the visitor's. */
  copy?: { label: string; copied: string };
}) {
  return (
    <span className={compact ? `${styles.address} ${styles.compact}` : styles.address}>
      <a
        href={`https://arbiscan.io/address/${address}`}
        target="_blank"
        rel="noreferrer"
        title={address}
      >
        <code>{compact ? compactAddress(address) : address}</code>
        {compact ? <span className="sr-only"> {address}</span> : null}
      </a>
      {copy ? (
        <CopyButton
          className={styles.copy}
          value={address}
          label={copy.label}
          copied={copy.copied}
        />
      ) : null}
    </span>
  );
}

export function RecordDate({ value, locale }: { value: string; locale: Locale }) {
  return (
    <time dateTime={value}>
      {new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
        new Date(value),
      )}
    </time>
  );
}

const CLOCK_PARTS = new Set<Intl.DateTimeFormatPartTypes>(['hour', 'minute', 'dayPeriod']);

/**
 * A date and time in UTC, the way the record states when it was read. The zone follows the
 * clock, wherever the locale puts the clock (before the date in Vietnamese, after its day
 * period in Korean), and the line may break between the date and the clock but never inside
 * the clock: 11:15 PM UTC stays whole.
 */
export function recordTime(value: Date, locale: Locale) {
  const parts = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).formatToParts(value);
  const first = parts.findIndex((part) => CLOCK_PARTS.has(part.type));
  let last = first;
  for (let index = first; index < parts.length; index += 1) {
    if (CLOCK_PARTS.has(parts[index].type)) last = index;
    else if (parts[index].type !== 'literal') break;
  }
  const text = (from: number, to: number) =>
    parts
      .slice(from, to)
      .map((part) => part.value)
      .join('');
  return `${text(0, first)}${unbroken(`${text(first, last + 1)} UTC`)}${text(last + 1, parts.length)}`;
}

export function shortHash(hash: string) {
  return `${hash.slice(0, 4)}…${hash.slice(-4)}`;
}

function fileFormat(url?: string) {
  const match = /\.([a-z0-9]+)(?:\?|#|$)/i.exec(url ?? '');
  if (!match) return undefined;
  const extension = match[1].toLowerCase();
  return extension === 'webp' ? 'WebP' : extension === 'mp4' ? 'MP4' : extension.toUpperCase();
}

/** A label as a line begins: the catalog keeps the sweep lowercase for use mid-sentence. */
export function sentenceCase(label: string, locale: Locale) {
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}

const indexFilmIds: Record<string, string> = {
  normal: 'main',
  medium: 'medium',
  slow: 'slow',
  sweep: 'sweep',
};

/**
 * The index knows byte sizes and hashes the live manifest parser does not carry; they are
 * attached only when the index describes the same seed and the same published path.
 */
function indexedMedia(work: Artwork, media: ArtInterpretation): IndexedWork['media']['ink'] {
  const indexed = indexedWork(work.id);
  if (!indexed || !work.seed || indexed.seed !== work.seed) return undefined;
  return media.id === 'ink'
    ? indexed.media.ink
    : media.id === 'light'
      ? indexed.media.light
      : undefined;
}

function sameAsset(indexed: IndexedWork | undefined, path: string | undefined, url?: string) {
  return !!indexed && !!path && !!url && indexedAssetUrl(indexed, path) === url;
}

/**
 * Files by medium: the still, the master and every published film of each expression, with
 * dimensions, duration, size and hash where the publisher states them. Every link leaves the
 * venue, so every link carries the one outward arrow.
 */
export function ArtworkSources({
  work,
  locale,
  t,
}: {
  work: Artwork;
  locale: Locale;
  t: Messages;
}) {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const indexed = indexedWork(work.id);
  const sameSeed = !!indexed && !!work.seed && indexed.seed === work.seed;
  const expressionName = (media: ArtInterpretation) => expressionWord(media, t);
  // Each fact stays whole ("3,456 × 2,234 px", "8.1 MB", "sha256 4179…66e4"); a line breaks only
  // between facts, after a separator.
  const line = (parts: (string | undefined)[]) =>
    parts
      .filter((part): part is string => Boolean(part))
      .map(unbroken)
      .join(SEPARATOR);
  /** The manifest path of a published file, "videos/web/ember.mp4", from its seed-package URL. */
  const manifestPath = (url?: string) => {
    if (!url || !work.seed) return undefined;
    const marker = `/${work.seed}/`;
    const at = url.indexOf(marker);
    return at === -1 ? undefined : url.slice(at + marker.length);
  };
  const copy = { label: t.copyAddress, copied: t.copied };
  /** The published hash of a film: its source's, or its own only when it is the published file. */
  const filmHash = (film: ArtFilm, indexedHash?: string) =>
    film.sourceSha256 ??
    (film.delivery === 'original-web' ? film.sha256 : undefined) ??
    indexedHash;
  const verifiable: VerifiableFile[] = [];
  const gravity = work.gravity;
  const files: { url: string; label: string; hash: string }[] = [];
  if (gravity) {
    const add = (url: string, label: string) => {
      const path = manifestPath(url);
      if (!path || !gravity.hashes[path]) return;
      const hash = gravity.hashes[path];
      files.push({ url, label, hash });
      verifiable.push({ label: t.gravityLabel + SEPARATOR + label, path, sha256: hash });
    };
    for (const photo of gravity.photos) {
      const name = t[GRAVITY_LABELS[photo.name]];
      add(photo.full, line([name, 'WebP', '3456 × 2234']));
      add(photo.print, line([name, 'PNG', '3456 × 2234']));
      add(photo.wall, line([name, 'PNG', '6912 × 4468']));
    }
    if (gravity.film) {
      add(gravity.film.url, line([t.film, 'H.264', '3456 × 2234']));
      add(gravity.film.master, line([t.gravityMaster, 'HEVC', '3456 × 2234']));
    }
  }
  return (
    <section className={styles.sources} aria-labelledby="sources-title">
      <h2 id="sources-title" className={styles.sectionTitle}>
        {t.sources}
      </h2>
      <div className={styles.editions}>
        {work.media.map((media) => {
          const facts = indexedMedia(work, media);
          const stillKnown = sameSeed && sameAsset(indexed, facts?.still?.path, media.sourceUrl);
          const stillBytes = stillKnown ? facts?.still?.bytes : undefined;
          const stillHash = media.stillSha256 ?? (stillKnown ? facts?.still?.sha256 : undefined);
          const stillPath = manifestPath(media.sourceUrl);
          if (stillHash && stillPath)
            verifiable.push({
              label: `${expressionName(media)} · ${t.still}`,
              path: stillPath,
              sha256: stillHash,
            });
          // The master's hash comes from the still ladder, which hashed the file it cut the rungs from.
          const masterPath = manifestPath(media.master);
          if (media.masterSha256 && masterPath)
            verifiable.push({
              label: `${expressionName(media)} · ${t.masterFile}`,
              path: masterPath,
              sha256: media.masterSha256,
            });
          return (
            <article className={styles.edition} key={media.id}>
              <h3>{expressionName(media)}</h3>
              <ul>
                {media.sourceUrl ? (
                  <li>
                    <a href={media.sourceUrl} target="_blank" rel="noreferrer">
                      {line([
                        t.still,
                        fileFormat(media.sourceUrl),
                        media.width && media.height
                          ? `${number.format(media.width)} × ${number.format(media.height)} px`
                          : undefined,
                        stillBytes ? formatBytes(stillBytes, locale) : undefined,
                        stillHash ? `sha256 ${shortHash(stillHash)}` : undefined,
                      ])}
                      {NBSP}↗
                    </a>
                    {stillHash ? (
                      <CopyButton className={styles.copy} value={stillHash} {...copy} />
                    ) : null}
                  </li>
                ) : null}
                {media.master ? (
                  <li>
                    <a href={media.master} target="_blank" rel="noreferrer">
                      {line([
                        t.masterFile,
                        fileFormat(media.master),
                        media.masterSha256 ? `sha256 ${shortHash(media.masterSha256)}` : undefined,
                      ])}
                      {NBSP}↗
                    </a>
                    {media.masterSha256 ? (
                      <CopyButton className={styles.copy} value={media.masterSha256} {...copy} />
                    ) : null}
                  </li>
                ) : null}
                {media.films.map((film) => {
                  const indexedFilm = facts?.films[indexFilmIds[film.id] ?? film.id];
                  const href = film.sourceUrl ?? film.src;
                  const known = sameSeed && sameAsset(indexed, indexedFilm?.path, href);
                  const hash = filmHash(film, known ? indexedFilm?.sha256 : undefined);
                  const path = manifestPath(href);
                  if (hash && path)
                    verifiable.push({
                      label: `${expressionName(media)} · ${sentenceCase(filmLabel(film, t), locale)}`,
                      path,
                      sha256: hash,
                    });
                  return (
                    <li key={film.variantKey}>
                      <a href={href} target="_blank" rel="noreferrer">
                        {line([
                          sentenceCase(filmLabel(film, t), locale),
                          film.durationSeconds
                            ? `${number.format(Math.round(film.durationSeconds))} s`
                            : undefined,
                          known && indexedFilm?.width && indexedFilm?.height
                            ? `${number.format(indexedFilm.width)} × ${number.format(indexedFilm.height)} px`
                            : undefined,
                          known && indexedFilm?.bytes
                            ? formatBytes(indexedFilm.bytes, locale)
                            : undefined,
                          hash ? `sha256 ${shortHash(hash)}` : undefined,
                        ])}
                        {NBSP}↗
                      </a>
                      {hash ? <CopyButton className={styles.copy} value={hash} {...copy} /> : null}
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
        {files.length ? (
          <article className={styles.edition}>
            <h3>{t.gravityLabel}</h3>
            <details>
              <summary className={styles.gravitySummary}>{t.gravityFiles}</summary>
              <ul>
                {files.map((f) => (
                  <li key={f.url}>
                    <a href={f.url} target="_blank" rel="noreferrer">
                      {f.label}
                      {NBSP}↗
                    </a>
                    <CopyButton className={styles.copy} value={f.hash} {...copy} />
                  </li>
                ))}
              </ul>
            </details>
            <Link
              className="text-link"
              href={localizedPath(locale, `/art/${work.id}?expression=gravity`)}
            >
              {t.gravityAllViews} →
            </Link>
          </article>
        ) : null}
        {!work.media.length && !files.length ? (
          <p className={styles.note}>{t.noMediaFiles}</p>
        ) : null}
      </div>
      {verifiable.length ? (
        <VerifyDownload files={verifiable} t={words(t, VERIFY_DOWNLOAD_WORDS)} />
      ) : null}
      {/* Beside Verify a download, the orbit's own check: a page of this venue, so no arrow. */}
      {workOrbit(work.id) ? (
        <p className={styles.verifyOrbit}>
          <Link href={localizedPath(locale, `/verify/orbit/${work.id}`)}>{t.verifyOrbit}</Link>
        </p>
      ) : null}
      <ul className={styles.records}>
        {work.provenance.metadataUrl ? (
          <li>
            <a href={work.provenance.metadataUrl} target="_blank" rel="noreferrer">
              {t.metadataRecord} ↗
            </a>
          </li>
        ) : null}
        {work.provenance.manifestUrl ? (
          <li>
            <a href={work.provenance.manifestUrl} target="_blank" rel="noreferrer">
              {t.mediaManifest} ↗
            </a>
          </li>
        ) : null}
        <li>
          <a href={work.provenance.recordUrl} target="_blank" rel="noreferrer">
            {t.indexedRecord} ↗
          </a>
        </li>
      </ul>
    </section>
  );
}
