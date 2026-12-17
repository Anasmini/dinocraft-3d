import './style.css';
import * as THREE from 'three';
import type { BlockType, DinoEntity, ItemId, TargetInfo, Vec3 } from './types.ts';
import { VoxelWorld } from './world/voxelWorld.ts';
import { WorldMeshBuilder } from './world/worldMesh.ts';
import { InputController } from './player/controls.ts';
import { PlayerController } from './player/playerController.ts';
import { ITEMS, getDropsForBlock } from './game/items.ts';
import { Inventory } from './game/inventory.ts';
import { SurvivalSystem, getSkyLighting } from './game/survival.ts';
import { DinoManager, SPECIES_CONFIGS } from './game/dinos.ts';
import { GameHUD } from './ui/hud.ts';

const BASE_REACH = 5.5;
const MOUNT_CAM_BACK = 1.9;
const MOUNT_CAM_UP = 0.55;
const CAMPFIRE_RADIUS = 5;

const appEl = document.getElementById('app') ?? document.body;

// ---------------------------------------------------------------------------
// 1. Renderer, Scene, Camera, Lighting
// ---------------------------------------------------------------------------
function showRenderError(message: string): void {
  let banner = appEl.querySelector<HTMLElement>('.dc-error-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.className = 'dc-error-banner';
    const card = document.createElement('div');
    card.className = 'dc-error-card';
    banner.appendChild(card);
    appEl.appendChild(banner);
  }
  const card = banner.querySelector<HTMLElement>('.dc-error-card');
  if (card) card.textContent = message;
}

window.addEventListener('error', (e) => {
  showRenderError(`Runtime error: ${e.message || String(e.error)}`);
});

window.addEventListener('unhandledrejection', (e) => {
  showRenderError(
    `Async error: ${
      e.reason instanceof Error ? e.reason.message : String(e.reason)
    }`
  );
});

function createSafeRenderer(): THREE.WebGLRenderer {
  const attempts: THREE.WebGLRendererParameters[] = [
    { antialias: true, powerPreference: 'high-performance' },
    { antialias: false, powerPreference: 'default' },
    { antialias: false },
  ];
  let lastErr: unknown = null;
  for (const params of attempts) {
    try {
      return new THREE.WebGLRenderer(params);
    } catch (err) {
      lastErr = err;
    }
  }
  showRenderError(
    `WebGL could not initialize in this view: ${
      lastErr instanceof Error ? lastErr.message : String(lastErr)
    }`
  );
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

const isTouchCapable =
  'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;

const renderer = createSafeRenderer();
renderer.setClearColor(0x6dc7ff, 1);
renderer.shadowMap.enabled = !isTouchCapable;
if (renderer.shadowMap.enabled) {
  renderer.shadowMap.type = THREE.BasicShadowMap;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
appEl.appendChild(renderer.domElement);

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  showRenderError('WebGL context lost — tap or reload view to resume 3D.');
});

const scene = new THREE.Scene();
const skyColor = new THREE.Color(0x6dc7ff);
const fogColor = new THREE.Color(0xa9ddff);
scene.background = skyColor;
const fog = new THREE.FogExp2(0xa9ddff, 0.015);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 180);

let lastRenderW = 0;
let lastRenderH = 0;

function syncRendererSize(): void {
  const w = Math.max(
    1,
    Math.floor(
      appEl.clientWidth ||
        window.innerWidth ||
        document.documentElement.clientWidth ||
        360
    )
  );
  const h = Math.max(
    1,
    Math.floor(
      appEl.clientHeight ||
        window.innerHeight ||
        document.documentElement.clientHeight ||
        480
    )
  );
  if (w === lastRenderW && h === lastRenderH) return;
  lastRenderW = w;
  lastRenderH = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
}

syncRendererSize();

const sunLight = new THREE.DirectionalLight(0xfff6e0, 1.25);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 120;
sunLight.shadow.camera.left = -30;
sunLight.shadow.camera.right = 30;
sunLight.shadow.camera.top = 30;
sunLight.shadow.camera.bottom = -30;
sunLight.shadow.bias = -0.0012;
scene.add(sunLight);
scene.add(sunLight.target);

const hemiLight = new THREE.HemisphereLight(0xaad8ff, 0x3b4d2b, 0.65);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
scene.add(ambientLight);

const celestialOrb = new THREE.Mesh(
  new THREE.SphereGeometry(3.2, 12, 10),
  new THREE.MeshBasicMaterial({ color: 0xfff4c2, fog: false })
);
scene.add(celestialOrb);

