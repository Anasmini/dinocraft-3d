import * as THREE from 'three';
import type { BlockType } from '../types.ts';

export type BlockFace = 'top' | 'bottom' | 'north' | 'south' | 'east' | 'west';

export const TILE_SIZE = 16;
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 4;
export const ATLAS_WIDTH = TILE_SIZE * ATLAS_COLS; // 64
export const ATLAS_HEIGHT = TILE_SIZE * ATLAS_ROWS; // 64

export const enum TileId {
  GrassTop = 0,
  GrassSide = 1,
  Dirt = 2,
  Stone = 3,
  Sand = 4,
  Water = 5,
  WoodSide = 6,
  WoodTop = 7,
  Leaves = 8,
  BerryBush = 9,
  Crystal = 10,
  Thatch = 11,
  CampfireSide = 12,
  CampfireTop = 13,
  StoneDark = 14,
}

export interface TileUV {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

type RGBA = readonly [number, number, number, number];

function hash2(x: number, y: number, salt: number): number {
  let h = (x * 374761393 + y * 668265263 + salt * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function vary(base: RGBA, delta: number): RGBA {
  return [
    clampByte(base[0] + delta),
    clampByte(base[1] + delta),
    clampByte(base[2] + delta),
    base[3],
  ];
}

function sampleTilePixel(tileId: TileId, px: number, py: number): RGBA {
  const n = hash2(px, py, tileId * 31 + 7);
  const edge = px === 0 || px === 15 || py === 0 || py === 15;

  switch (tileId) {
    case TileId.GrassTop: {
      const base: RGBA = [86, 168, 62, 255];
      if (n > 0.84) return [108, 192, 74, 255];
      if (n < 0.18) return [68, 142, 48, 255];
      return vary(base, (n - 0.5) * 18);
    }

    case TileId.GrassSide: {
      const overhang = 3 + Math.floor(hash2(px, 0, 91) * 2.4);
      if (py < overhang) {
        if (py === overhang - 1 && n < 0.45) return [62, 132, 44, 255];
        return n > 0.7 ? [104, 186, 72, 255] : [82, 162, 58, 255];
      }
      return sampleTilePixel(TileId.Dirt, px, py);
    }

    case TileId.Dirt: {
      const base: RGBA = [126, 86, 54, 255];
      if (n > 0.88) return [150, 108, 72, 255];
      if (n < 0.14) return [96, 64, 38, 255];
      return vary(base, (n - 0.5) * 20);
    }

    case TileId.Stone: {
      const base: RGBA = [132, 138, 144, 255];
      const crack =
        (py === 5 && px >= 2 && px <= 9) ||
        (py === 11 && px >= 6 && px <= 13) ||
        (px === 8 && py >= 5 && py <= 10);
      if (crack) return [96, 102, 108, 255];
      if (n > 0.85) return [158, 164, 170, 255];
      if (n < 0.16) return [106, 112, 118, 255];
      return vary(base, (n - 0.5) * 16);
    }

    case TileId.Sand: {
      const base: RGBA = [226, 206, 142, 255];
      if (n > 0.86) return [242, 224, 168, 255];
      if (n < 0.14) return [202, 178, 116, 255];
      return vary(base, (n - 0.5) * 14);
    }

    case TileId.Water: {
      const wave = Math.sin((px + py * 0.5) * 0.7);
      if (wave > 0.78 && n > 0.45) return [124, 214, 245, 220];
      if (wave < -0.7) return [36, 126, 194, 210];
      return [54, 154, 220, 210];
    }

    case TileId.WoodSide: {
      const stripe = (px % 4 === 0) || (px % 7 === 0 && n > 0.4);
      if (stripe) return [92, 60, 34, 255];
      if (n > 0.82) return [138, 94, 54, 255];
      return [118, 78, 44, 255];
    }

    case TileId.WoodTop: {
      const dx = px - 7.5;
      const dy = py - 7.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 6.6) return [92, 58, 32, 255];
      const ring = Math.floor(dist) % 2 === 0;
      if (dist < 1.8) return [142, 102, 60, 255];
      return ring ? [184, 142, 92, 255] : [156, 114, 68, 255];
    }

    case TileId.Leaves: {
      if (n < 0.16) return [34, 88, 34, 255];
      if (n > 0.8) return [84, 166, 64, 255];
      if (edge && n < 0.35) return [44, 106, 42, 255];
      return [56, 132, 48, 255];
    }

    case TileId.BerryBush: {
      // Cluster vibrant red and purple berries over leafy foliage
      const isBerryCluster =
        ((px === 3 || px === 4) && (py === 3 || py === 4)) ||
        ((px === 11 || px === 12) && (py === 4 || py === 5)) ||
        ((px === 6 || px === 7) && (py === 10 || py === 11)) ||
        ((px === 11 || px === 12) && (py === 11 || py === 12));
      if (isBerryCluster) {
        const purple = (px + py) % 3 === 0 || px > 9;
        if (px % 2 === 1 && py % 2 === 1) {
          return purple ? [210, 118, 240, 255] : [255, 110, 110, 255];
        }
        return purple ? [150, 42, 186, 255] : [214, 34, 48, 255];
      }
      return sampleTilePixel(TileId.Leaves, px, py);
    }

    case TileId.Crystal: {
      const dx = Math.abs(px - 7.5);
      const dy = Math.abs(py - 7.5);
      const core = dx + dy < 5.5;
      const glint = (px === 6 && py === 5) || (px === 9 && py === 9) || (px === 7 && py === 6);
      if (glint) return [224, 255, 255, 255];
      if (core) return n > 0.5 ? [64, 244, 240, 255] : [38, 212, 216, 255];
      if (dx + dy < 8.5) return [22, 158, 174, 255];
      return n > 0.5 ? [42, 96, 114, 255] : [30, 72, 88, 255];
    }

    case TileId.Thatch: {
      const weave = ((px + py) % 4 < 2) ? 1 : -1;
      const base: RGBA = weave > 0 ? [204, 172, 92, 255] : [178, 144, 68, 255];
      if ((px % 4 === 0 && weave > 0) || (py % 4 === 0 && weave < 0)) {
        return [148, 114, 48, 255];
      }
      return vary(base, (n - 0.5) * 16);
    }

    case TileId.CampfireSide: {
      // Bottom charred logs + glowing orange/yellow embers in center
      if (py >= 11) {
        return n > 0.5 ? [56, 40, 32, 255] : [38, 28, 24, 255];
      }
      const inEmber = px >= 4 && px <= 11 && py >= 5 && py <= 10;
      if (inEmber) {
        if (px >= 6 && px <= 9 && py >= 7 && py <= 9) return [255, 224, 88, 255];
        return n > 0.4 ? [255, 118, 28, 255] : [220, 56, 18, 255];
      }
      return n > 0.6 ? [74, 52, 38, 255] : [48, 34, 26, 255];
    }

    case TileId.CampfireTop: {
      const dx = Math.abs(px - 7.5);
      const dy = Math.abs(py - 7.5);
      const dist = dx + dy;
      if (dist < 4.5) return n > 0.5 ? [255, 232, 102, 255] : [255, 134, 34, 255];
      if (dist < 7.2) return n > 0.4 ? [224, 64, 20, 255] : [128, 36, 18, 255];
      // Crossed charred logs around edges
      if (Math.abs(px - py) <= 2 || Math.abs(px + py - 15) <= 2) {
        return [62, 42, 30, 255];
      }
      return [38, 30, 28, 255];
    }

    case TileId.StoneDark: {
      const base: RGBA = [76, 78, 84, 255];
      return vary(base, (n - 0.5) * 16);
    }
  }
}

export function getBlockFaceTile(block: BlockType, face: BlockFace): TileId {
  switch (block) {
    case 'grass':
      if (face === 'top') return TileId.GrassTop;
      if (face === 'bottom') return TileId.Dirt;
      return TileId.GrassSide;
    case 'dirt':
      return TileId.Dirt;
    case 'stone':
      return TileId.Stone;
    case 'sand':
      return TileId.Sand;
    case 'water':
      return TileId.Water;
    case 'wood':
      return face === 'top' || face === 'bottom' ? TileId.WoodTop : TileId.WoodSide;
    case 'leaves':
      return TileId.Leaves;
    case 'berry_bush':
      return TileId.BerryBush;
    case 'crystal':
      return TileId.Crystal;
    case 'thatch':
      return TileId.Thatch;
    case 'campfire':
      if (face === 'top') return TileId.CampfireTop;
      if (face === 'bottom') return TileId.StoneDark;
      return TileId.CampfireSide;
    case 'air':
    default:
      return TileId.Stone;
  }
}

const UV_PAD_X = 0.25 / ATLAS_WIDTH;
const UV_PAD_Y = 0.25 / ATLAS_HEIGHT;

const TILE_UV_CACHE: TileUV[] = Array.from({ length: ATLAS_COLS * ATLAS_ROWS }, (_, tileId) => {
  const col = tileId % ATLAS_COLS;
  const row = Math.floor(tileId / ATLAS_COLS);
  const u0 = col / ATLAS_COLS + UV_PAD_X;
  const v0 = row / ATLAS_ROWS + UV_PAD_Y;
  const u1 = (col + 1) / ATLAS_COLS - UV_PAD_X;
  const v1 = (row + 1) / ATLAS_ROWS - UV_PAD_Y;
  return { u0, v0, u1, v1 };
});

export function getTileUV(tileId: TileId): TileUV {
  return TILE_UV_CACHE[tileId];
}

export function getBlockFaceUV(block: BlockType, face: BlockFace): TileUV {
  return TILE_UV_CACHE[getBlockFaceTile(block, face)];
}

/**
 * Generates raw RGBA pixel data (64x64) for all procedural 16x16 block tiles.
 */
export function generateAtlasPixels(): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(ATLAS_WIDTH * ATLAS_HEIGHT * 4);
  for (let tileId = 0; tileId <= TileId.StoneDark; tileId++) {
    const col = tileId % ATLAS_COLS;
    const row = Math.floor(tileId / ATLAS_COLS);
    const baseX = col * TILE_SIZE;
    const baseY = row * TILE_SIZE;

    for (let py = 0; py < TILE_SIZE; py++) {
      for (let px = 0; px < TILE_SIZE; px++) {
        const [r, g, b, a] = sampleTilePixel(tileId as TileId, px, py);
        const idx = ((baseY + py) * ATLAS_WIDTH + (baseX + px)) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
      }
    }
  }
  return data;
}

let cachedAtlasTexture: THREE.Texture | null = null;
const cachedBlockTextures = new Map<BlockType, THREE.Texture>();

function configurePixelTexture(tex: THREE.Texture): THREE.Texture {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lazily creates and caches the procedural pixel-art atlas texture.
 * Uses CanvasTexture in browsers and safely falls back to DataTexture in headless environments.
 */
export function getBlockAtlasTexture(): THREE.Texture {
  if (cachedAtlasTexture) return cachedAtlasTexture;

  const pixels = generateAtlasPixels();

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_WIDTH;
    canvas.height = ATLAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const imageData = ctx.createImageData(ATLAS_WIDTH, ATLAS_HEIGHT);
      imageData.data.set(pixels);
      ctx.putImageData(imageData, 0, 0);
      cachedAtlasTexture = configurePixelTexture(new THREE.CanvasTexture(canvas));
      return cachedAtlasTexture;
    }
  }

