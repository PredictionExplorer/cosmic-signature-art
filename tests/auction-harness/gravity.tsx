// A separate entry point in the local UI harness. No wallet, network record or live video.
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-mono/400.css';
import '../../src/app/typefaces.css';
import '../../src/app/globals.css';
import { GravityViewer } from '@/components/gravity-viewer';
import { GRAVITY_WORDS } from '@/components/gravity-viewer.words';
import { MotionProvider } from '@/components/motion-provider';
import { gravityFromManifest, isGravityView } from '@/lib/art/gravity';
import { en } from '@/lib/i18n/en';
import { words } from '@/lib/i18n/words';
import { gravityManifest } from '../gravity-manifest';

const query = new URLSearchParams(location.search);
const angle = query.get('angle');
const seed = '0x' + '1'.repeat(64);
const packet = gravityManifest(seed);
const record = query.has('pending')
  ? {
      ...packet,
      gravity: { ...packet.gravity, film: undefined },
      assets: packet.assets.filter((file) => file.kind === 'image'),
    }
  : packet;
const series = gravityFromManifest(record, location.origin + '/fixture/' + seed + '/');
if (!series) throw new Error('The test packet no longer satisfies the publisher contract');

createRoot(document.getElementById('root')!).render(
  <MotionProvider>
    <main id="main" className="work-page">
      <GravityViewer
        series={series}
        t={words(en, GRAVITY_WORDS)}
        locale="en"
        initial={isGravityView(angle) ? angle : 'cover'}
        next={1}
        ink
      />
    </main>
  </MotionProvider>,
);