// ---------------------------------------------------------------------------
// 2. World, Dino Ecosystem, Player, Inventory, Survival
// ---------------------------------------------------------------------------
const world = new VoxelWorld(64, 28, 64, 6);
world.generate(1337);

const worldMesh = new WorldMeshBuilder({ enableLights: true });
worldMesh.rebuild(world, scene);

const spawnPoint = world.findSpawnPoint();
const player = new PlayerController(spawnPoint);
const inventory = new Inventory(true);
const survival = new SurvivalSystem(240, 0.14);
const dinos = new DinoManager();

/**
 * Runtime ground query for dinos: ignores canopy leaves with air beneath so
 * dinos walking under trees never snap onto treetops.
 */
function getDinoGroundY(x: number, z: number): number {
  const ix = Math.max(0, Math.min(world.width - 1, Math.floor(x)));
  const iz = Math.max(0, Math.min(world.depth - 1, Math.floor(z)));
  for (let y = world.height - 1; y >= 0; y--) {
    const block = world.getBlock(ix, y, iz);
    if (block === 'air' || block === 'water') continue;
    if (block === 'leaves' && y > 0 && world.getBlock(ix, y - 1, iz) === 'air') {
      continue;
    }
    return y + 1;
  }
  return 1;
}

/**
 * Spawn-time ground query: nudges toward island center if a ring point lands
 * in deep ocean water so initial dinos always start on dry land.
 */
function getDinoSpawnGroundY(x: number, z: number): number {
  const y = getDinoGroundY(x, z);
  if (y > world.waterLevel + 1) return y;
  return Math.max(world.waterLevel + 1, y);
}

const isWorldSolid = (x: number, y: number, z: number): boolean =>
  world.isSolid(x, y, z);

dinos.spawnInitialDinos(getDinoSpawnGroundY, spawnPoint);
// Nudge any initial dino that landed over water back toward dry ground
for (const dino of dinos.getDinos()) {
  const ix = Math.floor(dino.position.x);
  const iz = Math.floor(dino.position.z);
  const topY = world.getHighestSolidY(ix, iz);
  if (topY <= world.waterLevel) {
    const dx = spawnPoint.x - dino.position.x;
    const dz = spawnPoint.z - dino.position.z;
    for (let step = 0.15; step <= 0.85; step += 0.15) {
      const tx = dino.position.x + dx * step;
      const tz = dino.position.z + dz * step;
      const tTop = world.getHighestSolidY(tx, tz);
      if (tTop > world.waterLevel) {
        dino.position.x = tx;
        dino.position.z = tz;
        dino.position.y = getDinoGroundY(tx, tz);
        break;
      }
    }
  }
}
dinos.syncMeshes(scene);

// ---------------------------------------------------------------------------
// 3. UI & Controls Wiring
// ---------------------------------------------------------------------------
let isDead = false;
let currentTarget: TargetInfo = { kind: 'none', distance: BASE_REACH };
let cameraBackOffset = 0;
let cameraUpOffset = 0;
let lastDamageToastAt = 0;
let damageFlashTimer = 0;

function isNearCampfire(pos: Vec3): boolean {
  const cx = Math.floor(pos.x);
  const cy = Math.floor(pos.y);
  const cz = Math.floor(pos.z);
  const r2 = CAMPFIRE_RADIUS * CAMPFIRE_RADIUS;

  for (let y = cy - 2; y <= cy + 3; y++) {
    for (let z = cz - CAMPFIRE_RADIUS; z <= cz + CAMPFIRE_RADIUS; z++) {
      for (let x = cx - CAMPFIRE_RADIUS; x <= cx + CAMPFIRE_RADIUS; x++) {
        if (!world.inBounds(x, y, z)) continue;
        if (world.getBlock(x, y, z) !== 'campfire') continue;
        const dx = x + 0.5 - pos.x;
        const dy = y + 0.5 - pos.y;
        const dz = z + 0.5 - pos.z;
        if (dx * dx + dy * dy + dz * dz <= r2) {
          return true;
        }
      }
    }
  }
  return false;
}

function exitPointerLockIfActive(): void {
  if (typeof document !== 'undefined' && document.pointerLockElement) {
    document.exitPointerLock?.();
  }
}

