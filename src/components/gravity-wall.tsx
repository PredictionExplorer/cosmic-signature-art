import Link from 'next/link';
import { hangGravityWall } from '@/lib/art/gravity-hanging';
import { getGravityIndex } from '@/lib/art/server';
import { gravityViews, isGravityName, type GravityWork, type GravityName } from '@/lib/art/gravity';
import { seedPackageUrl } from '@/lib/art/constants';
import { workFolio, workNumber } from '@/lib/art/number';
import type { Messages } from '@/lib/i18n/en';
import { localizedPath, type Locale } from '@/lib/i18n/routing';
import { fill } from '@/lib/i18n/format';
import { GRAVITY_LABELS } from './gravity-viewer.words';
import { PreviewImage } from './preview-image';
import styles from './gravity.module.css';

function card(row: GravityWork, angle: GravityName) {
  const name = row.cover === angle ? 'gravity' : 'gravity_' + angle;
  return (size: 'card' | 'preview' | 'full') =>
    seedPackageUrl(row.seed, 'images/web/' + name + '_' + size + '.webp');
}

export async function GravityWall({
  locale,
  t,
  angle,
  medium,
}: {
  locale: Locale;
  t: Messages;
  angle?: string | string[];
  medium: 'ink' | 'light' | 'gravity';
}) {
  const index = await getGravityIndex();
  const works = medium === 'ink' ? (index?.filter((w) => w.hasInk) ?? null) : index;
  const gravity = medium === 'gravity';
  const selected = isGravityName(angle) ? angle : null;
  const collection = localizedPath(locale, '/collection');
  const gallery = collection + '?expression=gravity';
  return (
    <main
      className={styles.wall}
      id="main"
      data-medium={medium}
      data-night={medium !== 'ink' || undefined}
      data-order="gravity"
    >
      <div className={styles.top}>
        <Link href={collection}>← {t.collection}</Link>
        <nav aria-label={t.ways} className={styles.actions}>
          {(['light', 'ink', 'gravity'] as const).map((id) => {
            const name = id === 'gravity' ? t.gravityLabel : t[id];
            const target =
              id === 'gravity' ? gallery : collection + '?expression=' + id + '&layout=wall';
            return id === medium ? (
              <span key={id} aria-current="page">
                {name}
              </span>
            ) : (
              <Link
                key={id}
                prefetch={false}
                href={target + (selected ? '&angle=' + selected : '')}
              >
                {name}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className={styles.intro}>
        <h1 className={styles.display}>{gravity ? t.gravityLabel : t[medium]}</h1>
        <p>{gravity ? t.gravityIntro : medium === 'ink' ? t.homeLineInk : t.homeLineLight}</p>
      </div>
      <div className={styles.line}>
        {gravity ? (
          <nav aria-label={t.gravityAllViews} className={styles.filters}>
            <Link
              prefetch={false}
              href={gallery}
              scroll={false}
              aria-current={!selected ? 'page' : undefined}
            >
              {t.gravitySelected}
            </Link>
            {gravityViews.map((name) => (
              <Link
                prefetch={false}
                key={name}
                href={gallery + '&angle=' + name}
                scroll={false}
                aria-current={selected === name ? 'page' : undefined}
              >
                {t[GRAVITY_LABELS[name]]}
              </Link>
            ))}
          </nav>
        ) : (
          <span>{t.gravityArtTitle}</span>
        )}
        {works?.length ? (
          <p className={styles.reading}>
            {works.length === 1
              ? t.oneWork
              : fill(t.worksCount, { count: new Intl.NumberFormat(locale).format(works.length) })}
          </p>
        ) : null}
      </div>
      {works?.length ? (
        <ul className={styles.works} id="works">
          {hangGravityWall(works, selected ?? undefined).map((row, index) => {
            const view = row.view;
            const name = gravity ? t[GRAVITY_LABELS[view]] : t[medium];
            const photo = card(row, view);
            const prefix = medium === 'ink' ? 'ember_' : '';
            const still = (size: 'preview' | 'full') =>
              seedPackageUrl(row.seed, 'images/web/' + prefix + size + '.webp');
            const destination = gravity ? 'gravity&angle=' + view : medium + '&view=still';
            return (
              <li key={row.id}>
                <Link
                  prefetch={false}
                  href={localizedPath(locale, `/art/${row.id}?expression=${destination}`)}
                  aria-labelledby={'gravity-caption-' + row.id}
                >
                  <PreviewImage
                    src={gravity ? photo('card') : still('preview')}
                    srcSet={
                      gravity
                        ? photo('card') +
                          ' 864w, ' +
                          photo('preview') +
                          ' 1728w, ' +
                          photo('full') +
                          ' 3456w'
                        : still('preview') + ' 640w, ' + still('full') + ' 3456w'
                    }
                    sizes={
                      index < 2
                        ? '(max-width: 640px) 94vw, 45vw'
                        : '(max-width: 640px) 94vw, (max-width:940px) 45vw, 30vw'
                    }
                    width={3456}
                    height={2234}
                    alt={workNumber(row.id) + ' · ' + name}
                    fetchPriority={index < 2 ? 'high' : 'auto'}
                    loading={index < 2 ? 'eager' : 'lazy'}
                    decoding="async"
                  />
                  <div className={styles.credit} id={'gravity-caption-' + row.id}>
                    <i>{workFolio(row.id)}</i>
                    <em>{name}</em>
                    <span aria-hidden>↗</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p role="status" className={styles.empty}>
          {works ? t.noWorks : t.recordUnavailable}
        </p>
      )}
    </main>
  );
}
