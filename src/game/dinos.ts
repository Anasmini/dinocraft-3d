import * as THREE from 'three';
import type {
  DinoAIState,
  DinoEntity,
  DinoSpecies,
  ItemId,
  Vec3,
} from '../types.ts';

export interface SpeciesConfig {
  species: DinoSpecies;
  displayName: string;
  maxHp: number;
  maxTorpor: number;
  walkSpeed: number;
  runSpeed: number;
  mountSpeed: number;
  attackDamage: number;
  attackRange: number;
  attackCooldown: number;
  rideable: boolean;
  preferredFoods: { itemId: ItemId; tameGain: number }[];
  drops: { itemId: ItemId; count: number }[];
  hitRadius: number;
  hitCenterY: number;
  riderSeatY: number;
}

export const SPECIES_CONFIGS: Record<DinoSpecies, SpeciesConfig> = {
  dodo: {
    species: 'dodo',
    displayName: 'Dodo',
    maxHp: 45,
    maxTorpor: 30,
    walkSpeed: 2.0,
    runSpeed: 4.4,
    mountSpeed: 0,
    attackDamage: 0,
    attackRange: 0,
    attackCooldown: 1.5,
    rideable: false,
    preferredFoods: [{ itemId: 'berry', tameGain: 50 }],
    drops: [{ itemId: 'raw_meat', count: 2 }],
    hitRadius: 0.75,
    hitCenterY: 0.55,
    riderSeatY: 0.8,
  },
  trike: {
    species: 'trike',
    displayName: 'Triceratops',
    maxHp: 180,
    maxTorpor: 110,
    walkSpeed: 2.2,
    runSpeed: 4.3,
    mountSpeed: 6.4,
    attackDamage: 14,
    attackRange: 2.5,
    attackCooldown: 1.35,
    rideable: true,
    preferredFoods: [{ itemId: 'berry', tameGain: 25 }],
    drops: [{ itemId: 'raw_meat', count: 4 }],
    hitRadius: 1.45,
    hitCenterY: 1.0,
    riderSeatY: 1.95,
  },
  raptor: {
    species: 'raptor',
    displayName: 'Velociraptor',
    maxHp: 130,
    maxTorpor: 95,
    walkSpeed: 3.3,
    runSpeed: 6.6,
    mountSpeed: 9.2,
    attackDamage: 16,
    attackRange: 2.2,
    attackCooldown: 0.95,
    rideable: true,
    preferredFoods: [
      { itemId: 'cooked_meat', tameGain: 45 },
      { itemId: 'raw_meat', tameGain: 25 },
    ],
    drops: [{ itemId: 'raw_meat', count: 3 }],
    hitRadius: 1.15,
    hitCenterY: 0.95,
    riderSeatY: 1.75,
  },
};

export interface HitDinoResult {
  defeated: boolean;
  knockedOut: boolean;
  drops: { itemId: ItemId; count: number }[];
}

export interface FeedDinoResult {
  tamed: boolean;
  progress: number;
  message: string;
}

interface DinoVisualRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  legs: THREE.Object3D[];
  head: THREE.Object3D;
  tail: THREE.Object3D;
  saddleMesh: THREE.Object3D | null;
  flashMaterials: THREE.MeshLambertMaterial[];
  baseColors: number[];
  statusGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  torporBarFill: THREE.Mesh;
  tameBarFill: THREE.Mesh;
  animPhase: number;
}

function createVoxelPart(
  w: number,
  h: number,
  d: number,
  color: number,
  flashMaterials: THREE.MeshLambertMaterial[],
  baseColors: number[]
): THREE.Mesh {
  const geom = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshLambertMaterial({ color });
  flashMaterials.push(mat);
  baseColors.push(color);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildDodoRig(): DinoVisualRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const flashMaterials: THREE.MeshLambertMaterial[] = [];
  const baseColors: number[] = [];

  // Plump feathered body
  const torso = createVoxelPart(0.55, 0.5, 0.65, 0x8c7a6b, flashMaterials, baseColors);
  torso.position.set(0, 0.5, 0);
  bodyPivot.add(torso);

  // Wings
  const wingL = createVoxelPart(0.1, 0.3, 0.4, 0x6f5e50, flashMaterials, baseColors);
  wingL.position.set(0.3, 0.52, -0.02);
  bodyPivot.add(wingL);
  const wingR = createVoxelPart(0.1, 0.3, 0.4, 0x6f5e50, flashMaterials, baseColors);
  wingR.position.set(-0.3, 0.52, -0.02);
  bodyPivot.add(wingR);

  // Head pivot
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.25);
  bodyPivot.add(head);

  const neck = createVoxelPart(0.24, 0.26, 0.24, 0xa89686, flashMaterials, baseColors);
  neck.position.set(0, 0.1, 0.04);
  head.add(neck);

  const skull = createVoxelPart(0.3, 0.28, 0.32, 0xbfa995, flashMaterials, baseColors);
  skull.position.set(0, 0.28, 0.08);
  head.add(skull);

  const beak = createVoxelPart(0.16, 0.14, 0.28, 0xe8a838, flashMaterials, baseColors);
  beak.position.set(0, 0.24, 0.32);
  head.add(beak);

  const eyeL = createVoxelPart(0.05, 0.06, 0.06, 0x111111, flashMaterials, baseColors);
  eyeL.position.set(0.15, 0.31, 0.16);
  head.add(eyeL);
  const eyeR = createVoxelPart(0.05, 0.06, 0.06, 0x111111, flashMaterials, baseColors);
  eyeR.position.set(-0.15, 0.31, 0.16);
  head.add(eyeR);

  // Tail tuft
  const tail = new THREE.Group();
  tail.position.set(0, 0.62, -0.34);
  bodyPivot.add(tail);
  const plume = createVoxelPart(0.26, 0.24, 0.22, 0xd8cab8, flashMaterials, baseColors);
  plume.position.set(0, 0.06, -0.08);
  tail.add(plume);

  // Legs
  const legs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.14, 0.28, 0.02);
    const shin = createVoxelPart(0.1, 0.28, 0.1, 0xe5a93c, flashMaterials, baseColors);
    shin.position.set(0, -0.14, 0);
    legPivot.add(shin);
    const foot = createVoxelPart(0.14, 0.05, 0.18, 0xe5a93c, flashMaterials, baseColors);
    foot.position.set(0, -0.26, 0.04);
    legPivot.add(foot);
    bodyPivot.add(legPivot);
    legs.push(legPivot);
  }

  return attachStatusIndicator(
    root,
    bodyPivot,
    legs,
    head,
    tail,
    null,
    flashMaterials,
    baseColors,
    1.35
  );
}

