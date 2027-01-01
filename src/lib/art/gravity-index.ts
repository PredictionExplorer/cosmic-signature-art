import { cache } from 'react';
import { gravityIndex } from './gravity';
import { createArtRequest } from './request';
import { indexedWork } from './collection-index';

const read = createArtRequest();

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
