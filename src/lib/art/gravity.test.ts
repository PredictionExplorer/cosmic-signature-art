import { gravityManifest } from '../../../tests/gravity-manifest';
import { it, expect, describe, vi } from 'vitest';
import { parseTokenRecord } from './validation';
import { resolveGravityRelease } from './gravity-index';
import { seedPackageUrl } from './constants';
import type { ArtworkResult } from './types';
import { gravityFromManifest, gravityIndex, gravityPhoto, isGravityView } from './gravity';
const seed = '0x' + '1'.repeat(64);
const base = 'https://media.example/images/new/cosmicsignature/' + seed + '/';

const sample = () => gravityManifest(seed);

describe('Gravity media', () => {
  it('uses the selected cover with canonical names and preserves independent views', () => {
    const doc = gravityFromManifest(sample(), base);
    if (!doc) throw Error('Missing fixture');
    expect(gravityPhoto(doc, 'cover').full).toBe(base + 'images/web/gravity_full.webp');
    expect(gravityPhoto(doc, 'orbit').wall).toBe(base + 'images/source/gravity_orbit_wall.png');
    expect(gravityPhoto(doc, 'syzygy').coverage).toEqual([0.32, 0.5]);
    expect(doc.film?.apexFrame).toBe(158);
    expect(doc.film?.mobile).toBe(base + 'videos/web/gravity_mobile.mp4');
  });
  it('publishes the pictures independently of waiting video files', () => {
    const packet = sample();
    packet.assets.pop();
    expect(gravityFromManifest(packet, base)?.film).toBeUndefined();
    expect(gravityFromManifest(packet, base)?.photos).toHaveLength(6);
    const early = sample();
    early.gravity.film.apex_frame = 3540;
    expect(gravityFromManifest(early, base)?.film).toBeUndefined();
  });
  it('rejects substitutions of path, recording or angular position', () => {
    const data = sample();
    data.assets[0].path = 'https://other.example/image.webp';
    expect(gravityFromManifest(data, base)).toBeUndefined();
    expect(gravityFromManifest(sample(), base.replace(seed, 'wrong'))).toBeUndefined();
    const other = sample();
    other.gravity.views[2].step = other.gravity.views[0].step;
    expect(gravityFromManifest(other, base)).toBeUndefined();
    const swapped = sample();
    swapped.gravity.views[2].elevation = NaN;
    expect(gravityFromManifest(swapped, base)).toBeUndefined();
    const duplicate = sample();
    duplicate.assets.push(duplicate.assets[1]);
    expect(gravityFromManifest(duplicate, base)).toBeUndefined();
  });
  it('catches up to a newly published still or film without trusting an index for file paths', async () => {
    const work = parseTokenRecord({ TokenId: 0, Seed: seed })!;
    const held: ArtworkResult = { artwork: work, source: 'live', status: 'found' };
    const published = { id: 0, seed: work.seed!, cover: 'horizon' as const, film: false };
    const still = sample();
    still.assets.pop();
    const request = vi.fn().mockResolvedValueOnce(still).mockResolvedValueOnce(sample());
    const fresh = await resolveGravityRelease(held, [published], request);
    expect(request).toHaveBeenCalledWith(
      seedPackageUrl(work.seed!, 'metadata/assets.json?gravity=v1-stills'),
      300,
    );
    expect(fresh.artwork?.gravity?.photos).toHaveLength(6);
    expect(held.artwork?.gravity).toBeUndefined();
    expect(await resolveGravityRelease(fresh, [published], request)).toBe(fresh);
    const withFilm = await resolveGravityRelease(fresh, [{ ...published, film: true }], request);
    expect(request).toHaveBeenLastCalledWith(
      seedPackageUrl(work.seed!, 'metadata/assets.json?gravity=v1-film'),
      300,
    );
    expect(withFilm.artwork?.gravity?.film?.apexFrame).toBe(158);
    expect(await resolveGravityRelease(withFilm, [published], request)).toBe(withFilm);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it('keeps the known record on an identity conflict or a failed read', async () => {
    const work = parseTokenRecord({ TokenId: 0, Seed: seed })!;
    const held: ArtworkResult = { artwork: work, source: 'live', status: 'found' };
    const entry = { id: 0, seed: work.seed!, cover: 'horizon' as const, film: true };
    const read = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce(sample());
    expect(await resolveGravityRelease(held, [{ ...entry, id: 9 }], read)).toBe(held);
    expect(await resolveGravityRelease(held, [{ ...entry, seed: '0x123' }], read)).toBe(held);
    expect(read).not.toHaveBeenCalled();
    expect(await resolveGravityRelease(held, [entry], read)).toBe(held);
    expect(await resolveGravityRelease(held, [{ ...entry, cover: 'orbit' }], read)).toBe(held);
  });
  it('checks each index row before accepting an edition', () => {
    const work = { id: 0, seed, cover: 'orbit', film: false };
    const doc = { version: 1, algorithm: 'gravity-v1', works: [work] };
    expect(gravityIndex(doc)).toEqual([work]);
    expect(gravityIndex({ ...doc, works: [work, work] })).toBeNull();
    expect(gravityIndex({ ...doc, works: [{ ...work, cover: '../../a' }] })).toBeNull();
    expect(isGravityView('image')).toBe(false);
    expect(isGravityView('cover')).toBe(true);
    expect(isGravityView('film')).toBe(true);
  });
});