function buildTrikeRig(): DinoVisualRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const flashMaterials: THREE.MeshLambertMaterial[] = [];
  const baseColors: number[] = [];

  // Heavy torso
  const torso = createVoxelPart(1.15, 0.95, 1.85, 0x5c7a49, flashMaterials, baseColors);
  torso.position.set(0, 1.05, 0);
  bodyPivot.add(torso);

  const belly = createVoxelPart(0.95, 0.25, 1.5, 0x8ea36d, flashMaterials, baseColors);
  belly.position.set(0, 0.56, 0);
  bodyPivot.add(belly);

  // Saddle mesh (hidden unless saddled)
  const saddleMesh = new THREE.Group();
  saddleMesh.position.set(0, 1.56, 0.05);
  const pad = createVoxelPart(0.92, 0.16, 0.78, 0x7c4a26, flashMaterials, baseColors);
  saddleMesh.add(pad);
  const backrest = createVoxelPart(0.84, 0.28, 0.14, 0x5a3418, flashMaterials, baseColors);
  backrest.position.set(0, 0.18, -0.32);
  saddleMesh.add(backrest);
  saddleMesh.visible = false;
  bodyPivot.add(saddleMesh);

  // Head + Frill + 3 Horns
  const head = new THREE.Group();
  head.position.set(0, 1.15, 0.95);
  bodyPivot.add(head);

  const frill = createVoxelPart(1.35, 1.15, 0.22, 0x4b683b, flashMaterials, baseColors);
  frill.position.set(0, 0.28, 0.12);
  frill.rotation.x = -0.22;
  head.add(frill);

  const skull = createVoxelPart(0.82, 0.68, 0.85, 0x678852, flashMaterials, baseColors);
  skull.position.set(0, 0, 0.42);
  head.add(skull);

  const snout = createVoxelPart(0.54, 0.42, 0.45, 0x6f9259, flashMaterials, baseColors);
  snout.position.set(0, -0.1, 0.92);
  head.add(snout);

  // 2 Brow horns + 1 nose horn
  for (const side of [-1, 1]) {
    const browHorn = createVoxelPart(0.14, 0.14, 0.72, 0xf2ebd9, flashMaterials, baseColors);
    browHorn.position.set(side * 0.28, 0.34, 0.78);
    browHorn.rotation.x = -0.25;
    head.add(browHorn);

    const eye = createVoxelPart(0.08, 0.1, 0.1, 0x151515, flashMaterials, baseColors);
    eye.position.set(side * 0.42, 0.12, 0.56);
    head.add(eye);
  }
  const noseHorn = createVoxelPart(0.12, 0.28, 0.14, 0xf2ebd9, flashMaterials, baseColors);
  noseHorn.position.set(0, 0.18, 1.05);
  noseHorn.rotation.x = 0.2;
  head.add(noseHorn);

  // Tail
  const tail = new THREE.Group();
  tail.position.set(0, 1.05, -0.95);
  bodyPivot.add(tail);
  const tailBase = createVoxelPart(0.52, 0.48, 0.75, 0x5c7a49, flashMaterials, baseColors);
  tailBase.position.set(0, -0.04, -0.35);
  tail.add(tailBase);
  const tailTip = createVoxelPart(0.32, 0.3, 0.65, 0x4b683b, flashMaterials, baseColors);
  tailTip.position.set(0, -0.1, -0.85);
  tail.add(tailTip);

  // 4 Sturdy legs
  const legs: THREE.Object3D[] = [];
  const legPositions: [number, number][] = [
    [-0.42, 0.62],
    [0.42, 0.62],
    [-0.42, -0.62],
    [0.42, -0.62],
  ];
  for (const [lx, lz] of legPositions) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.6, lz);
    const legMesh = createVoxelPart(0.32, 0.6, 0.34, 0x4d683d, flashMaterials, baseColors);
    legMesh.position.set(0, -0.3, 0);
    legPivot.add(legMesh);
    bodyPivot.add(legPivot);
    legs.push(legPivot);
  }

  return attachStatusIndicator(
    root,
    bodyPivot,
    legs,
    head,
    tail,
    saddleMesh,
    flashMaterials,
    baseColors,
    2.3
  );
}