const hud = new GameHUD(
  {
    onSelectHotbar: (index) => {
      if (controls.getSelectedHotbarSlot() !== index) {
        controls.selectHotbarSlot(index);
      }
      if (hud.isCraftingOpen()) {
        hud.updateCrafting(inventory, isNearCampfire(player.position));
      }
    },
    onCraft: (recipe) => {
      const nearFire = isNearCampfire(player.position);
      if (inventory.craft(recipe, nearFire)) {
        const outDef = ITEMS[recipe.output];
        const bonus = nearFire && recipe.output === 'cooked_meat' ? 1 : 0;
        const qty = recipe.outputCount + bonus;
        hud.updateHotbar(inventory);
        hud.updateCrafting(inventory, nearFire);
        hud.showToast(`⚒️ Crafted ${outDef.icon} ${outDef.name} ×${qty}`, 'success');
      } else {
        hud.showToast('Missing ingredients or inventory full.', 'warning');
      }
    },
    onEatSlot: (slotIndex) => {
      const res = survival.eatSelectedFood(inventory, slotIndex);
      if (res.ate) {
        hud.updateHotbar(inventory);
        hud.updateCrafting(inventory, isNearCampfire(player.position));
        hud.updateSurvival(survival.stats);
        hud.showToast(res.message, 'success');
      } else {
        hud.showToast(res.message, 'warning');
      }
    },
    onEquipToHotbar: () => {
      hud.showToast('Equipped item to active hotbar slot.', 'info', 1800);
    },
    onToggleCrafting: (isOpen) => {
      document.body.classList.toggle('dc-modal-open', isOpen || isDead);
      if (isOpen) {
        controls.resetInputs();
        exitPointerLockIfActive();
        hud.updateCrafting(inventory, isNearCampfire(player.position));
      }
    },
    onRespawn: () => {
      dismountIfMounted(false);
      controls.resetInputs();
      survival.respawn();
      const safeSpawn = world.findSpawnPoint();
      player.position = { ...safeSpawn };
      player.velocity = { x: 0, y: 0, z: 0 };
      isDead = false;
      document.body.classList.remove('dc-modal-open');
      hud.updateSurvival(survival.stats);
      hud.showToast('🔄 Respawned at camp!', 'info');
    },
  },
  appEl
);

// Keep HUD help pill synchronized with actual InputController key bindings
const helpPillEl = appEl.querySelector<HTMLElement>('.dc-help-pill');
if (helpPillEl) {
  helpPillEl.textContent =
    'WASD Move · Click Mine/Hit · Right-Click Place/Feed · F Mount · E/C Craft';
}

// Damage flash overlay (created before InputController so callbacks never hit TDZ)
const damageFlashEl = document.createElement('div');
damageFlashEl.className = 'dc-damage-flash';
appEl.appendChild(damageFlashEl);

// Subtle desktop pointer-lock prompt
const lockHintEl = document.createElement('div');
lockHintEl.className = 'dc-lock-hint';
lockHintEl.textContent = 'Click view to lock mouse & play · Esc to pause';
appEl.appendChild(lockHintEl);

let controlsReady = false;

function updateLockHintVisibility(touchOverride?: boolean): void {
  const touchVisible =
    touchOverride ?? (controlsReady ? controls.isTouchControlsVisible() : false);
  const pointerLocked = controlsReady ? controls.isPointerLocked() : false;
  const hide =
    touchVisible || pointerLocked || hud.isCraftingOpen() || isDead;
  lockHintEl.classList.toggle('hidden', hide);
}

const controls = new InputController({
  canvas: renderer.domElement,
  container: appEl,
  hotbarSize: inventory.hotbarSize,
  onHotbarSelect: (slotIndex) => {
    inventory.setSelectedHotbarIndex(slotIndex);
    hud.updateHotbar(inventory);
    if (hud.isCraftingOpen()) {
      hud.updateCrafting(inventory, isNearCampfire(player.position));
    }
  },
  onToggleInventory: () => {
    if (!isDead) hud.toggleCrafting();
  },
  onToggleCraft: () => {
    if (!isDead) hud.toggleCrafting();
  },
  onToggleMount: () => {
    if (!isDead && !hud.isCraftingOpen()) {
      handleMountToggle();
    }
  },
  onToggleMap: () => {
    const tamedCount = dinos
      .getDinos()
      .filter(
        (d) =>
          d.state === 'tamed_follow' ||
          d.state === 'tamed_stay' ||
          d.state === 'mounted'
      ).length;
    hud.showToast(
      `🧭 Pos (${Math.floor(player.position.x)}, ${Math.floor(
        player.position.y
      )}, ${Math.floor(player.position.z)}) · Day ${
        survival.stats.dayCount
      } · Tamed Dinos: ${tamedCount}`,
      'info',
      3500
    );
  },
  onTouchVisibilityChange: (visible) => {
    document.body.classList.toggle('dc-touch-active', visible);
    updateLockHintVisibility(visible);
  },
});
controlsReady = true;

