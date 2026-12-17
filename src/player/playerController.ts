import type * as THREE from 'three';
import type { DinoEntity, PlayerInputState, Vec3 } from '../types.ts';
import type { VoxelWorld } from '../world/voxelWorld.ts';

export interface PlayerControllerConfig {
  walkSpeed?: number;
  sprintSpeed?: number;
  jumpVelocity?: number;
  gravity?: number;
  lookSensitivity?: number;
  halfWidth?: number;
  height?: number;
  eyeHeight?: number;
}

const MAX_PITCH = Math.PI / 2 - 0.04;
const EPS = 1e-4;

/**
 * First-person voxel player physics & camera orientation controller
 * with AABB collision against VoxelWorld and dino riding-mode overrides.
 */
export class PlayerController {
  position: Vec3;
  velocity: Vec3;
  yaw = 0;
  pitch = 0;
  onGround = false;
  inWater = false;

  mounted = false;
  mountedDino: DinoEntity | null = null;

  readonly walkSpeed: number;
  readonly sprintSpeed: number;
  readonly jumpVelocity: number;
  readonly gravity: number;
  readonly lookSensitivity: number;
  readonly baseHalfWidth: number;
  readonly baseHeight: number;
  readonly baseEyeHeight: number;

  constructor(spawn: Vec3 = { x: 32.5, y: 12, z: 32.5 }, config: PlayerControllerConfig = {}) {
    this.position = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.walkSpeed = config.walkSpeed ?? 5.2;
    this.sprintSpeed = config.sprintSpeed ?? 7.8;
    this.jumpVelocity = config.jumpVelocity ?? 8.5;
    this.gravity = config.gravity ?? -24.0;
    this.lookSensitivity = config.lookSensitivity ?? 0.0024;
    this.baseHalfWidth = config.halfWidth ?? 0.3;
    this.baseHeight = config.height ?? 1.75;
    this.baseEyeHeight = config.eyeHeight ?? 1.55;
  }

  get halfWidth(): number {
    return this.mounted ? Math.max(this.baseHalfWidth, 0.4) : this.baseHalfWidth;
  }

  get height(): number {
    return this.mounted ? 2.25 : this.baseHeight;
  }

  get eyeHeight(): number {
    return this.mounted ? 2.05 : this.baseEyeHeight;
  }

  get stepHeight(): number {
    return this.mounted ? 1.05 : 0;
  }

  setMounted(mounted: boolean, dino: DinoEntity | null = null): void {
    this.mounted = mounted;
    this.mountedDino = mounted ? dino : null;
  }

  getEyePosition(): Vec3 {
    return {
      x: this.position.x,
      y: this.position.y + this.eyeHeight,
      z: this.position.z,
    };
  }

