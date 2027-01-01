import type { WordList, Words } from '@/lib/i18n/words';
import type { GravityName } from '@/lib/art/gravity';

export const GRAVITY_LABELS = {
  syzygy: 'gravitySyzygy',
  eclipse: 'gravityEclipse',
  slingshot: 'gravitySlingshot',
  horizon: 'gravityHorizon',
  orbit: 'gravityOrbit',
  inscription: 'gravityInscription',
} as const satisfies Record<GravityName, string>;
export const GRAVITY_WORDS = [
  'ink',
  'light',
  'still',
  'film',
  'fullScreen',
  'exitFullScreen',
  'close',
  'ways',
  'previousWork',
  'previousPhoto',
  'nextPhoto',
  'nextWork',
  'collection',
  'gravityLabel',
  'gravityAllViews',
  'gravityCamera',
  'gravityFiles',
  'gravityMaster',
  'gravityElevation',
  'gravityAzimuth',
  'gravityStep',
  'gravityRoll',
  'gravityCoverage',
  'gravityDescription',
  'gravityFreeze',
  'gravityPending',
  'gravityMissing',
  'gravityBack',
  ...Object.values(GRAVITY_LABELS),
] as const satisfies WordList;
export type GravityWords = Words<typeof GRAVITY_WORDS>;