document.body.classList.toggle(
  'dc-touch-active',
  controls.isTouchControlsVisible()
);

// Extra quality-of-life desktop keys: C toggles crafting, Escape closes crafting
window.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable)
  ) {
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyC' && !isDead) {
    hud.toggleCrafting();
  } else if (e.code === 'Escape' && hud.isCraftingOpen()) {
    hud.toggleCrafting(false);
  }
});

document.addEventListener('pointerlockchange', () => updateLockHintVisibility());

// Dismissible quick-tip welcome banner
const welcomeBanner = document.createElement('div');
welcomeBanner.className = 'dc-welcome-banner';
const welcomeText = document.createElement('span');
welcomeText.textContent =
  '🦕 Mine trees & stone · Club dinos to KO · Feed berries/meat to tame · Ride Trike & Raptor!';
const welcomeClose = document.createElement('button');
welcomeClose.type = 'button';
welcomeClose.className = 'dc-welcome-close';
welcomeClose.setAttribute('aria-label', 'Dismiss tips');
welcomeClose.textContent = '✕';
welcomeClose.addEventListener('click', (e) => {
  e.stopPropagation();
  welcomeBanner.classList.add('hidden');
});
welcomeBanner.appendChild(welcomeText);
welcomeBanner.appendChild(welcomeClose);
appEl.appendChild(welcomeBanner);

setTimeout(() => {
  welcomeBanner.classList.add('hidden');
}, 14000);

hud.updateHotbar(inventory);
hud.updateSurvival(survival.stats);
updateLockHintVisibility();

// ---------------------------------------------------------------------------
// 4. Gameplay Helpers (Mounting, Targeting, Mining/Combat, Building/Taming)
// ---------------------------------------------------------------------------
function isTamedState(state: DinoEntity['state']): boolean {
  return (
    state === 'tamed_follow' || state === 'tamed_stay' || state === 'mounted'
  );
}

function canPlayerFitAt(x: number, y: number, z: number): boolean {
  const hw = player.baseHalfWidth;
  const h = player.baseHeight;
  const eps = 1e-3;
  const minX = Math.floor(x - hw + eps);
  const maxX = Math.floor(x + hw - eps);
  const minY = Math.floor(y + eps);
  const maxY = Math.floor(y + h - eps);
  const minZ = Math.floor(z - hw + eps);
  const maxZ = Math.floor(z + hw - eps);

  for (let by = minY; by <= maxY; by++) {
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let bx = minX; bx <= maxX; bx++) {
        if (!world.inBounds(bx, by, bz) || world.isSolid(bx, by, bz)) {
          return false;
        }
      }
    }
  }
  return true;
}

function findSafeDismountPosition(dinoPos: Vec3): Vec3 {
  const offsets: [number, number][] = [
    [1.35, 0],
    [-1.35, 0],
    [0, 1.35],
    [0, -1.35],
    [1.35, 1.35],
    [-1.35, -1.35],
    [0, 0],
  ];

  for (const [ox, oz] of offsets) {
    const cx = Math.max(0.6, Math.min(world.width - 0.6, dinoPos.x + ox));
    const cz = Math.max(0.6, Math.min(world.depth - 0.6, dinoPos.z + oz));
    const groundY = getDinoGroundY(cx, cz);
    const tryYs = [dinoPos.y, groundY, groundY + 1];
    for (const cy of tryYs) {
      if (canPlayerFitAt(cx, cy, cz)) {
        return { x: cx, y: cy, z: cz };
      }
    }
  }

  return {
    x: Math.max(0.6, Math.min(world.width - 0.6, dinoPos.x)),
    y: Math.min(world.height - 2.1, dinoPos.y + 1),
    z: Math.max(0.6, Math.min(world.depth - 0.6, dinoPos.z)),
  };
}

function mountDino(dino: DinoEntity): void {
  if (!dinos.toggleMount(dino.id)) return;
  player.setMounted(true, dino);
  player.position = { ...dino.position };
  player.velocity = { x: 0, y: 0, z: 0 };
  hud.showToast(
    `🦕 Mounted ${dino.name}${dino.saddled ? ' (Saddled)' : ''}! Press F to dismount.`,
    'success'
  );
}

