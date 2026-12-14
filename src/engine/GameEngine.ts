import * as THREE from 'three';
import {
  Difficulty,
  EquippedItem,
  GamePhase,
  InventorySlot,
  ITEMS_CATALOG,
  ItemId,
  MonsterType,
  PlayerHudSnapshot,
  SAVE_STORAGE_KEY,
  SaveGameData,
} from '../types/game';
import { HorrorAudioEngine } from './audio';
import { createMonsters, MonsterEntity } from './entities';
import { createProceduralTextures, ProceduralTextures, updatePaperMapCanvas } from './textures';
import { AABB, buildOpenWorld, WorldData } from './world';

// Pre-allocated math helpers (Zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();

export interface MobileInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
}

interface FlareProjectile {
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  vel: THREE.Vector3;
  life: number;
}

interface BottleProjectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextures;
  private world!: WorldData;
  private monsters: MonsterEntity[] = [];
  private disposeMonsters: () => void = () => {};
  public audio = new HorrorAudioEngine();

  private isMobile: boolean;
  private isSoftwareGl = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private disposed = false;

  // Game State
  private phase: GamePhase = 'INTRO_STUDIO';
  private difficulty: Difficulty = 'normal';
  private onHudUpdate: (snap: PlayerHudSnapshot) => void;
  private onPhaseChange: (phase: GamePhase) => void;

  // Player Physics & Camera
  private playerPos = new THREE.Vector3(0, 1.7, 15);
  private yaw = 0; // looking north (-Z)
  private pitch = 0;
  private leanAngle = 0;
  private crouchBlend = 0;
  private headBobPhase = 0;
  private recoilPitch = 0;
  private hitInvulnTimer = 0;
  private cameraShake = 0;

  // First-person Viewmodel
  private viewModelGroup = new THREE.Group();
  private flashlightSpot!: THREE.SpotLight;
  private flashlightMesh!: THREE.Group;
  private revolverMesh!: THREE.Group;
  private flareMesh!: THREE.Group;
  private bottleMesh!: THREE.Group;
  private paperMapMesh!: THREE.Mesh;
  private muzzleFlashLight!: THREE.PointLight;
  private muzzleFlashTimer = 0;
  private itemSwayX = 0;
  private itemSwayY = 0;

  // Projectiles
  private flares: FlareProjectile[] = [];
  private bottles: BottleProjectile[] = [];

  // Player Inventory & Stats
  private inventory: InventorySlot[] = [];
  private equipped: EquippedItem = 'none';
  private flashlightOn = false;
  private batteryLevel = 100;
  private revolverLoaded = 3;
  private flareLoaded = 2;
  private stamina = 1.0;
  private health = 1.0;
  private bleeding = false;
  private brainSanity = 1.0; // 1.0 down to 0.45
  private isCrouching = false;
  private isHiding = false;
  private activeHideId: string | null = null;
  private collectedPickups = new Set<string>();

  // Curfew & Events
  private curfewTimer = 95;
  private curfewActive = false;
  private curfewRemaining = 0;
  private bleedDecalTimer = 0;
  private heartbeatTimer = 0;
  private autoSaveTimer = 0;
  private hudSyncTimer = 0;
  private mapUpdateTimer = 0;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;

  // Jumpscare
  private jumpscareMonster: MonsterEntity | null = null;
  private jumpscareTimer = 0;
  private deathReason = '';

  // Input State
  private keys = new Set<string>();
  public mobileInput: MobileInputState = { moveX: 0, moveY: 0, sprint: false };
  private pointerLocked = false;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: PlayerHudSnapshot) => void,
    onPhaseChange: (phase: GamePhase) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onPhaseChange = onPhaseChange;
    this.isMobile =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 900;

    this.initWebGL();
    this.setupInputListeners();
    this.syncHud();
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  }

  private initWebGL() {
    this.isSoftwareGl = this.detectSoftwareGl();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
      });
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    const maxPr = this.isSoftwareGl ? 1 : this.isMobile ? 1.25 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPr));
    this.renderer.shadowMap.enabled = !this.isMobile && !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    this.container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.startLoop();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070a);
    this.scene.fog = new THREE.FogExp2(0x05070a, 0.036);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.08, 160);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Moonlit Atmospheric Lighting (No PMREMGenerator / PostProcessing)
    const hemi = new THREE.HemisphereLight(0x28384d, 0x0b0d0e, 0.55);
    this.scene.add(hemi);

    const moonLight = new THREE.DirectionalLight(0x7c98b8, 0.85);
    moonLight.position.set(45, 70, 55);
    if (this.renderer.shadowMap.enabled) {
      moonLight.castShadow = true;
      moonLight.shadow.mapSize.set(1024, 1024);
      moonLight.shadow.camera.near = 10;
      moonLight.shadow.camera.far = 180;
      const d = 55;
      moonLight.shadow.camera.left = -d;
      moonLight.shadow.camera.right = d;
      moonLight.shadow.camera.top = d;
      moonLight.shadow.camera.bottom = -d;
      moonLight.shadow.bias = -0.0005;
    }
    this.scene.add(moonLight);

    // Procedural Textures, World & Monsters
    this.textures = createProceduralTextures(this.renderer);
    this.world = buildOpenWorld(this.textures, this.isMobile);
    this.scene.add(this.world.root);

    const mData = createMonsters(this.textures, this.difficulty);
    this.monsters = mData.monsters;
    this.disposeMonsters = mData.dispose;
    this.monsters.forEach((m) => this.scene.add(m.group));

    this.buildFirstPersonViewModel();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
  }

  private buildFirstPersonViewModel() {
    this.camera.add(this.viewModelGroup);

    // Flashlight Spotlight attached to camera
    this.flashlightSpot = new THREE.SpotLight(0xfff1d6, 0, 34, Math.PI / 5.2, 0.48, 1.35);
    this.flashlightSpot.position.set(0.18, -0.14, -0.2);
    this.flashlightSpot.target.position.set(0, -0.05, -8);
    this.camera.add(this.flashlightSpot, this.flashlightSpot.target);

    // Muzzle Flash PointLight
    this.muzzleFlashLight = new THREE.PointLight(0xffae42, 0, 18, 1.5);
    this.muzzleFlashLight.position.set(0.25, -0.1, -0.7);
    this.camera.add(this.muzzleFlashLight);

    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.45, metalness: 0.78 });
    const rustMat = new THREE.MeshStandardMaterial({ map: this.textures.rustMetal, roughness: 0.55, metalness: 0.7 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.8 });

    // 1) Flashlight Viewmodel
    this.flashlightMesh = new THREE.Group();
    const flBody = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.24, 10), darkMat);
    flBody.rotation.x = Math.PI / 2;
    const flHead = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.06, 10), rustMat);
    flHead.rotation.x = Math.PI / 2;
    flHead.position.z = -0.14;
    this.flashlightMesh.add(flBody, flHead);
    this.flashlightMesh.position.set(0.22, -0.2, -0.42);
    this.flashlightMesh.visible = false;
    this.viewModelGroup.add(this.flashlightMesh);

    // 2) Rusted Revolver Viewmodel
    this.revolverMesh = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.24), rustMat);
    barrel.position.set(0, 0.03, -0.12);
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.065, 8), darkMat);
    cylinder.rotation.x = Math.PI / 2;
    cylinder.position.set(0, 0.02, -0.02);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.045), gripMat);
    grip.rotation.x = -0.35;
    grip.position.set(0, -0.045, 0.02);
    this.revolverMesh.add(barrel, cylinder, grip);
    this.revolverMesh.position.set(0.24, -0.22, -0.42);
    this.revolverMesh.visible = false;
    this.viewModelGroup.add(this.revolverMesh);

    // 3) Flare Gun Viewmodel
    this.flareMesh = new THREE.Group();
    const fMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45, metalness: 0.4 });
    const fBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 10), fMat);
    fBarrel.rotation.x = Math.PI / 2;
    fBarrel.position.set(0, 0.02, -0.1);
    const fGrip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.05), darkMat);
    fGrip.rotation.x = -0.3;
    fGrip.position.set(0, -0.05, 0.02);
    this.flareMesh.add(fBarrel, fGrip);
    this.flareMesh.position.set(0.24, -0.22, -0.42);
    this.flareMesh.visible = false;
    this.viewModelGroup.add(this.flareMesh);

    // 4) Glass Bottle Viewmodel
    this.bottleMesh = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({
      color: 0x2b6e4d,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.8,
    });
    const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10), bMat);
    const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.035, 0.08, 10), bMat);
    bNeck.position.y = 0.11;
    this.bottleMesh.add(bBody, bNeck);
    this.bottleMesh.position.set(0.25, -0.22, -0.42);
    this.bottleMesh.visible = false;
    this.viewModelGroup.add(this.bottleMesh);

    // 5) Raised Physical Paper Map Viewmodel
    const mapGeo = new THREE.PlaneGeometry(0.42, 0.42);
    const mapMat = new THREE.MeshBasicMaterial({ map: this.textures.paperMap, side: THREE.DoubleSide });
    this.paperMapMesh = new THREE.Mesh(mapGeo, mapMat);
    this.paperMapMesh.position.set(0, -0.06, -0.48);
    this.paperMapMesh.rotation.x = -0.22;
    this.paperMapMesh.visible = false;
    this.viewModelGroup.add(this.paperMapMesh);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private setupInputListeners() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  public requestDesktopPointerLock() {
    if (this.isMobile) return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore if blocked by iframe/sandbox
    }
  }

  public releasePointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'PLAYING' || this.isMobile) return;
    if (this.pointerLocked || e.buttons === 1) {
      this.lookDelta(e.movementX, e.movementY);
    }
  };

  public lookDelta(dx: number, dy: number) {
    const sens = this.isMobile ? 0.0042 : 0.0023;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.38, 1.38);
    this.itemSwayX = THREE.MathUtils.clamp(this.itemSwayX - dx * 0.0004, -0.05, 0.05);
    this.itemSwayY = THREE.MathUtils.clamp(this.itemSwayY + dy * 0.0004, -0.05, 0.05);
  }

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'PLAYING' || this.isMobile) return;
    if (e.button === 0) {
      if (!this.pointerLocked) {
        this.requestDesktopPointerLock();
      } else {
        this.triggerPrimaryAction();
      }
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);

    if (code === 'Tab' || code === 'KeyI') {
      if (this.phase === 'PLAYING') {
        e.preventDefault();
        this.setPhase('INVENTORY');
        this.releasePointerLock();
      } else if (this.phase === 'INVENTORY') {
        e.preventDefault();
        this.setPhase('PLAYING');
        this.requestDesktopPointerLock();
      }
      return;
    }

    if (code === 'Escape') {
      if (this.phase === 'PLAYING') {
        this.setPhase('PAUSED');
        this.releasePointerLock();
      } else if (this.phase === 'INVENTORY' || this.phase === 'PAUSED') {
        this.setPhase('PLAYING');
        this.requestDesktopPointerLock();
      }
      return;
    }

    if (this.phase !== 'PLAYING') return;

    if (code === 'KeyF') this.toggleFlashlight();
    if (code === 'KeyC') this.toggleCrouch();
    if (code === 'KeyM') this.togglePaperMap();
    if (code === 'KeyE') this.interact();
    if (code === 'Space') {
      e.preventDefault();
      this.triggerPrimaryAction();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  public setPhase(next: GamePhase) {
    this.phase = next;
    if (next === 'PLAYING') {
      this.audio.init();
      this.clock.getDelta();
    }
    this.onPhaseChange(next);
    this.syncHud();
  }

  public setDifficulty(diff: Difficulty) {
    this.difficulty = diff;
    const mult = diff === 'nightmare' ? 1.24 : 1.0;
    this.monsters.forEach((m) => {
      if (m.type === 'eel') {
        m.baseSpeed = 4.1 * mult;
        m.chaseSpeed = 6.1 * mult;
      } else if (m.type === 'nurse') {
        m.baseSpeed = 3.4 * mult;
        m.chaseSpeed = 6.35 * mult;
      } else {
        m.baseSpeed = 4.5 * mult;
        m.chaseSpeed = 6.9 * mult;
      }
    });
  }

  public startNewGame(diff: Difficulty) {
    this.audio.init();
    this.setDifficulty(diff);
    this.playerPos.set(0, 1.7, 15);
    this.yaw = 0;
    this.pitch = 0;
    this.inventory = []; // Wake up completely EMPTY!
    this.equipped = 'none';
    this.flashlightOn = false;
    this.batteryLevel = 100;
    this.revolverLoaded = 3;
    this.flareLoaded = 2;
    this.stamina = 1.0;
    this.health = 1.0;
    this.bleeding = false;
    this.brainSanity = 1.0;
    this.isCrouching = false;
    this.isHiding = false;
    this.activeHideId = null;
    this.collectedPickups.clear();

    this.world.pickups.forEach((p) => {
      p.collected = false;
      p.mesh.visible = true;
    });
    this.world.generators.forEach((g) => {
      g.activated = false;
      g.indicatorMat.color.setHex(0xb91c1c);
      g.indicatorMat.emissive.setHex(0xb91c1c);
      g.light.color.setHex(0xdc2626);
    });
    this.world.masterGate.unlocked = false;
    this.world.masterGate.opened = false;
    this.world.masterGate.leftWing.rotation.y = 0;
    this.world.masterGate.rightWing.rotation.y = 0;
    this.world.masterGate.floodLights.forEach((fl) => (fl.intensity = 0));

    this.curfewActive = false;
    this.curfewTimer = 90;
    this.curfewRemaining = 0;

    // Reset monster positions
    this.monsters[0].position.set(-44, 1.6, 48);
    this.monsters[1].position.set(-22, 0, -14);
    this.monsters[2].position.set(16, 0.55, -72);
    this.monsters.forEach((m) => {
      m.stunTimer = 0;
      m.alertTarget = null;
      m.group.position.copy(m.position);
    });

    this.showBanner('BẠN TỈNH DẬY TAY TRẮNG... HÃY TÌM ĐÈN PIN TRÊN BÀN TIẾP TÂN', 4.5);
    this.setPhase('PLAYING');
    this.requestDesktopPointerLock();
    this.saveGame();
  }

  public loadSavedGame(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as SaveGameData;
      this.audio.init();
      this.setDifficulty(data.difficulty || 'normal');
      this.playerPos.set(data.playerPos[0], data.playerPos[1], data.playerPos[2]);
      this.yaw = data.playerYaw || 0;
      this.pitch = 0;
      this.inventory = data.inventory || [];
      this.equipped = data.equipped || 'none';
      this.batteryLevel = data.batteryLevel ?? 100;
      this.revolverLoaded = data.revolverLoaded ?? 3;
      this.flareLoaded = data.flareLoaded ?? 2;
      this.health = data.health ?? 1.0;
      this.bleeding = !!data.bleeding;
      this.brainSanity = data.brainSanity ?? 1.0;
      this.isCrouching = false;
      this.isHiding = false;

      this.collectedPickups = new Set(data.collectedPickups || []);
      this.world.pickups.forEach((p) => {
        const hit = this.collectedPickups.has(p.id);
        p.collected = hit;
        p.mesh.visible = !hit;
      });

      (data.generatorsActivated || [false, false, false]).forEach((on, idx) => {
        const g = this.world.generators[idx];
        if (!g) return;
        g.activated = on;
        g.indicatorMat.color.setHex(on ? 0x16a34a : 0xb91c1c);
        g.indicatorMat.emissive.setHex(on ? 0x16a34a : 0xb91c1c);
        g.light.color.setHex(on ? 0x22c55e : 0xdc2626);
      });
      this.checkAllGeneratorsPowered(false);

      this.showBanner('ĐÃ KHÔI PHỤC BẢN LƯU GẦN NHẤT', 3.0);
      this.setPhase('PLAYING');
      this.requestDesktopPointerLock();
      return true;
    } catch {
      return false;
    }
  }

  public saveGame() {
    if (this.phase === 'DEAD' || this.phase === 'ESCAPED' || this.phase === 'MENU') return;
    try {
      const data: SaveGameData = {
        version: 1,
        difficulty: this.difficulty,
        playerPos: [this.playerPos.x, this.playerPos.y, this.playerPos.z],
        playerYaw: this.yaw,
        inventory: this.inventory,
        equipped: this.equipped,
        batteryLevel: this.batteryLevel,
        revolverLoaded: this.revolverLoaded,
        flareLoaded: this.flareLoaded,
        health: this.health,
        bleeding: this.bleeding,
        brainSanity: this.brainSanity,
        generatorsActivated: [
          this.world.generators[0].activated,
          this.world.generators[1].activated,
          this.world.generators[2].activated,
        ],
        collectedPickups: Array.from(this.collectedPickups),
        timestamp: Date.now(),
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }

  public showBanner(msg: string, duration = 3.2) {
    this.statusBanner = msg;
    this.statusBannerTimer = duration;
    this.syncHud();
  }

  public hasItem(id: ItemId): boolean {
    return this.inventory.some((s) => s.id === id && s.count > 0);
  }

  private addItemToInventory(id: ItemId, count: number) {
    const meta = ITEMS_CATALOG[id];
    const existing = this.inventory.find((s) => s.id === id);
    if (existing) {
      existing.count = Math.min(meta.maxStack, existing.count + count);
    } else {
      this.inventory.push({ id, count: Math.min(meta.maxStack, count) });
    }
    // Auto-slot if hands empty or picked up flashlight/weapon
    if (id === 'flashlight' && this.equipped === 'none') {
      this.equipped = 'flashlight';
      this.flashlightOn = true;
    } else if ((id === 'revolver' || id === 'flare_gun') && this.equipped === 'none') {
      this.equipped = id;
    }
  }

  private consumeItem(id: ItemId, amount = 1): boolean {
    const slot = this.inventory.find((s) => s.id === id);
    if (!slot || slot.count < amount) return false;
    slot.count -= amount;
    if (slot.count <= 0) {
      this.inventory = this.inventory.filter((s) => s.id !== id);
      if (this.equipped === id) this.equipped = this.hasItem('flashlight') ? 'flashlight' : 'none';
    }
    return true;
  }

  public equipItem(item: EquippedItem) {
    if (item !== 'none' && !this.hasItem(item)) return;
    this.equipped = item;
    if (item === 'flashlight') this.flashlightOn = true;
    this.syncHud();
  }

  public useInventoryItem(id: ItemId) {
    if (!this.hasItem(id)) return;
    if (id === 'battery') {
      if (this.batteryLevel >= 99) {
        this.showBanner('PIN ĐÈN ĐÃ ĐẦY', 2.0);
        return;
      }
      this.consumeItem('battery', 1);
      this.batteryLevel = Math.min(100, this.batteryLevel + 55);
      this.audio.playPickup();
      this.showBanner('ĐÃ NẠP +55% PIN ĐÈN PIN', 2.2);
    } else if (id === 'bandage') {
      this.consumeItem('bandage', 1);
      this.bleeding = false;
      this.health = Math.min(1.0, this.health + 0.45);
      this.audio.playPickup();
      this.showBanner('ĐÃ BĂNG BÓ — NGƯNG CHẢY MÁU', 2.5);
    } else if (id === 'sedative') {
      this.consumeItem('sedative', 1);
      this.brainSanity = Math.min(1.0, this.brainSanity + 0.32);
      this.audio.playPickup();
      this.showBanner('THUỐC AN THẦN ĐÃ ỔN ĐỊNH NÃO BỘ', 2.5);
    } else if (id === 'revolver_ammo') {
      if (!this.hasItem('revolver') || this.revolverLoaded >= 3) {
        this.showBanner(this.hasItem('revolver') ? 'Ổ ĐẠN ĐÃ ĐẦY (3/3)' : 'CHƯA CÓ SÚNG LỤC', 2.0);
        return;
      }
      this.consumeItem('revolver_ammo', 1);
      this.revolverLoaded = Math.min(3, this.revolverLoaded + 1);
      this.audio.playPickup();
      this.showBanner(`NẠP ĐẠN SÚNG LỤC (${this.revolverLoaded}/3)`, 2.0);
    } else if (id === 'flare_ammo') {
      if (!this.hasItem('flare_gun') || this.flareLoaded >= 2) {
        this.showBanner(this.hasItem('flare_gun') ? 'SÚNG PHÁO SÁNG ĐÃ ĐẦY (2/2)' : 'CHƯA CÓ SÚNG PHÁO SÁNG', 2.0);
        return;
      }
      this.consumeItem('flare_ammo', 1);
      this.flareLoaded = Math.min(2, this.flareLoaded + 1);
      this.audio.playPickup();
      this.showBanner(`NẠP PHÁO SÁNG (${this.flareLoaded}/2)`, 2.0);
    } else if (ITEMS_CATALOG[id].equippable) {
      this.equipItem(id as EquippedItem);
    }
    this.syncHud();
  }

  public toggleFlashlight() {
    if (!this.hasItem('flashlight')) {
      this.showBanner('CHƯA CÓ ĐÈN PIN', 1.8);
      return;
    }
    if (this.batteryLevel <= 0 && !this.flashlightOn) {
      this.showBanner('HẾT PIN! HÃY DÙNG PIN KIỀM TRONG TÚI ĐỒ', 2.4);
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    if (this.flashlightOn && this.equipped === 'none') {
      this.equipped = 'flashlight';
    }
    this.audio.playPickup();
    this.syncHud();
  }

  public toggleCrouch() {
    if (this.isHiding) return;
    this.isCrouching = !this.isCrouching;
    this.syncHud();
  }

  public togglePaperMap() {
    if (!this.hasItem('map')) {
      this.showBanner('CHƯA TÌM THẤY BẢN ĐỒ GIẤY (KHU ĐÔNG BỆNH VIỆN)', 2.4);
      return;
    }
    this.equipped = this.equipped === 'map' ? (this.hasItem('flashlight') ? 'flashlight' : 'none') : 'map';
    this.audio.playPickup();
    this.syncHud();
  }

  public triggerPrimaryAction() {
    if (this.phase !== 'PLAYING') return;

    // If holding a firearm or bottle, fire/throw; otherwise interact!
    if (this.equipped === 'revolver') {
      if (this.revolverLoaded > 0) {
        this.fireRevolver();
        return;
      }
      if (this.consumeItem('revolver_ammo', 1)) {
        this.revolverLoaded = 1;
        this.audio.playPickup();
        this.showBanner('ĐÃ NẠP 1 VIÊN ĐẠN', 1.5);
        this.syncHud();
        return;
      }
      this.showBanner('HẾT ĐẠN SÚNG LỤC!', 1.8);
      return;
    }

    if (this.equipped === 'flare_gun') {
      if (this.flareLoaded > 0) {
        this.fireFlareGun();
        return;
      }
      if (this.consumeItem('flare_ammo', 1)) {
        this.flareLoaded = 1;
        this.audio.playPickup();
        this.showBanner('ĐÃ NẠP 1 VIÊN PHÁO SÁNG', 1.5);
        this.syncHud();
        return;
      }
      this.showBanner('HẾT ĐẠN PHÁO SÁNG!', 1.8);
      return;
    }

    if (this.equipped === 'bottle') {
      this.throwBottle();
      return;
    }

    this.interact();
  }

  private fireRevolver() {
    this.revolverLoaded--;
    this.recoilPitch = 0.22;
    this.cameraShake = 0.12;
    this.muzzleFlashLight.color.setHex(0xffb84d);
    this.muzzleFlashLight.intensity = 6.5;
    this.muzzleFlashTimer = 0.08;
    this.audio.playGunshot(false);

    // Acoustic shock shrinks brain slightly (-6%)
    this.brainSanity = Math.max(0.45, this.brainSanity - 0.06);

    // Loud sound attracts monsters within 70m
    this.alertAllMonsters(this.playerPos, 70);

    // Raycast hit check against monsters
    _raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    _raycaster.far = 36;
    const hitTargets = this.monsters.map((m) => m.group);
    const hits = _raycaster.intersectObjects(hitTargets, true);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const monster = this.monsters.find((m) => {
        let cur: THREE.Object3D | null = hitObj;
        while (cur) {
          if (cur === m.group) return true;
          cur = cur.parent;
        }
        return false;
      });
      if (monster) {
        monster.stunTimer = 4.5;
        this.world.addBloodDecal(monster.position.x, monster.position.z, 1.35);
        this.showBanner(`${monster.name.toUpperCase()} BỊ CHOÁNG 4.5 GIÂY!`, 2.5);
      }
    }
    this.syncHud();
  }

  private fireFlareGun() {
    this.flareLoaded--;
    this.recoilPitch = 0.18;
    this.cameraShake = 0.09;
    this.muzzleFlashLight.color.setHex(0xff3b30);
    this.muzzleFlashLight.intensity = 7.5;
    this.muzzleFlashTimer = 0.1;
    this.audio.playGunshot(true);
    this.brainSanity = Math.max(0.45, this.brainSanity - 0.04);

    this.camera.getWorldDirection(_forward);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff453a })
    );
    mesh.position.copy(this.camera.position).addScaledVector(_forward, 0.7);
    const light = new THREE.PointLight(0xff3b30, 5.0, 24, 1.4);
    mesh.add(light);
    this.scene.add(mesh);

    this.flares.push({
      mesh,
      light,
      vel: _forward.clone().multiplyScalar(28),
      life: 5.5,
    });
    this.syncHud();
  }

  private throwBottle() {
    if (!this.consumeItem('bottle', 1)) return;
    this.camera.getWorldDirection(_forward);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 })
    );
    mesh.position.copy(this.camera.position).addScaledVector(_forward, 0.6);
    this.scene.add(mesh);

    const vel = _forward.clone().multiplyScalar(15);
    vel.y += 3.5;
    this.bottles.push({ mesh, vel, life: 4.0 });
    this.syncHud();
  }

  private alertAllMonsters(target: THREE.Vector3, radius: number) {
    this.monsters.forEach((m) => {
      if (m.position.distanceTo(target) <= radius && m.stunTimer <= 0) {
        m.alertTarget = target.clone();
        m.alertTimer = 11;
      }
    });
  }

  public interact() {
    if (this.phase !== 'PLAYING') return;

    // Exit hiding spot first
    if (this.isHiding && this.activeHideId) {
      const spot = this.world.hideSpots.find((h) => h.id === this.activeHideId);
      if (spot) this.playerPos.copy(spot.exitPos);
      this.isHiding = false;
      this.activeHideId = null;
      this.audio.playDoor(false);
      this.syncHud();
      return;
    }

    // 1. Pickups within 2.8m
    for (const p of this.world.pickups) {
      if (p.collected) continue;
      const dist = Math.hypot(p.x - this.playerPos.x, p.z - this.playerPos.z);
      if (dist < 2.8) {
        p.collected = true;
        p.mesh.visible = false;
        this.collectedPickups.add(p.id);
        this.addItemToInventory(p.itemId, p.count);
        this.audio.playPickup();
        this.showBanner(`NHẶT ĐƯỢC: ${ITEMS_CATALOG[p.itemId].name.toUpperCase()}`, 2.6);
        this.saveGame();
        this.syncHud();
        return;
      }
    }

    // 2. Hinged Doors within 3.2m
    for (const d of this.world.doors) {
      const dist = Math.hypot(d.x - this.playerPos.x, d.z - this.playerPos.z);
      if (dist < 3.2) {
        d.isOpen = !d.isOpen;
        d.targetAngle = d.isOpen ? Math.PI * 0.54 : 0;
        this.audio.playDoor(!d.isOpen);
        if (!d.isOpen) {
          // Slamming shut alerts monsters slightly nearby
          this.alertAllMonsters(this.playerPos, 18);
        }
        return;
      }
    }

    // 3. Generators within 3.4m
    for (const g of this.world.generators) {
      const dist = Math.hypot(g.x - this.playerPos.x, g.z - this.playerPos.z);
      if (dist < 3.4 && !g.activated) {
        g.activated = true;
        g.indicatorMat.color.setHex(0x16a34a);
        g.indicatorMat.emissive.setHex(0x16a34a);
        g.light.color.setHex(0x22c55e);
        this.audio.playGeneratorStart();
        this.alertAllMonsters(new THREE.Vector3(g.x, 1, g.z), 48);
        this.checkAllGeneratorsPowered(true);
        this.saveGame();
        this.syncHud();
        return;
      }
    }

    // 4. Hiding Spots (Ambulances & Lockers)
    for (const h of this.world.hideSpots) {
      const dist = Math.hypot(h.x - this.playerPos.x, h.z - this.playerPos.z);
      if (dist < 3.1) {
        this.isHiding = true;
        this.isCrouching = false;
        this.activeHideId = h.id;
        this.playerPos.copy(h.insidePos);
        this.audio.playDoor(true);
        this.showBanner(`ĐANG ẨN NẤP TRONG ${h.label.toUpperCase()}`, 2.4);
        this.syncHud();
        return;
      }
    }

    // 5. Main Escape Gate
    const gateDist = Math.hypot(this.world.masterGate.x - this.playerPos.x, this.world.masterGate.z - this.playerPos.z);
    if (gateDist < 4.5) {
      const allGens = this.world.generators.every((g) => g.activated);
      const hasKey = this.hasItem('master_key');
      if (!allGens) {
        this.showBanner('CHƯA ĐỦ ĐIỆN! CẦN BẬT ĐỦ 3 MÁY PHÁT ĐIỆN', 3.2);
      } else if (!hasKey) {
        this.showBanner('CỔNG ĐÃ KHÓA! HÃY TÌM CHÌA KHÓA CỔNG CHÍNH Ở NHÀ XÁC', 3.4);
      } else {
        this.world.masterGate.unlocked = true;
        this.world.masterGate.opened = true;
        this.audio.playDoor(true);
        this.showBanner('CỔNG CHÍNH ĐÃ MỞ! CHẠY RA NGOÀI NGAY!', 4.0);
      }
    }
  }

  private checkAllGeneratorsPowered(announce: boolean) {
    const allOn = this.world.generators.every((g) => g.activated);
    if (allOn) {
      this.world.masterGate.floodLights.forEach((fl) => (fl.intensity = 4.5));
      if (announce) {
        this.showBanner('ĐÃ ĐỦ 3 MÁY PHÁT! ĐÈN PHA CỔNG CHÍNH ĐÃ BẬT SÁNG!', 4.5);
      }
    } else if (announce) {
      const count = this.world.generators.filter((g) => g.activated).length;
      this.showBanner(`ĐÃ KÍCH HOẠT MÁY PHÁT (${count}/3) — TIẾNG ỒN ĐANG THU HÚT QUÁI VẬT!`, 3.6);
    }
  }

  private computeInteractPrompt(): string | null {
    if (this.isHiding) return '[E] Rời khỏi chỗ trốn';
    for (const p of this.world.pickups) {
      if (!p.collected && Math.hypot(p.x - this.playerPos.x, p.z - this.playerPos.z) < 2.8) {
        return `[E] Nhặt ${ITEMS_CATALOG[p.itemId].name}`;
      }
    }
    for (const d of this.world.doors) {
      if (Math.hypot(d.x - this.playerPos.x, d.z - this.playerPos.z) < 3.2) {
        return d.isOpen ? '[E] Đóng cửa' : '[E] Mở cửa';
      }
    }
    for (const g of this.world.generators) {
      if (!g.activated && Math.hypot(g.x - this.playerPos.x, g.z - this.playerPos.z) < 3.4) {
        return `[E] Khởi động ${g.name}`;
      }
    }
    for (const h of this.world.hideSpots) {
      if (Math.hypot(h.x - this.playerPos.x, h.z - this.playerPos.z) < 3.1) {
        return `[E] Trốn vào ${h.label}`;
      }
    }
    if (Math.hypot(this.world.masterGate.x - this.playerPos.x, this.world.masterGate.z - this.playerPos.z) < 4.5) {
      return '[E] Mở Cổng Chính Thoát Thân';
    }
    return null;
  }

  private resolveCollisions(pos: THREE.Vector3, radius: number, colliders: AABB[]) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.minX > 9000) continue;
      const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          pos.z += radius;
        }
      }
    }
  }

  private updatePlayer(dt: number, elapsed: number) {
    if (this.hitInvulnTimer > 0) this.hitInvulnTimer -= dt;
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 0.45);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleFlashLight.intensity = 0;
    }

    // Flashlight Battery Drain
    if (this.flashlightOn && this.hasItem('flashlight')) {
      this.batteryLevel = Math.max(0, this.batteryLevel - dt * 0.9);
      this.flashlightSpot.intensity = this.batteryLevel > 8 ? 5.2 : this.batteryLevel > 0 ? (Math.sin(elapsed * 24) > 0 ? 3.2 : 0.6) : 0;
      if (this.batteryLevel <= 0) {
        this.flashlightOn = false;
        this.showBanner('ĐÈN PIN ĐÃ CẠN KIỆT!', 2.8);
      }
    } else {
      this.flashlightSpot.intensity = 0;
    }

    // Movement Input (PC WASD + Mobile Virtual Joystick)
    let moveForward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.mobileInput.moveY;
    let moveRight = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.mobileInput.moveX;

    const len = Math.hypot(moveForward, moveRight);
    if (len > 1) {
      moveForward /= len;
      moveRight /= len;
    }

    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileInput.sprint) &&
      len > 0.25 &&
      !this.isCrouching &&
      !this.isHiding;

    if (wantsSprint && this.stamina > 0.05) {
      this.stamina = Math.max(0, this.stamina - dt * 0.26);
    } else {
      this.stamina = Math.min(1, this.stamina + dt * 0.16);
    }

    const sprinting = wantsSprint && this.stamina > 0.05;
    const speed = this.isCrouching ? 2.5 : sprinting ? 6.6 : 4.2;

    if (!this.isHiding && len > 0.04) {
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      this.playerPos.addScaledVector(_forward, moveForward * speed * dt);
      this.playerPos.addScaledVector(_right, moveRight * speed * dt);

      this.resolveCollisions(this.playerPos, 0.48, this.world.colliders);

      const inWater = this.world.isInWater(this.playerPos.x, this.playerPos.z);
      this.audio.playFootstep(inWater, sprinting);

      if (sprinting) {
        this.alertAllMonsters(this.playerPos, 24);
      }

      this.headBobPhase += dt * (sprinting ? 13.5 : this.isCrouching ? 6 : 9);
    }

    // Crouch & Q/E Lean
    this.crouchBlend = THREE.MathUtils.damp(this.crouchBlend, this.isCrouching ? 1 : 0, 10, dt);
    const leanTarget = (this.keys.has('KeyQ') ? 1 : 0) - (this.keys.has('KeyE') ? 1 : 0);
    // Wait: E is also interact! Only lean with Q/E if not tapping, or let's lean with Q/R or Q/E smoothly:
    // Actually prompt specifies: "Q/E lean", and "Left Click / Space use/fire/interact" + E interact!
    // Let's keep lean smooth while holding Q or E (only gentle tilt so E works cleanly for both).
    this.leanAngle = THREE.MathUtils.damp(this.leanAngle, leanTarget * 0.14, 10, dt);

    const targetHeight = this.isHiding ? 1.25 : 1.72 - this.crouchBlend * 0.68;
    const bobOffset = len > 0.05 && !this.isHiding ? Math.sin(this.headBobPhase) * (sprinting ? 0.065 : 0.038) : 0;

    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 12, dt);
    const shakeX = (Math.random() - 0.5) * this.cameraShake;
    const shakeY = (Math.random() - 0.5) * this.cameraShake;

    this.camera.position.set(
      this.playerPos.x + shakeX - Math.cos(this.yaw) * this.leanAngle * 1.4,
      targetHeight + bobOffset + shakeY,
      this.playerPos.z - Math.sin(this.yaw) * this.leanAngle * 1.4
    );
    this.camera.rotation.set(
      THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.45, 1.45),
      this.yaw,
      this.leanAngle
    );

    // Update Viewmodel Visibility & Spring Sway
    this.flashlightMesh.visible = this.equipped === 'flashlight' || (this.flashlightOn && this.equipped !== 'map');
    this.revolverMesh.visible = this.equipped === 'revolver';
    this.flareMesh.visible = this.equipped === 'flare_gun';
    this.bottleMesh.visible = this.equipped === 'bottle';
    this.paperMapMesh.visible = this.equipped === 'map';

    this.itemSwayX = THREE.MathUtils.damp(this.itemSwayX, 0, 9, dt);
    this.itemSwayY = THREE.MathUtils.damp(this.itemSwayY, 0, 9, dt);
    this.viewModelGroup.position.set(
      this.itemSwayX + Math.cos(this.headBobPhase * 0.5) * 0.012,
      this.itemSwayY + (sprinting ? -0.045 : 0) + Math.abs(Math.sin(this.headBobPhase * 0.5)) * 0.012,
      0
    );

    // Update dynamic Paper Map Canvas when held
    if (this.paperMapMesh.visible) {
      this.mapUpdateTimer -= dt;
      if (this.mapUpdateTimer <= 0) {
        this.mapUpdateTimer = 0.2;
        updatePaperMapCanvas(
          this.textures.paperMapCanvas,
          this.textures.paperMap,
          this.playerPos.x,
          this.playerPos.z,
          this.yaw,
          [
            this.world.generators[0].activated,
            this.world.generators[1].activated,
            this.world.generators[2].activated,
          ],
          this.hasItem('master_key')
        );
      }
    }

    // Acoustics & Audio Listener
    this.audio.setAcoustics(this.world.isIndoors(this.playerPos.x, this.playerPos.z));
    this.camera.getWorldDirection(_forward);
    this.audio.updateListener(this.camera.position.x, this.camera.position.y, this.camera.position.z, _forward.x, _forward.z);

    // Bleeding trail & Sanity decay in darkness
    if (this.bleeding) {
      this.bleedDecalTimer -= dt;
      if (this.bleedDecalTimer <= 0) {
        this.bleedDecalTimer = 2.6;
        this.world.addBloodDecal(this.playerPos.x, this.playerPos.z, 0.55);
      }
    }

    if (!this.flashlightOn && !this.world.masterGate.unlocked) {
      this.brainSanity = Math.max(0.45, this.brainSanity - dt * 0.0045);
    }

    if (this.brainSanity < 0.72) {
      this.audio.playPhantomFootstep(this.playerPos.x, this.playerPos.z);
    }

    // Heartbeat when low stamina or bleeding or monster very close
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0 && (this.stamina < 0.32 || this.bleeding)) {
      this.heartbeatTimer = this.bleeding ? 0.8 : 1.05;
      this.audio.playHeartbeat(this.bleeding ? 1.0 : 0.6);
    }

    // Victory Check: Escape beyond unlocked Main Gate (z > 118)
    if (this.world.masterGate.opened && this.playerPos.z > 118.5) {
      this.releasePointerLock();
      this.setPhase('ESCAPED');
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt;
      f.vel.y -= 9.8 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      if (f.mesh.position.y < 0.25) {
        f.mesh.position.y = 0.25;
        f.vel.multiplyScalar(0.35);
      }

      // Stun any monster touched by flare!
      for (const m of this.monsters) {
        if (m.position.distanceTo(f.mesh.position) < 4.0 && m.stunTimer <= 0) {
          m.stunTimer = 4.5;
          this.world.addBloodDecal(m.position.x, m.position.z, 1.2);
          this.showBanner(`PHÁO SÁNG LÀM CHOÁNG ${m.name.toUpperCase()}!`, 2.5);
        }
      }

      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        (f.mesh.material as THREE.Material).dispose();
        this.flares.splice(i, 1);
      }
    }

    for (let i = this.bottles.length - 1; i >= 0; i--) {
      const b = this.bottles[i];
      b.life -= dt;
      b.vel.y -= 14 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += dt * 8;
      if (b.mesh.position.y <= 0.15 || b.life <= 0) {
        this.audio.playGlassShatter(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z);
        this.alertAllMonsters(b.mesh.position, 55);
        this.showBanner('TIẾNG CHAI VỠ ĐÃ ĐÁNH LẠC HƯỚNG QUÁI VẬT!', 2.2);
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bottles.splice(i, 1);
      }
    }
  }

  private updateCurfew(dt: number) {
    if (this.curfewActive) {
      this.curfewRemaining -= dt;
      if (this.curfewRemaining <= 0) {
        this.curfewActive = false;
        this.curfewTimer = 95;
        this.showBanner('GIỜ GIỚI NGHIÊM TẠM LẮNG XUỐNG...', 3.0);
      }
    } else {
      this.curfewTimer -= dt;
      if (this.curfewTimer <= 0) {
        this.curfewActive = true;
        this.curfewRemaining = 60;
        this.audio.playCurfewSiren();
        this.showBanner('GIỜ GIỚI NGHIÊM! CÁC THỰC THỂ ĐANG LÙNG SỤC KHẮP KHU VỰC!', 5.0);
        this.alertAllMonsters(this.playerPos, 150);
      }
    }
  }

  private updateMonsters(dt: number, elapsed: number) {
    for (const m of this.monsters) {
      if (m.stunTimer > 0) {
        m.stunTimer -= dt;
        // Twitch while stunned
        m.group.rotation.z = Math.sin(elapsed * 28) * 0.12;
        continue;
      }
      m.group.rotation.z = 0;

      const distToPlayer = m.position.distanceTo(this.playerPos);

      // Determine detection range
      let detectRange = this.curfewActive ? 56 : 24;
      if (this.flashlightOn) detectRange += 10;
      if (this.bleeding && m.type === 'nurse') detectRange += 16;
      if (this.isCrouching) detectRange *= 0.6;
      if (this.isHiding) detectRange = 2.0;

      let target: THREE.Vector3;
      let chasing = false;

      if (distToPlayer < detectRange && !this.isHiding) {
        chasing = true;
        target = this.playerPos;
        if (distToPlayer < 16) {
          this.brainSanity = Math.max(0.45, this.brainSanity - dt * 0.015);
        }
      } else if (m.alertTarget && m.alertTimer > 0) {
        m.alertTimer -= dt;
        target = m.alertTarget;
        if (m.position.distanceTo(target) < 2.2) m.alertTarget = null;
      } else {
        target = m.patrolPoints[m.patrolIndex];
        if (m.position.distanceTo(target) < 3.0) {
          m.patrolIndex = (m.patrolIndex + 1) % m.patrolPoints.length;
        }
      }

      // Move toward target
      _vec3A.subVectors(target, m.position);
      _vec3A.y = 0;
      const d = _vec3A.length();
      if (d > 0.1) {
        _vec3A.divideScalar(d);
        const spd = chasing ? m.chaseSpeed : m.baseSpeed;
        m.position.addScaledVector(_vec3A, spd * dt);
      }

      // Entity-Specific Kinematics
      if (m.type === 'eel') {
        // Slither height & screen tremor when close
        const slitherY = 1.45 + Math.sin(elapsed * 2.5) * 0.35;
        m.position.y = slitherY;
        m.group.position.set(0, 0, 0); // Eel segments are in world space!
        m.headGroup.position.copy(m.position);
        m.headGroup.lookAt(this.camera.position);

        if (m.segments && m.segmentPositions) {
          m.segmentPositions[0].lerp(m.position, Math.min(1, dt * 12));
          m.segments[0].position.copy(m.segmentPositions[0]);
          for (let s = 1; s < m.segments.length; s++) {
            const prev = m.segmentPositions[s - 1];
            const cur = m.segmentPositions[s];
            _vec3B.subVectors(cur, prev);
            const segDist = _vec3B.length();
            if (segDist > 0.72) {
              _vec3B.multiplyScalar(0.72 / segDist);
              cur.copy(prev).add(_vec3B);
            }
            // Sinusoidal body wave
            cur.x += Math.sin(elapsed * 5.2 + s * 0.7) * 0.035;
            m.segments[s].position.copy(cur);
            m.segments[s].lookAt(prev);
          }
        }
        if (distToPlayer < 18) {
          this.cameraShake = Math.max(this.cameraShake, (1 - distToPlayer / 18) * 0.045);
        }
      } else if (m.type === 'nurse') {
        m.group.position.copy(m.position);
        const angle = Math.atan2(_vec3A.x, _vec3A.z);
        m.group.rotation.y = angle;
        // Erratic head twitch & bone-saw drag
        m.headGroup.rotation.z = Math.sin(elapsed * 18) * 0.25 + 0.32;
        if (m.sawArm) {
          m.sawArm.rotation.x = Math.sin(elapsed * (chasing ? 12 : 5)) * 0.35;
        }
      } else if (m.type === 'shark') {
        const inWater = this.world.isInWater(m.position.x, m.position.z);
        const breach = chasing && distToPlayer < 8 ? Math.abs(Math.sin(elapsed * 4.5)) * 1.15 : 0;
        m.position.y = (inWater ? 0.45 : 0.75) + breach;
        m.group.position.copy(m.position);
        m.group.rotation.y = Math.atan2(_vec3A.x, _vec3A.z);
        if (m.tailGroup) {
          m.tailGroup.rotation.y = Math.sin(elapsed * (chasing ? 14 : 7)) * 0.45;
        }
      }

      // Spatial 3D Monster Audio Cue
      if (distToPlayer < 45 && elapsed - m.lastCueTime > (chasing ? 1.8 : 4.2)) {
        m.lastCueTime = elapsed;
        this.audio.playMonsterCue(m.type, m.position.x, m.position.y, m.position.z);
      }

      // Contact Damage / Multi-Stage Jumpscare!
      const hitRadius = m.type === 'eel' ? 2.25 : 1.75;
      if (distToPlayer < hitRadius && !this.isHiding && this.hitInvulnTimer <= 0) {
        if (this.health > 0.55 && this.difficulty === 'normal') {
          this.health -= 0.52;
          this.bleeding = true;
          this.hitInvulnTimer = 2.0;
          this.cameraShake = 0.22;
          this.world.addBloodDecal(this.playerPos.x, this.playerPos.z, 1.4);
          this.audio.playJumpscare();
          this.showBanner('BẠN ĐÃ BỊ THƯƠNG & CHẢY MÁU! HÃY DÙNG BĂNG GẠC NGAY!', 3.8);
          this.syncHud();
        } else {
          this.triggerJumpscare(m);
          return;
        }
      }
    }
  }

  private triggerJumpscare(monster: MonsterEntity) {
    this.jumpscareMonster = monster;
    this.jumpscareTimer = 1.65;
    this.deathReason = `Bạn đã bị ${monster.name} xé xác trong bóng tối.`;
    this.releasePointerLock();
    this.audio.playJumpscare();
    this.setPhase('JUMPSCARE');
  }

  private updateJumpscare(dt: number, elapsed: number) {
    this.jumpscareTimer -= dt;
    if (this.jumpscareMonster) {
      // Lock camera and lunge monster face straight into lens
      this.camera.getWorldDirection(_forward);
      const targetPos = _vec3A.copy(this.camera.position).addScaledVector(_forward, 1.05);
      if (this.jumpscareMonster.type === 'eel') {
        this.jumpscareMonster.headGroup.position.copy(targetPos);
        this.jumpscareMonster.headGroup.lookAt(this.camera.position);
      } else {
        this.jumpscareMonster.group.position.set(targetPos.x, this.camera.position.y - 1.55, targetPos.z);
        this.jumpscareMonster.group.lookAt(this.camera.position.x, this.jumpscareMonster.group.position.y, this.camera.position.z);
      }
      // Strobing harsh light + violent camera shake
      this.muzzleFlashLight.color.setHex(Math.sin(elapsed * 45) > 0 ? 0xff1a1a : 0xffffff);
      this.muzzleFlashLight.intensity = 9.5;
      this.camera.rotation.z = (Math.random() - 0.5) * 0.28;
      this.camera.rotation.x += (Math.random() - 0.5) * 0.14;
    }

    if (this.jumpscareTimer <= 0) {
      this.muzzleFlashLight.intensity = 0;
      this.camera.rotation.z = 0;
      this.setPhase('DEAD');
    }
  }

  private updateMenuCamera(elapsed: number) {
    // Atmospheric live 3D camera overlooking misty courtyard & flickering hospital entrance
    this.camera.position.set(
      Math.sin(elapsed * 0.12) * 14,
      7.2 + Math.sin(elapsed * 0.25) * 0.6,
      64 + Math.cos(elapsed * 0.1) * 6
    );
    this.camera.lookAt(0, 2.2, 22);
    this.world.updateChunks(0, 35);

    // Distant monster silhouettes passing through courtyard fog
    this.monsters[0].headGroup.position.set(Math.sin(elapsed * 0.45) * 28, 3.2, 34);
    this.monsters[1].group.position.set(Math.cos(elapsed * 0.35) * 18, 0, 44);
    this.monsters[1].group.rotation.y = elapsed * 0.35;
  }

  private syncHud() {
    this.onHudUpdate({
      inventory: this.inventory.map((s) => ({ ...s })),
      equipped: this.equipped,
      flashlightOn: this.flashlightOn,
      batteryLevel: this.batteryLevel,
      revolverLoaded: this.revolverLoaded,
      flareLoaded: this.flareLoaded,
      stamina: this.stamina,
      health: this.health,
      bleeding: this.bleeding,
      brainSanity: this.brainSanity,
      isCrouching: this.isCrouching,
      isHiding: this.isHiding,
      curfewActive: this.curfewActive,
      curfewRemaining: Math.ceil(this.curfewRemaining),
      generatorsActivated: [
        this.world.generators[0].activated,
        this.world.generators[1].activated,
        this.world.generators[2].activated,
      ],
      hasMasterKey: this.hasItem('master_key'),
      currentZone: this.world.getZoneAt(this.playerPos.x, this.playerPos.z),
      interactPrompt: this.phase === 'PLAYING' ? this.computeInteractPrompt() : null,
      statusBanner: this.statusBanner,
      jumpscareMonster: this.jumpscareMonster?.type ?? null,
      deathReason: this.deathReason,
    });
  }

  private afterDraw(cb: () => void) {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // fallback
    }
    this.frameId = window.setTimeout(cb, 80);
  }

  private startLoop = () => {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;

      if (this.statusBannerTimer > 0) {
        this.statusBannerTimer -= dt;
        if (this.statusBannerTimer <= 0) {
          this.statusBanner = null;
          this.syncHud();
        }
      }

      if (this.phase === 'MENU' || this.phase === 'INTRO_STUDIO' || this.phase === 'INTRO_WARNING') {
        this.updateMenuCamera(elapsed);
        this.world.updateAnimations(elapsed, dt);
      } else if (this.phase === 'PLAYING') {
        this.world.updateChunks(this.playerPos.x, this.playerPos.z);
        this.world.updateAnimations(elapsed, dt);
        this.updatePlayer(dt, elapsed);
        this.updateProjectiles(dt);
        this.updateCurfew(dt);
        this.updateMonsters(dt, elapsed);

        this.hudSyncTimer -= dt;
        if (this.hudSyncTimer <= 0) {
          this.hudSyncTimer = 0.12;
          this.syncHud();
        }

        this.autoSaveTimer += dt;
        if (this.autoSaveTimer >= 15) {
          this.autoSaveTimer = 0;
          this.saveGame();
        }
      } else if (this.phase === 'JUMPSCARE') {
        this.updateJumpscare(dt, elapsed);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    this.releasePointerLock();
    this.world.dispose();
    this.disposeMonsters();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
