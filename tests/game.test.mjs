import assert from 'node:assert';
import {
  SPECIES, breedResult, collectProduction, dragonPower, elementMultiplier,
  enemyChooseAction, makeFighter, newPlayerState, performAction, xpForLevel,
} from '../src/game.ts';

// At least 12 species, unique ids, multiple elements and rarities
assert.ok(SPECIES.length >= 12, 'at least 12 species');
assert.strictEqual(new Set(SPECIES.map((s) => s.id)).size, SPECIES.length, 'unique species ids');
assert.ok(new Set(SPECIES.map((s) => s.element)).size >= 4, 'multiple elements');
assert.ok(SPECIES.some((s) => s.rarity === 'legendary'), 'has legendary');

// Breeding hybrids
assert.strictEqual(breedResult('ember', 'fern', 0.5), 'magma');
assert.strictEqual(breedResult('fern', 'ember', 0.5), 'magma', 'order independent');
assert.strictEqual(breedResult('splash', 'volt', 0.5), 'storm');
assert.strictEqual(breedResult('shade', 'lumen', 0.5), 'void');
assert.strictEqual(breedResult('ember', 'ember', 0.5), 'ember');
assert.ok(['ember', 'splash'].includes(breedResult('ember', 'splash', 0.9)));

// Element advantage
assert.ok(elementMultiplier('fire', 'nature') > 1);
assert.ok(elementMultiplier('nature', 'fire') < 1);
assert.strictEqual(elementMultiplier('fire', 'fire'), 1);

// Battle: attack damages, energy builds, special consumes, defend reduces
const mk = (speciesId, level = 5, stars = 2) => ({ uid: speciesId + Math.random(), speciesId, name: speciesId, level, stars, xp: 0 });
const a = makeFighter(mk('ember'), 'player');
const b = makeFighter(mk('fern'), 'enemy');
const hpBefore = b.hp;
performAction(a, b, 'attack', 0.5);
assert.ok(b.hp < hpBefore, 'attack deals damage');
assert.ok(a.energy > 30, 'energy builds on attack');
a.energy = 100;
const hp2 = b.hp;
performAction(a, b, 'special', 0.5);
assert.ok(b.hp < hp2, 'special deals damage');
assert.strictEqual(a.energy, 0, 'special consumes energy');
const c = makeFighter(mk('splash'), 'player');
performAction(c, a, 'defend', 0.5);
assert.ok(c.defending, 'defend stance set');
const choice = enemyChooseAction(b, [a, c], 0.5);
assert.ok(['attack', 'special', 'defend'].includes(choice.action));

// Full battle simulation terminates
const team1 = [makeFighter(mk('ember', 8, 3), 'player'), makeFighter(mk('splash', 8, 3), 'player')];
const team2 = [makeFighter(mk('fern', 3, 1), 'enemy')];
let guard = 0;
while (team1.some((f) => f.hp > 0) && team2.some((f) => f.hp > 0) && guard++ < 200) {
  const att = team1.find((f) => f.hp > 0);
  const tgt = team2.find((f) => f.hp > 0);
  performAction(att, tgt, att.energy >= 100 ? 'special' : 'attack', Math.random());
  const foe = team2.find((f) => f.hp > 0);
  if (foe) {
    const ch = enemyChooseAction(foe, team1, Math.random());
    performAction(foe, ch.target, ch.action, Math.random());
  }
}
assert.ok(guard < 200, 'battle terminates');
assert.ok(team2.every((f) => f.hp <= 0), 'stronger team wins vs weak enemy');

// Resources: production collects and caps at 12h, never negative
const state = newPlayerState('tester');
state.lastCollectAt = Date.now() - 3600000 * 5;
const goldBefore = state.gold;
const got = collectProduction(state);
assert.ok(got.gold > 0 && got.food > 0, 'production yields resources');
assert.strictEqual(state.gold, goldBefore + got.gold);
const got2 = collectProduction(state);
assert.strictEqual(got2.gold, 0, 'no double collect');

// Power grows with level and stars
assert.ok(dragonPower(mk('ember', 10, 3)) > dragonPower(mk('ember', 1, 1)));
assert.ok(xpForLevel(5) > xpForLevel(1));

console.log('All DRAKO logic tests passed ✔');
