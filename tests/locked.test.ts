import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { tuning } from '../src/sim/tuning.ts';

/** Approved after M1 was played. Change these only when the feel is being changed on purpose. */
it('the riding numbers are the ones approved in M1', () => {
  const { camera: _, crystal: __, hazard: ___, ...ride } = tuning;
  expect(ride).toEqual(JSON.parse(readFileSync('tests/m1-tuning.lock.json', 'utf8')));
});
