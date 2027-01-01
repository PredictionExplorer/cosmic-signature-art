import { cache } from 'react';
import { gravityIndex, gravityFromManifest, type GravityWork, type GravityView } from './gravity';
import { MEDIA_REVALIDATE_SECONDS, seedPackageUrl } from './constants';
import type { ArtworkResult } from './types';
import { createArtRequest } from './request';
import { indexedWork } from './collection-index';

const read = createArtRequest();

/** The collection and individual records expire independently. A shared
 * film link can beat both caches. Check the small manifest once on that
 * path, keeping the existing photographs available throughout. */
export async function resolveGravityRelease(
  record: ArtworkResult,
  wall: readonly GravityWork[] | null,
  { view = 'cover', request = read }: { view?: GravityView; request?: typeof read } = {},
): Promise<ArtworkResult> {
  const work = record.artwork;
  if (!work?.seed || work.gravity?.film) return record;
  const published = wall?.find((row) => row.id === work.id || row.seed === work.seed);
  if (published && (published.id !== work.id || published.seed !== work.seed)) return record;

  const direct = view === 'film';
  if (!direct && (!published || (work.gravity && !published.film))) return record;

  const root = seedPackageUrl(work.seed, '');
  const stage = direct || published?.film ? 'v1-film' : 'v1-stills';
  try {
    const raw = await request(
      root + 'metadata/assets.json?gravity=' + stage,
      direct ? 0 : MEDIA_REVALIDATE_SECONDS,
    );
    const fresh = gravityFromManifest(raw, root);
    if (
      !fresh ||
      fresh.id !== work.id ||
      (published && fresh.cover !== published.cover) ||
      (work.gravity && (fresh.cover !== work.gravity.cover || !fresh.film))
    ) {
      return record;
    }
    return { ...record, artwork: { ...work, gravity: fresh } };
  } catch {
    return record;
  }
}

/** The collection can use its short cache. Opening a Gravity work checks
 * current availability in parallel with the record, so a first visitor
 * after publication can find the film even if both caches hold stills. */
export const getGravityIndex = cache(async (scope: 'wall' | 'work' = 'wall') => {
  try {
    const raw = await read(
      '/images/new/cosmicsignature/gravity-index.json',
      scope === 'work' ? 0 : 60,
    );
    const data = gravityIndex(raw);
    const ink = new Set<unknown>(
      raw && typeof raw === 'object' && 'ink' in raw && Array.isArray(raw.ink) ? raw.ink : [],
    );
    if (!data) return null;
    return data
      .filter((row) => {
        const held = indexedWork(row.id);
        return !held || held.seed === row.seed;
      })
      .map((row) => ({ ...row, hasInk: ink.has(row.seed) }))
      .sort((a, b) => a.id - b.id);
  } catch {
    return null;
  }
});