function buildRaptorRig(): DinoVisualRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const flashMaterials: THREE.MeshLambertMaterial[] = [];
  const baseColors: number[] = [];

  // Sleek predator torso
  const torso = createVoxelPart(0.62, 0.58, 1.25, 0x9c3d2d, flashMaterials, baseColors);
  torso.position.set(0, 1.02, 0);
  torso.rotation.x = -0.18;
  bodyPivot.add(torso);

  const stripe = createVoxelPart(0.66, 0.14, 1.15, 0xd98a3c, flashMaterials, baseColors);
  stripe.position.set(0, 1.16, 0);
  stripe.rotation.x = -0.18;
  bodyPivot.add(stripe);

  // Saddle mesh
  const saddleMesh = new THREE.Group();
  saddleMesh.position.set(0, 1.35, 0.05);
  const pad = createVoxelPart(0.64, 0.14, 0.58, 0x6f3e20, flashMaterials, baseColors);
  saddleMesh.add(pad);
  saddleMesh.visible = false;
  bodyPivot.add(saddleMesh);

  // Head + Snout + Teeth + Eyes
  const head = new THREE.Group();
  head.position.set(0, 1.35, 0.62);
  bodyPivot.add(head);

  const neck = createVoxelPart(0.32, 0.42, 0.34, 0x9c3d2d, flashMaterials, baseColors);
  neck.position.set(0, 0.02, 0.08);
  neck.rotation.x = 0.35;
  head.add(neck);

  const skull = createVoxelPart(0.42, 0.36, 0.46, 0xa84332, flashMaterials, baseColors);
  skull.position.set(0, 0.24, 0.28);
  head.add(skull);

  const snout = createVoxelPart(0.3, 0.24, 0.48, 0xb24a38, flashMaterials, baseColors);
  snout.position.set(0, 0.2, 0.66);
  head.add(snout);

  for (const side of [-1, 1]) {
    const eye = createVoxelPart(0.06, 0.08, 0.08, 0xffd23f, flashMaterials, baseColors);
    eye.position.set(side * 0.21, 0.3, 0.38);
    head.add(eye);

    // Forelimb claws
    const arm = createVoxelPart(0.12, 0.36, 0.12, 0x7c2d21, flashMaterials, baseColors);
    arm.position.set(side * 0.32, 0.78, 0.45);
    arm.rotation.x = -0.65;
    bodyPivot.add(arm);
  }

  // Long counter-balancing tail
  const tail = new THREE.Group();
  tail.position.set(0, 1.02, -0.62);
  bodyPivot.add(tail);
  const tailMid = createVoxelPart(0.34, 0.3, 0.85, 0x9c3d2d, flashMaterials, baseColors);
  tailMid.position.set(0, 0.08, -0.42);
  tail.add(tailMid);
  const tailTip = createVoxelPart(0.2, 0.2, 0.75, 0xd98a3c, flashMaterials, baseColors);
  tailTip.position.set(0, 0.14, -1.1);
  tail.add(tailTip);

  // Powerful hind legs
  const legs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.28, 0.82, -0.1);
    const thigh = createVoxelPart(0.22, 0.48, 0.28, 0x8a3426, flashMaterials, baseColors);
    thigh.position.set(0, -0.22, 0);
    legPivot.add(thigh);
    const shin = createVoxelPart(0.14, 0.42, 0.16, 0x6e271c, flashMaterials, baseColors);
    shin.position.set(0, -0.58, -0.04);
    legPivot.add(shin);
    const claw = createVoxelPart(0.18, 0.08, 0.28, 0x2a2422, flashMaterials, baseColors);
    claw.position.set(0, -0.78, 0.08);
    legPivot.add(claw);
    bodyPivot.add(legPivot);
    legs.push(legPivot);
  }

  return attachStatusIndicator(
    root,
    bodyPivot,
    legs,
    head,
    tail,
    saddleMesh,
    flashMaterials,
    baseColors,
    2.1
  );
}

