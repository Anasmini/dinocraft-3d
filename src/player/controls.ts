import type { PlayerInputState } from '../types.ts';

export type ControlAction =
  | 'toggleInventory'
  | 'toggleCraft'
  | 'toggleMount'
  | 'toggleMap';

export interface InputControllerCallbacks {
  onHotbarSelect?: (slotIndex: number) => void;
  onToggleInventory?: () => void;
  onToggleCraft?: () => void;
  onToggleMount?: () => void;
  onToggleMap?: () => void;
  onAction?: (action: ControlAction) => void;
  onTouchVisibilityChange?: (visible: boolean) => void;
}

export interface InputControllerOptions extends InputControllerCallbacks {
  canvas?: HTMLElement | null;
  container?: HTMLElement | null;
  hotbarSize?: number;
  touchEnabled?: boolean;
  touchLookScale?: number;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
  );
}

/**
 * Dual Desktop (Keyboard + PointerLock Mouse) and Mobile (Virtual Thumbstick,
 * Right-Half Touch Look, and Action Buttons) input controller.
 */
export class InputController {
  private canvas: HTMLElement | null;
  private container: HTMLElement | null;
  private hotbarSize: number;
  private selectedHotbarSlot = 0;
  private touchLookScale: number;

  callbacks: InputControllerCallbacks;

  private keys = new Set<string>();
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private primaryQueued = false;
  private secondaryQueued = false;
  private touchJumpHeld = false;

  // Virtual thumbstick state
  private stickTouchId: number | null = null;
  private stickCenterX = 0;
  private stickCenterY = 0;
  private stickMaxRadius = 46;
  private stickMoveX = 0;
  private stickMoveZ = 0;

  // Right-half camera drag state
  private lookTouchId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;

  // Touch UI elements
  private touchVisible = false;
  private touchOverlay: HTMLDivElement | null = null;
  private stickKnobEl: HTMLDivElement | null = null;

  private disposed = false;

  // Bound listeners for clean disposal
  private readonly handleKeyDown: (e: KeyboardEvent) => void;
  private readonly handleKeyUp: (e: KeyboardEvent) => void;
  private readonly handleBlur: () => void;
  private readonly handleMouseMove: (e: MouseEvent) => void;
  private readonly handleMouseDown: (e: MouseEvent) => void;
  private readonly handleWheel: (e: WheelEvent) => void;
  private readonly handleContextMenu: (e: MouseEvent) => void;
  private readonly handleCanvasClick: () => void;

