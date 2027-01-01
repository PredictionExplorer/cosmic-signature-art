// Each test receives a fresh publisher packet. Stating the order here independently
// of the reader catches a change in the names or ordering of the six exposures.
export function gravityManifest(seed: string) {
  const gravityViews = ['syzygy', 'eclipse', 'slingshot', 'horizon', 'orbit', 'inscription'];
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