function dismountIfMounted(showFeedback = true): boolean {
  const mounted = dinos.getMountedDino();
  if (!mounted) return false;
  const safePos = findSafeDismountPosition(mounted.position);
  dinos.toggleMount(mounted.id);
  player.setMounted(false, null);
  player.position = safePos;
  player.velocity = { x: 0, y: 0, z: 0 };
  if (showFeedback) {
    hud.showToast(`Dismounted ${mounted.name}.`, 'info', 2200);
  }
  return true;
}

function handleMountToggle(): void {
  if (dismountIfMounted(true)) return;

  // Prefer currently targeted dino
  if (currentTarget.kind === 'dino' && currentTarget.dinoId) {
    const targetDino = dinos.getDinoById(currentTarget.dinoId);
    if (targetDino) {
      if (!isTamedState(targetDino.state)) {
        hud.showToast(
          `Tame ${targetDino.name} first before riding!`,
          'warning'
        );
        return;
      }
      if (dinos.isRideable(targetDino.species)) {
        mountDino(targetDino);
        return;
      }
      const nextState = dinos.toggleFollowStay(targetDino.id);
      if (nextState) {
        hud.showToast(
          `${targetDino.name} is now ${
            nextState === 'tamed_follow' ? 'following' : 'staying'
          }.`,
          'info'
        );
      }
      return;
    }
  }

  // Otherwise mount nearest tamed rideable dino within 4.5 blocks
  let nearest: DinoEntity | null = null;
  let bestDist = 4.5;
  for (const dino of dinos.getDinos()) {
    if (!isTamedState(dino.state) || !dinos.isRideable(dino.species)) continue;
    const dist = Math.hypot(
      dino.position.x - player.position.x,
      dino.position.y - player.position.y,
      dino.position.z - player.position.z
    );
    if (dist <= bestDist) {
      bestDist = dist;
      nearest = dino;
    }
  }

  if (nearest) {
    mountDino(nearest);
  } else {
    hud.showToast(
      'Aim at or stand near a tamed Trike or Raptor to ride.',
      'info',
      2400
    );
  }
}

function addDropsToInventory(drops: { itemId: ItemId; count: number }[]): string[] {
  const gained: string[] = [];
  for (const drop of drops) {
    const added = inventory.addItem(drop.itemId, drop.count);
    if (added > 0) {
      const def = ITEMS[drop.itemId];
      gained.push(`${def.icon} ${def.name} ×${added}`);
    }
  }
  return gained;
}

function blockOverlapsPlayer(bx: number, by: number, bz: number): boolean {
  const minX = player.position.x - player.halfWidth;
  const maxX = player.position.x + player.halfWidth;
  const minY = player.position.y;
  const maxY = player.position.y + player.height;
  const minZ = player.position.z - player.halfWidth;
  const maxZ = player.position.z + player.halfWidth;

  return (
    minX < bx + 1 &&
    maxX > bx &&
    minY < by + 1 &&
    maxY > by &&
    minZ < bz + 1 &&
    maxZ > bz
  );
}

function handlePrimaryAction(target: TargetInfo): void {
  if (target.kind === 'dino' && target.dinoId) {
    const dino = dinos.getDinoById(target.dinoId);
    if (!dino) return;

    const equipped = inventory.getSelectedItemDef();
    const hpDamage = equipped?.damage ?? 5;
    const torporDamage = equipped?.torporDamage ?? 4;

    const result = dinos.hitDino(dino.id, hpDamage, torporDamage);
    if (result.defeated) {
      const gained = addDropsToInventory(result.drops);
      hud.updateHotbar(inventory);
      const dropStr = gained.length > 0 ? ` (${gained.join(', ')})` : '';
      hud.showToast(`🍖 Defeated ${dino.name}${dropStr}`, 'success');
    } else if (result.knockedOut) {
      const preferred = SPECIES_CONFIGS[dino.species].preferredFoods
        .map((f) => ITEMS[f.itemId].name)
        .join(' / ');
      hud.showToast(
        `💫 Knocked out ${dino.name}! Feed ${preferred} to tame.`,
        'warning',
        4200
      );
    }
    return;
  }

  if (target.kind === 'block' && target.blockPos) {
    const [bx, by, bz] = target.blockPos;
    if (by === 0) {
      hud.showToast('Bedrock cannot be mined.', 'warning', 1800);
      return;
    }
    const block: BlockType = world.getBlock(bx, by, bz);
    if (block === 'air' || block === 'water') return;

    world.setBlock(bx, by, bz, 'air');
    const drops = getDropsForBlock(block);
    const added = addDropsToInventory(drops);
    if (added.length === 0 && drops.length > 0) {
      hud.showToast('Inventory full!', 'warning', 2000);
    }
    hud.updateHotbar(inventory);
    worldMesh.rebuildIfDirty(world, scene);
  }
}

