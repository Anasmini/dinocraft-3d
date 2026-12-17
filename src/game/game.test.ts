import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DinoManager } from './dinos.ts';
import { Inventory } from './inventory.ts';
import { ITEMS, RECIPES, getDropsForBlock } from './items.ts';
import { SurvivalSystem, getSkyLighting } from './survival.ts';

describe('Items & Block Drops', () => {
  it('defines expected tool/weapon/food stats and drops', () => {
    expect(ITEMS.wooden_club.torporDamage).toBeGreaterThan(
      ITEMS.wooden_spear.torporDamage ?? 0
    );
    expect(ITEMS.wooden_spear.damage).toBeGreaterThan(
      ITEMS.wooden_club.damage ?? 0
    );
    expect(ITEMS.stone_pick.harvestPower).toBeGreaterThan(2);

    expect(getDropsForBlock('stone')).toEqual([{ itemId: 'stone', count: 1 }]);
    expect(getDropsForBlock('berry_bush')).toEqual([
      { itemId: 'berry', count: 2 },
    ]);
    expect(getDropsForBlock('air')).toEqual([]);
  });
});

describe('Inventory & Crafting', () => {
  it('initializes with 18 slots and a starter kit', () => {
    const inv = new Inventory();
    expect(inv.slots).toHaveLength(18);
    expect(inv.countItem('stone_pick')).toBe(1);
    expect(inv.countItem('wooden_club')).toBe(1);
    expect(inv.countItem('berry')).toBe(5);
    expect(inv.getSelectedItem()?.itemId).toBe('stone_pick');
  });

  it('stacks items up to maxStack and spills into empty slots', () => {
    const inv = new Inventory(false);
    // Berry maxStack is 30
    const added = inv.addItem('berry', 65);
    expect(added).toBe(65);
    expect(inv.countItem('berry')).toBe(65);
    expect(inv.getSlot(0)).toEqual({ itemId: 'berry', count: 30 });
    expect(inv.getSlot(1)).toEqual({ itemId: 'berry', count: 30 });
    expect(inv.getSlot(2)).toEqual({ itemId: 'berry', count: 5 });
  });

  it('removes items atomically and rejects insufficient removals', () => {
    const inv = new Inventory(false);
    inv.addItem('wood', 5);
    expect(inv.removeItem('wood', 8)).toBe(false);
    expect(inv.countItem('wood')).toBe(5);

    expect(inv.removeItem('wood', 3)).toBe(true);
    expect(inv.countItem('wood')).toBe(2);
  });

  it('crafts recipes, consumes ingredients, and handles campfire bonus', () => {
    const inv = new Inventory(false);
    const clubRecipe = RECIPES.find((r) => r.output === 'wooden_club')!;
    const saddleRecipe = RECIPES.find((r) => r.output === 'saddle')!;
    const cookedMeatRecipe = RECIPES.find((r) => r.output === 'cooked_meat')!;

    expect(inv.canCraft(clubRecipe)).toBe(false);
    inv.addItem('wood', 3);
    expect(inv.canCraft(clubRecipe)).toBe(true);
    expect(inv.craft(clubRecipe)).toBe(true);
    expect(inv.countItem('wood')).toBe(0);
    expect(inv.countItem('wooden_club')).toBe(1);

    // Thatch x4 -> Dino Saddle
    const thatchRecipe = RECIPES.find((r) => r.output === 'thatch')!;
    inv.addItem('wood', 6);
    inv.addItem('crystal', 1);
    expect(inv.craft(thatchRecipe)).toBe(true);
    expect(inv.countItem('thatch')).toBe(4);
    expect(inv.craft(saddleRecipe)).toBe(true);
    expect(inv.countItem('saddle')).toBe(1);

    // Cooked meat campfire bonus (+1 output)
    inv.addItem('raw_meat', 1);
    inv.addItem('wood', 1);
    expect(inv.craft(cookedMeatRecipe, true)).toBe(true);
    expect(inv.countItem('cooked_meat')).toBe(2);
  });
});

