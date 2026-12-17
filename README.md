# DinoCraft 3D

A playable 3D browser survival & dino-taming voxel game inspired by **ARK: Survival Evolved** and **Minecraft**, built with **Three.js**, **TypeScript**, and **Vite** (bundled into a self-contained single-file build via `vite-plugin-singlefile`).

## Features
- **Procedural 3D Voxel Island**: Beaches, rolling grassy hills, stone outcrops, voxel trees, berry bushes, water, and glowing Ark crystal nodes (`64 × 28 × 64` world with face-culled meshing).
- **Mining, Building & Survival**: Break blocks, gather drops, craft tools/weapons/structures, manage Health, Stamina, and Hunger across a dynamic Day/Night cycle.
- **ARK-Style Dino Taming & Riding**: Knock out wild **Dodos**, **Triceratops (Trikes)**, and **Velociraptors** using torpor damage, feed their preferred foods to tame them, equip a **Dino Saddle**, and ride Trikes & Raptors across the island.
- **Responsive Desktop & Mobile Touch UI**: Full-viewport WebGL canvas with automatic touch controls (virtual thumbstick, camera drag zone, action buttons) and desktop keyboard/mouse pointer-lock support.

---

## Controls

### Desktop (Keyboard + Mouse)
- **Click Canvas**: Lock mouse cursor to look around (`Esc` to release cursor)
- **W A S D / Arrow Keys**: Move
- **Shift**: Sprint (drains stamina on foot)
- **Space**: Jump / Swim up in water
- **Left Click**: Mine targeted block / Attack or knock out targeted dino
- **Right Click**:
  - Feed knocked-out or tamed dino (when holding preferred food)
  - Equip **Dino Saddle** onto a tamed Trike or Raptor
  - Mount a tamed Trike or Raptor (or toggle Follow/Stay on a tamed Dodo)
  - Eat **Mejoberry** or **Cooked Meat** when hungry or injured
  - Place selected block
- **1–9 / Mouse Wheel**: Select hotbar slot
- **E / I / C** (or **Craft / Bag** button): Open/close Crafting & 18-slot Backpack
- **F**: Mount / Dismount nearby or targeted tamed Trike/Raptor (or toggle Follow/Stay on Dodo)
- **M**: Show current coordinates, day count, and tamed dino count

### Mobile Touch
- **Left Thumbstick**: Move (push near outer edge to sprint)
- **Right Half Screen Drag**: Look around
- **Mine**: Mine targeted block / Hit targeted dino
- **Place**: Place block / Feed dino / Equip saddle / Eat food
- **Jump**: Jump / Swim up
- **Ride**: Mount / Dismount tamed Trike or Raptor
- **Craft** (or top-right **Craft / Bag**): Open/close Crafting & Backpack
- **Hotbar Tap**: Select active item slot

---

## Crafting Recipes

You start with a **Stone Pickaxe**, **Wooden Club**, and **5 Mejoberries**.

| Output | Ingredients | Notes |
| --- | --- | --- |
| 🏏 **Wooden Club** ×1 | 3× Wood Log | High torpor damage (`36` torpor / `6` HP) for knocking out dinos |
| ⛏️ **Stone Pickaxe** ×1 | 2× Wood Log, 3× Stone | Fast harvesting tool (`11` HP / `6` torpor) |
| 🔱 **Wooden Spear** ×1 | 3× Wood Log, 1× Stone | High-damage hunting weapon (`26` HP / `4` torpor) |
| 🌾 **Thatch Block** ×4 | 2× Wood Log | Lightweight building blocks & saddle material |
| 🔥 **Campfire** ×1 | 4× Wood Log, 3× Stone | Nearby aura gives `+1.75 HP/s` regen and `+1` bonus **Cooked Meat** when cooking |
| 🍖 **Cooked Meat** ×1 *(+1 near Campfire)* | 1× Raw Meat, 1× Wood Log | Restores `40` Hunger & `20` HP |
| 🪑 **Dino Saddle** ×1 | 4× Wood Log, 4× Thatch Block, 1× Ark Crystal | Equips tamed Trikes & Raptors (`+30%` mount speed) |

---

## Dino-Taming Guide

1. **Scout & Prepare**: Craft/equip your **Wooden Club** (best torpor-to-HP ratio) and gather **Mejoberries** (from berry bushes) or **Raw/Cooked Meat** (from hunting wild dinos + cooking at a Campfire).
2. **Knock Out (KO)**: Strike a wild dino with your **Wooden Club** until its purple Torpor bar fills (`knocked_out` pose).
   - **Dodo**: `45` HP · `30` Max Torpor (flees when hit; drops `2× Raw Meat`)
   - **Triceratops (Trike)**: `180` HP · `110` Max Torpor (chases if provoked; rideable; drops `4× Raw Meat`)
   - **Velociraptor**: `130` HP · `95` Max Torpor (aggressive on sight, wider aggro at night; rideable; drops `3× Raw Meat`)
3. **Feed Preferred Food** (Right-Click / **Place** while aiming at the unconscious dino before its torpor drains back to 0):
   - **Dodo**: Mejoberry (`+50%` tame per berry)
   - **Trike**: Mejoberry (`+25%` tame per berry)
   - **Raptor**: Cooked Meat (`+45%` tame) or Raw Meat (`+25%` tame)
4. **Command & Ride**:
   - Once tamed (`100%`), dinos follow you (`tamed_follow`), and tamed Raptors help defend you against nearby hostile Raptors.
   - Aim at a tamed Trike/Raptor and press **F** / **Ride** (or Right-Click without food) to mount, and **Space** to jump.
   - Craft a **Dino Saddle** and Right-Click / **Place** on your tamed Trike or Raptor to equip it.

---

## Development & Build

```bash
pnpm install
pnpm dev          # Start local dev server
pnpm exec tsc --noEmit
pnpm test         # Run Vitest suite
pnpm build        # Build self-contained dist/index.html
```
