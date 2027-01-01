/** Exact public Gravity v1 contract. No URL from a response is ever requested. */
export const gravityViews = [
  'syzygy',
  'eclipse',
  'slingshot',
  'horizon',
  'orbit',
  'inscription',
] as const;
export type GravityName = (typeof gravityViews)[number];
export type GravityView = GravityName | 'cover' | 'film';

export interface GravityPhoto {
  name: GravityName;
  step: number;
  elevation: number;
  yaw: number;
  roll: number;
  coverage: number[];
  full: string;
  preview: string;
  card: string;
  print: string;
  wall: string;
}
export interface GravityFilm {
  url: string;
  mobile: string;
  master: string;
  durationSeconds: number;
  apexFrame: number;
  sameView: boolean;
}
export interface GravitySet {
  id: number;
  seed: string;
  cover: GravityName;
  photos: GravityPhoto[];
  /** Digests of the original files offered by the reader, keyed by the trusted package path. */
  hashes: Record<string, string>;
  film?: GravityFilm;
}
export interface GravityWork {
  id: number;
  seed: `0x${string}`;
  cover: GravityName;
  film: boolean;
}

export function isGravityName(value: unknown): value is GravityName {
  return gravityViews.some((name) => name === value);
}
export function isGravityView(value: unknown): value is GravityView {
  return value === 'cover' || value === 'film' || isGravityName(value);
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function id(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n < 100_000_000;
}
function validSeed(seed: unknown): seed is `0x${string}` {
  return typeof seed === 'string' && /^0x[0-9a-f]{64}$/.test(seed);
}
function angle(a: unknown): a is number {
  return typeof a === 'number' && Number.isFinite(a) && Math.abs(a) <= 360;
}
export function gravityIndex(value: unknown): GravityWork[] | null {
  const doc = record(value);
  if (
    doc.version !== 1 ||
    doc.algorithm !== 'gravity-v1' ||
    !Array.isArray(doc.works) ||
    doc.works.length > 10000
  )
    return null;
  const rows: GravityWork[] = [];
  const ids = new Set<number>();
  const seeds = new Set<string>();
  for (const raw of doc.works) {
    const w = record(raw);
    if (
      !id(w.id) ||
      !validSeed(w.seed) ||
      !isGravityName(w.cover) ||
      typeof w.film !== 'boolean' ||
      ids.has(w.id) ||
      seeds.has(w.seed)
    )
      return null;
    ids.add(w.id);
    seeds.add(w.seed);
    rows.push({ id: w.id, seed: w.seed, cover: w.cover, film: w.film });
  }
  return rows;
}

/** base comes from the site's trusted media origin and the expected work seed. */
export function gravityFromManifest(raw: unknown, base: string): GravitySet | undefined {
  const doc = record(raw);
  const gravity = record(doc.gravity);
  if (
    doc.schema_version !== 2 ||
    !Array.isArray(doc.assets) ||
    doc.assets.length > 256 ||
    gravity.version !== 1 ||
    gravity.algorithm !== 'gravity-v1' ||
    gravity.renderer !== 'cpu' ||
    !id(gravity.token_id) ||
    !validSeed(gravity.seed) ||
    !base.endsWith('/' + gravity.seed + '/') ||
    !isGravityName(gravity.cover) ||
    !Array.isArray(gravity.views) ||
    gravity.views.length !== 6
  )
    return;
  const files = new Map<string, Record<string, unknown>>();
  for (const row of doc.assets) {
    const file = record(row);
    if (typeof file.role !== 'string' || !file.role.startsWith('gravity_')) continue;
    if (files.has(file.role)) return;
    files.set(file.role, file);
  }
  const hashes: Record<string, string> = {};
  const url = (role: string, path: string, width: number, height: number, duration?: number) => {
    const item = files.get(role);
    const valid =
      item &&
      item.path === path &&
      item.kind === (duration ? 'video' : 'image') &&
      item.format === path.split('.').at(-1) &&
      item.width === width &&
      item.height === height &&
      typeof item.bytes === 'number' &&
      Number.isSafeInteger(item.bytes) &&
      item.bytes > 0 &&
      typeof item.sha256 === 'string' &&
      /^[a-f0-9]{64}$/.test(item.sha256) &&
      (!duration || (item.duration_seconds === duration && item.fps === 60))
        ? item.sha256
        : undefined;
    if (!valid) return;
    hashes[path] = valid;
    return base + path;
  };
  const photos: GravityPhoto[] = [];
  const seen = new Set<number>();
  for (const [i, name] of gravityViews.entries()) {
    const p = record(gravity.views[i]);
    if (
      p.name !== name ||
      !id(p.step) ||
      p.step >= 1_000_000 ||
      seen.has(p.step) ||
      !angle(p.yaw) ||
      !angle(p.roll) ||
      !angle(p.elevation) ||
      p.elevation < 0 ||
      p.elevation > 90
    )
      return;
    seen.add(p.step);
    const coverage: unknown[] = Array.isArray(p.coverage) ? p.coverage : [];
    if (
      coverage.length !== (name === 'syzygy' ? 2 : name === 'eclipse' ? 1 : 0) ||
      !coverage.every((v: unknown): v is number => typeof v === 'number' && v > 0 && v < 1)
    )
      return;
    const key = name === gravity.cover ? 'gravity' : 'gravity_' + name;
    const full = url(key + '_web_full', `images/web/${key}_full.webp`, 3456, 2234);
    const preview = url(key + '_web_preview', `images/web/${key}_preview.webp`, 1728, 1117);
    const card = url(key + '_web_card', `images/web/${key}_card.webp`, 864, 559);
    const print = url(key + '_source_master', `images/source/${key}.png`, 3456, 2234);
    const wall = url(key + '_wall', `images/source/${key}_wall.png`, 6912, 4468);
    if (!full || !preview || !card || !print || !wall) return;
    photos.push({
      name,
      step: p.step,
      elevation: p.elevation,
      yaw: p.yaw,
      roll: p.roll,
      coverage,
      full,
      preview,
      card,
      print,
      wall,
    });
  }
  const result: GravitySet = {
    id: gravity.token_id,
    seed: gravity.seed,
    cover: gravity.cover,
    photos,
    hashes,
  };
  const movement = record(gravity.film);
  if (
    movement.fps === 60 &&
    id(movement.frames) &&
    movement.frames >= 2880 &&
    movement.frames <= 3780 &&
    id(movement.apex_frame) &&
    movement.apex_frame < movement.frames &&
    typeof movement.same_view === 'boolean'
  ) {
    const durationSeconds = movement.frames / 60;
    const main = url('gravity_web', 'videos/web/gravity.mp4', 3456, 2234, durationSeconds);
    const mobile = url(
      'gravity_mobile_web',
      'videos/web/gravity_mobile.mp4',
      1296,
      838,
      durationSeconds,
    );
    const master = url('gravity_hq', 'videos/hq/gravity.mp4', 3456, 2234, durationSeconds);
    if (main && master && mobile)
      result.film = {
        url: main,
        mobile,
        master,
        durationSeconds,
        apexFrame: movement.apex_frame,
        sameView: movement.same_view,
      };
  }
  return result;
}

/** A missing movie never invalidates the six published photographs. */
export function gravityPhoto(set: GravitySet, view: GravityView): GravityPhoto {
  const name = isGravityName(view) ? view : set.cover;
  return set.photos.find((p) => p.name === name) ?? set.photos[0];
}