function attachStatusIndicator(
  root: THREE.Group,
  bodyPivot: THREE.Group,
  legs: THREE.Object3D[],
  head: THREE.Object3D,
  tail: THREE.Object3D,
  saddleMesh: THREE.Object3D | null,
  flashMaterials: THREE.MeshLambertMaterial[],
  baseColors: number[],
  heightOffset: number
): DinoVisualRig {
  const statusGroup = new THREE.Group();
  statusGroup.position.set(0, heightOffset, 0);
  statusGroup.visible = false;
  root.add(statusGroup);

  const barWidth = 1.1;
  const bgMat = new THREE.MeshBasicMaterial({
    color: 0x111827,
    side: THREE.DoubleSide,
  });
  const bgPlane = new THREE.Mesh(new THREE.PlaneGeometry(barWidth + 0.08, 0.34), bgMat);
  statusGroup.add(bgPlane);

  const makeBar = (y: number, color: number): THREE.Mesh => {
    const geom = new THREE.PlaneGeometry(barWidth, 0.075);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0, y, 0.01);
    statusGroup.add(mesh);
    return mesh;
  };

  const hpBarFill = makeBar(0.09, 0xef4444);
  const torporBarFill = makeBar(0.0, 0xa855f7);
  const tameBarFill = makeBar(-0.09, 0x22c55e);

  return {
    root,
    bodyPivot,
    legs,
    head,
    tail,
    saddleMesh,
    flashMaterials,
    baseColors,
    statusGroup,
    hpBarFill,
    torporBarFill,
    tameBarFill,
    animPhase: 0,
  };
}