function handleSecondaryAction(target: TargetInfo): void {
  const selectedSlot = inventory.getSelectedItem();
  const selectedDef = inventory.getSelectedItemDef();

  // 1. Dino interactions (Feed / Saddle / Mount / Follow-Stay)
  if (target.kind === 'dino' && target.dinoId) {
    const dino = dinos.getDinoById(target.dinoId);
    if (!dino) return;

    const cfg = SPECIES_CONFIGS[dino.species];
    const tamed = isTamedState(dino.state);
    const holdingFood =
      selectedSlot?.itemId === 'berry' ||
      selectedSlot?.itemId === 'raw_meat' ||
      selectedSlot?.itemId === 'cooked_meat';

    if ((dino.state === 'knocked_out' || tamed) && holdingFood && selectedSlot) {
      const isPreferred = cfg.preferredFoods.some(
        (f) => f.itemId === selectedSlot.itemId
      );
      const res = dinos.feedDino(dino.id, selectedSlot.itemId);
      if (isPreferred) {
        inventory.consumeSelected(1);
        hud.updateHotbar(inventory);
        hud.showToast(res.message, res.tamed && !tamed ? 'success' : 'info');
      } else {
        hud.showToast(res.message, 'warning');
      }
      return;
    }

    if (selectedSlot?.itemId === 'saddle' && tamed && cfg.rideable && !dino.saddled) {
      if (dinos.applySaddle(dino.id)) {
        inventory.consumeSelected(1);
        hud.updateHotbar(inventory);
        hud.showToast(
          `🪑 Equipped Dino Saddle on ${dino.name}! (+30% speed)`,
          'success'
        );
      }
      return;
    }

    if (tamed) {
      if (cfg.rideable) {
        mountDino(dino);
      } else {
        const nextState = dinos.toggleFollowStay(dino.id);
        if (nextState) {
          hud.showToast(
            `${dino.name} is now ${
              nextState === 'tamed_follow' ? 'following' : 'staying'
            }.`,
            'info'
          );
        }
      }
      return;
    }

    if (holdingFood && selectedSlot) {
      const res = dinos.feedDino(dino.id, selectedSlot.itemId);
      hud.showToast(res.message, 'warning');
      return;
    }
  }

  // 2. Eat held edible food when hungry or injured
  if (
    selectedSlot &&
    (selectedSlot.itemId === 'berry' || selectedSlot.itemId === 'cooked_meat') &&
    (survival.stats.hunger < survival.stats.maxHunger - 0.5 ||
      survival.stats.health < survival.stats.maxHealth - 0.5)
  ) {
    const res = survival.eatSelectedFood(inventory);
    if (res.ate) {
      hud.updateHotbar(inventory);
      hud.updateSurvival(survival.stats);
      hud.showToast(res.message, 'success');
    }
    return;
  }

  // 3. Place block
  if (selectedDef?.placeBlock && target.kind === 'block' && target.placePos) {
    const [px, py, pz] = target.placePos;
    if (!world.inBounds(px, py, pz)) return;
    const existing = world.getBlock(px, py, pz);
    if (existing !== 'air' && existing !== 'water') return;

    if (blockOverlapsPlayer(px, py, pz)) {
      hud.showToast("Can't place block inside yourself!", 'warning', 1800);
      return;
    }

    if (world.setBlock(px, py, pz, selectedDef.placeBlock)) {
      inventory.consumeSelected(1);
      hud.updateHotbar(inventory);
      worldMesh.rebuildIfDirty(world, scene);
    }
  }
}

function updateRaycastTarget(): TargetInfo {
  const reach = BASE_REACH + cameraBackOffset;
  const origin: Vec3 = {
    x: camera.position.x,
    y: camera.position.y,
    z: camera.position.z,
  };
  const dir = player.getLookDirection();

  const dinoHit = dinos.getDinoAtRay(origin, dir, reach);
  const blockHit = world.raycastBlock(origin, dir, reach);

  if (dinoHit && (!blockHit.hit || dinoHit.distance <= blockHit.distance)) {
    worldMesh.setHighlightTarget(null, scene);
    dinos.setTargetedDino(dinoHit.dinoId);
    return {
      kind: 'dino',
      dinoId: dinoHit.dinoId,
      distance: dinoHit.distance,
    };
  }

  if (blockHit.hit && blockHit.pos) {
    worldMesh.setHighlightTarget(blockHit.pos, scene);
    dinos.setTargetedDino(null);
    return {
      kind: 'block',
      blockPos: blockHit.pos,
      placePos: blockHit.placePos,
      blockType: blockHit.block,
      distance: blockHit.distance,
    };
  }

  worldMesh.setHighlightTarget(null, scene);
  dinos.setTargetedDino(null);
  return { kind: 'none', distance: reach };
}

