import { cache } from 'react';
import { gravityIndex, gravityFromManifest, type GravityWork } from './gravity';
import { MEDIA_REVALIDATE_SECONDS, seedPackageUrl } from './constants';
import type { ArtworkResult } from './types';
import { createArtRequest } from './request';
import { indexedWork } from './collection-index';

const read = createArtRequest();

/** The inventory can announce an addition before a work's older, independently
 * cached manifest expires. Resolve only that gap, using a stable key per verified
 * publication stage. A film arriving later must not displace valid stills. */
export async function resolveGravityRelease(
  record: ArtworkResult,
  wall: readonly GravityWork[] | null,
  request = read,
): Promise<ArtworkResult> {
  const work = record.artwork;
  if (!work?.seed || !wall) return record;
  const published = wall.find((row) => row.id === work.id && row.seed === work.seed);
  if (!published || (work.gravity && (!published.film || work.gravity.film))) return record;

  const root = seedPackageUrl(work.seed, '');
  const stage = published.film ? 'v1-film' : 'v1-stills';
  try {
    const raw = await request(
      root + 'metadata/assets.json?gravity=' + stage,
      MEDIA_REVALIDATE_SECONDS,
    );
    const fresh = gravityFromManifest(raw, root);
    if (
      !fresh ||
      fresh.id !== work.id ||
      fresh.cover !== published.cover ||
      (work.gravity && !fresh.film)
    ) {
      return record;
    }
    return { ...record, artwork: { ...work, gravity: fresh } };
  } catch {
    return record;
  }
}

/** Until a film is ready the wall already knows all six stills.
 * The publisher never mixes a held identity with a new seed. */
export const getGravityIndex = cache(async () => {
  try {
    const raw = await read('/images/new/cosmicsignature/gravity-index.json', 60);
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
