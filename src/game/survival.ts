import type { SurvivalStats, Vec3 } from '../types.ts';
import type { Inventory } from './inventory.ts';
import { ITEMS } from './items.ts';

export interface SkyLighting {
  skyColor: number;
  fogColor: number;
  sunColor: number;
  sunIntensity: number;
  ambientIntensity: number;
  sunDirection: Vec3;
  isNight: boolean;
}

export interface SurvivalUpdateOptions {
  isSprinting?: boolean;
  nearCampfire?: boolean;
  isMounted?: boolean;
}

export interface SurvivalUpdateResult {
  isAlive: boolean;
  nightStarted: boolean;
  dayStarted: boolean;
}

export interface EatFoodResult {
  ate: boolean;
  itemName?: string;
  hungerRestored: number;
  healthRestored: number;
  message: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function lerpColorHex(hexA: number, hexB: number, t: number): number {
  const f = clamp(t, 0, 1);
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.round(lerp(rA, rB, f));
  const g = Math.round(lerp(gA, gB, f));
  const b = Math.round(lerp(bA, bB, f));
  return (r << 16) | (g << 8) | b;
}

/**
 * Computes Three.js sky, fog, sun, and ambient lighting for a normalized
 * dayTime in [0, 1) where 0.25 is noon and 0.75 is midnight.
 */
export function getSkyLighting(dayTime: number): SkyLighting {
  const wrapped = ((dayTime % 1) + 1) % 1;
  const theta = wrapped * Math.PI * 2;
  const rawX = Math.cos(theta);
  const rawY = Math.sin(theta);
  const rawZ = 0.35;
  const len = Math.hypot(rawX, rawY, rawZ) || 1;
  const sunDirection: Vec3 = {
    x: rawX / len,
    y: rawY / len,
    z: rawZ / len,
  };

  const isNight = wrapped >= 0.5;

  const NIGHT_SKY = 0x0b132b;
  const NIGHT_FOG = 0x101c3a;
  const DAWN_SKY = 0xf28c5e;
  const DAWN_FOG = 0xefb18b;
  const DAY_SKY = 0x6dc7ff;
  const DAY_FOG = 0xa9ddff;

  let skyColor: number;
  let fogColor: number;
  let sunColor: number;

  if (rawY >= 0) {
    // Daytime: blend from dawn/dusk (0) to crisp noon (1)
    const dayBlend = Math.pow(rawY, 0.6);
    skyColor = lerpColorHex(DAWN_SKY, DAY_SKY, dayBlend);
    fogColor = lerpColorHex(DAWN_FOG, DAY_FOG, dayBlend);
    sunColor = lerpColorHex(0xffa96b, 0xfff6e0, dayBlend);
  } else {
    // Nighttime: blend from dusk/dawn (0) to deep midnight (-1)
    const nightBlend = Math.pow(-rawY, 0.5);
    skyColor = lerpColorHex(DAWN_SKY, NIGHT_SKY, nightBlend);
    fogColor = lerpColorHex(DAWN_FOG, NIGHT_FOG, nightBlend);
    sunColor = lerpColorHex(0xff8e5a, 0x8ea8ff, nightBlend);
  }

  const sunIntensity =
    rawY >= 0 ? lerp(0.35, 1.35, rawY) : lerp(0.35, 0.12, -rawY);
  const ambientIntensity =
    rawY >= 0 ? lerp(0.45, 0.78, rawY) : lerp(0.45, 0.24, -rawY);

  return {
    skyColor,
    fogColor,
    sunColor,
    sunIntensity,
    ambientIntensity,
    sunDirection,
    isNight,
  };
}

export class SurvivalSystem {
  readonly stats: SurvivalStats;
  readonly dayDurationSeconds: number;

  constructor(dayDurationSeconds = 240, initialDayTime = 0.12) {
    this.dayDurationSeconds = Math.max(10, dayDurationSeconds);
    const wrapped = ((initialDayTime % 1) + 1) % 1;
    this.stats = {
      health: 100,
      maxHealth: 100,
      stamina: 100,
      maxStamina: 100,
      hunger: 100,
      maxHunger: 100,
      dayTime: wrapped,
      dayCount: 1,
      isNight: wrapped >= 0.5,
    };
  }

