import { expect, it } from 'vitest';
import { hangGravityWall } from './gravity-hanging';
import { gravityViews, type GravityName, type GravityWork } from './gravity';

function works(...covers: GravityName[]): GravityWork[] {
  return covers.map((cover, id) => ({
    id,
    seed: ('0x' + id.toString(16).padStart(64, '0')) as `0x${string}`,
    cover,
    film: false,
  }));
}

it('keeps distinct covers and gives repeated compositions room to breathe', () => {
  const index = works(
    'syzygy',
    'eclipse',
    'syzygy',
    'eclipse',
    'eclipse',
    'inscription',
    'inscription',
  );
  expect(
    hangGravityWall(index)
      .reverse()
      .map((w) => w.view),
  ).toEqual(['syzygy', 'eclipse', 'horizon', 'eclipse', 'orbit', 'inscription', 'slingshot']);
  expect(index[2].cover).toBe('syzygy');
  expect(index[0].id).toBe(0);
});
it('leaves previous choices stable when a release adds a number and honors every explicit angle', () => {
  const index = works(...gravityViews.flatMap((name) => [name, name, name]));
  const shown = hangGravityWall(index);
  expect(shown.slice(1)).toEqual(hangGravityWall(index.slice(0, -1)));
  expect(
    shown.every((row, i) => row.id === index.length - 1 - i && row.view !== shown[i + 1]?.view),
  ).toBe(true);
  for (const angle of gravityViews) {
    const wall = hangGravityWall(index, angle);
    expect(wall.every((row) => row.view === angle && row.cover === index[row.id].cover)).toBe(true);
  }
  expect(hangGravityWall([])).toEqual([]);
});