  getLookDirection(): Vec3 {
    const cosPitch = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cosPitch,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cosPitch,
    };
  }

  applyToCamera(camera: THREE.Camera): void {
    const eye = this.getEyePosition();
    camera.position.set(eye.x, eye.y, eye.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = this.yaw;
    camera.rotation.x = this.pitch;
    camera.rotation.z = 0;
  }

  update(dt: number, input: PlayerInputState, world: VoxelWorld): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);

    // Camera orientation
    this.yaw -= input.lookDeltaX * this.lookSensitivity;
    this.pitch -= input.lookDeltaY * this.lookSensitivity;
    if (this.pitch > MAX_PITCH) this.pitch = MAX_PITCH;
    if (this.pitch < -MAX_PITCH) this.pitch = -MAX_PITCH;

    if (clampedDt === 0) return;

    // Sub-step to prevent tunneling on frame spikes
    const steps = Math.max(1, Math.ceil(clampedDt / (1 / 60)));
    const stepDt = clampedDt / steps;

    for (let s = 0; s < steps; s++) {
      this.stepPhysics(stepDt, input, world);
    }

    if (this.mounted && this.mountedDino) {
      this.mountedDino.position.x = this.position.x;
      this.mountedDino.position.y = this.position.y;
      this.mountedDino.position.z = this.position.z;
      this.mountedDino.yaw = this.yaw;
    }
  }

  private getMoveSpeed(sprint: boolean): number {
    let speed: number;
    if (this.mounted) {
      const species = this.mountedDino?.species;
      if (species === 'raptor') {
        speed = sprint ? 14.5 : 11.2;
      } else if (species === 'trike') {
        speed = sprint ? 12.0 : 9.4;
      } else if (species === 'dodo') {
        speed = sprint ? 9.6 : 7.6;
      } else {
        speed = sprint ? 13.0 : 10.4;
      }
      if (this.mountedDino?.saddled) {
        speed *= 1.3;
      }
    } else {
      speed = sprint ? this.sprintSpeed : this.walkSpeed;
    }
    return this.inWater ? speed * 0.65 : speed;
  }

  private getJumpSpeed(): number {
    if (!this.mounted) return this.jumpVelocity;
    return this.jumpVelocity * 1.25;
  }

  private stepPhysics(dt: number, input: PlayerInputState, world: VoxelWorld): void {
    this.inWater =
      world.getBlock(this.position.x, this.position.y + 0.15, this.position.z) === 'water' ||
      world.getBlock(this.position.x, this.position.y + 0.8, this.position.z) === 'water';

    // Horizontal wish velocity
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);

    let wishX = fx * input.moveZ + rx * input.moveX;
    let wishZ = fz * input.moveZ + rz * input.moveX;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    const speed = this.getMoveSpeed(input.sprint);
    const targetVx = wishX * speed;
    const targetVz = wishZ * speed;
    const accel = this.onGround ? 20 : this.inWater ? 10 : 8;
    const blend = 1 - Math.exp(-accel * dt);
    this.velocity.x += (targetVx - this.velocity.x) * blend;
    this.velocity.z += (targetVz - this.velocity.z) * blend;

    // Vertical velocity (jump / swim / gravity)
    if (this.inWater) {
      if (input.jump) {
        this.velocity.y = Math.min(4.8, this.velocity.y + 22 * dt);
      } else {
        this.velocity.y += this.gravity * 0.32 * dt;
      }
      this.velocity.y *= Math.exp(-3.5 * dt);
    } else {
      if (input.jump && this.onGround) {
        this.velocity.y = this.getJumpSpeed();
        this.onGround = false;
      }
      this.velocity.y = Math.max(-42, this.velocity.y + this.gravity * dt);
    }

    const hw = this.halfWidth;
    const h = this.height;

    // 1. Resolve vertical movement
    const nextY = this.position.y + this.velocity.y * dt;
    if (this.velocity.y <= 0) {
      if (nextY < 0) {
        this.position.y = 0;
        this.velocity.y = 0;
        this.onGround = true;
      } else if (this.collidesAt(this.position.x, nextY, this.position.z, hw, h, world)) {
        const hitBlockY = Math.floor(nextY + EPS);
        this.position.y = hitBlockY + 1;
        this.velocity.y = 0;
        this.onGround = true;
      } else {
        this.position.y = nextY;
        this.onGround = false;
      }
    } else {
      if (this.collidesAt(this.position.x, nextY, this.position.z, hw, h, world)) {
        const hitCeilY = Math.floor(nextY + h - EPS);
        this.position.y = hitCeilY - h;
        this.velocity.y = 0;
      } else {
        this.position.y = nextY;
        this.onGround = false;
      }
    }

    // 2. Resolve horizontal movement (with mounted step-up support)
    const dx = this.velocity.x * dt;
    const dz = this.velocity.z * dt;
    this.moveHorizontal(dx, dz, hw, h, world);

    // Keep player inside bounded island perimeter
    this.position.x = Math.max(hw, Math.min(world.width - hw, this.position.x));
    this.position.z = Math.max(hw, Math.min(world.depth - hw, this.position.z));
  }

  private moveHorizontal(
    dx: number,
    dz: number,
    hw: number,
    h: number,
    world: VoxelWorld
  ): void {
    const canStep = this.onGround && this.stepHeight > 0;

    // Move X
    const targetX = this.position.x + dx;
    if (!this.collidesAt(targetX, this.position.y, this.position.z, hw, h, world)) {
      this.position.x = targetX;
    } else if (canStep && this.tryStepMove(targetX, this.position.z, hw, h, world)) {
      // Stepped up along X
    } else {
      this.velocity.x = 0;
    }

    // Move Z
    const targetZ = this.position.z + dz;
    if (!this.collidesAt(this.position.x, this.position.y, targetZ, hw, h, world)) {
      this.position.z = targetZ;
    } else if (canStep && this.tryStepMove(this.position.x, targetZ, hw, h, world)) {
      // Stepped up along Z
    } else {
      this.velocity.z = 0;
    }
  }

  private tryStepMove(
    targetX: number,
    targetZ: number,
    hw: number,
    h: number,
    world: VoxelWorld
  ): boolean {
    const stepY = this.position.y + this.stepHeight;
    if (this.collidesAt(this.position.x, stepY, this.position.z, hw, h, world)) {
      return false;
    }
    if (this.collidesAt(targetX, stepY, targetZ, hw, h, world)) {
      return false;
    }
    // Snap down onto the stepped surface
    let landY = Math.floor(stepY);
    while (
      landY > this.position.y &&
      !this.collidesAt(targetX, landY - 0.05, targetZ, hw, h, world)
    ) {
      landY -= 1;
    }
    this.position.x = targetX;
    this.position.z = targetZ;
    this.position.y = Math.max(this.position.y, landY);
    return true;
  }

  private collidesAt(
    x: number,
    y: number,
    z: number,
    hw: number,
    h: number,
    world: VoxelWorld
  ): boolean {
    const minX = Math.floor(x - hw + EPS);
    const maxX = Math.floor(x + hw - EPS);
    const minY = Math.floor(y + EPS);
    const maxY = Math.floor(y + h - EPS);
    const minZ = Math.floor(z - hw + EPS);
    const maxZ = Math.floor(z + hw - EPS);

    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          if (world.isSolid(bx, by, bz)) {
            return true;
          }
        }
      }
    }
    return false;
  }
}