describe('SurvivalSystem & Day/Night Cycle', () => {
  it('drains hunger faster when sprinting and drains stamina', () => {
    const s1 = new SurvivalSystem(240, 0.25);
    const s2 = new SurvivalSystem(240, 0.25);

    s1.update(10, { isSprinting: false });
    s2.update(10, { isSprinting: true });

    expect(s2.stats.hunger).toBeLessThan(s1.stats.hunger);
    expect(s2.stats.stamina).toBeLessThan(100);

    // Stamina regenerates when not sprinting
    const staminaAfterSprint = s2.stats.stamina;
    s2.update(2, { isSprinting: false });
    expect(s2.stats.stamina).toBeGreaterThan(staminaAfterSprint);
  });

  it('heals when well-fed or near campfire and hurts when starving', () => {
    const survival = new SurvivalSystem(240, 0.25);
    survival.takeDamage(30);
    expect(survival.stats.health).toBe(70);

    // Hunger is 100 (> 60%), should heal
    survival.update(5, { nearCampfire: true });
    expect(survival.stats.health).toBeGreaterThan(70);

    // Starving drains health
    survival.stats.hunger = 0;
    const hpBeforeStarve = survival.stats.health;
    const res = survival.update(4);
    expect(survival.stats.health).toBeLessThan(hpBeforeStarve);
    expect(res.isAlive).toBe(true);
  });

  it('eats selected food from inventory to restore hunger and health', () => {
    const survival = new SurvivalSystem();
    const inv = new Inventory(false);
    inv.addItem('cooked_meat', 2);
    survival.stats.hunger = 40;
    survival.stats.health = 60;

    const result = survival.eatSelectedFood(inv);
    expect(result.ate).toBe(true);
    expect(survival.stats.hunger).toBe(80);
    expect(survival.stats.health).toBe(80);
    expect(inv.countItem('cooked_meat')).toBe(1);
  });

  it('advances dayTime, increments dayCount, and computes sky lighting', () => {
    const survival = new SurvivalSystem(100, 0.45);
    expect(survival.stats.isNight).toBe(false);

    const toNight = survival.update(10); // +0.10 => 0.55
    expect(toNight.nightStarted).toBe(true);
    expect(survival.stats.isNight).toBe(true);

    const nextDay = survival.update(50); // +0.50 => 1.05 -> 0.05, day 2
    expect(nextDay.dayStarted).toBe(true);
    expect(survival.stats.dayCount).toBe(2);
    expect(survival.stats.isNight).toBe(false);

    const noon = getSkyLighting(0.25);
    const midnight = getSkyLighting(0.75);
    expect(noon.isNight).toBe(false);
    expect(midnight.isNight).toBe(true);
    expect(noon.sunIntensity).toBeGreaterThan(midnight.sunIntensity);
    expect(noon.sunDirection.y).toBeGreaterThan(0.8);
    expect(midnight.sunDirection.y).toBeLessThan(-0.8);
  });
});

