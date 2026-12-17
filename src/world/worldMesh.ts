import * as THREE from 'three';
import type { BlockType } from '../types.ts';
import { getBlockAtlasTexture, getBlockFaceUV, type BlockFace } from './textures.ts';
import type { VoxelWorld } from './voxelWorld.ts';

interface FaceDef {
  face: BlockFace;
  dx: number;
  dy: number;
  dz: number;
  shade: number;
  corners: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ];
  uvOrder: readonly [0 | 1 | 2 | 3, 0 | 1 | 2 | 3, 0 | 1 | 2 | 3, 0 | 1 | 2 | 3];
}

// 0: (u0, v1) bottom-left, 1: (u1, v1) bottom-right, 2: (u1, v0) top-right, 3: (u0, v0) top-left
const CUBE_FACES: readonly FaceDef[] = [
  {
    face: 'top',
    dx: 0,
    dy: 1,
    dz: 0,
    shade: 1.0,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvOrder: [0, 1, 2, 3],
  },
  {
    face: 'bottom',
    dx: 0,
    dy: -1,
    dz: 0,
    shade: 0.62,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvOrder: [3, 2, 1, 0],
  },
  {
    face: 'south',
    dx: 0,
    dy: 0,
    dz: 1,
    shade: 0.88,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvOrder: [0, 1, 2, 3],
  },
  {
    face: 'north',
    dx: 0,
    dy: 0,
    dz: -1,
    shade: 0.84,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvOrder: [0, 1, 2, 3],
  },
  {
    face: 'east',
    dx: 1,
    dy: 0,
    dz: 0,
    shade: 0.78,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvOrder: [0, 1, 2, 3],
  },
  {
    face: 'west',
    dx: -1,
    dy: 0,
    dz: 0,
    shade: 0.74,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvOrder: [0, 1, 2, 3],
  },
];

interface GeometryBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createBuffers(): GeometryBuffers {
  return {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    indices: [],
  };
}

function toBufferGeometry(buf: GeometryBuffers): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
  geo.setIndex(buf.indices);
  geo.computeBoundingSphere();
  return geo;
}

const MAX_BLOCK_POINT_LIGHTS = 10;

/**
 * Creates a crisp wireframe highlight box for the targeted voxel block.
 */
export function createBlockHighlightBox(): THREE.LineSegments {
  const box = new THREE.BoxGeometry(1.008, 1.008, 1.008);
  const edges = new THREE.EdgesGeometry(box);
  box.dispose();
  const mat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
  });
  const lines = new THREE.LineSegments(edges, mat);
  lines.visible = false;
  lines.name = 'block-highlight';
  return lines;
}

/**
 * Builds face-culled Three.js BufferGeometry meshes (opaque + translucent water)
 * and optional point lights for campfire/crystal blocks.
 */
export class WorldMeshBuilder {
  opaqueMesh: THREE.Mesh | null = null;
  waterMesh: THREE.Mesh | null = null;
  highlightBox: THREE.LineSegments;
  readonly lightsGroup = new THREE.Group();

  private opaqueMaterial: THREE.MeshLambertMaterial;
  private waterMaterial: THREE.MeshLambertMaterial;
  private builtVersion = -1;
  private dirty = true;
  private enableLights: boolean;

