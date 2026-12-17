import type {
  BlockType,
  DinoEntity,
  InventorySlot,
  Recipe,
  SurvivalStats,
  TargetInfo,
} from '../types.ts';
import { SPECIES_CONFIGS } from '../game/dinos.ts';
import { Inventory } from '../game/inventory.ts';
import { ITEMS, RECIPES } from '../game/items.ts';

export interface HUDCallbacks {
  onSelectHotbar?: (index: number) => void;
  onCraft?: (recipe: Recipe) => void;
  onEatSlot?: (slotIndex: number) => void;
  onEquipToHotbar?: (fromIndex: number) => void;
  onToggleCrafting?: (isOpen: boolean) => void;
  onRespawn?: () => void;
}

export type ToastVariant = 'info' | 'success' | 'warning' | 'danger';

const STYLE_ID = 'dinocraft-hud-styles';

const BLOCK_LABELS: Record<BlockType, string> = {
  air: 'Air',
  grass: 'Grass Block',
  dirt: 'Dirt Block',
  stone: 'Stone',
  sand: 'Sand',
  water: 'Water',
  wood: 'Wood Trunk',
  leaves: 'Leaves',
  berry_bush: 'Berry Bush',
  crystal: 'Ark Crystal',
  thatch: 'Thatch Block',
  campfire: 'Campfire',
};

function injectStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .dc-hud-root {
      position: fixed;
      inset: 0;
      pointer-events: none;
      font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #f8fafc;
      user-select: none;
      -webkit-user-select: none;
      z-index: 20;
    }

    .dc-hud-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
      padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left));
    }

    .dc-stats-panel {
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: rgba(15, 23, 42, 0.72);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 12px;
      padding: 8px 10px;
      min-width: clamp(148px, 30vw, 220px);
    }

    .dc-bar-row {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 600;
    }

    .dc-bar-label {
      width: 24px;
      text-align: center;
    }

    .dc-bar-track {
      flex: 1;
      height: 10px;
      background: rgba(30, 41, 59, 0.9);
      border-radius: 999px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }

    .dc-bar-fill {
      height: 100%;
      width: 100%;
      border-radius: 999px;
      transition: width 120ms ease-out;
    }

    .dc-bar-hp { background: linear-gradient(90deg, #dc2626, #f87171); }
    .dc-bar-stam { background: linear-gradient(90deg, #0284c7, #38bdf8); }
    .dc-bar-hunger { background: linear-gradient(90deg, #d97706, #fbbf24); }

    .dc-bar-val {
      width: 28px;
      text-align: right;
      font-variant-numeric: tabular-nums;
      color: #cbd5e1;
    }

    .dc-top-right {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
    }

    .dc-clock-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(15, 23, 42, 0.76);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 999px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    .dc-clock-badge.night {
      border-color: rgba(129, 140, 248, 0.55);
      color: #c7d2fe;
    }

    .dc-help-pill {
      background: rgba(15, 23, 42, 0.68);
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 10px;
      padding: 5px 10px;
      font-size: 11px;
      color: #cbd5e1;
      text-align: right;
      max-width: 260px;
    }

    .dc-top-actions {
      display: flex;
      gap: 6px;
      pointer-events: auto;
    }

    .dc-btn {
      pointer-events: auto;
      cursor: pointer;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(30, 41, 59, 0.88);
      color: #f8fafc;
      border-radius: 10px;
      padding: 7px 12px;
      font-size: 12px;
      font-weight: 700;
      min-height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: transform 80ms ease, background 120ms ease;
    }

    .dc-btn:hover:not(:disabled) {
      background: rgba(51, 65, 85, 0.95);
    }

    .dc-btn:active:not(:disabled) {
      transform: scale(0.96);
    }

    .dc-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .dc-btn-primary {
      background: linear-gradient(135deg, #10b981, #059669);
      border-color: rgba(110, 231, 183, 0.45);
    }

    .dc-btn-primary:hover:not(:disabled) {
      background: linear-gradient(135deg, #34d399, #10b981);
    }

    .dc-crosshair {
      position: fixed;
      top: 50%;
      left: 50%;
      width: 18px;
      height: 18px;
      transform: translate(-50%, -50%);
      pointer-events: none;
    }

    .dc-crosshair::before,
    .dc-crosshair::after {
      content: '';
      position: absolute;
      background: rgba(255, 255, 255, 0.85);
      box-shadow: 0 0 3px rgba(0, 0, 0, 0.75);
      border-radius: 2px;
    }

    .dc-crosshair::before {
      left: 8px;
      top: 2px;
      width: 2px;
      height: 14px;
    }

    .dc-crosshair::after {
      top: 8px;
      left: 2px;
      width: 14px;
      height: 2px;
    }

    .dc-target-tooltip {
      position: fixed;
      top: calc(50% + 22px);
      left: 50%;
      transform: translateX(-50%);
      background: rgba(15, 23, 42, 0.82);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(148, 163, 184, 0.3);
      border-radius: 10px;
      padding: 7px 12px;
      min-width: 190px;
      max-width: min(320px, 86vw);
      text-align: center;
      font-size: 12px;
      display: none;
    }

    .dc-target-title {
      font-weight: 800;
      font-size: 13px;
      margin-bottom: 3px;
    }

    .dc-target-bars {
      display: flex;
      flex-direction: column;
      gap: 3px;
      margin: 4px 0;
      font-size: 11px;
      color: #cbd5e1;
    }

    .dc-target-hint {
      font-size: 11px;
      color: #93c5fd;
      margin-top: 2px;
    }

    .dc-toast-stack {
      position: fixed;
      top: 76px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      pointer-events: none;
      width: min(360px, 90vw);
      z-index: 30;
    }

    .dc-toast {
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 10px;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      animation: dc-toast-in 180ms ease-out;
    }

    .dc-toast.success { border-color: rgba(52, 211, 153, 0.7); color: #a7f3d0; }
    .dc-toast.warning { border-color: rgba(251, 191, 36, 0.7); color: #fde68a; }
    .dc-toast.danger  { border-color: rgba(248, 113, 113, 0.7); color: #fecaca; }

    @keyframes dc-toast-in {
      from { opacity: 0; transform: translateY(-6px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .dc-hotbar-wrap {
      position: fixed;
      bottom: max(12px, env(safe-area-inset-bottom));
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      max-width: 96vw;
    }

    .dc-selected-label {
      background: rgba(15, 23, 42, 0.72);
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      color: #e2e8f0;
    }

    .dc-hotbar {
      pointer-events: auto;
      display: flex;
      gap: 5px;
      padding: 6px;
      background: rgba(15, 23, 42, 0.8);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(148, 163, 184, 0.3);
      border-radius: 14px;
      overflow-x: auto;
      touch-action: pan-x;
      max-width: 96vw;
    }

    .dc-slot {
      position: relative;
      width: clamp(38px, 8.6vw, 48px);
      height: clamp(38px, 8.6vw, 48px);
      flex-shrink: 0;
      border-radius: 10px;
      background: rgba(30, 41, 59, 0.85);
      border: 2px solid rgba(148, 163, 184, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      color: #f8fafc;
      padding: 0;
    }

    .dc-slot.active {
      border-color: #fbbf24;
      background: rgba(51, 65, 85, 0.95);
      box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.3);
    }

    .dc-slot-num {
      position: absolute;
      top: 2px;
      left: 4px;
      font-size: 9px;
      color: #94a3b8;
      font-weight: 700;
    }

    .dc-slot-icon {
      font-size: clamp(18px, 4vw, 22px);
      line-height: 1;
    }

    .dc-slot-count {
      position: absolute;
      bottom: 2px;
      right: 4px;
      font-size: 10px;
      font-weight: 800;
      color: #f8fafc;
      text-shadow: 0 1px 2px #000;
    }

    .dc-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(2, 6, 23, 0.72);
      backdrop-filter: blur(6px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 14px;
      pointer-events: auto;
      z-index: 40;
    }

    .dc-modal-backdrop.open {
      display: flex;
    }

    .dc-drawer {
      width: min(760px, 96vw);
      max-height: min(86vh, 660px);
      overflow-y: auto;
      touch-action: pan-y;
      -webkit-overflow-scrolling: touch;
      background: rgba(15, 23, 42, 0.96);
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 16px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
    }

    .dc-drawer-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      padding-bottom: 10px;
    }

    .dc-drawer-title {
      font-size: 16px;
      font-weight: 800;
    }

    .dc-drawer-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
      gap: 14px;
    }

    .dc-section-title {
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #94a3b8;
      margin-bottom: 8px;
    }

    .dc-inv-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
      gap: 8px;
    }

    .dc-inv-card {
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 10px;
      padding: 6px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      text-align: center;
    }

    .dc-recipe-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .dc-recipe-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: rgba(30, 41, 59, 0.78);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 10px;
      padding: 8px 10px;
    }

    .dc-recipe-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 12px;
    }

    .dc-recipe-ings {
      font-size: 11px;
      color: #cbd5e1;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .dc-ing-ok { color: #6ee7b7; }
    .dc-ing-miss { color: #fca5a5; }

    .dc-gameover-card {
      background: rgba(15, 23, 42, 0.96);
      border: 1px solid rgba(248, 113, 113, 0.5);
      border-radius: 18px;
      padding: 24px 28px;
      text-align: center;
      max-width: 360px;
      width: 90vw;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    @media (max-width: 640px) {
      .dc-help-pill {
        display: none;
      }
    }
  `;
  document.head.appendChild(style);
}

export class GameHUD {
  private root: HTMLElement;
  private callbacks: HUDCallbacks;

  private hpFill!: HTMLElement;
  private hpVal!: HTMLElement;
  private stamFill!: HTMLElement;
  private stamVal!: HTMLElement;
  private hungerFill!: HTMLElement;
  private hungerVal!: HTMLElement;

  private clockBadge!: HTMLElement;
  private targetTooltip!: HTMLElement;
  private toastStack!: HTMLElement;
  private hotbarEl!: HTMLElement;
  private selectedLabelEl!: HTMLElement;

  private craftingModal!: HTMLElement;
  private inventoryGridEl!: HTMLElement;
  private recipeListEl!: HTMLElement;
  private campfireBadgeEl!: HTMLElement;
  private gameOverModal!: HTMLElement;

  private craftingOpen = false;
  private lastInventory: Inventory | null = null;
  private lastNearCampfire = false;

  constructor(callbacks: HUDCallbacks = {}, container?: HTMLElement) {
    this.callbacks = callbacks;
    injectStyles();

    const parent =
      container ?? (typeof document !== 'undefined' ? document.body : null);
    if (!parent) {
      throw new Error('GameHUD requires a DOM environment or container.');
    }

    this.root = document.createElement('div');
    this.root.className = 'dc-hud-root';
    this.root.innerHTML = `
      <div class="dc-hud-top">
        <div class="dc-stats-panel">
          <div class="dc-bar-row">
            <span class="dc-bar-label">❤️</span>
            <div class="dc-bar-track"><div class="dc-bar-fill dc-bar-hp" data-bar="hp"></div></div>
            <span class="dc-bar-val" data-val="hp">100</span>
          </div>
          <div class="dc-bar-row">
            <span class="dc-bar-label">⚡</span>
            <div class="dc-bar-track"><div class="dc-bar-fill dc-bar-stam" data-bar="stam"></div></div>
            <span class="dc-bar-val" data-val="stam">100</span>
          </div>
          <div class="dc-bar-row">
            <span class="dc-bar-label">🍖</span>
            <div class="dc-bar-track"><div class="dc-bar-fill dc-bar-hunger" data-bar="hunger"></div></div>
            <span class="dc-bar-val" data-val="hunger">100</span>
          </div>
        </div>

        <div class="dc-top-right">
          <div class="dc-top-actions">
            <div class="dc-clock-badge" data-clock>☀️ Day 1 · 08:53</div>
            <button type="button" class="dc-btn" data-toggle-craft>🎒 Craft / Bag</button>
          </div>
          <div class="dc-help-pill">
            WASD Move · Click Mine/Hit · Right-Click Place/Feed · F Mount · E/C Craft
          </div>
        </div>
      </div>

      <div class="dc-crosshair"></div>
      <div class="dc-target-tooltip" data-target></div>
      <div class="dc-toast-stack" data-toasts></div>

      <div class="dc-hotbar-wrap">
        <div class="dc-selected-label" data-selected-label>Empty</div>
        <div class="dc-hotbar" data-hotbar></div>
      </div>

      <div class="dc-modal-backdrop" data-craft-modal>
        <div class="dc-drawer">
          <div class="dc-drawer-header">
            <div>
              <div class="dc-drawer-title">⚒️ Survival Crafting & Backpack</div>
              <div style="font-size:12px;color:#94a3b8" data-campfire-badge></div>
            </div>
            <button type="button" class="dc-btn" data-close-craft>✕ Close</button>
          </div>
          <div class="dc-drawer-grid">
            <div>
              <div class="dc-section-title">Backpack & Hotbar (18 Slots)</div>
              <div class="dc-inv-grid" data-inv-grid></div>
            </div>
            <div>
              <div class="dc-section-title">Crafting Recipes</div>
              <div class="dc-recipe-list" data-recipe-list></div>
            </div>
          </div>
        </div>
      </div>

      <div class="dc-modal-backdrop" data-gameover-modal>
        <div class="dc-gameover-card">
          <div style="font-size:32px">💀</div>
          <div style="font-size:20px;font-weight:800;color:#fca5a5">You Died</div>
          <div style="font-size:13px;color:#cbd5e1">
            The prehistoric island claimed another survivor. Respawn to keep exploring!
          </div>
          <button type="button" class="dc-btn dc-btn-primary" data-respawn>
            🔄 Respawn at Camp
          </button>
        </div>
      </div>
    `;

    parent.appendChild(this.root);

    this.hpFill = this.q('[data-bar="hp"]');
    this.hpVal = this.q('[data-val="hp"]');
    this.stamFill = this.q('[data-bar="stam"]');
    this.stamVal = this.q('[data-val="stam"]');
    this.hungerFill = this.q('[data-bar="hunger"]');
    this.hungerVal = this.q('[data-val="hunger"]');

    this.clockBadge = this.q('[data-clock]');
    this.targetTooltip = this.q('[data-target]');
    this.toastStack = this.q('[data-toasts]');
    this.hotbarEl = this.q('[data-hotbar]');
    this.selectedLabelEl = this.q('[data-selected-label]');

    this.craftingModal = this.q('[data-craft-modal]');
    this.inventoryGridEl = this.q('[data-inv-grid]');
    this.recipeListEl = this.q('[data-recipe-list]');
    this.campfireBadgeEl = this.q('[data-campfire-badge]');
    this.gameOverModal = this.q('[data-gameover-modal]');

    this.q('[data-toggle-craft]').addEventListener('click', () => {
      this.toggleCrafting();
    });
    this.q('[data-close-craft]').addEventListener('click', () => {
      this.toggleCrafting(false);
    });
    this.craftingModal.addEventListener('click', (e) => {
      if (e.target === this.craftingModal) {
        this.toggleCrafting(false);
      }
    });
    this.q('[data-respawn]').addEventListener('click', () => {
      this.setGameOver(false);
      this.callbacks.onRespawn?.();
    });
  }

  private q<T extends HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) {
      throw new Error(`Missing HUD element: ${selector}`);
    }
    return el;
  }

  isCraftingOpen(): boolean {
    return this.craftingOpen;
  }

  toggleCrafting(force?: boolean): boolean {
    const next = force !== undefined ? force : !this.craftingOpen;
    this.craftingOpen = next;
    this.craftingModal.classList.toggle('open', next);
    if (next && this.lastInventory) {
      this.updateCrafting(this.lastInventory, this.lastNearCampfire);
    }
    this.callbacks.onToggleCrafting?.(next);
    return next;
  }

  updateSurvival(stats: SurvivalStats): void {
    const hpPct = Math.max(0, Math.min(100, (stats.health / stats.maxHealth) * 100));
    const stamPct = Math.max(
      0,
      Math.min(100, (stats.stamina / stats.maxStamina) * 100)
    );
    const hungerPct = Math.max(
      0,
      Math.min(100, (stats.hunger / stats.maxHunger) * 100)
    );

    this.hpFill.style.width = `${hpPct}%`;
    this.hpVal.textContent = String(Math.ceil(stats.health));

    this.stamFill.style.width = `${stamPct}%`;
    this.stamVal.textContent = String(Math.ceil(stats.stamina));

    this.hungerFill.style.width = `${hungerPct}%`;
    this.hungerVal.textContent = String(Math.ceil(stats.hunger));

    const totalMinutes = Math.floor(((stats.dayTime + 0.25) % 1) * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    const icon = stats.isNight ? '🌙' : '☀️';
    this.clockBadge.textContent = `${icon} Day ${stats.dayCount} · ${hh}:${mm}`;
    this.clockBadge.classList.toggle('night', stats.isNight);
  }

  updateHotbar(inventory: Inventory): void {
    this.lastInventory = inventory;
    this.hotbarEl.innerHTML = '';

    for (let i = 0; i < inventory.hotbarSize; i++) {
      const slot = inventory.getSlot(i);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `dc-slot${i === inventory.selectedHotbarIndex ? ' active' : ''}`;
      btn.dataset.hotbarIndex = String(i);

      const numSpan = document.createElement('span');
      numSpan.className = 'dc-slot-num';
      numSpan.textContent = String(i + 1);
      btn.appendChild(numSpan);

      if (slot) {
        const def = ITEMS[slot.itemId];
        const iconSpan = document.createElement('span');
        iconSpan.className = 'dc-slot-icon';
        iconSpan.textContent = def.icon;
        btn.appendChild(iconSpan);

        if (slot.count > 1) {
          const countSpan = document.createElement('span');
          countSpan.className = 'dc-slot-count';
          countSpan.textContent = String(slot.count);
          btn.appendChild(countSpan);
        }
        btn.title = `${def.name} (x${slot.count})`;
      }

      btn.addEventListener('click', () => {
        inventory.setSelectedHotbarIndex(i);
        this.callbacks.onSelectHotbar?.(i);
        this.updateHotbar(inventory);
      });

      this.hotbarEl.appendChild(btn);
    }

    const sel = inventory.getSelectedItem();
    this.selectedLabelEl.textContent = sel
      ? `${ITEMS[sel.itemId].icon} ${ITEMS[sel.itemId].name}${
          sel.count > 1 ? ` ×${sel.count}` : ''
        }`
      : 'Empty Hand';
  }

  updateTarget(
    target: TargetInfo,
    dino?: DinoEntity | null,
    selectedItem?: InventorySlot | null,
    mountedDino?: DinoEntity | null
  ): void {
    if (mountedDino && target.kind === 'none') {
      this.targetTooltip.style.display = 'block';
      this.targetTooltip.innerHTML = `
        <div class="dc-target-title">🦕 Riding ${mountedDino.name}${
        mountedDino.saddled ? ' (Saddled)' : ''
      }</div>
        <div class="dc-target-hint">Press F / Tap Ride to Dismount · Space / Jump</div>
      `;
      return;
    }

    if (target.kind === 'none') {
      this.targetTooltip.style.display = 'none';
      return;
    }

    if (target.kind === 'dino' && dino) {
      const cfg = SPECIES_CONFIGS[dino.species];
      const preferredNames = cfg.preferredFoods
        .map((f) => ITEMS[f.itemId].name)
        .join(' / ');

      const stateLabel =
        dino.state === 'knocked_out'
          ? '💫 Knocked Out'
          : dino.state === 'tamed_follow' || dino.state === 'tamed_stay'
            ? dino.saddled
              ? '⭐ Tamed · Saddled'
              : '⭐ Tamed'
            : dino.state === 'chasing'
              ? '⚔️ Hostile'
              : '🌿 Wild';

      let hint = '';
      if (dino.state === 'knocked_out') {
        hint = `Feed ${preferredNames} (Right-Click / Place) to Tame (${Math.round(
          dino.tameProgress
        )}%)`;
      } else if (
        dino.state === 'tamed_follow' ||
        dino.state === 'tamed_stay'
      ) {
        hint = cfg.rideable
          ? 'Press F / Tap Ride to Mount · Right-Click / Place to Feed'
          : `Tamed Companion · Right-Click / Place ${preferredNames} to Heal (F/Ride: Follow/Stay)`;
      } else {
        hint = `Club (Click / Mine) to KO · Feed ${preferredNames} to Tame`;
      }

      if (
        selectedItem?.itemId === 'saddle' &&
        (dino.state === 'tamed_follow' || dino.state === 'tamed_stay') &&
        cfg.rideable &&
        !dino.saddled
      ) {
        hint = 'Right-Click / Place to Equip Dino Saddle (+30% Speed)';
      }

      this.targetTooltip.style.display = 'block';
      this.targetTooltip.innerHTML = `
        <div class="dc-target-title">${dino.name} · ${stateLabel}</div>
        <div class="dc-target-bars">
          <div>❤️ HP: ${Math.ceil(dino.hp)} / ${dino.maxHp} · 💫 Torpor: ${Math.ceil(
            dino.torpor
          )} / ${dino.maxTorpor}</div>
          ${
            dino.state === 'knocked_out' || dino.tameProgress > 0
              ? `<div>🥩 Tame: ${Math.round(dino.tameProgress)}%</div>`
              : ''
          }
        </div>
        <div class="dc-target-hint">${hint}</div>
      `;
      return;
    }

    if (target.kind === 'block' && target.blockType && target.blockType !== 'air') {
      const label = BLOCK_LABELS[target.blockType] ?? target.blockType;
      let hint = 'Click / Mine to Break';
      if (target.blockType === 'campfire') {
        hint = 'Campfire Aura: +Health Regen & +1 Cooked Meat Bonus';
      } else if (selectedItem && ITEMS[selectedItem.itemId].placeBlock) {
        hint = `Click / Mine to Break · Right-Click / Place ${
          ITEMS[selectedItem.itemId].name
        }`;
      }
      this.targetTooltip.style.display = 'block';
      this.targetTooltip.innerHTML = `
        <div class="dc-target-title">${label}</div>
        <div class="dc-target-hint">${hint}</div>
      `;
      return;
    }

    this.targetTooltip.style.display = 'none';
  }

  updateCrafting(inventory: Inventory, nearCampfire = false): void {
    this.lastInventory = inventory;
    this.lastNearCampfire = nearCampfire;

    this.campfireBadgeEl.textContent = nearCampfire
      ? '🔥 Near Campfire: +1 bonus Cooked Meat when cooking!'
      : 'Tip: Stand near a Campfire for bonus Cooked Meat & faster healing.';

    // Render 18-slot inventory
    this.inventoryGridEl.innerHTML = '';
    for (let i = 0; i < inventory.size; i++) {
      const slot = inventory.getSlot(i);
      const card = document.createElement('div');
      card.className = 'dc-inv-card';

      if (!slot) {
        card.innerHTML = `<span style="opacity:0.35;font-size:10px">${
          i < 9 ? `H${i + 1}` : `B${i - 8}`
        }</span>`;
      } else {
        const def = ITEMS[slot.itemId];
        const info = document.createElement('div');
        info.innerHTML = `<div style="font-size:20px">${def.icon}</div><div style="font-weight:700">${def.name}</div><div style="color:#94a3b8">×${slot.count}</div>`;
        card.appendChild(info);

        if (def.category === 'food') {
          const eatBtn = document.createElement('button');
          eatBtn.type = 'button';
          eatBtn.className = 'dc-btn dc-btn-primary';
          eatBtn.style.padding = '3px 8px';
          eatBtn.style.minHeight = '26px';
          eatBtn.style.fontSize = '11px';
          eatBtn.textContent = 'Eat';
          eatBtn.addEventListener('click', () => {
            this.callbacks.onEatSlot?.(i);
          });
          card.appendChild(eatBtn);
        } else if (i >= 9) {
          const equipBtn = document.createElement('button');
          equipBtn.type = 'button';
          equipBtn.className = 'dc-btn';
          equipBtn.style.padding = '3px 8px';
          equipBtn.style.minHeight = '26px';
          equipBtn.style.fontSize = '11px';
          equipBtn.textContent = 'Equip';
          equipBtn.addEventListener('click', () => {
            inventory.swapSlots(i, inventory.selectedHotbarIndex);
            this.callbacks.onEquipToHotbar?.(i);
            this.updateHotbar(inventory);
            this.updateCrafting(inventory, nearCampfire);
          });
          card.appendChild(equipBtn);
        }
      }
      this.inventoryGridEl.appendChild(card);
    }

    // Render recipes
    this.recipeListEl.innerHTML = '';
    for (const recipe of RECIPES) {
      const outDef = ITEMS[recipe.output];
      const craftable = inventory.canCraft(recipe);
      const bonus = nearCampfire && recipe.output === 'cooked_meat' ? 1 : 0;

      const row = document.createElement('div');
      row.className = 'dc-recipe-row';

      const info = document.createElement('div');
      info.className = 'dc-recipe-info';

      const title = document.createElement('div');
      title.style.fontWeight = '800';
      title.textContent = `${outDef.icon} ${outDef.name} ×${
        recipe.outputCount + bonus
      }`;
      info.appendChild(title);

      const desc = document.createElement('div');
      desc.style.fontSize = '11px';
      desc.style.color = '#94a3b8';
      desc.textContent = recipe.description;
      info.appendChild(desc);

      const ings = document.createElement('div');
      ings.className = 'dc-recipe-ings';
      for (const ing of recipe.ingredients) {
        const have = inventory.countItem(ing.itemId);
        const span = document.createElement('span');
        span.className = have >= ing.count ? 'dc-ing-ok' : 'dc-ing-miss';
        span.textContent = `${ITEMS[ing.itemId].icon} ${
          ITEMS[ing.itemId].name
        } ${have}/${ing.count}`;
        ings.appendChild(span);
      }
      info.appendChild(ings);

      const craftBtn = document.createElement('button');
      craftBtn.type = 'button';
      craftBtn.className = 'dc-btn dc-btn-primary';
      craftBtn.disabled = !craftable;
      craftBtn.textContent = 'Craft';
      craftBtn.addEventListener('click', () => {
        this.callbacks.onCraft?.(recipe);
      });

      row.appendChild(info);
      row.appendChild(craftBtn);
      this.recipeListEl.appendChild(row);
    }
  }

  showToast(
    message: string,
    variant: ToastVariant = 'info',
    durationMs = 3200
  ): void {
    const toast = document.createElement('div');
    toast.className = `dc-toast ${variant}`;
    toast.textContent = message;
    this.toastStack.appendChild(toast);

    while (this.toastStack.children.length > 4) {
      this.toastStack.firstElementChild?.remove();
    }

    setTimeout(() => {
      toast.remove();
    }, durationMs);
  }

  setGameOver(isDead: boolean): void {
    this.gameOverModal.classList.toggle('open', isDead);
    if (isDead && this.craftingOpen) {
      this.toggleCrafting(false);
    }
  }

  destroy(): void {
    this.root.remove();
  }
}