describe('DinoManager AI, Knockout, Taming & Riding', () => {
  const flatGround = () => 0;
  const noWalls = () => false;

  it('spawns initial dinos including Dodo, Trike, and Raptor', () => {
    const manager = new DinoManager();
    manager.spawnInitialDinos(flatGround, { x: 0, y: 0, z: 0 });
    const species = new Set(manager.getDinos().map((d) => d.species));
    expect(species.has('dodo')).toBe(true);
    expect(species.has('trike')).toBe(true);
    expect(species.has('raptor')).toBe(true);
  });

  it('knocks out a dino via torpor damage and tames it with preferred food', () => {
    const manager = new DinoManager();
    const raptor = manager.spawnDino('raptor', { x: 5, y: 0, z: 0 });

    // Cannot feed before knockout
    const earlyFeed = manager.feedDino(raptor.id, 'raw_meat');
    expect(earlyFeed.tamed).toBe(false);

    // Hit with Wooden Club torpor until knocked out
    const clubTorpor = ITEMS.wooden_club.torporDamage ?? 36;
    const clubHp = ITEMS.wooden_club.damage ?? 6;
    let knockedOut = false;
    for (let i = 0; i < 4; i++) {
      const hit = manager.hitDino(raptor.id, clubHp, clubTorpor);
      if (hit.knockedOut) {
        knockedOut = true;
        break;
      }
    }
    expect(knockedOut).toBe(true);
    expect(raptor.state).toBe('knocked_out');

    // Wrong food rejected
    const wrongFood = manager.feedDino(raptor.id, 'berry');
    expect(wrongFood.tamed).toBe(false);
    expect(wrongFood.progress).toBe(0);

    // Preferred meat advances taming to 100%
    const f1 = manager.feedDino(raptor.id, 'cooked_meat');
    expect(f1.tamed).toBe(false);
    expect(f1.progress).toBe(45);

    const f2 = manager.feedDino(raptor.id, 'cooked_meat');
    expect(f2.tamed).toBe(false);
    expect(f2.progress).toBe(90);

    const f3 = manager.feedDino(raptor.id, 'raw_meat');
    expect(f3.tamed).toBe(true);
    expect(f3.progress).toBe(100);
    expect(raptor.state).toBe('tamed_follow');
  });

  it('defeats a dino with HP damage and grants drops', () => {
    const manager = new DinoManager();
    const dodo = manager.spawnDino('dodo', { x: 3, y: 0, z: 0 });
    const hit = manager.hitDino(dodo.id, 100, 0);
    expect(hit.defeated).toBe(true);
    expect(hit.drops).toEqual([{ itemId: 'raw_meat', count: 2 }]);
    expect(manager.getDinos()).toHaveLength(0);
  });

  it('allows mounting tamed Trike/Raptor and rejects wild dinos or Dodos', () => {
    const manager = new DinoManager();
    const dodo = manager.spawnDino('dodo', { x: 2, y: 0, z: 0 });
    const trike = manager.spawnDino('trike', { x: 4, y: 0, z: 0 });

    // Wild trike cannot be mounted
    expect(manager.toggleMount(trike.id)).toBe(false);

    // Tame both
    manager.hitDino(dodo.id, 1, 100);
    manager.feedDino(dodo.id, 'berry');
    manager.feedDino(dodo.id, 'berry');
    expect(dodo.state).toBe('tamed_follow');

    manager.hitDino(trike.id, 1, 200);
    for (let i = 0; i < 4; i++) {
      manager.feedDino(trike.id, 'berry');
    }
    expect(trike.state).toBe('tamed_follow');

    // Dodo is not rideable
    expect(manager.toggleMount(dodo.id)).toBe(false);

    // Trike is rideable and accepts saddle
    expect(manager.applySaddle(trike.id)).toBe(true);
    expect(trike.saddled).toBe(true);
    expect(manager.toggleMount(trike.id)).toBe(true);
    expect(manager.getMountedDino()?.id).toBe(trike.id);

    // Mounted movement updates position
    const startZ = trike.position.z;
    manager.moveMountedDino(0, 1, 0, false, 0.25, noWalls, flatGround);
    expect(trike.position.z).toBeLessThan(startZ);

    // Dismount
    expect(manager.toggleMount(trike.id)).toBe(true);
    expect(manager.getMountedDino()).toBeNull();
    expect(trike.state).toBe('tamed_follow');
  });

  it('detects dinos via raycast and syncs Three.js meshes cleanly', () => {
    const manager = new DinoManager();
    const trike = manager.spawnDino('trike', { x: 0, y: 0, z: -5 });
    const scene = new THREE.Scene();
    manager.syncMeshes(scene);
    expect(scene.children.length).toBe(1);

    const hit = manager.getDinoAtRay(
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: -1 },
      10
    );
    expect(hit?.dinoId).toBe(trike.id);

    const miss = manager.getDinoAtRay(
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 },
      10
    );
    expect(miss).toBeNull();

    // Defeating removes mesh on next syncMeshes
    manager.hitDino(trike.id, 500, 0);
    manager.syncMeshes(scene);
    expect(scene.children.length).toBe(0);
  });

  it('hits knocked-out dinos and origins inside hit sphere via getDinoAtRay without pulling down mounted dinos', () => {
    const manager = new DinoManager();
    const raptor = manager.spawnDino('raptor', { x: 0, y: 0, z: -0.5 });
    manager.hitDino(raptor.id, 6, 120);
    expect(raptor.state).toBe('knocked_out');

    // Origin inside hit sphere looking forward should hit at distance 0
    const closeHit = manager.getDinoAtRay(
      { x: 0, y: 0.6, z: 0 },
      { x: 0, y: 0, z: -1 },
      5
    );
    expect(closeHit?.dinoId).toBe(raptor.id);
    expect(closeHit?.distance).toBe(0);

    // Mounted dino vertical position is not dragged down by DinoManager.update
    manager.feedDino(raptor.id, 'cooked_meat');
    manager.feedDino(raptor.id, 'cooked_meat');
    manager.feedDino(raptor.id, 'cooked_meat');
    expect(manager.toggleMount(raptor.id)).toBe(true);
    raptor.position.y = 4.5;
    manager.update(0.1, raptor.position, false, noWalls, flatGround, () => {});
    expect(raptor.position.y).toBe(4.5);
  });
});