  const dataTex = new THREE.DataTexture(pixels, ATLAS_WIDTH, ATLAS_HEIGHT, THREE.RGBAFormat);
  cachedAtlasTexture = configurePixelTexture(dataTex);
  return cachedAtlasTexture;
}

/**
 * Lazily creates and caches a standalone 16x16 texture for an individual block type.
 */
export function getBlockTexture(block: BlockType): THREE.Texture {
  const existing = cachedBlockTextures.get(block);
  if (existing) return existing;

  const tileId = getBlockFaceTile(block, block === 'grass' || block === 'wood' ? 'north' : 'top');
  const pixels = new Uint8Array(TILE_SIZE * TILE_SIZE * 4);
  for (let py = 0; py < TILE_SIZE; py++) {
    for (let px = 0; px < TILE_SIZE; px++) {
      const [r, g, b, a] = sampleTilePixel(tileId, px, py);
      const idx = (py * TILE_SIZE + px) * 4;
      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = a;
    }
  }

  let tex: THREE.Texture;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = TILE_SIZE;
    canvas.height = TILE_SIZE;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(TILE_SIZE, TILE_SIZE);
      img.data.set(pixels);
      ctx.putImageData(img, 0, 0);
      tex = configurePixelTexture(new THREE.CanvasTexture(canvas));
    } else {
      tex = configurePixelTexture(new THREE.DataTexture(pixels, TILE_SIZE, TILE_SIZE, THREE.RGBAFormat));
    }
  } else {
    tex = configurePixelTexture(new THREE.DataTexture(pixels, TILE_SIZE, TILE_SIZE, THREE.RGBAFormat));
  }

  cachedBlockTextures.set(block, tex);
  return tex;
}
