export type BlockType =
  | 'air'
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'sand'
  | 'water'
  | 'wood'
  | 'leaves'
  | 'berry_bush'
  | 'crystal'
  | 'thatch'
  | 'campfire';

export type ItemId =
  | 'wood'
  | 'stone'
  | 'dirt'
  | 'sand'
  | 'thatch'
  | 'berry'
  | 'raw_meat'
  | 'cooked_meat'
  | 'crystal'
  | 'campfire'
  | 'wooden_club'
  | 'stone_pick'
  | 'wooden_spear'
  | 'saddle';

export interface ItemDef {
  id: ItemId;
  name: string;
  icon: string;
  category: 'resource' | 'block' | 'tool' | 'weapon' | 'food' | 'gear';
  placeBlock?: BlockType;
  damage?: number;
  torporDamage?: number;
  harvestPower?: number;
  hungerRestore?: number;
  healthRestore?: number;
  maxStack: number;
}

export interface InventorySlot {
  itemId: ItemId;
  count: number;
}

export interface Recipe {
  id: string;
  output: ItemId;
  outputCount: number;
  ingredients: { itemId: ItemId; count: number }[];
  description: string;
}

export interface SurvivalStats {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  maxHunger: number;
  dayTime: number; // 0..1 where 0.25 is noon, 0.75 is midnight
  dayCount: number;
  isNight: boolean;
}

export type DinoSpecies = 'dodo' | 'trike' | 'raptor';

export type DinoAIState =
  | 'wandering'
  | 'fleeing'
  | 'chasing'
  | 'knocked_out'
  | 'tamed_follow'
  | 'tamed_stay'
  | 'mounted';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface DinoEntity {
  id: string;
  species: DinoSpecies;
  name: string;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  hp: number;
  maxHp: number;
  torpor: number;
  maxTorpor: number;
  tameProgress: number; // 0..100
  state: DinoAIState;
  stateTimer: number;
  attackCooldown: number;
  wanderYaw: number;
  hitFlash: number;
  saddled: boolean;
}

export interface PlayerInputState {
  moveX: number; // -1..1 (strafe)
  moveZ: number; // -1..1 (forward positive)
  lookDeltaX: number;
  lookDeltaY: number;
  jump: boolean;
  sprint: boolean;
  primaryPressed: boolean;
  secondaryPressed: boolean;
}

export interface TargetInfo {
  kind: 'none' | 'block' | 'dino';
  blockPos?: [number, number, number];
  placePos?: [number, number, number];
  blockType?: BlockType;
  dinoId?: string;
  distance: number;
}