  constructor(options?: { enableLights?: boolean }) {
    this.enableLights = options?.enableLights ?? true;
    const atlas = getBlockAtlasTexture();

    this.opaqueMaterial = new THREE.MeshLambertMaterial({
      map: atlas,
      vertexColors: true,
    });

    this.waterMaterial = new THREE.MeshLambertMaterial({
      map: atlas,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.lightsGroup.name = 'world-block-lights';
    this.highlightBox = createBlockHighlightBox();
  }

  markDirty(): void {
    this.dirty = true;
  }

  isDirty(world?: VoxelWorld): boolean {
    if (this.dirty) return true;
    if (world && world.version !== this.builtVersion) return true;
    return false;
  }

  /**
   * Rebuilds only if marked dirty or if the world's version has changed.
   */
  rebuildIfDirty(world: VoxelWorld, scene: THREE.Scene): boolean {
    if (!this.isDirty(world)) return false;
    this.rebuild(world, scene);
    return true;
  }

  /**
   * Full face-culled rebuild of opaque terrain, translucent water, and emissive lights.
   */
  rebuild(world: VoxelWorld, scene: THREE.Scene): void {
    const opaqueBuf = createBuffers();
    const waterBuf = createBuffers();

    const campfirePositions: Array<[number, number, number]> = [];
    const crystalPositions: Array<[number, number, number]> = [];

    const { width, height, depth } = world;

    for (let y = 0; y < height; y++) {
      for (let z = 0; z < depth; z++) {
        for (let x = 0; x < width; x++) {
          const block = world.getBlock(x, y, z);
          if (block === 'air') continue;

          if (block === 'campfire') {
            campfirePositions.push([x, y, z]);
          } else if (block === 'crystal') {
            crystalPositions.push([x, y, z]);
          }

          const isWater = block === 'water';
          const targetBuf = isWater ? waterBuf : opaqueBuf;
          const aboveIsAir = isWater && world.getBlock(x, y + 1, z) === 'air';
          const glowBoost = block === 'campfire' || block === 'crystal' ? 1.15 : 1.0;

          for (let f = 0; f < CUBE_FACES.length; f++) {
            const def = CUBE_FACES[f];
            const nx = x + def.dx;
            const ny = y + def.dy;
            const nz = z + def.dz;
            const neighbor: BlockType = world.getBlock(nx, ny, nz);

            // Face culling: skip hidden internal faces
            if (isWater) {
              if (neighbor !== 'air') continue;
            } else {
              if (neighbor !== 'air' && neighbor !== 'water') continue;
            }

            const uv = getBlockFaceUV(block, def.face);
            const uvPairs: readonly [number, number][] = [
              [uv.u0, uv.v1],
              [uv.u1, uv.v1],
              [uv.u1, uv.v0],
              [uv.u0, uv.v0],
            ];

            const baseVertex = targetBuf.positions.length / 3;
            const colorVal = Math.min(1.0, def.shade * glowBoost);

            for (let c = 0; c < 4; c++) {
              const corner = def.corners[c];
              let cy = y + corner[1];
              if (isWater && aboveIsAir && corner[1] === 1) {
                cy -= 0.12;
              }

              targetBuf.positions.push(x + corner[0], cy, z + corner[2]);
              targetBuf.normals.push(def.dx, def.dy, def.dz);
              targetBuf.colors.push(colorVal, colorVal, colorVal);

              const uvIdx = def.uvOrder[c];
              targetBuf.uvs.push(uvPairs[uvIdx][0], uvPairs[uvIdx][1]);
            }

            targetBuf.indices.push(
              baseVertex,
              baseVertex + 1,
              baseVertex + 2,
              baseVertex,
              baseVertex + 2,
              baseVertex + 3
            );
          }
        }
      }
    }

    const opaqueGeo = toBufferGeometry(opaqueBuf);
    if (!this.opaqueMesh) {
      this.opaqueMesh = new THREE.Mesh(opaqueGeo, this.opaqueMaterial);
      this.opaqueMesh.name = 'voxel-world-opaque';
      this.opaqueMesh.receiveShadow = true;
      this.opaqueMesh.castShadow = true;
      scene.add(this.opaqueMesh);
    } else {
      this.opaqueMesh.geometry.dispose();
      this.opaqueMesh.geometry = opaqueGeo;
      if (!this.opaqueMesh.parent) scene.add(this.opaqueMesh);
    }

    const waterGeo = toBufferGeometry(waterBuf);
    if (!this.waterMesh) {
      this.waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
      this.waterMesh.name = 'voxel-world-water';
      this.waterMesh.renderOrder = 2;
      scene.add(this.waterMesh);
    } else {
      this.waterMesh.geometry.dispose();
      this.waterMesh.geometry = waterGeo;
      if (!this.waterMesh.parent) scene.add(this.waterMesh);
    }

    this.rebuildLights(scene, campfirePositions, crystalPositions);

    this.builtVersion = world.version;
    this.dirty = false;
  }

  /**
   * Positions or hides the wireframe block highlight box on the targeted voxel.
   */
  setHighlightTarget(pos: [number, number, number] | null, scene?: THREE.Scene): void {
    if (scene && !this.highlightBox.parent) {
      scene.add(this.highlightBox);
    }
    if (!pos) {
      this.highlightBox.visible = false;
      return;
    }
    this.highlightBox.position.set(pos[0] + 0.5, pos[1] + 0.5, pos[2] + 0.5);
    this.highlightBox.visible = true;
  }

  private rebuildLights(
    scene: THREE.Scene,
    campfires: Array<[number, number, number]>,
    crystals: Array<[number, number, number]>
  ): void {
    while (this.lightsGroup.children.length > 0) {
      const child = this.lightsGroup.children.pop()!;
      if (child instanceof THREE.Light) {
        child.dispose();
      }
    }

    if (!this.enableLights) return;
    if (!this.lightsGroup.parent) {
      scene.add(this.lightsGroup);
    }

    let remaining = MAX_BLOCK_POINT_LIGHTS;

    // Prioritize campfires first, then crystal clusters
    for (let i = campfires.length - 1; i >= 0 && remaining > 0; i--) {
      const [x, y, z] = campfires[i];
      const light = new THREE.PointLight(0xff7b29, 2.2, 10, 1.6);
      light.position.set(x + 0.5, y + 0.85, z + 0.5);
      this.lightsGroup.add(light);
      remaining--;
    }

    const stride = crystals.length > remaining && remaining > 0
      ? Math.max(1, Math.floor(crystals.length / remaining))
      : 1;
    for (let i = 0; i < crystals.length && remaining > 0; i += stride) {
      const [x, y, z] = crystals[i];
      const light = new THREE.PointLight(0x38f2ff, 1.1, 7, 1.8);
      light.position.set(x + 0.5, y + 0.65, z + 0.5);
      this.lightsGroup.add(light);
      remaining--;
    }
  }

  dispose(scene?: THREE.Scene): void {
    if (this.opaqueMesh) {
      scene?.remove(this.opaqueMesh);
      this.opaqueMesh.geometry.dispose();
      this.opaqueMesh = null;
    }
    if (this.waterMesh) {
      scene?.remove(this.waterMesh);
      this.waterMesh.geometry.dispose();
      this.waterMesh = null;
    }
    if (this.highlightBox) {
      scene?.remove(this.highlightBox);
      this.highlightBox.geometry.dispose();
      (this.highlightBox.material as THREE.Material).dispose();
    }
    while (this.lightsGroup.children.length > 0) {
      const child = this.lightsGroup.children.pop()!;
      if (child instanceof THREE.Light) child.dispose();
    }
    scene?.remove(this.lightsGroup);
    this.opaqueMaterial.dispose();
    this.waterMaterial.dispose();
  }
}