function buildRigForSpecies(species: DinoSpecies): DinoVisualRig {
  switch (species) {
    case 'dodo':
      return buildDodoRig();
    case 'trike':
      return buildTrikeRig();
    case 'raptor':
      return buildRaptorRig();
  }
}

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class DinoManager {
  private dinos: DinoEntity[] = [];
  private rigs = new Map<string, DinoVisualRig>();
  private nextId = 1;
  private targetedDinoId: string | null = null;
  private lastPlayerPos: Vec3 = { x: 0, y: 0, z: 0 };

  getDinos(): DinoEntity[] {
    return this.dinos;
  }

  getDinoById(dinoId: string): DinoEntity | undefined {
    return this.dinos.find((d) => d.id === dinoId);
  }

  getMountedDino(): DinoEntity | null {
    return this.dinos.find((d) => d.state === 'mounted') ?? null;
  }

  setTargetedDino(dinoId: string | null): void {
    this.targetedDinoId = dinoId;
  }

  isRideable(species: DinoSpecies): boolean {
    return SPECIES_CONFIGS[species].rideable;
  }

  /**
   * Spawns a single dinosaur of the given species at `position`.
   */
  spawnDino(species: DinoSpecies, position: Vec3): DinoEntity {
    const cfg = SPECIES_CONFIGS[species];
    const entity: DinoEntity = {
      id: `dino_${this.nextId++}_${species}`,
      species,
      name: cfg.displayName,
      position: { ...position },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: Math.random() * Math.PI * 2,
      hp: cfg.maxHp,
      maxHp: cfg.maxHp,
      torpor: 0,
      maxTorpor: cfg.maxTorpor,
      tameProgress: 0,
      state: 'wandering',
      stateTimer: 2 + Math.random() * 4,
      attackCooldown: 0,
      wanderYaw: Math.random() * Math.PI * 2,
      hitFlash: 0,
      saddled: false,
    };
    this.dinos.push(entity);
    return entity;
  }

  /**
   * Spawns an initial ecosystem of Dodos, Trikes, and Raptors around `center`.
   */
  spawnInitialDinos(
    findGround: (x: number, z: number) => number,
    center: Vec3
  ): DinoEntity[] {
    const plan: { species: DinoSpecies; angle: number; radius: number }[] = [
      { species: 'dodo', angle: 0.4, radius: 9 },
      { species: 'dodo', angle: 1.9, radius: 11 },
      { species: 'dodo', angle: 3.4, radius: 10 },
      { species: 'dodo', angle: 5.1, radius: 13 },
      { species: 'trike', angle: 0.9, radius: 16 },
      { species: 'trike', angle: 2.8, radius: 19 },
      { species: 'trike', angle: 4.5, radius: 17 },
      { species: 'raptor', angle: 1.4, radius: 24 },
      { species: 'raptor', angle: 3.9, radius: 26 },
      { species: 'raptor', angle: 5.7, radius: 25 },
    ];

    const spawned: DinoEntity[] = [];
    for (const item of plan) {
      const x = center.x + Math.cos(item.angle) * item.radius;
      const z = center.z + Math.sin(item.angle) * item.radius;
      const y = findGround(x, z);
      spawned.push(this.spawnDino(item.species, { x, y, z }));
    }
    return spawned;
  }

  /**
   * Updates dino AI, combat, torpor recovery, physics, and ground snapping.
   */
  update(
    dt: number,
    playerPos: Vec3,
    isNight: boolean,
    isSolid: (x: number, y: number, z: number) => boolean,
    getGroundY: (x: number, z: number) => number,
    onPlayerDamaged: (amount: number, attacker: DinoEntity) => void
  ): void {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    this.lastPlayerPos = { ...playerPos };

    for (const dino of this.dinos) {
      const cfg = SPECIES_CONFIGS[dino.species];

      if (dino.hitFlash > 0) {
        dino.hitFlash = Math.max(0, dino.hitFlash - safeDt);
      }
      if (dino.attackCooldown > 0) {
        dino.attackCooldown = Math.max(0, dino.attackCooldown - safeDt);
      }

      const dxToPlayer = playerPos.x - dino.position.x;
      const dzToPlayer = playerPos.z - dino.position.z;
      const distToPlayer = Math.hypot(dxToPlayer, dzToPlayer);

      // Mounted dinos are steered externally by PlayerController
      if (dino.state === 'mounted') {
        continue;
      }

      if (dino.state === 'knocked_out') {
        dino.velocity.x = 0;
        dino.velocity.z = 0;
        // Torpor decays slowly while unconscious
        dino.torpor = Math.max(0, dino.torpor - 1.4 * safeDt);
        if (dino.torpor <= 0) {
          dino.state =
            dino.species === 'raptor' && distToPlayer < 16
              ? 'chasing'
              : 'wandering';
          dino.tameProgress = 0;
          dino.stateTimer = 3;
        }
        this.applyVerticalPhysics(dino, safeDt, getGroundY);
        continue;
      }

      // Natural slow torpor decay while awake
      if (dino.torpor > 0) {
        dino.torpor = Math.max(0, dino.torpor - 3.5 * safeDt);
      }

      let moveSpeed = 0;
      let desiredYaw = dino.yaw;

      if (dino.state === 'wandering') {
        // Raptors aggro on sight (wider at night)
        if (dino.species === 'raptor') {
          const aggroRadius = isNight ? 16 : 8;
          if (distToPlayer <= aggroRadius) {
            dino.state = 'chasing';
            dino.stateTimer = 10;
          }
        }

        if (dino.state === 'wandering') {
          dino.stateTimer -= safeDt;
          if (dino.stateTimer <= 0) {
            dino.wanderYaw = Math.random() * Math.PI * 2;
            dino.stateTimer = 2.5 + Math.random() * 4;
          }
          desiredYaw = dino.wanderYaw;
          moveSpeed = cfg.walkSpeed * 0.75;
        }
      }

      if (dino.state === 'fleeing') {
        dino.stateTimer -= safeDt;
        desiredYaw = Math.atan2(-dxToPlayer, -dzToPlayer);
        moveSpeed = cfg.runSpeed;
        if (dino.stateTimer <= 0 || distToPlayer > 22) {
          dino.state = 'wandering';
          dino.stateTimer = 3;
        }
      }

      if (dino.state === 'chasing') {
        dino.stateTimer -= safeDt;
        desiredYaw = Math.atan2(dxToPlayer, dzToPlayer);
        if (distToPlayer > cfg.attackRange * 0.85) {
          moveSpeed = cfg.runSpeed;
        } else {
          moveSpeed = 0;
          if (dino.attackCooldown <= 0 && cfg.attackDamage > 0) {
            dino.attackCooldown = cfg.attackCooldown;
            onPlayerDamaged(cfg.attackDamage, dino);
          }
        }
        if (distToPlayer > 26 || dino.stateTimer <= 0) {
          dino.state = 'wandering';
          dino.stateTimer = 3;
        }
      }

      if (dino.state === 'tamed_follow') {
        // Tamed Raptors (and Trikes if threatened) defend against nearby wild threats
        const threat = this.findNearbyThreat(dino, playerPos);
        if (threat && cfg.attackDamage > 0) {
          const tx = threat.position.x - dino.position.x;
          const tz = threat.position.z - dino.position.z;
          const tDist = Math.hypot(tx, tz);
          desiredYaw = Math.atan2(tx, tz);
          if (tDist > cfg.attackRange) {
            moveSpeed = cfg.runSpeed;
          } else {
            moveSpeed = 0;
            if (dino.attackCooldown <= 0) {
              dino.attackCooldown = cfg.attackCooldown;
              this.hitDino(threat.id, cfg.attackDamage, 0);
            }
          }
        } else if (distToPlayer > 3.8) {
          desiredYaw = Math.atan2(dxToPlayer, dzToPlayer);
          moveSpeed = distToPlayer > 8 ? cfg.runSpeed : cfg.walkSpeed;
        }
      }

      if (dino.state === 'tamed_stay') {
        moveSpeed = 0;
      }

      // Smoothly turn toward desired yaw
      const yawDiff = normalizeAngle(desiredYaw - dino.yaw);
      dino.yaw = normalizeAngle(
        dino.yaw + Math.sign(yawDiff) * Math.min(Math.abs(yawDiff), 6.5 * safeDt)
      );

      if (moveSpeed > 0) {
        const vx = Math.sin(dino.yaw) * moveSpeed;
        const vz = Math.cos(dino.yaw) * moveSpeed;
        this.moveHorizontalWithCollision(
          dino,
          vx,
          vz,
          safeDt,
          isSolid,
          getGroundY
        );
      } else {
        dino.velocity.x = 0;
        dino.velocity.z = 0;
      }

      this.applyVerticalPhysics(dino, safeDt, getGroundY);
    }
  }

  /**
   * Steers the currently mounted dino using player movement & camera yaw.
   */
  moveMountedDino(
    moveX: number,
    moveZ: number,
    cameraYaw: number,
    jump: boolean,
    dt: number,
    isSolid: (x: number, y: number, z: number) => boolean,
    getGroundY: (x: number, z: number) => number
  ): boolean {
    const dino = this.getMountedDino();
    if (!dino) return false;

    const cfg = SPECIES_CONFIGS[dino.species];
    const saddleBonus = dino.saddled ? 1.3 : 1.0;
    const speed = cfg.mountSpeed * saddleBonus;

    // Combine camera-relative forward (moveZ) and strafe (moveX)
    const forwardX = -Math.sin(cameraYaw);
    const forwardZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);

    let dirX = forwardX * moveZ + rightX * moveX;
    let dirZ = forwardZ * moveZ + rightZ * moveX;
    const len = Math.hypot(dirX, dirZ);

    if (len > 0.01) {
      dirX /= len;
      dirZ /= len;
      dino.yaw = Math.atan2(dirX, dirZ);
      this.moveHorizontalWithCollision(
        dino,
        dirX * speed,
        dirZ * speed,
        dt,
        isSolid,
        getGroundY
      );
    } else {
      dino.velocity.x = 0;
      dino.velocity.z = 0;
    }

    const groundY = getGroundY(dino.position.x, dino.position.z);
    if (jump && Math.abs(dino.position.y - groundY) < 0.08) {
      dino.velocity.y = 8.4;
    }
    this.applyVerticalPhysics(dino, dt, getGroundY);
    return true;
  }

  getRiderSeatPosition(dino: DinoEntity): Vec3 {
    const cfg = SPECIES_CONFIGS[dino.species];
    return {
      x: dino.position.x,
      y: dino.position.y + cfg.riderSeatY,
      z: dino.position.z,
    };
  }

  private findNearbyThreat(
    tamedDino: DinoEntity,
    playerPos: Vec3
  ): DinoEntity | null {
    if (tamedDino.species !== 'raptor') return null;
    let closest: DinoEntity | null = null;
    let bestDist = 12;

    for (const other of this.dinos) {
      if (other.id === tamedDino.id) continue;
      if (
        other.state === 'knocked_out' ||
        other.state === 'tamed_follow' ||
        other.state === 'tamed_stay' ||
        other.state === 'mounted'
      ) {
        continue;
      }
      const isHostile =
        other.state === 'chasing' || other.species === 'raptor';
      if (!isHostile) continue;

      const distToPlayer = Math.hypot(
        other.position.x - playerPos.x,
        other.position.z - playerPos.z
      );
      const distToDino = Math.hypot(
        other.position.x - tamedDino.position.x,
        other.position.z - tamedDino.position.z
      );
      const minDist = Math.min(distToPlayer, distToDino);
      if (minDist < bestDist) {
        bestDist = minDist;
        closest = other;
      }
    }

    return closest;
  }

  private moveHorizontalWithCollision(
    dino: DinoEntity,
    vx: number,
    vz: number,
    dt: number,
    isSolid: (x: number, y: number, z: number) => boolean,
    getGroundY: (x: number, z: number) => number
  ): void {
    const nextX = dino.position.x + vx * dt;
    const nextZ = dino.position.z + vz * dt;
    const checkY = Math.floor(dino.position.y + 0.6);
    const blocked = isSolid(Math.floor(nextX), checkY, Math.floor(nextZ));

    if (!blocked) {
      dino.position.x = nextX;
      dino.position.z = nextZ;
      dino.velocity.x = vx;
      dino.velocity.z = vz;
      return;
    }

    // Try stepping up 1 block if headroom is clear
    const nextGround = getGroundY(nextX, nextZ);
    const headBlocked = isSolid(
      Math.floor(nextX),
      Math.floor(dino.position.y + 1.6),
      Math.floor(nextZ)
    );
    if (!headBlocked && nextGround <= dino.position.y + 1.15) {
      dino.position.x = nextX;
      dino.position.z = nextZ;
      dino.position.y = Math.max(dino.position.y, nextGround);
      dino.velocity.x = vx;
      dino.velocity.z = vz;
      return;
    }

    // Otherwise bounce wander heading if wandering
    dino.velocity.x = 0;
    dino.velocity.z = 0;
    if (dino.state === 'wandering') {
      dino.wanderYaw = normalizeAngle(dino.wanderYaw + Math.PI * 0.65);
    }
  }

  private applyVerticalPhysics(
    dino: DinoEntity,
    dt: number,
    getGroundY: (x: number, z: number) => number
  ): void {
    const groundY = getGroundY(dino.position.x, dino.position.z);
    if (dino.position.y > groundY || dino.velocity.y > 0) {
      dino.velocity.y -= 22 * dt;
      dino.position.y += dino.velocity.y * dt;
      if (dino.position.y <= groundY) {
        dino.position.y = groundY;
        dino.velocity.y = 0;
      }
    } else {
      dino.position.y = groundY;
      dino.velocity.y = 0;
    }
  }

  /**
   * Deals HP and torpor damage to a dino; returns defeat/knockout state and drops.
   */
  hitDino(
    dinoId: string,
    hpDamage: number,
    torporDamage: number
  ): HitDinoResult {
    const index = this.dinos.findIndex((d) => d.id === dinoId);
    if (index === -1) {
      return { defeated: false, knockedOut: false, drops: [] };
    }

    const dino = this.dinos[index];
    const cfg = SPECIES_CONFIGS[dino.species];

    dino.hp = Math.max(0, dino.hp - Math.max(0, hpDamage));
    dino.hitFlash = 0.2;

    const isTamed =
      dino.state === 'tamed_follow' ||
      dino.state === 'tamed_stay' ||
      dino.state === 'mounted';

    if (!isTamed && torporDamage > 0) {
      dino.torpor = Math.min(dino.maxTorpor, dino.torpor + torporDamage);
    }

    if (dino.hp <= 0) {
      this.dinos.splice(index, 1);
      return {
        defeated: true,
        knockedOut: false,
        drops: cfg.drops.map((d) => ({ ...d })),
      };
    }

    if (!isTamed && dino.torpor >= dino.maxTorpor && dino.state !== 'knocked_out') {
      dino.state = 'knocked_out';
      dino.torpor = dino.maxTorpor;
      dino.velocity.x = 0;
      dino.velocity.z = 0;
      return { defeated: false, knockedOut: true, drops: [] };
    }

    if (!isTamed && dino.state !== 'knocked_out') {
      if (dino.species === 'dodo') {
        dino.state = 'fleeing';
        dino.stateTimer = 5;
      } else {
        dino.state = 'chasing';
        dino.stateTimer = 12;
      }
    }

    return { defeated: false, knockedOut: false, drops: [] };
  }

  /**
   * Feeds a knocked-out dino to advance taming, or heals an already tamed dino.
   */
  feedDino(dinoId: string, itemId: ItemId): FeedDinoResult {
    const dino = this.getDinoById(dinoId);
    if (!dino) {
      return { tamed: false, progress: 0, message: 'No dinosaur found.' };
    }

    const cfg = SPECIES_CONFIGS[dino.species];
    const foodEntry = cfg.preferredFoods.find((f) => f.itemId === itemId);

    const isTamed =
      dino.state === 'tamed_follow' ||
      dino.state === 'tamed_stay' ||
      dino.state === 'mounted';

    if (isTamed) {
      if (!foodEntry) {
        return {
          tamed: true,
          progress: 100,
          message: `${dino.name} doesn't eat that.`,
        };
      }
      dino.hp = Math.min(dino.maxHp, dino.hp + 25);
      return {
        tamed: true,
        progress: 100,
        message: `Fed ${dino.name} (+25 HP).`,
      };
    }

    if (dino.state !== 'knocked_out') {
      return {
        tamed: false,
        progress: dino.tameProgress,
        message: `Knock out the ${dino.name} with a club before taming!`,
      };
    }

    if (!foodEntry) {
      const preferred = cfg.preferredFoods.map((f) => f.itemId).join(' / ');
      return {
        tamed: false,
        progress: dino.tameProgress,
        message: `${dino.name} prefers ${preferred}.`,
      };
    }

    dino.tameProgress = Math.min(100, dino.tameProgress + foodEntry.tameGain);
    if (dino.tameProgress >= 100) {
      dino.state = 'tamed_follow';
      dino.torpor = 0;
      dino.hp = dino.maxHp;
      return {
        tamed: true,
        progress: 100,
        message: `Tamed ${dino.name}!`,
      };
    }

    return {
      tamed: false,
      progress: dino.tameProgress,
      message: `Taming ${dino.name}: ${Math.round(dino.tameProgress)}%`,
    };
  }

  /**
   * Equips a Dino Saddle onto a tamed Trike or Raptor.
   */
  applySaddle(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino) return false;
    const cfg = SPECIES_CONFIGS[dino.species];
    if (!cfg.rideable || dino.saddled) return false;
    const isTamed =
      dino.state === 'tamed_follow' ||
      dino.state === 'tamed_stay' ||
      dino.state === 'mounted';
    if (!isTamed) return false;
    dino.saddled = true;
    return true;
  }

  /**
   * Cycles a tamed dino between following and staying.
   */
  toggleFollowStay(dinoId: string): DinoAIState | null {
    const dino = this.getDinoById(dinoId);
    if (!dino) return null;
    if (dino.state === 'tamed_follow') {
      dino.state = 'tamed_stay';
      return dino.state;
    }
    if (dino.state === 'tamed_stay') {
      dino.state = 'tamed_follow';
      return dino.state;
    }
    return null;
  }

  /**
   * Mounts or dismounts a tamed rideable dino (Trike or Raptor).
   */
  toggleMount(dinoId: string): boolean {
    const dino = this.getDinoById(dinoId);
    if (!dino) return false;

    const cfg = SPECIES_CONFIGS[dino.species];
    if (!cfg.rideable) return false;

    if (dino.state === 'mounted') {
      dino.state = 'tamed_follow';
      return true;
    }

    if (dino.state !== 'tamed_follow' && dino.state !== 'tamed_stay') {
      return false;
    }

    // Dismount any previously mounted dino first
    const currentlyMounted = this.getMountedDino();
    if (currentlyMounted) {
      currentlyMounted.state = 'tamed_follow';
    }

    dino.state = 'mounted';
    return true;
  }

  /**
   * Finds the closest dino intersected by a ray within `maxDist`.
   */
  getDinoAtRay(
    origin: Vec3,
    dir: Vec3,
    maxDist = 6
  ): { dinoId: string; distance: number } | null {
    const dirLen = Math.hypot(dir.x, dir.y, dir.z);
    if (dirLen < 1e-6) return null;
    const dx = dir.x / dirLen;
    const dy = dir.y / dirLen;
    const dz = dir.z / dirLen;

    let closest: { dinoId: string; distance: number } | null = null;

    for (const dino of this.dinos) {
      if (dino.state === 'mounted') continue;
      const cfg = SPECIES_CONFIGS[dino.species];
      const cx = dino.position.x;
      const centerYOffset =
        dino.state === 'knocked_out'
          ? Math.min(cfg.hitCenterY, 0.65)
          : cfg.hitCenterY;
      const cy = dino.position.y + centerYOffset;
      const cz = dino.position.z;

      const ox = origin.x - cx;
      const oy = origin.y - cy;
      const oz = origin.z - cz;

      const b = ox * dx + oy * dy + oz * dz;
      const c = ox * ox + oy * oy + oz * oz - cfg.hitRadius * cfg.hitRadius;
      const disc = b * b - c;
      if (disc < 0) continue;

      const sqrtDisc = Math.sqrt(disc);
      const t0 = -b - sqrtDisc;
      const t1 = -b + sqrtDisc;
      if (t1 < 0) continue;
      const t = t0 < 0 ? 0 : t0;
      if (t > maxDist) continue;

      if (!closest || t < closest.distance) {
        closest = { dinoId: dino.id, distance: t };
      }
    }

    return closest;
  }

  /**
   * Synchronizes 3D Three.js voxel meshes, animations, and status bars with `scene`.
   */
  syncMeshes(scene: THREE.Scene): void {
    const activeIds = new Set(this.dinos.map((d) => d.id));

    // Remove defeated dinos from scene
    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        scene.remove(rig.root);
        disposeGroup(rig.root);
        this.rigs.delete(id);
      }
    }

    for (const dino of this.dinos) {
      let rig = this.rigs.get(dino.id);
      if (!rig) {
        rig = buildRigForSpecies(dino.species);
        this.rigs.set(dino.id, rig);
        scene.add(rig.root);
      }

      rig.root.position.set(dino.position.x, dino.position.y, dino.position.z);
      rig.root.rotation.y = dino.yaw;

      // Knocked out pose vs upright
      if (dino.state === 'knocked_out') {
        rig.bodyPivot.rotation.z = Math.PI / 2;
        rig.bodyPivot.position.y = 0.35;
      } else {
        rig.bodyPivot.rotation.z = 0;
        rig.bodyPivot.position.y = 0;
      }

      // Saddle visibility
      if (rig.saddleMesh) {
        rig.saddleMesh.visible = dino.saddled;
      }

      // Leg & tail animation
      const speed = Math.hypot(dino.velocity.x, dino.velocity.z);
      if (dino.state !== 'knocked_out' && speed > 0.15) {
        rig.animPhase += 0.22;
        const swing = Math.sin(rig.animPhase) * 0.55;
        rig.legs.forEach((leg, i) => {
          const sign = i % 2 === 0 ? 1 : -1;
          leg.rotation.x = swing * sign;
        });
        rig.tail.rotation.y = Math.cos(rig.animPhase * 0.8) * 0.25;
        rig.head.rotation.x = Math.sin(rig.animPhase * 2) * 0.06;
      } else {
        rig.legs.forEach((leg) => {
          leg.rotation.x *= 0.8;
        });
        rig.tail.rotation.y *= 0.85;
      }

      // Hit flash red tint
      for (let i = 0; i < rig.flashMaterials.length; i++) {
        const mat = rig.flashMaterials[i];
        if (dino.hitFlash > 0) {
          mat.emissive.setHex(0xaa1111);
        } else {
          mat.emissive.setHex(0x000000);
          mat.color.setHex(rig.baseColors[i]);
        }
      }

      // Floating HP / Torpor / Tame indicator
      const showStatus =
        this.targetedDinoId === dino.id ||
        dino.state === 'knocked_out' ||
        dino.hitFlash > 0 ||
        (dino.tameProgress > 0 && dino.tameProgress < 100);

      rig.statusGroup.visible = showStatus;
      if (showStatus) {
        // Face status group toward player position
        const lookDx = this.lastPlayerPos.x - dino.position.x;
        const lookDz = this.lastPlayerPos.z - dino.position.z;
        rig.statusGroup.rotation.y =
          Math.atan2(lookDx, lookDz) - dino.yaw;

        const hpRatio = Math.max(0.001, dino.hp / dino.maxHp);
        rig.hpBarFill.scale.x = hpRatio;
        rig.hpBarFill.position.x = -0.55 * (1 - hpRatio);

        const torporRatio = Math.max(
          0.001,
          Math.min(1, dino.torpor / dino.maxTorpor)
        );
        rig.torporBarFill.scale.x = torporRatio;
        rig.torporBarFill.position.x = -0.55 * (1 - torporRatio);

        const tameRatio = Math.max(0.001, dino.tameProgress / 100);
        rig.tameBarFill.scale.x = tameRatio;
        rig.tameBarFill.position.x = -0.55 * (1 - tameRatio);
      }
    }
  }
}
