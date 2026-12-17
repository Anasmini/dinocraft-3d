import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { DinoEntity, PlayerInputState } from '../types.ts';
import { InputController } from '../player/controls.ts';
import { PlayerController } from '../player/playerController.ts';
import { createNoise2D, fbm2D } from './noise.ts';
import { getBlockAtlasTexture, getBlockTexture } from './textures.ts';
import { VoxelWorld } from './voxelWorld.ts';
import { WorldMeshBuilder } from './worldMesh.ts';

function idleInput(overrides: Partial<PlayerInputState> = {}): PlayerInputState {
  return {
    moveX: 0,
    moveZ: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    jump: false,
    sprint: false,
    primaryPressed: false,
    secondaryPressed: false,
    ...overrides,
  };
}

describe('Noise utilities', () => {
  it('createNoise2D is deterministic and bounded in [-1, 1]', () => {
    const n1 = createNoise2D(42);
    const n2 = createNoise2D(42);
    const n3 = createNoise2D(999);

    let anyDifferentSeed = false;
    for (let x = -20; x <= 20; x += 0.73) {
      for (let z = -20; z <= 20; z += 0.91) {
        const v1 = n1(x, z);
        const v2 = n2(x, z);
        const v3 = n3(x, z);

        expect(v1).toBe(v2);
        expect(v1).toBeGreaterThanOrEqual(-1);
        expect(v1).toBeLessThanOrEqual(1);
        if (Math.abs(v1 - v3) > 1e-4) {
          anyDifferentSeed = true;
        }
      }
    }
    expect(anyDifferentSeed).toBe(true);
  });

  it('fbm2D is deterministic and bounded in [-1, 1]', () => {
    const nA = createNoise2D(2025);
    const nB = createNoise2D(2025);

    for (let i = 0; i < 30; i++) {
      const x = i * 0.37 - 5;
      const z = i * 0.51 - 7;
      const f1 = fbm2D(nA, x, z, 4);
      const f2 = fbm2D(nB, x, z, 4);
      expect(f1).toBe(f2);
      expect(f1).toBeGreaterThanOrEqual(-1);
      expect(f1).toBeLessThanOrEqual(1);
    }
  });
});

