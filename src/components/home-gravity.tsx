import Link from 'next/link';
import { indexedWork } from '@/lib/art/collection-index';
import { seedPackageUrl } from '@/lib/art/constants';
import { workNumber } from '@/lib/art/number';
import type { Messages } from '@/lib/i18n/en';
import { localizedPath, type Locale } from '@/lib/i18n/routing';
import { PreviewImage } from './preview-image';
import styles from './gravity.module.css';

/** The same published double eclipse as the app's three-way comparison.
 * The day's plate and its short film retain their first-paint priority. */
export function HomeGravity({ t, locale }: { t: Messages; locale: Locale }) {
  const work = indexedWork(47);
  if (!work) return null;
  const file = (size: string) =>
    seedPackageUrl(work.seed as `0x${string}`, 'images/web/gravity_' + size + '.webp');
  const href = localizedPath(locale, '/art/47?expression=gravity&angle=syzygy');
  return (
    <section className={styles.feature} id="gravity" aria-labelledby="gravity-heading">
      <div className={styles.featureCopy}>
        <span className={styles.eyebrow}>
          {workNumber(work.id)} / {t.gravitySyzygy}
        </span>
        <h2 className={styles.display} id="gravity-heading">
          {t.gravityLabel}
        </h2>
        <p>{t.gravityIntro}</p>
        <div>
          <Link prefetch={false} href={href}>
            {t.enterWork} →
          </Link>
          <Link prefetch={false} href={localizedPath(locale, '/collection?expression=gravity')}>
            {t.gravityGallery} →
          </Link>
        </div>
      </div>
      <Link
        prefetch={false}
        href={href}
        className={styles.featureImage}
        tabIndex={-1}
        aria-hidden="true"
      >
        <PreviewImage
          src={file('preview')}
          srcSet={file('card') + ' 864w, ' + file('preview') + ' 1728w, ' + file('full') + ' 3456w'}
          sizes="(max-width: 880px) 100vw, 61vw"
          width={3456}
          height={2234}
          loading="lazy"
          decoding="async"
        />
      </Link>
    </section>
  );
}
