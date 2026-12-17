import type { BlockType, ItemDef, ItemId, Recipe } from '../types.ts';

export const ITEMS: Record<ItemId, ItemDef> = {
  wood: {
    id: 'wood',
    name: 'Wood Log',
    icon: '🪵',
    category: 'resource',
    placeBlock: 'wood',
    maxStack: 64,
  },
  stone: {
    id: 'stone',
    name: 'Stone',
    icon: '🪨',
    category: 'resource',
    placeBlock: 'stone',
    maxStack: 64,
  },
  dirt: {
    id: 'dirt',
    name: 'Dirt',
    icon: '🟫',
    category: 'block',
    placeBlock: 'dirt',
    maxStack: 64,
  },
  sand: {
    id: 'sand',
    name: 'Sand',
    icon: '🟨',
    category: 'block',
    placeBlock: 'sand',
    maxStack: 64,
  },
  thatch: {
    id: 'thatch',
    name: 'Thatch Block',
    icon: '🌾',
    category: 'block',
    placeBlock: 'thatch',
    maxStack: 64,
  },
  crystal: {
    id: 'crystal',
    name: 'Ark Crystal',
    icon: '💎',
    category: 'resource',
    placeBlock: 'crystal',
    maxStack: 32,
  },
  campfire: {
    id: 'campfire',
    name: 'Campfire',
    icon: '🔥',
    category: 'block',
    placeBlock: 'campfire',
    maxStack: 8,
  },
  berry: {
    id: 'berry',
    name: 'Mejoberry',
    icon: '🫐',
    category: 'food',
    hungerRestore: 14,
    healthRestore: 4,
    maxStack: 30,
  },
  raw_meat: {
    id: 'raw_meat',
    name: 'Raw Meat',
    icon: '🥩',
    category: 'food',
    hungerRestore: 12,
    healthRestore: -4,
    maxStack: 20,
  },
  cooked_meat: {
    id: 'cooked_meat',
    name: 'Cooked Meat',
    icon: '🍖',
    category: 'food',
    hungerRestore: 40,
    healthRestore: 20,
    maxStack: 20,
  },
  wooden_club: {
    id: 'wooden_club',
    name: 'Wooden Club',
    icon: '🏏',
    category: 'weapon',
    damage: 6,
    torporDamage: 36,
    harvestPower: 1.0,
    maxStack: 1,
  },
  stone_pick: {
    id: 'stone_pick',
    name: 'Stone Pickaxe',
    icon: '⛏️',
    category: 'tool',
    damage: 11,
    torporDamage: 6,
    harvestPower: 3.5,
    maxStack: 1,
  },
  wooden_spear: {
    id: 'wooden_spear',
    name: 'Wooden Spear',
    icon: '🔱',
    category: 'weapon',
    damage: 26,
    torporDamage: 4,
    harvestPower: 1.2,
    maxStack: 1,
  },
  saddle: {
    id: 'saddle',
    name: 'Dino Saddle',
    icon: '🪑',
    category: 'gear',
    maxStack: 1,
  },
};

export const RECIPES: Recipe[] = [
  {
    id: 'craft_wooden_club',
    output: 'wooden_club',
    outputCount: 1,
    ingredients: [{ itemId: 'wood', count: 3 }],
    description: 'High torpor weapon for knocking out wild dinos.',
  },
  {
    id: 'craft_stone_pick',
    output: 'stone_pick',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 2 },
      { itemId: 'stone', count: 3 },
    ],
    description: 'Fast mining pickaxe for stone, wood, and crystal.',
  },
  {
    id: 'craft_wooden_spear',
    output: 'wooden_spear',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 3 },
      { itemId: 'stone', count: 1 },
    ],
    description: 'Sharp hunting spear with high HP damage.',
  },
  {
    id: 'craft_thatch',
    output: 'thatch',
    outputCount: 4,
    ingredients: [{ itemId: 'wood', count: 2 }],
    description: 'Lightweight thatch building blocks (x4).',
  },
  {
    id: 'craft_campfire',
    output: 'campfire',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 4 },
      { itemId: 'stone', count: 3 },
    ],
    description: 'Provides warmth, healing aura, and cooking bonus.',
  },
  {
    id: 'craft_cooked_meat',
    output: 'cooked_meat',
    outputCount: 1,
    ingredients: [
      { itemId: 'raw_meat', count: 1 },
      { itemId: 'wood', count: 1 },
    ],
    description: 'Restores 40 hunger & 20 HP (+1 bonus near campfire).',
  },
  {
    id: 'craft_saddle',
    output: 'saddle',
    outputCount: 1,
    ingredients: [
      { itemId: 'wood', count: 4 },
      { itemId: 'thatch', count: 4 },
      { itemId: 'crystal', count: 1 },
    ],
    description: 'Equips tamed Trikes & Raptors for boosted speed.',
  },
];

const BLOCK_DROPS: Record<BlockType, { itemId: ItemId; count: number }[]> = {
  air: [],
  water: [],
  grass: [{ itemId: 'dirt', count: 1 }],
  dirt: [{ itemId: 'dirt', count: 1 }],
  stone: [{ itemId: 'stone', count: 1 }],
  sand: [{ itemId: 'sand', count: 1 }],
  wood: [{ itemId: 'wood', count: 1 }],
  leaves: [{ itemId: 'thatch', count: 1 }],
  berry_bush: [{ itemId: 'berry', count: 2 }],
  crystal: [{ itemId: 'crystal', count: 1 }],
  thatch: [{ itemId: 'thatch', count: 1 }],
  campfire: [{ itemId: 'campfire', count: 1 }],
};

/**
 * Returns the harvested item drops for a given block type.
 */
export function getDropsForBlock(
  block: BlockType
): { itemId: ItemId; count: number }[] {
  return BLOCK_DROPS[block].map((drop) => ({ ...drop }));
}