describe('VoxelWorld', () => {
  it('handles getBlock/setBlock bounds and isSolid properly', () => {
    const world = new VoxelWorld(16, 12, 16, 4);

    // Out-of-bounds checks
    expect(world.getBlock(-1, 0, 0)).toBe('air');
    expect(world.getBlock(16, 0, 0)).toBe('air');
    expect(world.getBlock(0, -1, 0)).toBe('air');
    expect(world.getBlock(0, 12, 0)).toBe('air');
    expect(world.getBlock(0, 0, 16)).toBe('air');

    expect(world.setBlock(-1, 2, 2, 'stone')).toBe(false);
    expect(world.setBlock(2, 12, 2, 'stone')).toBe(false);
    expect(world.setBlock(2, 2, 16, 'stone')).toBe(false);

    // In-bounds checks
    expect(world.setBlock(4, 5, 6, 'grass')).toBe(true);
    expect(world.getBlock(4, 5, 6)).toBe('grass');
    expect(world.isSolid(4, 5, 6)).toBe(true);

    expect(world.setBlock(4, 6, 6, 'water')).toBe(true);
    expect(world.getBlock(4, 6, 6)).toBe('water');
    expect(world.isSolid(4, 6, 6)).toBe(false);
    expect(world.isSolid(0, 0, 0)).toBe(false);
  });

  it('generates an island containing grass, sand, water, wood, berry_bush, and crystal', () => {
    const world = new VoxelWorld(64, 28, 64, 6);
    world.generate(1337);

    const counts = new Map<string, number>();
    for (let y = 0; y < world.height; y++) {
      for (let z = 0; z < world.depth; z++) {
        for (let x = 0; x < world.width; x++) {
          const b = world.getBlock(x, y, z);
          counts.set(b, (counts.get(b) ?? 0) + 1);
        }
      }
    }

    expect(counts.get('grass') ?? 0).toBeGreaterThan(50);
    expect(counts.get('sand') ?? 0).toBeGreaterThan(50);
    expect(counts.get('water') ?? 0).toBeGreaterThan(100);
    expect(counts.get('wood') ?? 0).toBeGreaterThan(0);
    expect(counts.get('leaves') ?? 0).toBeGreaterThan(0);
    expect(counts.get('berry_bush') ?? 0).toBeGreaterThan(0);
    expect(counts.get('crystal') ?? 0).toBeGreaterThan(0);
    expect(counts.get('stone') ?? 0).toBeGreaterThan(100);

    const spawn = world.findSpawnPoint();
    const groundY = Math.floor(spawn.y) - 1;
    expect(groundY).toBeGreaterThan(world.waterLevel);
    expect(world.isSolid(spawn.x, groundY, spawn.z)).toBe(true);
    expect(world.getBlock(spawn.x, spawn.y, spawn.z)).toBe('air');
    expect(world.getBlock(spawn.x, spawn.y + 1, spawn.z)).toBe('air');
  });

  it('raycastBlock hits a placed block and returns accurate pos and placePos', () => {
    const world = new VoxelWorld(20, 16, 20, 4);
    world.setBlock(10, 6, 12, 'stone');

    const hit = world.raycastBlock(
      { x: 10.5, y: 6.5, z: 8.5 },
      { x: 0, y: 0, z: 1 },
      10
    );

    expect(hit.hit).toBe(true);
    expect(hit.pos).toEqual([10, 6, 12]);
    expect(hit.placePos).toEqual([10, 6, 11]);
    expect(hit.block).toBe('stone');
    expect(hit.distance).toBeCloseTo(3.5, 4);

    // Raycast through water hits solid behind it
    world.setBlock(10, 6, 10, 'water');
    const throughWater = world.raycastBlock(
      { x: 10.5, y: 6.5, z: 8.5 },
      { x: 0, y: 0, z: 1 },
      10
    );
    expect(throughWater.hit).toBe(true);
    expect(throughWater.pos).toEqual([10, 6, 12]);
    expect(throughWater.placePos).toEqual([10, 6, 11]);

    // Miss beyond maxDist
    const miss = world.raycastBlock(
      { x: 10.5, y: 6.5, z: 8.5 },
      { x: 0, y: 0, z: 1 },
      2.5
    );
    expect(miss.hit).toBe(false);
  });
});

describe('WorldMeshBuilder & Textures', () => {
  it('generates fallback textures cleanly without DOM and culls internal faces', () => {
    const atlas = getBlockAtlasTexture();
    expect(atlas).toBeInstanceOf(THREE.Texture);
    const grassTex = getBlockTexture('grass');
    expect(grassTex).toBeInstanceOf(THREE.Texture);

    const world = new VoxelWorld(8, 8, 8, 2);
    world.setBlock(3, 3, 3, 'stone');
    world.setBlock(4, 3, 3, 'stone');

    const scene = new THREE.Scene();
    const builder = new WorldMeshBuilder({ enableLights: false });
    builder.rebuild(world, scene);

    expect(builder.opaqueMesh).not.toBeNull();
    // Two adjacent cubes share 1 internal face -> 12 - 2 = 10 visible faces * 4 verts = 40 verts
    const posAttr = builder.opaqueMesh!.geometry.getAttribute('position');
    expect(posAttr.count).toBe(40);

    builder.dispose(scene);
  });
});