  /**
   * Advances hunger, stamina, health, and day/night cycle by `dt` seconds.
   */
  update(
    dt: number,
    options: SurvivalUpdateOptions = {}
  ): SurvivalUpdateResult {
    const safeDt = Math.max(0, dt);
    const {
      isSprinting = false,
      nearCampfire = false,
      isMounted = false,
    } = options;

    const wasNight = this.stats.isNight;

    // 1. Day/Night cycle
    this.stats.dayTime += safeDt / this.dayDurationSeconds;
    while (this.stats.dayTime >= 1) {
      this.stats.dayTime -= 1;
      this.stats.dayCount += 1;
    }
    this.stats.isNight = this.stats.dayTime >= 0.5;

    const nightStarted = !wasNight && this.stats.isNight;
    const dayStarted = wasNight && !this.stats.isNight;

    // 2. Hunger drain (faster when sprinting on foot)
    const activeSprint = isSprinting && !isMounted && this.stats.stamina > 0;
    const hungerDrainRate = activeSprint ? 1.15 : 0.42;
    this.stats.hunger = clamp(
      this.stats.hunger - hungerDrainRate * safeDt,
      0,
      this.stats.maxHunger
    );

    // 3. Stamina drain / regeneration
    if (activeSprint) {
      this.stats.stamina = clamp(
        this.stats.stamina - 18 * safeDt,
        0,
        this.stats.maxStamina
      );
    } else {
      const regenRate = this.stats.hunger > 0 ? 15 : 8;
      this.stats.stamina = clamp(
        this.stats.stamina + regenRate * safeDt,
        0,
        this.stats.maxStamina
      );
    }

    // 4. Health regen / starvation drain
    if (this.stats.hunger <= 0) {
      this.stats.health = clamp(
        this.stats.health - 2.6 * safeDt,
        0,
        this.stats.maxHealth
      );
    } else {
      let healRate = 0;
      if (this.stats.hunger > this.stats.maxHunger * 0.6) {
        healRate += 1.25;
      }
      if (nearCampfire) {
        healRate += 1.75;
      }
      if (healRate > 0) {
        this.stats.health = clamp(
          this.stats.health + healRate * safeDt,
          0,
          this.stats.maxHealth
        );
      }
    }

    return {
      isAlive: this.stats.health > 0,
      nightStarted,
      dayStarted,
    };
  }

  /**
   * Consumes stamina for jumps or heavy swings if enough is available.
   */
  consumeStamina(amount: number): boolean {
    if (amount <= 0) return true;
    if (this.stats.stamina < amount) return false;
    this.stats.stamina = clamp(
      this.stats.stamina - amount,
      0,
      this.stats.maxStamina
    );
    return true;
  }

  /**
   * Applies damage to player health and returns remaining health.
   */
  takeDamage(amount: number): number {
    if (amount <= 0) return this.stats.health;
    this.stats.health = clamp(
      this.stats.health - amount,
      0,
      this.stats.maxHealth
    );
    return this.stats.health;
  }

  /**
   * Restores player stats upon respawn while keeping world day/time intact.
   */
  respawn(): void {
    this.stats.health = this.stats.maxHealth;
    this.stats.stamina = this.stats.maxStamina;
    this.stats.hunger = this.stats.maxHunger;
  }

  /**
   * Eats 1 food item from the selected hotbar slot (or a specified slot index).
   */
  eatSelectedFood(inventory: Inventory, slotIndex?: number): EatFoodResult {
    const idx =
      slotIndex !== undefined ? slotIndex : inventory.selectedHotbarIndex;
    const slot = inventory.getSlot(idx);
    if (!slot) {
      return {
        ate: false,
        hungerRestored: 0,
        healthRestored: 0,
        message: 'No food selected.',
      };
    }

    const def = ITEMS[slot.itemId];
    if (def.category !== 'food' || def.hungerRestore === undefined) {
      return {
        ate: false,
        hungerRestored: 0,
        healthRestored: 0,
        message: `${def.name} cannot be eaten.`,
      };
    }

    if (!inventory.consumeFromSlot(idx, 1)) {
      return {
        ate: false,
        hungerRestored: 0,
        healthRestored: 0,
        message: 'Could not consume food.',
      };
    }

    const prevHunger = this.stats.hunger;
    const prevHealth = this.stats.health;

    this.stats.hunger = clamp(
      this.stats.hunger + (def.hungerRestore ?? 0),
      0,
      this.stats.maxHunger
    );
    if (def.healthRestore) {
      this.stats.health = clamp(
        this.stats.health + def.healthRestore,
        1,
        this.stats.maxHealth
      );
    }

    const hungerRestored = Math.round(this.stats.hunger - prevHunger);
    const healthRestored = Math.round(this.stats.health - prevHealth);

    return {
      ate: true,
      itemName: def.name,
      hungerRestored,
      healthRestored,
      message: `Ate ${def.name} (+${hungerRestored} Hunger${
        healthRestored !== 0
          ? `, ${healthRestored > 0 ? '+' : ''}${healthRestored} HP`
          : ''
      })`,
    };
  }

  getSkyLighting(): SkyLighting {
    return getSkyLighting(this.stats.dayTime);
  }

  static getSkyLighting(dayTime: number): SkyLighting {
    return getSkyLighting(dayTime);
  }
}