function updateCamera(dt: number): void {
  const mountedDino = dinos.getMountedDino();
  const targetBack = mountedDino ? MOUNT_CAM_BACK : 0;
  const targetUp = mountedDino ? MOUNT_CAM_UP : 0;
  const blend = 1 - Math.exp(-10 * dt);

  cameraBackOffset += (targetBack - cameraBackOffset) * blend;
  cameraUpOffset += (targetUp - cameraUpOffset) * blend;

  if (cameraBackOffset < 0.02 && cameraUpOffset < 0.02) {
    player.applyToCamera(camera);
    return;
  }

  const eye = player.getEyePosition();
  const lookDir = player.getLookDirection();
  const desiredOffset: Vec3 = {
    x: -lookDir.x * cameraBackOffset,
    y: -lookDir.y * cameraBackOffset + cameraUpOffset,
    z: -lookDir.z * cameraBackOffset,
  };
  const offsetLen = Math.hypot(
    desiredOffset.x,
    desiredOffset.y,
    desiredOffset.z
  );

  let safeFraction = 1;
  if (offsetLen > 1e-4) {
    const offsetDir: Vec3 = {
      x: desiredOffset.x / offsetLen,
      y: desiredOffset.y / offsetLen,
      z: desiredOffset.z / offsetLen,
    };
    const wallHit = world.raycastBlock(eye, offsetDir, offsetLen + 0.35);
    if (wallHit.hit) {
      safeFraction = Math.max(0, (wallHit.distance - 0.35) / offsetLen);
    }
  }

  let camX = eye.x + desiredOffset.x * safeFraction;
  let camY = eye.y + desiredOffset.y * safeFraction;
  let camZ = eye.z + desiredOffset.z * safeFraction;

  while (safeFraction > 0 && world.isSolid(camX, camY, camZ)) {
    safeFraction = Math.max(0, safeFraction - 0.25);
    camX = eye.x + desiredOffset.x * safeFraction;
    camY = eye.y + desiredOffset.y * safeFraction;
    camZ = eye.z + desiredOffset.z * safeFraction;
  }

  camera.position.set(camX, camY, camZ);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
  camera.rotation.z = 0;
}

function updateAtmosphere(): void {
  const sky = getSkyLighting(survival.stats.dayTime);
  skyColor.setHex(sky.skyColor);
  fogColor.setHex(sky.fogColor);
  fog.density = sky.isNight ? 0.019 : 0.014;

  // Keep directional light casting from above even during moonlight
  const lightDirY = sky.isNight
    ? Math.max(0.28, Math.abs(sky.sunDirection.y))
    : Math.max(0.18, sky.sunDirection.y);
  const lx = sky.sunDirection.x;
  const lz = sky.sunDirection.z;
  const len = Math.hypot(lx, lightDirY, lz) || 1;

  const anchorX = Math.round(player.position.x / 2) * 2;
  const anchorZ = Math.round(player.position.z / 2) * 2;

  sunLight.color.setHex(sky.sunColor);
  sunLight.intensity = sky.sunIntensity;
  sunLight.target.position.set(anchorX, 6, anchorZ);
  sunLight.position.set(
    anchorX + (lx / len) * 52,
    6 + (lightDirY / len) * 52,
    anchorZ + (lz / len) * 52
  );
  sunLight.target.updateMatrixWorld();

  hemiLight.intensity = sky.ambientIntensity;
  hemiLight.color.setHex(sky.isNight ? 0x5c76b8 : 0xb5e2ff);
  hemiLight.groundColor.setHex(sky.isNight ? 0x162033 : 0x3b4d2b);
  ambientLight.intensity = sky.ambientIntensity * 0.35;

  // Position sun/moon orb in the sky
  celestialOrb.position.set(
    player.position.x + sky.sunDirection.x * 95,
    player.position.y + sky.sunDirection.y * 95,
    player.position.z + sky.sunDirection.z * 95
  );
  (celestialOrb.material as THREE.MeshBasicMaterial).color.setHex(
    sky.isNight ? 0xcbd5ff : 0xfff3b8
  );
}

