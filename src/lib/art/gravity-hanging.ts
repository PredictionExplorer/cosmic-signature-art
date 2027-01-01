import type { GravityName, GravityWork } from './gravity';

/** The live wall receives the index in ascending order. Choose in that order
 * before hanging newest first, so appending a work never rehangs older ones.
 * Explicit camera links always show that view. The original cover stays in
 * the manifest, on the individual work and in the app. */
export function hangGravityWall(works: readonly GravityWork[], angle?: GravityName) {
  const wide: GravityName[] = ['horizon', 'orbit', 'inscription', 'slingshot'];
  let previous: GravityName | undefined;
  let closeUps = 0;
  return works
    .map((work) => {
      let view = work.cover;
      const eclipse = view === 'syzygy' || view === 'eclipse';
      // A repeated composition or a third close-up yields to the least
      // recently shown wider view. Only the six published photographs qualify.
      if (previous === view || (eclipse && closeUps >= 2)) view = wide[0];
      const distance = wide.indexOf(view);
      if (distance < 0) {
        closeUps++;
      } else {
        closeUps = 0;
        wide.splice(distance, 1);
        wide.push(view);
      }
      previous = view;
      return { ...work, view: angle ?? view };
    })
    .reverse();
}
