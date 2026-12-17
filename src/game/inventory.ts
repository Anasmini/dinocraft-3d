import type { InventorySlot, ItemDef, ItemId, Recipe } from '../types.ts';
import { ITEMS } from './items.ts';

export const INVENTORY_SIZE = 18;
export const HOTBAR_SIZE = 9;

export class Inventory {
  readonly size = INVENTORY_SIZE;
  readonly hotbarSize = HOTBAR_SIZE;
  readonly slots: (InventorySlot | null)[] = Array.from(
    { length: INVENTORY_SIZE },
    () => null
  );
  selectedHotbarIndex = 0;

  constructor(withStarterKit = true) {
    if (withStarterKit) {
      this.giveStarterKit();
    }
  }

  /**
   * Clears all slots and resets selection to slot 0.
   */
  clear(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i] = null;
    }
    this.selectedHotbarIndex = 0;
  }

  /**
   * Populates the starter survival kit into the hotbar.
   */
  giveStarterKit(): void {
    this.addItem('stone_pick', 1);
    this.addItem('wooden_club', 1);
    this.addItem('berry', 5);
  }

  getSlot(index: number): InventorySlot | null {
    if (index < 0 || index >= this.size) return null;
    return this.slots[index];
  }

  setSelectedHotbarIndex(index: number): void {
    const normalized =
      ((Math.trunc(index) % this.hotbarSize) + this.hotbarSize) %
      this.hotbarSize;
    this.selectedHotbarIndex = normalized;
  }

  getSelectedItem(): InventorySlot | null {
    return this.slots[this.selectedHotbarIndex];
  }

  getSelectedItemDef(): ItemDef | null {
    const slot = this.getSelectedItem();
    return slot ? ITEMS[slot.itemId] : null;
  }

  /**
   * Returns total quantity of `itemId` across all 18 inventory slots.
   */
  countItem(itemId: ItemId): number {
    let total = 0;
    for (const slot of this.slots) {
      if (slot && slot.itemId === itemId) {
        total += slot.count;
      }
    }
    return total;
  }

  /**
   * Adds up to `count` items into existing stacks then empty slots.
   * Returns the number of items actually added.
   */
  addItem(itemId: ItemId, count = 1): number {
    if (count <= 0) return 0;
    const maxStack = ITEMS[itemId].maxStack;
    let remaining = Math.floor(count);

    // 1. Fill existing stacks first
    for (let i = 0; i < this.size && remaining > 0; i++) {
      const slot = this.slots[i];
      if (slot && slot.itemId === itemId && slot.count < maxStack) {
        const space = maxStack - slot.count;
        const toAdd = Math.min(space, remaining);
        slot.count += toAdd;
        remaining -= toAdd;
      }
    }

    // 2. Fill empty slots
    for (let i = 0; i < this.size && remaining > 0; i++) {
      if (this.slots[i] === null) {
        const toAdd = Math.min(maxStack, remaining);
        this.slots[i] = { itemId, count: toAdd };
        remaining -= toAdd;
      }
    }

    return Math.floor(count) - remaining;
  }

  /**
   * Checks whether `count` of `itemId` can fit in the inventory.
   */
  canFit(itemId: ItemId, count = 1): boolean {
    if (count <= 0) return true;
    const maxStack = ITEMS[itemId].maxStack;
    let capacity = 0;
    for (const slot of this.slots) {
      if (slot === null) {
        capacity += maxStack;
      } else if (slot.itemId === itemId) {
        capacity += maxStack - slot.count;
      }
      if (capacity >= count) return true;
    }
    return false;
  }

  /**
   * Atomically removes `count` of `itemId` across slots.
   * Returns true if successful, false if insufficient quantity.
   */
  removeItem(itemId: ItemId, count = 1): boolean {
    if (count <= 0) return true;
    const needed = Math.floor(count);
    if (this.countItem(itemId) < needed) return false;

    let remaining = needed;
    // Remove from non-selected / backpack slots last-to-first or first-to-last?
    // Removing from last slot backward preserves hotbar item placement where possible.
    for (let i = this.size - 1; i >= 0 && remaining > 0; i--) {
      const slot = this.slots[i];
      if (!slot || slot.itemId !== itemId) continue;
      if (slot.count <= remaining) {
        remaining -= slot.count;
        this.slots[i] = null;
      } else {
        slot.count -= remaining;
        remaining = 0;
      }
    }

    return true;
  }

  /**
   * Consumes `count` items specifically from the currently selected hotbar slot.
   */
  consumeSelected(count = 1): boolean {
    if (count <= 0) return true;
    const slot = this.slots[this.selectedHotbarIndex];
    if (!slot || slot.count < count) return false;
    slot.count -= count;
    if (slot.count <= 0) {
      this.slots[this.selectedHotbarIndex] = null;
    }
    return true;
  }

  /**
   * Consumes 1 item from a specific slot index.
   */
  consumeFromSlot(index: number, count = 1): boolean {
    if (index < 0 || index >= this.size || count <= 0) return false;
    const slot = this.slots[index];
    if (!slot || slot.count < count) return false;
    slot.count -= count;
    if (slot.count <= 0) {
      this.slots[index] = null;
    }
    return true;
  }

  /**
   * Swaps or merges two inventory slots (useful for hotbar/backpack management).
   */
  swapSlots(indexA: number, indexB: number): boolean {
    if (
      indexA < 0 ||
      indexA >= this.size ||
      indexB < 0 ||
      indexB >= this.size ||
      indexA === indexB
    ) {
      return false;
    }
    const a = this.slots[indexA];
    const b = this.slots[indexB];
    if (a && b && a.itemId === b.itemId) {
      const maxStack = ITEMS[a.itemId].maxStack;
      const transfer = Math.min(a.count, maxStack - b.count);
      if (transfer > 0) {
        b.count += transfer;
        a.count -= transfer;
        if (a.count <= 0) this.slots[indexA] = null;
        return true;
      }
    }
    this.slots[indexA] = b;
    this.slots[indexB] = a;
    return true;
  }

  canCraft(recipe: Recipe): boolean {
    return recipe.ingredients.every(
      (ing) => this.countItem(ing.itemId) >= ing.count
    );
  }

  /**
   * Crafts a recipe if all ingredients are available and output fits.
   * Cooking meat near a campfire grants +1 bonus cooked_meat.
   */
  craft(recipe: Recipe, nearCampfire = false): boolean {
    if (!this.canCraft(recipe)) return false;

    const bonus =
      nearCampfire && recipe.output === 'cooked_meat' ? 1 : 0;
    const totalOutput = recipe.outputCount + bonus;

    // Snapshot slots so we can roll back cleanly if output cannot fit
    const snapshot = this.slots.map((s) => (s ? { ...s } : null));

    for (const ing of recipe.ingredients) {
      this.removeItem(ing.itemId, ing.count);
    }

    const added = this.addItem(recipe.output, totalOutput);
    if (added < totalOutput) {
      for (let i = 0; i < this.size; i++) {
        this.slots[i] = snapshot[i];
      }
      return false;
    }

    return true;
  }
}