describe('PlayerController & InputController', () => {
  it('applies gravity and collides cleanly with solid ground and walls', () => {
    const world = new VoxelWorld(20, 16, 20, 4);
    for (let x = 0; x < 20; x++) {
      for (let z = 0; z < 20; z++) {
        world.setBlock(x, 4, z, 'grass');
      }
    }

    const player = new PlayerController({ x: 10.5, y: 8.0, z: 10.5 });

    // Simulate 1.2 seconds of freefall onto y=4 block (top surface y=5)
    for (let i = 0; i < 72; i++) {
      player.update(1 / 60, idleInput(), world);
    }

    expect(player.onGround).toBe(true);
    expect(player.position.y).toBeCloseTo(5.0, 4);
    expect(player.velocity.y).toBe(0);

    // Jump upward
    player.update(1 / 60, idleInput({ jump: true }), world);
    expect(player.onGround).toBe(false);
    expect(player.velocity.y).toBeGreaterThan(0);
    expect(player.position.y).toBeGreaterThan(5.0);

    // Let player land again
    for (let i = 0; i < 90; i++) {
      player.update(1 / 60, idleInput(), world);
    }
    expect(player.onGround).toBe(true);
    expect(player.position.y).toBeCloseTo(5.0, 4);

    // Build a 2-high stone wall at z=8 along x=9..11 and walk forward (-Z at yaw=0)
    for (let x = 9; x <= 11; x++) {
      world.setBlock(x, 5, 8, 'stone');
      world.setBlock(x, 6, 8, 'stone');
    }

    for (let i = 0; i < 60; i++) {
      player.update(1 / 60, idleInput({ moveZ: 1 }), world);
    }
    // Player AABB front edge should stop cleanly at z = 9 + halfWidth (9.3)
    expect(player.position.z).toBeGreaterThanOrEqual(9 + player.halfWidth - 1e-3);
  });

  it('supports dino riding-mode speed, jump, and 1-block step-up override', () => {
    const world = new VoxelWorld(24, 16, 24, 4);
    for (let x = 0; x < 24; x++) {
      for (let z = 0; z < 24; z++) {
        world.setBlock(x, 4, z, 'grass');
      }
    }
    // 1-block step from z = 0..10
    for (let x = 8; x <= 14; x++) {
      for (let z = 0; z <= 10; z++) {
        world.setBlock(x, 5, z, 'grass');
      }
    }

    const raptor: DinoEntity = {
      id: 'dino-1',
      species: 'raptor',
      name: 'Razor',
      position: { x: 11.5, y: 5, z: 13.5 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      hp: 100,
      maxHp: 100,
      torpor: 0,
      maxTorpor: 100,
      tameProgress: 100,
      state: 'mounted',
      stateTimer: 0,
      attackCooldown: 0,
      wanderYaw: 0,
      hitFlash: 0,
      saddled: true,
    };

    const player = new PlayerController({ x: 11.5, y: 5, z: 13.5 });
    player.onGround = true;
    player.setMounted(true, raptor);

    // Move forward (-Z) across the 1-block step without jumping
    for (let i = 0; i < 60; i++) {
      player.update(1 / 60, idleInput({ moveZ: 1 }), world);
    }

    expect(player.position.z).toBeLessThan(10.5);
    expect(player.position.y).toBeCloseTo(6.0, 3);
    expect(raptor.position.y).toBeCloseTo(6.0, 3);

    // Saddled mount moves faster than unsaddled mount
    const unsaddled = { ...raptor, saddled: false };
    const pUnsaddled = new PlayerController({ x: 11.5, y: 5, z: 13.5 });
    pUnsaddled.onGround = true;
    pUnsaddled.setMounted(true, unsaddled);

    const pSaddled = new PlayerController({ x: 11.5, y: 5, z: 13.5 });
    pSaddled.onGround = true;
    pSaddled.setMounted(true, { ...raptor, saddled: true });

    for (let i = 0; i < 30; i++) {
      pUnsaddled.update(1 / 60, idleInput({ moveZ: 1 }), world);
      pSaddled.update(1 / 60, idleInput({ moveZ: 1 }), world);
    }
    expect(pSaddled.position.z).toBeLessThan(pUnsaddled.position.z);
  });

  it('InputController initializes and consumes input safely in headless tests', () => {
    let selectedSlot = -1;
    const ctrl = new InputController({
      onHotbarSelect: (slot) => {
        selectedSlot = slot;
      },
    });
    ctrl.selectHotbarSlot(3);
    expect(selectedSlot).toBe(3);

    const state = ctrl.consumeInput();
    expect(state.moveX).toBe(0);
    expect(state.moveZ).toBe(0);
    expect(state.jump).toBe(false);
    expect(state.primaryPressed).toBe(false);
    ctrl.dispose();
  });
});