  constructor(options: InputControllerOptions = {}) {
    this.canvas = options.canvas ?? null;
    this.container =
      options.container ??
      (typeof document !== 'undefined' ? document.body : null);
    this.hotbarSize = Math.max(1, options.hotbarSize ?? 9);
    this.touchLookScale = options.touchLookScale ?? 1.45;
    this.callbacks = {
      onHotbarSelect: options.onHotbarSelect,
      onToggleInventory: options.onToggleInventory,
      onToggleCraft: options.onToggleCraft,
      onToggleMount: options.onToggleMount,
      onToggleMap: options.onToggleMap,
      onAction: options.onAction,
      onTouchVisibilityChange: options.onTouchVisibilityChange,
    };

    this.handleKeyDown = (e) => this.onKeyDown(e);
    this.handleKeyUp = (e) => this.onKeyUp(e);
    this.handleBlur = () => this.resetAllHeldInputs();
    this.handleMouseMove = (e) => this.onMouseMove(e);
    this.handleMouseDown = (e) => this.onMouseDown(e);
    this.handleWheel = (e) => this.onWheel(e);
    this.handleContextMenu = (e) => e.preventDefault();
    this.handleCanvasClick = () => this.requestPointerLock();

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      this.bindDesktopEvents();
      this.createTouchOverlay();
      const initialTouch = options.touchEnabled ?? detectTouchDevice();
      this.setTouchControlsVisible(initialTouch);
    }
  }

  attachCanvas(canvas: HTMLElement): void {
    if (this.canvas === canvas) return;
    if (this.canvas) {
      this.canvas.removeEventListener('click', this.handleCanvasClick);
      this.canvas.removeEventListener('mousedown', this.handleMouseDown);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    }
    this.canvas = canvas;
    if (typeof document !== 'undefined') {
      this.canvas.addEventListener('click', this.handleCanvasClick);
      this.canvas.addEventListener('mousedown', this.handleMouseDown);
      this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    }
  }

  isPointerLocked(): boolean {
    if (typeof document === 'undefined' || !this.canvas) return false;
    return document.pointerLockElement === this.canvas;
  }

  requestPointerLock(): void {
    if (this.touchVisible || !this.canvas) return;
    if (typeof document !== 'undefined' && document.pointerLockElement === this.canvas) {
      return;
    }
    try {
      const result = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          // Ignore pointer lock rejection in restricted environments
        });
      }
    } catch {
      // Ignore unsupported pointer lock errors
    }
  }

  isTouchControlsVisible(): boolean {
    return this.touchVisible;
  }

  setTouchControlsVisible(visible: boolean): void {
    this.touchVisible = visible;
    if (this.touchOverlay) {
      this.touchOverlay.style.display = visible ? 'block' : 'none';
    }
    if (!visible) {
      this.stickTouchId = null;
      this.lookTouchId = null;
      this.stickMoveX = 0;
      this.stickMoveZ = 0;
      this.touchJumpHeld = false;
      this.updateStickVisual(0, 0);
    }
    this.callbacks.onTouchVisibilityChange?.(visible);
  }

  toggleTouchControls(): boolean {
    this.setTouchControlsVisible(!this.touchVisible);
    return this.touchVisible;
  }

  getSelectedHotbarSlot(): number {
    return this.selectedHotbarSlot;
  }

  selectHotbarSlot(slotIndex: number): void {
    const normalized =
      ((slotIndex % this.hotbarSize) + this.hotbarSize) % this.hotbarSize;
    this.selectedHotbarSlot = normalized;
    this.callbacks.onHotbarSelect?.(normalized);
  }

  /**
   * Returns current movement/action state and resets per-frame delta accumulators.
   */
  consumeInput(): PlayerInputState {
    let moveX = this.stickMoveX;
    let moveZ = this.stickMoveZ;

    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;

    const mag = Math.hypot(moveX, moveZ);
    if (mag > 1) {
      moveX /= mag;
      moveZ /= mag;
    }

    const sprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      (this.touchVisible && mag > 0.92);

    const state: PlayerInputState = {
      moveX,
      moveZ,
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
      jump: this.keys.has('Space') || this.touchJumpHeld,
      sprint,
      primaryPressed: this.primaryQueued,
      secondaryPressed: this.secondaryQueued,
    };

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.primaryQueued = false;
    this.secondaryQueued = false;

    return state;
  }

  private bindDesktopEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('wheel', this.handleWheel, { passive: true });

    if (this.canvas) {
      this.canvas.addEventListener('click', this.handleCanvasClick);
      this.canvas.addEventListener('mousedown', this.handleMouseDown);
      this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.disposed) return;

    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    this.keys.add(e.code);

    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    // Hotbar 1..9
    if (!e.repeat && e.code.startsWith('Digit')) {
      const digit = Number.parseInt(e.code.slice(5), 10);
      if (digit >= 1 && digit <= Math.min(9, this.hotbarSize)) {
        this.selectHotbarSlot(digit - 1);
      }
      return;
    }

    if (e.repeat) return;

    switch (e.code) {
      case 'KeyI':
        this.triggerAction('toggleInventory');
        break;
      case 'KeyE':
        this.triggerAction('toggleCraft');
        break;
      case 'KeyF':
        this.triggerAction('toggleMount');
        break;
      case 'KeyM':
        this.triggerAction('toggleMap');
        break;
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.disposed || !this.isPointerLocked()) return;
    this.lookDeltaX += e.movementX;
    this.lookDeltaY += e.movementY;
  }

  private onMouseDown(e: MouseEvent): void {
    if (this.disposed || this.touchVisible) return;
    if (!this.isPointerLocked()) return;

    if (e.button === 0) {
      this.primaryQueued = true;
    } else if (e.button === 2) {
      this.secondaryQueued = true;
    }
  }

  private onWheel(e: WheelEvent): void {
    if (this.disposed || e.deltaY === 0) return;
    const step = e.deltaY > 0 ? 1 : -1;
    this.selectHotbarSlot(this.selectedHotbarSlot + step);
  }

  private triggerAction(action: ControlAction): void {
    switch (action) {
      case 'toggleInventory':
        this.callbacks.onToggleInventory?.();
        break;
      case 'toggleCraft':
        if (this.callbacks.onToggleCraft) {
          this.callbacks.onToggleCraft();
        } else {
          this.callbacks.onToggleInventory?.();
        }
        break;
      case 'toggleMount':
        this.callbacks.onToggleMount?.();
        break;
      case 'toggleMap':
        if (this.callbacks.onToggleMap) {
          this.callbacks.onToggleMap();
        } else {
          this.callbacks.onToggleMount?.();
        }
        break;
    }
    this.callbacks.onAction?.(action);
  }

  /**
   * Clears any currently held keyboard keys, jump state, or active touches.
   */
  resetInputs(): void {
    this.resetAllHeldInputs();
    this.primaryQueued = false;
    this.secondaryQueued = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
  }

  private resetAllHeldInputs(): void {
    this.keys.clear();
    this.touchJumpHeld = false;
    this.stickTouchId = null;
    this.lookTouchId = null;
    this.stickMoveX = 0;
    this.stickMoveZ = 0;
    this.updateStickVisual(0, 0);
  }

  private createTouchOverlay(): void {
    if (!this.container || typeof document === 'undefined') return;

    const overlay = document.createElement('div');
    overlay.setAttribute('data-dinocraft-touch', 'true');
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '40',
      userSelect: 'none',
      webkitUserSelect: 'none',
      touchAction: 'none',
      display: 'none',
    });

    // Right-half camera look zone (underneath buttons)
    const lookZone = document.createElement('div');
    Object.assign(lookZone.style, {
      position: 'absolute',
      top: '0',
      right: '0',
      width: '55%',
      height: '100%',
      pointerEvents: 'auto',
      touchAction: 'none',
    });
    this.bindLookZoneEvents(lookZone);
    overlay.appendChild(lookZone);

    // Left virtual thumbstick
    const stickBase = document.createElement('div');
    Object.assign(stickBase.style, {
      position: 'absolute',
      left: '24px',
      bottom: '28px',
      width: '124px',
      height: '124px',
      borderRadius: '50%',
      background: 'rgba(15, 23, 42, 0.36)',
      border: '2px solid rgba(255, 255, 255, 0.35)',
      boxShadow: '0 4px 16px rgba(0, 0, 0, 0.28)',
      pointerEvents: 'auto',
      touchAction: 'none',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    });

    const stickKnob = document.createElement('div');
    Object.assign(stickKnob.style, {
      width: '52px',
      height: '52px',
      borderRadius: '50%',
      background: 'rgba(255, 255, 255, 0.72)',
      border: '2px solid rgba(255, 255, 255, 0.95)',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
      transform: 'translate(0px, 0px)',
      pointerEvents: 'none',
    });

    stickBase.appendChild(stickKnob);
    this.bindStickEvents(stickBase);
    overlay.appendChild(stickBase);
    this.stickKnobEl = stickKnob;

    // Dedicated right-side touch action buttons
    const btnCluster = document.createElement('div');
    Object.assign(btnCluster.style, {
      position: 'absolute',
      right: '20px',
      bottom: '26px',
      display: 'grid',
      gridTemplateColumns: 'repeat(2, 64px)',
      gap: '10px',
      pointerEvents: 'none',
    });

    const craftBtn = this.makeTouchButton('Craft', 'rgba(180, 120, 42, 0.78)', () => {
      this.triggerAction('toggleCraft');
    });
    const rideBtn = this.makeTouchButton('Ride', 'rgba(56, 142, 178, 0.78)', () => {
      this.triggerAction('toggleMount');
    });
    const mineBtn = this.makeTouchButton('Mine', 'rgba(210, 72, 62, 0.82)', () => {
      this.primaryQueued = true;
    });
    const placeBtn = this.makeTouchButton('Place', 'rgba(58, 168, 86, 0.82)', () => {
      this.secondaryQueued = true;
    });
    const jumpBtn = this.makeTouchButton('Jump', 'rgba(52, 72, 110, 0.82)');
    jumpBtn.style.gridColumn = 'span 2';
    jumpBtn.style.width = '100%';
    jumpBtn.style.borderRadius = '28px';

    jumpBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchJumpHeld = true;
    });
    const releaseJump = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchJumpHeld = false;
    };
    jumpBtn.addEventListener('touchend', releaseJump);
    jumpBtn.addEventListener('touchcancel', releaseJump);

    btnCluster.appendChild(craftBtn);
    btnCluster.appendChild(rideBtn);
    btnCluster.appendChild(mineBtn);
    btnCluster.appendChild(placeBtn);
    btnCluster.appendChild(jumpBtn);
    overlay.appendChild(btnCluster);

    this.container.appendChild(overlay);
    this.touchOverlay = overlay;
  }

  private makeTouchButton(
    label: string,
    background: string,
    onTap?: () => void
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    Object.assign(btn.style, {
      width: '64px',
      height: '54px',
      borderRadius: '18px',
      border: '2px solid rgba(255, 255, 255, 0.5)',
      background,
      color: '#ffffff',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      fontWeight: '700',
      letterSpacing: '0.2px',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
      pointerEvents: 'auto',
      touchAction: 'none',
      cursor: 'pointer',
    });

    if (onTap) {
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.style.transform = 'scale(0.94)';
        onTap();
      });
      const resetScale = (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        btn.style.transform = 'scale(1)';
      };
      btn.addEventListener('touchend', resetScale);
      btn.addEventListener('touchcancel', resetScale);
    }

    return btn;
  }

  private bindStickEvents(stickBase: HTMLDivElement): void {
    const updateFromTouch = (touch: Touch) => {
      const dx = touch.clientX - this.stickCenterX;
      const dy = touch.clientY - this.stickCenterY;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, this.stickMaxRadius);
      const angle = Math.atan2(dy, dx);

      const clampedX = dist > 0 ? Math.cos(angle) * clampedDist : 0;
      const clampedY = dist > 0 ? Math.sin(angle) * clampedDist : 0;
      this.updateStickVisual(clampedX, clampedY);

      const normX = clampedX / this.stickMaxRadius;
      const normZ = -clampedY / this.stickMaxRadius; // up on stick = +forward
      const deadzone = 0.12;
      const mag = Math.hypot(normX, normZ);
      if (mag < deadzone) {
        this.stickMoveX = 0;
        this.stickMoveZ = 0;
      } else {
        const rescaled = (mag - deadzone) / (1 - deadzone);
        this.stickMoveX = (normX / mag) * Math.min(1, rescaled);
        this.stickMoveZ = (normZ / mag) * Math.min(1, rescaled);
      }
    };

    stickBase.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.stickTouchId !== null) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const rect = stickBase.getBoundingClientRect();
      const knobRect = this.stickKnobEl?.getBoundingClientRect();
      const knobHalf = knobRect && knobRect.width > 0 ? knobRect.width / 2 : 22;
      if (rect.width > 0) {
        this.stickMaxRadius = Math.max(20, rect.width / 2 - knobHalf);
      }
      this.stickTouchId = touch.identifier;
      this.stickCenterX = rect.left + rect.width / 2;
      this.stickCenterY = rect.top + rect.height / 2;
      updateFromTouch(touch);
    });

    stickBase.addEventListener('touchmove', (e) => {
      e.preventDefault();
      e.stopPropagation();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.stickTouchId) {
          updateFromTouch(touch);
          break;
        }
      }
    });

    const endStick = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.stickTouchId) {
          this.stickTouchId = null;
          this.stickMoveX = 0;
          this.stickMoveZ = 0;
          this.updateStickVisual(0, 0);
          break;
        }
      }
    };

    stickBase.addEventListener('touchend', endStick);
    stickBase.addEventListener('touchcancel', endStick);
  }

  private updateStickVisual(offsetX: number, offsetY: number): void {
    if (this.stickKnobEl) {
      this.stickKnobEl.style.transform = `translate(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px)`;
    }
  }

  private bindLookZoneEvents(zone: HTMLDivElement): void {
    zone.addEventListener('touchstart', (e) => {
      if (this.lookTouchId !== null) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      this.lookTouchId = touch.identifier;
      this.lookLastX = touch.clientX;
      this.lookLastY = touch.clientY;
    });

    zone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.lookTouchId) {
          const dx = touch.clientX - this.lookLastX;
          const dy = touch.clientY - this.lookLastY;
          this.lookLastX = touch.clientX;
          this.lookLastY = touch.clientY;
          this.lookDeltaX += dx * this.touchLookScale;
          this.lookDeltaY += dy * this.touchLookScale;
          break;
        }
      }
    });

    const endLook = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.lookTouchId) {
          this.lookTouchId = null;
          break;
        }
      }
    };

    zone.addEventListener('touchend', endLook);
    zone.addEventListener('touchcancel', endLook);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleBlur);
      document.removeEventListener('mousemove', this.handleMouseMove);
      window.removeEventListener('wheel', this.handleWheel);
    }

    if (this.canvas) {
      this.canvas.removeEventListener('click', this.handleCanvasClick);
      this.canvas.removeEventListener('mousedown', this.handleMouseDown);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    }

    if (this.touchOverlay && this.touchOverlay.parentElement) {
      this.touchOverlay.parentElement.removeChild(this.touchOverlay);
    }
    this.touchOverlay = null;
    this.stickKnobEl = null;
  }
}
