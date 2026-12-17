import type { BlockType, Vec3 } from '../types.ts';
import { createNoise2D, createSeededRng, fbm2D } from './noise.ts';

export const BLOCK_TYPES: readonly BlockType[] = [
  'air',
  'grass',
  'dirt',
  'stone',
  'sand',
  'water',
  'wood',
  'leaves',
  'berry_bush',
  'crystal',
  'thatch',
  'campfire',
] as const;

const BLOCK_TO_ID = new Map<BlockType, number>(
  BLOCK_TYPES.map((type, idx) => [type, idx])
);

export interface RaycastResult {
  hit: boolean;
  pos?: [number, number, number];
  placePos?: [number, number, number];
  block?: BlockType;
  distance: number;
}

/**
 * Bounded 3D voxel island stored in a flat Uint8Array for fast mobile access.
 */
export class VoxelWorld {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly waterLevel: number;
  readonly data: Uint8Array;
  private _version = 0;

  constructor(width = 64, height = 28, depth = 64, waterLevel = 6) {
    this.width = width;
    this.height = height;
    this.depth = depth;
    this.waterLevel = waterLevel;
    this.data = new Uint8Array(width * height * depth);
  }

  get version(): number {
    return this._version;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return (
      x >= 0 &&
      x < this.width &&
      y >= 0 &&
      y < this.height &&
      z >= 0 &&
      z < this.depth
    );
  }

  private index(x: number, y: number, z: number): number {
    return (y * this.depth + z) * this.width + x;
  }

