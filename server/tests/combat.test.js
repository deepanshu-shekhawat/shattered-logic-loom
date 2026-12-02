import { applyPlayerHit, damageEnemy, ENEMY_TYPES, makeEnemy, S, stepEnemy } from '../../client/src/game/combat.js';

const makeEnv = (player, enemies) => ({
  player, enemies, now: 0, maxAttackers: 2,
  hits: () => false,
  move: (entity, dx, dy) => { entity.x += dx; entity.y += dy; },
  hurtPlayer: (damage) => { player.hits = (player.hits || 0) + damage; },
});

test('skeleton detects from farther away while zombie pursues more slowly', () => {
  const player = { x: 70, y: 0, dead: false };
  const skeleton = makeEnemy('skeleton', 0, 0);
  const zombie = makeEnemy('zombie', 0, 0);
  let env = makeEnv(player, [skeleton, zombie]);
  stepEnemy(skeleton, 0.016, env);
  stepEnemy(zombie, 0.016, env);
  expect(skeleton.state).toBe(S.DETECT);
  expect(zombie.state).toBe(S.IDLE);

  player.x = 100;
  skeleton.state = S.CHASE;
  zombie.state = S.CHASE;
  env = makeEnv(player, [skeleton, zombie]);
  stepEnemy(skeleton, 0.1, env);
  stepEnemy(zombie, 0.1, env);
  expect(skeleton.x).toBeGreaterThan(zombie.x);
  expect(ENEMY_TYPES.zombie.hp).toBeGreaterThan(ENEMY_TYPES.skeleton.hp);
});

test('melee attacks wind up, hit once, and enter recovery', () => {
  const player = { x: 15, y: 0, dead: false };
  const skeleton = makeEnemy('skeleton', 0, 0);
  skeleton.state = S.CHASE;
  const env = makeEnv(player, [skeleton]);
  env.now = 1000;
  stepEnemy(skeleton, 0.016, env);
  expect(skeleton.state).toBe(S.ATTACK);
  expect(player.hits).toBeUndefined();

  env.now += ENEMY_TYPES.skeleton.windup;
  stepEnemy(skeleton, 0.016, env);
  expect(player.hits).toBe(1);
  expect(skeleton.atk.phase).toBe('strike');

  env.now += ENEMY_TYPES.skeleton.strikeMs;
  stepEnemy(skeleton, 0.016, env);
  expect(skeleton.state).toBe(S.RECOVER);
});

test('attacks are capped and boss recovery exposes a stronger hit window', () => {
  const player = { x: 10, y: 0, dead: false };
  const attackers = [makeEnemy('skeleton', 0, 0), makeEnemy('zombie', 0, 0)];
  attackers.forEach((enemy) => { enemy.state = S.ATTACK; enemy.atk = { phase: 'windup', t0: 0, windup: 10000 }; });
  const waiting = makeEnemy('skeleton', 0, 0);
  waiting.state = S.CHASE;
  const env = makeEnv(player, [...attackers, waiting]);
  env.now = 100;
  stepEnemy(waiting, 0.016, env);
  expect(waiting.state).toBe(S.CHASE);

  const boss = makeEnemy('skeleton_guardian', 0, 0);
  boss.state = S.RECOVER;
  const hit = damageEnemy(boss, 1, 200, { x: -1, y: 0 });
  expect(hit.crit).toBe(true);
  expect(hit.dealt).toBeGreaterThan(1);
});

test('player invulnerability prevents repeated damage and enemy death is final', () => {
  const player = { hp: 5, maxHp: 5, hurtUntil: 0, dead: false, x: 0, y: 0 };
  expect(applyPlayerHit(player, 100, 1, { x: 1, y: 0 })).toBe(true);
  expect(applyPlayerHit(player, 200, 1, { x: 1, y: 0 })).toBe(false);
  expect(player.hp).toBe(4);

  const zombie = makeEnemy('zombie', 0, 0);
  const lethal = damageEnemy(zombie, zombie.hp, 300, { x: -1, y: 0 });
  expect(lethal.killed).toBe(true);
  expect(zombie.state).toBe(S.DEAD);
  expect(damageEnemy(zombie, 1, 400, { x: -1, y: 0 })).toBeNull();
});
