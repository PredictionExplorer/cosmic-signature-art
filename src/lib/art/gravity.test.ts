import { gravityManifest } from '../../../tests/gravity-manifest';
import { it, expect, describe, vi } from 'vitest';
import { parseTokenRecord } from './validation';
import { getGravityIndex, resolveGravityRelease } from './gravity-index';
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
    const fresh = await resolveGravityRelease(held, [published], { request });
    expect(request).toHaveBeenCalledWith(
      seedPackageUrl(work.seed!, 'metadata/assets.json?gravity=v1-stills'),
      300,
    );
    expect(fresh.artwork?.gravity?.photos).toHaveLength(6);
    expect(held.artwork?.gravity).toBeUndefined();
    expect(await resolveGravityRelease(fresh, [published], { request })).toBe(fresh);
    const withFilm = await resolveGravityRelease(fresh, [{ ...published, film: true }], {
      request,
    });
    expect(request).toHaveBeenLastCalledWith(
      seedPackageUrl(work.seed!, 'metadata/assets.json?gravity=v1-film'),
      300,
    );
    expect(withFilm.artwork?.gravity?.film?.apexFrame).toBe(158);
    expect(await resolveGravityRelease(withFilm, [published], { request })).toBe(withFilm);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it('keeps the known record on an identity conflict or a failed read', async () => {
    const work = parseTokenRecord({ TokenId: 0, Seed: seed })!;
    const held: ArtworkResult = { artwork: work, source: 'live', status: 'found' };
    const entry = { id: 0, seed: work.seed!, cover: 'horizon' as const, film: true };
    const read = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce(sample());
    expect(await resolveGravityRelease(held, [{ ...entry, id: 9 }], { request: read })).toBe(held);
    expect(
      await resolveGravityRelease(held, [{ ...entry, seed: '0x123' }], { request: read }),
    ).toBe(held);
    expect(read).not.toHaveBeenCalled();
    expect(await resolveGravityRelease(held, [entry], { request: read })).toBe(held);
    expect(
      await resolveGravityRelease(held, [{ ...entry, cover: 'orbit' }], { request: read }),
    ).toBe(held);
  });
  it('gets a shared film once when both cached documents still show photographs', async () => {
    const work = parseTokenRecord({ TokenId: 0, Seed: seed })!;
    const pictures = sample();
    pictures.assets.pop();
    const held: ArtworkResult = {
      artwork: { ...work, gravity: gravityFromManifest(pictures, base) },
      source: 'live',
      status: 'found',
    };
    const row = { id: 0, seed: work.seed!, cover: 'horizon' as const, film: false };
    const request = vi.fn().mockResolvedValue(sample());
    expect(await resolveGravityRelease(held, [row], { view: 'orbit', request })).toBe(held);
    expect(request).not.toHaveBeenCalled();
    const released = await resolveGravityRelease(held, [row], { view: 'film', request });
    expect(request).toHaveBeenCalledWith(
      seedPackageUrl(work.seed!, 'metadata/assets.json?gravity=v1-film'),
      0,
    );
    expect(released.artwork?.gravity?.film?.apexFrame).toBe(158);
    expect(await resolveGravityRelease(released, [row], { view: 'film', request })).toBe(released);
    expect(request).toHaveBeenCalledTimes(1);
    expect(held.artwork?.gravity?.film).toBeUndefined();
  });
  it('keeps the known photographs if a direct film lookup cannot be verified', async () => {
    const work = parseTokenRecord({ TokenId: 0, Seed: seed })!;
    const pictures = sample();
    pictures.assets.pop();
    const held: ArtworkResult = {
      artwork: { ...work, gravity: gravityFromManifest(pictures, base) },
      source: 'live',
      status: 'found',
    };
    const row = { id: 0, seed: work.seed!, cover: 'horizon' as const, film: false };
    const wrong = sample();
    wrong.gravity.token_id = 1;
    const request = vi
      .fn()
      .mockResolvedValueOnce(wrong)
      .mockResolvedValueOnce(pictures)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(sample());
    const options = { view: 'film' as const, request };
    expect(await resolveGravityRelease(held, [{ ...row, seed: '0x123' }], options)).toBe(held);
    expect(await resolveGravityRelease(held, [{ ...row, id: 8 }], options)).toBe(held);
    expect(request).not.toHaveBeenCalled();
    expect(await resolveGravityRelease(held, [row], options)).toBe(held);
    expect(await resolveGravityRelease(held, [row], options)).toBe(held);
    expect(await resolveGravityRelease(held, null, options)).toBe(held);
    expect(
      (await resolveGravityRelease(held, null, options)).artwork?.gravity?.film?.durationSeconds,
    ).toBe(59);
    expect(request).toHaveBeenCalledTimes(4);
  });
  it('checks current availability in the viewing room while retaining the collection cache', async () => {
    const response = JSON.stringify({ version: 1, algorithm: 'gravity-v1', works: [], ink: [] });
    const fetcher = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response(response));
    try {
      expect(await getGravityIndex()).toEqual([]);
      expect(await getGravityIndex('work')).toEqual([]);
      expect(fetcher).toHaveBeenCalledTimes(2);
      for (const [index, seconds] of [60, 0].entries()) {
        expect(fetcher.mock.calls[index]).toMatchObject([
          'https://a1.cosmicsignature.com/images/new/cosmicsignature/gravity-index.json',
          { next: { revalidate: seconds } },
        ]);
      }
    } finally {
      fetcher.mockRestore();
    }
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