  getBlock(x: number, y: number, z: number): BlockType {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.inBounds(ix, iy, iz)) return 'air';
    const id = this.data[this.index(ix, iy, iz)];
    return BLOCK_TYPES[id] ?? 'air';
  }

  setBlock(x: number, y: number, z: number, type: BlockType): boolean {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.inBounds(ix, iy, iz)) return false;

    const id = BLOCK_TO_ID.get(type);
    if (id === undefined) return false;

    const idx = this.index(ix, iy, iz);
    if (this.data[idx] !== id) {
      this.data[idx] = id;
      this._version++;
    }
    return true;
  }

  isSolid(x: number, y: number, z: number): boolean {
    const block = this.getBlock(x, y, z);
    return block !== 'air' && block !== 'water';
  }

  getHighestSolidY(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    if (ix < 0 || ix >= this.width || iz < 0 || iz >= this.depth) return -1;

    for (let y = this.height - 1; y >= 0; y--) {
      if (this.isSolid(ix, y, iz)) {
        return y;
      }
    }
    return -1;
  }

  /**
   * Finds a safe dry spawn coordinate near the center of the island.
   */
  findSpawnPoint(): Vec3 {
    const cx = Math.floor(this.width / 2);
    const cz = Math.floor(this.depth / 2);
    const maxRadius = Math.max(this.width, this.depth);

    for (let r = 0; r <= maxRadius; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const x = cx + dx;
          const z = cz + dz;
          if (x < 1 || x >= this.width - 1 || z < 1 || z >= this.depth - 1) continue;

          const topY = this.getHighestSolidY(x, z);
          if (topY <= this.waterLevel) continue;

          const topBlock = this.getBlock(x, topY, z);
          if (topBlock !== 'grass' && topBlock !== 'sand' && topBlock !== 'stone') {
            continue;
          }

          if (
            topY + 2 < this.height &&
            this.getBlock(x, topY + 1, z) === 'air' &&
            this.getBlock(x, topY + 2, z) === 'air'
          ) {
            return { x: x + 0.5, y: topY + 1, z: z + 0.5 };
          }
        }
      }
    }

    const fallbackY = Math.max(this.waterLevel + 1, this.getHighestSolidY(cx, cz) + 1);
    return { x: cx + 0.5, y: fallbackY, z: cz + 0.5 };
  }

  /**
   * 3D DDA voxel raycast returning hit block coordinates and adjacent placement position.
   */
  raycastBlock(origin: Vec3, dir: Vec3, maxDist = 6): RaycastResult {
    const len = Math.hypot(dir.x, dir.y, dir.z);
    if (len < 1e-8) {
      return { hit: false, distance: maxDist };
    }

    const dx = dir.x / len;
    const dy = dir.y / len;
    const dz = dir.z / len;

    let vx = Math.floor(origin.x);
    let vy = Math.floor(origin.y);
    let vz = Math.floor(origin.z);

    if (this.inBounds(vx, vy, vz) && this.isSolid(vx, vy, vz)) {
      return {
        hit: true,
        pos: [vx, vy, vz],
        block: this.getBlock(vx, vy, vz),
        distance: 0,
      };
    }

    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

    let tMaxX =
      dx > 0
        ? (vx + 1 - origin.x) * tDeltaX
        : dx < 0
          ? (origin.x - vx) * tDeltaX
          : Infinity;
    let tMaxY =
      dy > 0
        ? (vy + 1 - origin.y) * tDeltaY
        : dy < 0
          ? (origin.y - vy) * tDeltaY
          : Infinity;
    let tMaxZ =
      dz > 0
        ? (vz + 1 - origin.z) * tDeltaZ
        : dz < 0
          ? (origin.z - vz) * tDeltaZ
          : Infinity;

    let t = 0;

    while (t <= maxDist) {
      const prevX = vx;
      const prevY = vy;
      const prevZ = vz;

      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        t = tMaxX;
        vx += stepX;
        tMaxX += tDeltaX;
      } else if (tMaxY < tMaxZ) {
        t = tMaxY;
        vy += stepY;
        tMaxY += tDeltaY;
      } else {
        t = tMaxZ;
        vz += stepZ;
        tMaxZ += tDeltaZ;
      }

      if (t > maxDist) break;

      if (this.inBounds(vx, vy, vz) && this.isSolid(vx, vy, vz)) {
        const result: RaycastResult = {
          hit: true,
          pos: [vx, vy, vz],
          block: this.getBlock(vx, vy, vz),
          distance: t,
        };
        if (this.inBounds(prevX, prevY, prevZ)) {
          result.placePos = [prevX, prevY, prevZ];
        }
        return result;
      }
    }

    return { hit: false, distance: maxDist };
  }

  /**
   * Procedurally generates a lush volcanic/tropical dino island with beaches,
   * rolling hills, trees, berry bushes, stone boulders, and crystal outcrops.
   */
  generate(seed = 1337): void {
    this.data.fill(0);

    const elevNoise = createNoise2D(seed);
    const detailNoise = createNoise2D(seed + 101);
    const moistureNoise = createNoise2D(seed + 202);
    const rng = createSeededRng(seed + 303);

    const cx = this.width * 0.5;
    const cz = this.depth * 0.5;
    const rx = this.width * 0.44;
    const rz = this.depth * 0.44;

    const surfaceYGrid = new Int16Array(this.width * this.depth);

    for (let z = 0; z < this.depth; z++) {
      for (let x = 0; x < this.width; x++) {
        const nx = (x - cx) / rx;
        const nz = (z - cz) / rz;
        const radial = Math.sqrt(nx * nx + nz * nz);

        const coastWarp = fbm2D(elevNoise, x * 0.045, z * 0.045, 3) * 0.24;
        const islandFactor = Math.max(0, 1 - Math.pow(Math.max(0, radial + coastWarp), 1.85));

        const hill = (fbm2D(detailNoise, x * 0.065, z * 0.065, 4) + 1) * 0.5;
        const ridge = Math.abs(elevNoise(x * 0.05 + 12, z * 0.05 - 8));

        let rawHeight = 2 + islandFactor * (8.5 + hill * 6.5 + ridge * 3.0);
        // Gentle central plateau flattening around mid-elevation
        if (radial < 0.35 && rawHeight > 9 && rawHeight < 13) {
          rawHeight = 10 + (rawHeight - 10) * 0.45;
        }

        const surfaceY = Math.max(
          1,
          Math.min(this.height - 6, Math.round(rawHeight))
        );
        surfaceYGrid[z * this.width + x] = surfaceY;

        const isBeach = surfaceY <= this.waterLevel + 1;
        const isRockyPeak = surfaceY >= 15 && hill > 0.58;

        for (let y = 0; y <= surfaceY; y++) {
          if (y === 0) {
            this.setBlockRaw(x, y, z, 'stone');
          } else if (y < surfaceY - 2) {
            this.setBlockRaw(x, y, z, 'stone');
          } else if (y < surfaceY) {
            this.setBlockRaw(x, y, z, isBeach ? 'sand' : isRockyPeak ? 'stone' : 'dirt');
          } else {
            const topType: BlockType = isBeach
              ? 'sand'
              : isRockyPeak
                ? 'stone'
                : 'grass';
            this.setBlockRaw(x, y, z, topType);
          }
        }

        if (surfaceY < this.waterLevel) {
          for (let y = surfaceY + 1; y <= this.waterLevel; y++) {
            this.setBlockRaw(x, y, z, 'water');
          }
        }
      }
    }

    // Track placed tree positions for spacing
    const treePositions: Array<[number, number]> = [];
    let berryCount = 0;
    let crystalCount = 0;
    let treeCount = 0;

    for (let z = 3; z < this.depth - 3; z++) {
      for (let x = 3; x < this.width - 3; x++) {
        const sy = surfaceYGrid[z * this.width + x];
        const top = this.getBlock(x, sy, z);
        if (sy <= this.waterLevel + 1) continue;

        const m = (moistureNoise(x * 0.12, z * 0.12) + 1) * 0.5;
        const r = rng();

        // Scattered voxel trees on grassy terrain
        if (top === 'grass' && sy < this.height - 7 && r < 0.032 + m * 0.015) {
          const tooClose = treePositions.some(
            ([tx, tz]) => Math.hypot(tx - x, tz - z) < 4.2
          );
          if (!tooClose) {
            this.placeTree(x, sy + 1, z, 3 + Math.floor(rng() * 3));
            treePositions.push([x, z]);
            treeCount++;
            continue;
          }
        }

        // Berry bush patches on grass
        if (top === 'grass' && sy < this.height - 2 && r > 0.945) {
          if (this.getBlock(x, sy + 1, z) === 'air') {
            this.setBlockRaw(x, sy + 1, z, 'berry_bush');
            berryCount++;
            if (rng() < 0.55 && this.getBlock(x + 1, sy, z) === 'grass' && this.getBlock(x + 1, sy + 1, z) === 'air') {
              this.setBlockRaw(x + 1, sy + 1, z, 'berry_bush');
              berryCount++;
            }
          }
        }

        // Stone boulders & glowing crystal clusters on hills
        if (sy >= 10 && sy < this.height - 4 && (top === 'grass' || top === 'stone')) {
          const hillChance = rng();
          if (hillChance < 0.016) {
            this.placeCrystalOutcrop(x, sy + 1, z, rng);
            crystalCount++;
          } else if (hillChance < 0.036) {
            this.placeStoneBoulder(x, sy + 1, z, rng);
          }
        }
      }
    }

    // Guarantee core island resources exist even for unusual seeds
    if (treeCount === 0) {
      this.placeFallbackFeature(surfaceYGrid, 'grass', (x, y, z) => {
        this.placeTree(x, y, z, 4);
      });
    }
    if (berryCount === 0) {
      this.placeFallbackFeature(surfaceYGrid, 'grass', (x, y, z) => {
        this.setBlockRaw(x, y, z, 'berry_bush');
      });
    }
    if (crystalCount === 0) {
      this.placeFallbackFeature(surfaceYGrid, null, (x, y, z) => {
        this.setBlockRaw(x, y, z, 'crystal');
      });
    }

    this._version++;
  }

  private setBlockRaw(x: number, y: number, z: number, type: BlockType): void {
    if (!this.inBounds(x, y, z)) return;
    const id = BLOCK_TO_ID.get(type);
    if (id !== undefined) {
      this.data[this.index(x, y, z)] = id;
    }
  }

  private placeTree(x: number, baseY: number, z: number, trunkHeight: number): void {
    for (let i = 0; i < trunkHeight; i++) {
      this.setBlockRaw(x, baseY + i, z, 'wood');
    }
    const canopyBase = baseY + trunkHeight - 1;
    for (let dy = 0; dy <= 2; dy++) {
      const radius = dy === 2 ? 1 : 2;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx === 0 && dz === 0 && dy === 0) continue;
          if (Math.abs(dx) === radius && Math.abs(dz) === radius && dy !== 1) continue;
          if (this.getBlock(x + dx, canopyBase + dy, z + dz) === 'air') {
            this.setBlockRaw(x + dx, canopyBase + dy, z + dz, 'leaves');
          }
        }
      }
    }
    this.setBlockRaw(x, canopyBase + 3, z, 'leaves');
  }

  private placeStoneBoulder(x: number, baseY: number, z: number, rng: () => number): void {
    this.setBlockRaw(x, baseY, z, 'stone');
    if (rng() > 0.35) this.setBlockRaw(x + 1, baseY, z, 'stone');
    if (rng() > 0.45) this.setBlockRaw(x, baseY, z + 1, 'stone');
    if (rng() > 0.5) this.setBlockRaw(x, baseY + 1, z, 'stone');
  }

  private placeCrystalOutcrop(x: number, baseY: number, z: number, rng: () => number): void {
    this.setBlockRaw(x, baseY - 1, z, 'stone');
    this.setBlockRaw(x, baseY, z, 'crystal');
    if (rng() > 0.3) this.setBlockRaw(x, baseY + 1, z, 'crystal');
    if (rng() > 0.4) this.setBlockRaw(x + 1, baseY, z, 'crystal');
    if (rng() > 0.55) this.setBlockRaw(x, baseY, z + 1, 'stone');
  }

  private placeFallbackFeature(
    surfaceYGrid: Int16Array,
    requiredTop: BlockType | null,
    placer: (x: number, y: number, z: number) => void
  ): void {
    for (let z = 4; z < this.depth - 4; z++) {
      for (let x = 4; x < this.width - 4; x++) {
        const sy = surfaceYGrid[z * this.width + x];
        if (sy <= this.waterLevel + 1 || sy >= this.height - 6) continue;
        if (requiredTop && this.getBlock(x, sy, z) !== requiredTop) continue;
        if (this.getBlock(x, sy + 1, z) === 'air') {
          placer(x, sy + 1, z);
          return;
        }
      }
    }
  }
}
