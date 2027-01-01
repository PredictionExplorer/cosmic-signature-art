import { it, expect, describe, vi } from 'vitest';
import { parseTokenRecord } from './validation';
import { resolveGravityRelease } from './gravity-index';
import { seedPackageUrl } from './constants';
import type { ArtworkResult } from './types';
import {
  gravityFromManifest,
  gravityIndex,
  gravityPhoto,
  gravityViews,
  isGravityView,
} from './gravity';
const seed = '0x' + '1'.repeat(64);
const base = 'https://media.example/images/new/cosmicsignature/' + seed + '/';

function sample() {
  const assets: Array<{
    role: string;
    path: string;
    kind: string;
    format: string;
    width: number;
    height: number;
    bytes: number;
    sha256: string;
    fps?: number;
    duration_seconds?: number;
  }> = [];
  const add = (role: string, path: string, width: number, height: number, video = false) => {
    assets.push({
      role,
      path,
      kind: video ? 'video' : 'image',
      format: path.split('.').at(-1) ?? '',
      width,
      height,
      bytes: 10,
      sha256: 'c'.repeat(64),
      ...(video ? { fps: 60, duration_seconds: 59 } : {}),
    });
  };
  for (const name of gravityViews) {
    const key = name === 'horizon' ? 'gravity' : 'gravity_' + name;
    add(key + '_web_full', 'images/web/' + key + '_full.webp', 3456, 2234);
    add(key + '_web_preview', 'images/web/' + key + '_preview.webp', 1728, 1117);
    add(key + '_web_card', 'images/web/' + key + '_card.webp', 864, 559);
    add(key + '_source_master', 'images/source/' + key + '.png', 3456, 2234);
    add(key + '_wall', 'images/source/' + key + '_wall.png', 6912, 4468);
  }
  add('gravity_web', 'videos/web/gravity.mp4', 3456, 2234, true);
  add('gravity_mobile_web', 'videos/web/gravity_mobile.mp4', 1296, 838, true);
  add('gravity_hq', 'videos/hq/gravity.mp4', 3456, 2234, true);
  return {
    schema_version: 2,
    assets,
    gravity: {
      version: 1,
      algorithm: 'gravity-v1',
      token_id: 0,
      renderer: 'cpu',
      seed,
      cover: 'horizon',
      views: gravityViews.map((name, i) => ({
        name,
        step: i + 1,
        elevation: 2,
        yaw: 83,
        roll: -12,
        coverage: i === 0 ? [0.32, 0.5] : i === 1 ? [0.61] : [],
      })),
      film: { fps: 60, frames: 3540, apex_frame: 158, same_view: true },
    },
  };
}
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