// ---------------------------------------------------------------------------
// 5. Resize & Main Game Loop
// ---------------------------------------------------------------------------
window.addEventListener('resize', syncRendererSize);
if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(() => syncRendererSize());
  ro.observe(appEl);
}

// Render initial frame immediately so WebView shows the 3D world without delay
try {
  syncRendererSize();
  updateAtmosphere();
  updateCamera(0);
  renderer.render(scene, camera);
} catch (err) {
  showRenderError(
    `3D render error: ${err instanceof Error ? err.message : String(err)}`
  );
}

let lastFrameTime = performance.now();
let loopErrorShown = false;

function tick(now: number): void {
  requestAnimationFrame(tick);

  try {
    syncRendererSize();

    const dt = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    updateLockHintVisibility();

    const input = controls.consumeInput();
    const uiPaused = isDead || hud.isCraftingOpen();

    if (!uiPaused) {
      player.update(dt, input, world);

      // Sync mounted dino orientation & velocity so its 3D mesh faces forward and animates
      const mountedDino = dinos.getMountedDino();
      if (mountedDino) {
        mountedDino.position.x = player.position.x;
        mountedDino.position.y = player.position.y;
        mountedDino.position.z = player.position.z;
        mountedDino.yaw = player.yaw + Math.PI;
        mountedDino.velocity.x = player.velocity.x;
        mountedDino.velocity.y = player.velocity.y;
        mountedDino.velocity.z = player.velocity.z;
      }

      const nearCampfire = isNearCampfire(player.position);
      const isMoving = Math.hypot(input.moveX, input.moveZ) > 0.1;
      const survivalRes = survival.update(dt, {
        isSprinting: input.sprint && isMoving,
        nearCampfire,
        isMounted: Boolean(mountedDino),
      });

      if (survivalRes.nightStarted) {
        hud.showToast(
          '🌙 Night falls... Raptors prowl further in the dark!',
          'warning',
          4000
        );
      } else if (survivalRes.dayStarted) {
        hud.showToast(`☀️ Dawn of Day ${survival.stats.dayCount}!`, 'info', 3200);
      }

      dinos.update(
        dt,
        player.position,
        survival.stats.isNight,
        isWorldSolid,
        getDinoGroundY,
        (amount, attacker) => {
          if (isDead) return;
          const dmg = mountedDino ? Math.max(1, Math.round(amount * 0.75)) : amount;
          survival.takeDamage(dmg);
          damageFlashTimer = 0.22;
          if (now - lastDamageToastAt > 1400) {
            lastDamageToastAt = now;
            hud.showToast(
              `⚔️ Attacked by ${attacker.name}! -${dmg} HP`,
              'danger',
              2000
            );
          }
        }
      );

      if (survival.stats.health <= 0 && !isDead) {
        isDead = true;
        dismountIfMounted(false);
        controls.resetInputs();
        hud.setGameOver(true);
        document.body.classList.add('dc-modal-open');
        exitPointerLockIfActive();
      }

      updateCamera(dt);
      currentTarget = updateRaycastTarget();

      if (!isDead) {
        if (input.primaryPressed) {
          handlePrimaryAction(currentTarget);
          currentTarget = updateRaycastTarget();
        }
        if (input.secondaryPressed) {
          handleSecondaryAction(currentTarget);
          currentTarget = updateRaycastTarget();
        }
      }

      const targetedDino =
        currentTarget.kind === 'dino' && currentTarget.dinoId
          ? dinos.getDinoById(currentTarget.dinoId) ?? null
          : null;
      hud.updateTarget(
        currentTarget,
        targetedDino,
        inventory.getSelectedItem(),
        dinos.getMountedDino()
      );
    } else {
      updateCamera(dt);
    }

    if (damageFlashTimer > 0) {
      damageFlashTimer = Math.max(0, damageFlashTimer - dt);
      damageFlashEl.classList.toggle('active', damageFlashTimer > 0);
    } else {
      damageFlashEl.classList.remove('active');
    }

    hud.updateSurvival(survival.stats);
    dinos.syncMeshes(scene);
    worldMesh.rebuildIfDirty(world, scene);
    updateAtmosphere();

    renderer.render(scene, camera);
  } catch (err) {
    if (!loopErrorShown) {
      loopErrorShown = true;
      showRenderError(
        `Game loop error: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}

requestAnimationFrame(tick);
