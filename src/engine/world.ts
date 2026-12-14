import * as THREE from 'three';
import { ItemId, ZoneId } from '../types/game';
import { ProceduralTextures } from './textures';

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorId?: string;
}

export interface HingedDoor {
  id: string;
  pivot: THREE.Group;
  isOpen: boolean;
  targetAngle: number;
  currentAngle: number;
  x: number;
  z: number;
  colliderIndex: number;
}

export interface GeneratorUnit {
  index: 0 | 1 | 2;
  name: string;
  x: number;
  z: number;
  activated: boolean;
  group: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
}

export interface PickupItem {
  id: string;
  itemId: ItemId;
  count: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
}

export interface HideSpot {
  id: string;
  label: string;
  x: number;
  z: number;
  insidePos: THREE.Vector3;
  exitPos: THREE.Vector3;
}

export interface WorldData {
  root: THREE.Group;
  colliders: AABB[];
  doors: HingedDoor[];
  generators: GeneratorUnit[];
  pickups: PickupItem[];
  hideSpots: HideSpot[];
  masterGate: {
    x: number;
    z: number;
    leftWing: THREE.Group;
    rightWing: THREE.Group;
    floodLights: THREE.SpotLight[];
    unlocked: boolean;
    opened: boolean;
  };
  waterMesh: THREE.Mesh;
  flickerLights: { light: THREE.PointLight; baseIntensity: number; seed: number }[];
  updateChunks: (px: number, pz: number) => void;
  updateAnimations: (time: number, dt: number) => void;
  getZoneAt: (x: number, z: number) => ZoneId;
  isIndoors: (x: number, z: number) => boolean;
  isInWater: (x: number, z: number) => boolean;
  addBloodDecal: (x: number, z: number, scale?: number) => void;
  dispose: () => void;
}

const CHUNK_SIZE = 50; // 50m x 50m chunks across 300m x 300m (-150..150)

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

function getChunkCoords(x: number, z: number): [number, number] {
  return [Math.floor((x + 150) / CHUNK_SIZE), Math.floor((z + 150) / CHUNK_SIZE)];
}

export function buildOpenWorld(
  textures: ProceduralTextures,
  isMobile: boolean
): WorldData {
  const root = new THREE.Group();
  const colliders: AABB[] = [];
  const doors: HingedDoor[] = [];
  const generators: GeneratorUnit[] = [];
  const pickups: PickupItem[] = [];
  const hideSpots: HideSpot[] = [];
  const flickerLights: { light: THREE.PointLight; baseIntensity: number; seed: number }[] = [];
  const disposables: { dispose: () => void }[] = [];

  // 6x6 Chunk groups for dynamic 3x3 streaming
  const chunks = new Map<string, THREE.Group>();
  for (let cx = 0; cx < 6; cx++) {
    for (let cz = 0; cz < 6; cz++) {
      const g = new THREE.Group();
      chunks.set(chunkKey(cx, cz), g);
      root.add(g);
    }
  }

  const addToChunk = (obj: THREE.Object3D, wx: number, wz: number) => {
    const [cx, cz] = getChunkCoords(wx, wz);
    const clampedX = Math.max(0, Math.min(5, cx));
    const clampedZ = Math.max(0, Math.min(5, cz));
    chunks.get(chunkKey(clampedX, clampedZ))!.add(obj);
  };

  // Shared Materials
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.forestGround,
    roughness: 0.95,
    metalness: 0.02,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.courtyardAsphalt,
    roughness: 0.88,
    metalness: 0.05,
  });
  const tileMat = new THREE.MeshStandardMaterial({
    map: textures.hospitalTile,
    roughness: 0.65,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.hospitalWall,
    roughness: 0.82,
    metalness: 0.04,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x262926,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rustMat = new THREE.MeshStandardMaterial({
    map: textures.rustMetal,
    roughness: 0.58,
    metalness: 0.68,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d20,
    roughness: 0.48,
    metalness: 0.78,
  });
  const woodDoorMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a20,
    roughness: 0.78,
    metalness: 0.06,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    map: textures.floodWater,
    color: 0x183036,
    roughness: 0.14,
    metalness: 0.35,
    transparent: true,
    opacity: 0.86,
  });
  const bloodMat = new THREE.MeshBasicMaterial({
    map: textures.bloodSplatter,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  disposables.push(
    groundMat,
    asphaltMat,
    tileMat,
    wallMat,
    ceilingMat,
    rustMat,
    darkIronMat,
    woodDoorMat,
    waterMat,
    bloodMat
  );

  // Continuous 300m x 300m Ground Base (plus extended skirt so there is never an empty void)
  const terrainGeo = new THREE.PlaneGeometry(360, 360);
  const terrain = new THREE.Mesh(terrainGeo, groundMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = !isMobile;
  root.add(terrain);
  disposables.push(terrainGeo);

  // Courtyard Asphalt Roads & Plaza
  const courtyardGeo = new THREE.PlaneGeometry(92, 110);
  const courtyard = new THREE.Mesh(courtyardGeo, asphaltMat);
  courtyard.rotation.x = -Math.PI / 2;
  courtyard.position.set(0, 0.02, 75);
  courtyard.receiveShadow = !isMobile;
  root.add(courtyard);
  disposables.push(courtyardGeo);

  // Substation Pad
  const subPadGeo = new THREE.PlaneGeometry(52, 54);
  const subPad = new THREE.Mesh(subPadGeo, asphaltMat);
  subPad.rotation.x = -Math.PI / 2;
  subPad.position.set(72, 0.03, 55);
  root.add(subPad);
  disposables.push(subPadGeo);

  // Helper: Wall Builder with automatic chunk placement & AABB collider
  const wallHeight = 4.4;
  const addWall = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    height = wallHeight,
    thickness = 0.45,
    mat: THREE.Material = wallMat,
    addCollider = true
  ) => {
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const dx = Math.abs(x2 - x1);
    const dz = Math.abs(z2 - z1);
    const w = Math.max(dx, thickness);
    const d = Math.max(dz, thickness);
    const geo = new THREE.BoxGeometry(w, height, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, height * 0.5, cz);
    mesh.castShadow = !isMobile;
    mesh.receiveShadow = !isMobile;
    addToChunk(mesh, cx, cz);
    disposables.push(geo);

    if (addCollider) {
      colliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
      });
    }
  };

  // Helper: Hinged Door Builder
  let doorSeq = 0;
  const addHingedDoor = (
    x: number,
    z: number,
    axis: 'x' | 'z',
    width = 2.6,
    startsOpen = false
  ) => {
    const id = `door_${doorSeq++}`;
    const pivot = new THREE.Group();
    pivot.position.set(axis === 'x' ? x - width * 0.5 : x, 0, axis === 'z' ? z - width * 0.5 : z);

    const doorGroup = new THREE.Group();
    const panelGeo = new THREE.BoxGeometry(
      axis === 'x' ? width : 0.16,
      3.1,
      axis === 'z' ? width : 0.16
    );
    const panel = new THREE.Mesh(panelGeo, woodDoorMat);
    panel.position.set(axis === 'x' ? width * 0.5 : 0, 1.55, axis === 'z' ? width * 0.5 : 0);
    doorGroup.add(panel);

    // Metallic handle + vision slit
    const handleGeo = new THREE.BoxGeometry(0.18, 0.08, 0.24);
    const handle = new THREE.Mesh(handleGeo, rustMat);
    handle.position.set(axis === 'x' ? width - 0.25 : 0, 1.25, axis === 'z' ? width - 0.25 : 0);
    doorGroup.add(handle);

    // Transom beam above door
    const transomGeo = new THREE.BoxGeometry(
      axis === 'x' ? width + 0.2 : 0.45,
      1.3,
      axis === 'z' ? width + 0.2 : 0.45
    );
    const transom = new THREE.Mesh(transomGeo, wallMat);
    transom.position.set(x, 3.75, z);
    addToChunk(transom, x, z);

    pivot.add(doorGroup);
    addToChunk(pivot, x, z);
    disposables.push(panelGeo, handleGeo, transomGeo);

    const colliderIndex = colliders.length;
    colliders.push({
      minX: axis === 'x' ? x - width * 0.5 : x - 0.25,
      maxX: axis === 'x' ? x + width * 0.5 : x + 0.25,
      minZ: axis === 'z' ? z - width * 0.5 : z - 0.25,
      maxZ: axis === 'z' ? z + width * 0.5 : z + 0.25,
      doorId: id,
    });

    const angle = startsOpen ? Math.PI * 0.52 : 0;
    pivot.rotation.y = angle;
    doors.push({
      id,
      pivot,
      isOpen: startsOpen,
      targetAngle: angle,
      currentAngle: angle,
      x,
      z,
      colliderIndex,
    });
  };

  const addSign = (
    key: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    emissiveHex: number
  ) => {
    const geo = new THREE.PlaneGeometry(2.4, 0.62);
    const mat = new THREE.MeshStandardMaterial({
      map: textures.signs[key],
      emissive: new THREE.Color(emissiveHex),
      emissiveMap: textures.signs[key],
      emissiveIntensity: 0.75,
      roughness: 0.4,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    addToChunk(mesh, x, z);
    disposables.push(geo, mat);
  };

  // =========================================================================
  // ZONE 1: TÒA NHÀ BỆNH VIỆN TRUNG TÂM (-36..36, -34..28)
  // =========================================================================
  const hospFloorGeo = new THREE.PlaneGeometry(72, 62);
  const hospFloor = new THREE.Mesh(hospFloorGeo, tileMat);
  hospFloor.rotation.x = -Math.PI / 2;
  hospFloor.position.set(0, 0.04, -3);
  hospFloor.receiveShadow = !isMobile;
  root.add(hospFloor);
  disposables.push(hospFloorGeo);

  const hospRoofGeo = new THREE.BoxGeometry(73, 0.4, 63);
  const hospRoof = new THREE.Mesh(hospRoofGeo, ceilingMat);
  hospRoof.position.set(0, wallHeight + 0.2, -3);
  root.add(hospRoof);
  disposables.push(hospRoofGeo);

  // Exterior perimeter walls with doorways
  // South wall (z = 28), doorway at x: -1.8..1.8
  addWall(-36, 28, -1.8, 28);
  addWall(1.8, 28, 36, 28);
  addHingedDoor(0, 28, 'x', 3.6, false);
  addSign('exit', 0, 3.55, 27.65, Math.PI, 0x22c55e);

  // North wall (z = -34), tunnel doorway to Morgue at x: -3..3
  addWall(-36, -34, -3, -34);
  addWall(3, -34, 36, -34);
  addSign('morgue', 0, 3.55, -33.65, 0, 0x64748b);

  // West wall (x = -36) & East wall (x = 36, doorway at z: -1.5..1.5)
  addWall(-36, -34, -36, 28);
  addWall(36, -34, 36, -1.5);
  addWall(36, 1.5, 36, 28);
  addHingedDoor(36, 0, 'z', 3.0, false);
  addSign('exit', 35.65, 3.55, 0, -Math.PI / 2, 0x22c55e);

  // Interior Hospital Wing Partitions
  // West Isolation Wing divider (x = -12) with 2 doorways
  addWall(-12, -34, -12, -20);
  addWall(-12, -17, -12, 8);
  addWall(-12, 11, -12, 28);
  addHingedDoor(-12, -18.5, 'z', 3.0, false);
  addHingedDoor(-12, 9.5, 'z', 3.0, true);
  addSign('isolation', -11.65, 3.5, -18.5, Math.PI / 2, 0xef4444);

  // East Ward divider (x = 12) with 2 doorways
  addWall(12, -34, 12, -16);
  addWall(12, -13, 12, 6);
  addWall(12, 9, 12, 28);
  addHingedDoor(12, -14.5, 'z', 3.0, false);
  addHingedDoor(12, 7.5, 'z', 3.0, false);
  addSign('restricted', 11.65, 3.5, -14.5, -Math.PI / 2, 0xf59e0b);

  // Cross-corridor walls inside wings
  addWall(-36, -4, -18, -4);
  addWall(-15, -4, -12, -4);
  addHingedDoor(-16.5, -4, 'x', 3.0, false);

  addWall(12, -6, 24, -6);
  addWall(27, -6, 36, -6);
  addHingedDoor(25.5, -6, 'x', 3.0, true);

  // Reception Desk near spawn (player wakes up at (0, 14))
  const deskGeo = new THREE.BoxGeometry(5.5, 1.05, 1.4);
  const desk = new THREE.Mesh(deskGeo, woodDoorMat);
  desk.position.set(2.8, 0.52, 8.8);
  addToChunk(desk, 2.8, 8.8);
  colliders.push({ minX: 0.05, maxX: 5.55, minZ: 8.1, maxZ: 9.5 });
  disposables.push(deskGeo);

  // Emergency Lobby Light & Flickering Corridor Lights
  const lobbyLight = new THREE.PointLight(0xd93838, 2.4, 16, 1.8);
  lobbyLight.position.set(0, 3.9, 10);
  root.add(lobbyLight);
  flickerLights.push({ light: lobbyLight, baseIntensity: 2.4, seed: 1.2 });

  const hallLights: [number, number, number, number][] = [
    [0, -14, 0x8fb3a8, 2.0],
    [-24, -16, 0xb91c1c, 2.2],
    [24, 14, 0xa8c7ba, 1.8],
    [0, -56, 0x3b6e75, 2.1],
    [-24, -84, 0x8b1e24, 2.2],
    [22, -84, 0x3f6b70, 2.0],
    [72, 55, 0xd97706, 2.4],
  ];
  hallLights.forEach(([lx, lz, col, inten], idx) => {
    const pl = new THREE.PointLight(col, inten, 22, 1.7);
    pl.position.set(lx, 3.85, lz);
    root.add(pl);
    flickerLights.push({ light: pl, baseIntensity: inten, seed: idx * 2.17 });
  });

  // =========================================================================
  // ZONE 2: HẦM NGẬP NƯỚC & NHÀ XÁC (-44..44, -110..-42)
  // =========================================================================
  // Tunnel connecting Hospital (-6..6, -42..-34)
  addWall(-6, -42, -6, -34);
  addWall(6, -42, 6, -34);
  const tunnelRoofGeo = new THREE.BoxGeometry(12.6, 0.4, 8.6);
  const tunnelRoof = new THREE.Mesh(tunnelRoofGeo, ceilingMat);
  tunnelRoof.position.set(0, wallHeight + 0.2, -38);
  root.add(tunnelRoof);
  disposables.push(tunnelRoofGeo);

  // Morgue perimeter (-44..44, -110..-42)
  const morgueFloorGeo = new THREE.PlaneGeometry(88, 68);
  const morgueFloor = new THREE.Mesh(morgueFloorGeo, tileMat);
  morgueFloor.rotation.x = -Math.PI / 2;
  morgueFloor.position.set(0, 0.03, -76);
  root.add(morgueFloor);
  disposables.push(morgueFloorGeo);

  const morgueRoofGeo = new THREE.BoxGeometry(89, 0.4, 69);
  const morgueRoof = new THREE.Mesh(morgueRoofGeo, ceilingMat);
  morgueRoof.position.set(0, wallHeight + 0.2, -76);
  root.add(morgueRoof);
  disposables.push(morgueRoofGeo);

  // Morgue outer walls
  addWall(-44, -42, -6, -42);
  addWall(6, -42, 44, -42);
  addWall(-44, -110, 44, -110);
  addWall(-44, -110, -44, -42);
  addWall(44, -110, 44, -74);
  addWall(44, -70, 44, -42); // Side flood-drain exit to pine forest!
  addHingedDoor(44, -72, 'z', 4.0, true);

  // Morgue Interior Rooms
  addWall(-16, -72, -16, -42);
  addWall(-16, -110, -16, -77);
  addHingedDoor(-16, -74.5, 'z', 3.0, false);
  addWall(14, -90, 14, -66);

  // Autopsy Tables (composite steel tables)
  const tablePositions: [number, number][] = [
    [-28, -86],
    [-28, -96],
    [0, -76],
    [0, -92],
    [24, -72],
  ];
  const tableTopGeo = new THREE.BoxGeometry(2.6, 0.14, 1.2);
  const tableLegGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8);
  disposables.push(tableTopGeo, tableLegGeo);

  tablePositions.forEach(([tx, tz]) => {
    const tg = new THREE.Group();
    const top = new THREE.Mesh(tableTopGeo, rustMat);
    top.position.y = 0.92;
    tg.add(top);
    [
      [-1.1, -0.45],
      [1.1, -0.45],
      [-1.1, 0.45],
      [1.1, 0.45],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(tableLegGeo, darkIronMat);
      leg.position.set(lx, 0.45, lz);
      tg.add(leg);
    });
    tg.position.set(tx, 0, tz);
    addToChunk(tg, tx, tz);
    colliders.push({ minX: tx - 1.3, maxX: tx + 1.3, minZ: tz - 0.6, maxZ: tz + 0.6 });
  });

  // Ankle-deep Flooded Water Surface across Tunnel & Morgue
  const waterGeo = new THREE.PlaneGeometry(88, 76);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, 0.12, -72);
  root.add(waterMesh);
  disposables.push(waterGeo);

  // =========================================================================
  // ZONE 4: TRẠM BIẾN ÁP & CỔNG CHÍNH
  // =========================================================================
  // Power Substation (48..96, 30..80)
  addWall(48, 30, 96, 30, 3.6);
  addWall(48, 80, 96, 80, 3.6);
  addWall(96, 30, 96, 80, 3.6);
  addWall(48, 30, 48, 52, 3.6);
  addWall(48, 58, 48, 80, 3.6);
  addSign('substation', 47.6, 3.0, 55, -Math.PI / 2, 0xfacc15);

  // Transformer coils inside Substation
  const coilGeo = new THREE.CylinderGeometry(1.1, 1.2, 3.2, 12);
  disposables.push(coilGeo);
  [
    [84, 42],
    [84, 68],
  ].forEach(([cx, cz]) => {
    const coil = new THREE.Mesh(coilGeo, darkIronMat);
    coil.position.set(cx, 1.6, cz);
    addToChunk(coil, cx, cz);
    colliders.push({ minX: cx - 1.2, maxX: cx + 1.2, minZ: cz - 1.2, maxZ: cz + 1.2 });
  });

  // Main Gate (Cổng Chính at z = 115, x = -24..24)
  addWall(-145, 115, -5.5, 115, 4.6, 0.6, darkIronMat);
  addWall(5.5, 115, 145, 115, 4.6, 0.6, darkIronMat);
  addSign('gate', 0, 4.4, 114.6, Math.PI, 0xef4444);

  // Heavy Iron Gate Wings
  const leftWing = new THREE.Group();
  leftWing.position.set(-5.5, 0, 115);
  const rightWing = new THREE.Group();
  rightWing.position.set(5.5, 0, 115);
  const gateBarGeo = new THREE.BoxGeometry(5.5, 4.0, 0.25);
  const lwMesh = new THREE.Mesh(gateBarGeo, darkIronMat);
  lwMesh.position.set(2.75, 2.0, 0);
  const rwMesh = new THREE.Mesh(gateBarGeo, darkIronMat);
  rwMesh.position.set(-2.75, 2.0, 0);
  leftWing.add(lwMesh);
  rightWing.add(rwMesh);
  root.add(leftWing, rightWing);
  disposables.push(gateBarGeo);

  const gateColliderIdx = colliders.length;
  colliders.push({ minX: -5.5, maxX: 5.5, minZ: 114.4, maxZ: 115.6, doorId: 'main_gate' });

  // Gate Floodlights (powered on when 3 generators run!)
  const floodLights: THREE.SpotLight[] = [];
  [-8, 8].forEach((fx) => {
    const poleGeo = new THREE.CylinderGeometry(0.18, 0.24, 9, 8);
    const pole = new THREE.Mesh(poleGeo, darkIronMat);
    pole.position.set(fx, 4.5, 112);
    root.add(pole);
    disposables.push(poleGeo);

    const fl = new THREE.SpotLight(0xfff4d4, 0, 45, Math.PI / 4, 0.4, 1.3);
    fl.position.set(fx, 8.8, 112);
    fl.target.position.set(0, 0, 115);
    root.add(fl, fl.target);
    floodLights.push(fl);
  });

  // =========================================================================
  // 3 HEAVY POWER GENERATORS
  // =========================================================================
  const genConfigs: { index: 0 | 1 | 2; name: string; x: number; z: number }[] = [
    { index: 0, name: 'Máy Phát #1 (Khu Cách Ly)', x: -24, z: -18 },
    { index: 1, name: 'Máy Phát #2 (Nhà Xác)', x: 22, z: -88 },
    { index: 2, name: 'Máy Phát #3 (Trạm Biến Áp)', x: 72, z: 55 },
  ];
  const genBodyGeo = new THREE.BoxGeometry(2.1, 1.5, 1.3);
  const genTankGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.6, 10);
  const genBulbGeo = new THREE.SphereGeometry(0.14, 10, 10);
  disposables.push(genBodyGeo, genTankGeo, genBulbGeo);

  genConfigs.forEach((cfg) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(genBodyGeo, rustMat);
    body.position.y = 0.75;
    g.add(body);

    const tank = new THREE.Mesh(genTankGeo, darkIronMat);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(0, 1.65, 0);
    g.add(tank);

    const indicatorMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0xb91c1c,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    });
    const bulb = new THREE.Mesh(genBulbGeo, indicatorMat);
    bulb.position.set(0.85, 1.58, 0.5);
    g.add(bulb);
    disposables.push(indicatorMat);

    const light = new THREE.PointLight(0xdc2626, 1.4, 9, 1.8);
    light.position.set(cfg.x, 2.2, cfg.z);
    root.add(light);

    g.position.set(cfg.x, 0, cfg.z);
    addToChunk(g, cfg.x, cfg.z);
    colliders.push({ minX: cfg.x - 1.1, maxX: cfg.x + 1.1, minZ: cfg.z - 0.7, maxZ: cfg.z + 0.7 });

    generators.push({
      index: cfg.index,
      name: cfg.name,
      x: cfg.x,
      z: cfg.z,
      activated: false,
      group: g,
      indicatorMat,
      light,
    });
  });

  // =========================================================================
  // INSTANCED MESHES: PINE FOREST, PERIMETER FENCES, STREETLAMPS, HOSPITAL BEDS
  // =========================================================================
  // 1) Instanced Pine Trees (180 trees around outdoor perimeter & courtyard)
  const treeCoords: [number, number][] = [];
  for (let i = 0; i < 240; i++) {
    const angle = (i * 137.5 * Math.PI) / 180;
    const rad = 52 + ((i * 29) % 92);
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    // Skip building & road footprints
    const inHospital = tx > -42 && tx < 42 && tz > -40 && tz < 34;
    const inMorgue = tx > -48 && tx < 48 && tz > -115 && tz < -38;
    const inSub = tx > 44 && tx < 102 && tz > 26 && tz < 85;
    const inRoad = tx > -28 && tx < 28 && tz > 26 && tz < 120;
    if (!inHospital && !inMorgue && !inSub && !inRoad && Math.abs(tx) < 142 && Math.abs(tz) < 142) {
      treeCoords.push([tx, tz]);
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 4.2, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ map: textures.pineBark, roughness: 0.92 });
  const crownGeo = new THREE.ConeGeometry(2.3, 7.5, 7);
  const crownMat = new THREE.MeshStandardMaterial({ map: textures.pineNeedles, roughness: 0.88 });
  disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  treeCoords.forEach(([tx, tz], i) => {
    const sc = 0.85 + ((i * 17) % 35) / 100;
    dummy.position.set(tx, 2.1 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.y = (i * 1.1) % (Math.PI * 2);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 6.2 * sc, tz);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);

    tintColor.setHSL(0.36, 0.25, 0.14 + (i % 5) * 0.03);
    crownInst.setColorAt(i, tintColor);

    colliders.push({ minX: tx - 0.45, maxX: tx + 0.45, minZ: tz - 0.45, maxZ: tz + 0.45 });
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  root.add(trunkInst, crownInst);

  // 2) Instanced Hospital Beds / Gurneys (24 beds across wards)
  const bedCoords: [number, number, number][] = [
    [-30, -24, 0],
    [-30, -14, 0],
    [-30, 8, 0],
    [-30, 18, 0],
    [-20, 18, Math.PI / 2],
    [18, -24, 0],
    [28, -24, 0],
    [28, -14, 0],
    [18, 18, 0],
    [28, 18, 0],
    [28, 2, Math.PI / 2],
    [-6, -16, 0],
    [6, -16, 0],
    [-6, -24, 0],
  ];
  const bedGeo = new THREE.BoxGeometry(1.15, 0.72, 2.15);
  const bedMat = new THREE.MeshStandardMaterial({ map: textures.rustMetal, roughness: 0.72, metalness: 0.35 });
  const bedInst = new THREE.InstancedMesh(bedGeo, bedMat, bedCoords.length);
  bedCoords.forEach(([bx, bz, rot], i) => {
    dummy.position.set(bx, 0.36, bz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bedInst.setMatrixAt(i, dummy.matrix);
    colliders.push({ minX: bx - 0.85, maxX: bx + 0.85, minZ: bz - 0.85, maxZ: bz + 0.85 });
  });
  bedInst.instanceMatrix.needsUpdate = true;
  bedInst.computeBoundingSphere();
  root.add(bedInst);
  disposables.push(bedGeo, bedMat);

  // 3) Instanced Courtyard Streetlamps + light pools
  const lampCoords: [number, number][] = [
    [-14, 42],
    [14, 42],
    [-14, 72],
    [14, 72],
    [-14, 102],
    [14, 102],
  ];
  const lampPoleGeo = new THREE.CylinderGeometry(0.1, 0.14, 5.2, 8);
  const lampInst = new THREE.InstancedMesh(lampPoleGeo, darkIronMat, lampCoords.length);
  lampCoords.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 2.6, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampInst.setMatrixAt(i, dummy.matrix);

    const pl = new THREE.PointLight(0x94a3b8, i % 2 === 0 ? 1.5 : 0.7, 18, 1.7);
    pl.position.set(lx, 5.0, lz);
    root.add(pl);
    if (i % 2 === 1) {
      flickerLights.push({ light: pl, baseIntensity: 1.2, seed: i * 3.1 });
    }
  });
  lampInst.instanceMatrix.needsUpdate = true;
  lampInst.computeBoundingSphere();
  root.add(lampInst);
  disposables.push(lampPoleGeo);

  // 4) World Perimeter Iron Boundary Wall (-145..145)
  addWall(-145, -145, 145, -145, 4.5, 0.8, darkIronMat);
  addWall(-145, -145, -145, 145, 4.5, 0.8, darkIronMat);
  addWall(145, -145, 145, 145, 4.5, 0.8, darkIronMat);
  addWall(-145, 145, 145, 145, 4.5, 0.8, darkIronMat);

  // =========================================================================
  // RUSTED VIETNAMESE AMBULANCES (COMPOSITE 7-PART MODELS + HIDING SPOTS!)
  // =========================================================================
  const ambBodyMat = new THREE.MeshStandardMaterial({ color: 0x9c998f, roughness: 0.72, metalness: 0.25 });
  const ambStripeMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.65 });
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 12);
  const ambBoxGeo = new THREE.BoxGeometry(2.4, 2.1, 4.2);
  const ambCabGeo = new THREE.BoxGeometry(2.2, 1.55, 1.6);
  const ambCrossGeo = new THREE.BoxGeometry(0.1, 0.7, 0.22);
  disposables.push(ambBodyMat, ambStripeMat, wheelGeo, ambBoxGeo, ambCabGeo, ambCrossGeo);

  const ambulanceCoords: [number, number, number][] = [
    [-26, 52, 0.35],
    [24, 62, -0.45],
    [-24, 86, 0.12],
  ];
  ambulanceCoords.forEach(([ax, az, rot], idx) => {
    const amb = new THREE.Group();
    const box = new THREE.Mesh(ambBoxGeo, ambBodyMat);
    box.position.set(0, 1.45, 0);
    amb.add(box);

    const cab = new THREE.Mesh(ambCabGeo, ambBodyMat);
    cab.position.set(0, 1.15, 2.8);
    amb.add(cab);

    // Red Cross emblems
    const c1 = new THREE.Mesh(ambCrossGeo, ambStripeMat);
    c1.position.set(1.22, 1.6, 0);
    const c2 = new THREE.Mesh(ambCrossGeo, ambStripeMat);
    c2.rotation.x = Math.PI / 2;
    c2.position.set(1.22, 1.6, 0);
    amb.add(c1, c2);

    // 4 Wheels
    [
      [-1.15, -1.2],
      [1.15, -1.2],
      [-1.15, 2.5],
      [1.15, 2.5],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, darkIronMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.45, wz);
      amb.add(w);
    });

    amb.position.set(ax, 0, az);
    amb.rotation.y = rot;
    addToChunk(amb, ax, az);
    colliders.push({ minX: ax - 1.6, maxX: ax + 1.6, minZ: az - 2.4, maxZ: az + 2.4 });

    hideSpots.push({
      id: `amb_${idx}`,
      label: 'Xe Cứu Thương Cũ (Trốn)',
      x: ax,
      z: az,
      insidePos: new THREE.Vector3(ax, 1.35, az),
      exitPos: new THREE.Vector3(ax + Math.cos(rot) * 2.8, 1.7, az - Math.sin(rot) * 2.8),
    });
  });

  // Indoor Hospital Locker Hiding Spots
  const lockerGeo = new THREE.BoxGeometry(1.1, 2.3, 1.0);
  disposables.push(lockerGeo);
  const lockerCoords: [number, number, string][] = [
    [-20, -2, 'Tủ Sắt Khu Cách Ly (Trốn)'],
    [20, 22, 'Tủ Đồ Y Tá (Trốn)'],
    [-22, -62, 'Tủ Đựng Hồ Sơ Nhà Xác (Trốn)'],
  ];
  lockerCoords.forEach(([lx, lz, label], idx) => {
    const locker = new THREE.Mesh(lockerGeo, rustMat);
    locker.position.set(lx, 1.15, lz);
    addToChunk(locker, lx, lz);
    colliders.push({ minX: lx - 0.6, maxX: lx + 0.6, minZ: lz - 0.55, maxZ: lz + 0.55 });
    hideSpots.push({
      id: `locker_${idx}`,
      label,
      x: lx,
      z: lz,
      insidePos: new THREE.Vector3(lx, 1.35, lz),
      exitPos: new THREE.Vector3(lx, 1.7, lz + 1.6),
    });
  });

  // =========================================================================
  // BLOOD TRAILS & SCAVENGING PICKUPS
  // =========================================================================
  const decalGeo = new THREE.PlaneGeometry(2.2, 2.2);
  disposables.push(decalGeo);
  const addBloodDecal = (x: number, z: number, scale = 1) => {
    const d = new THREE.Mesh(decalGeo, bloodMat);
    d.rotation.x = -Math.PI / 2;
    d.rotation.z = Math.random() * Math.PI * 2;
    d.position.set(x, 0.055, z);
    d.scale.setScalar(scale);
    root.add(d);
  };

  // Pre-placed atmospheric blood trails leading into Morgue & Isolation Ward
  [
    [0, 4, 0.9],
    [-2, -8, 1.1],
    [0, -26, 1.2],
    [0, -38, 1.3],
    [-4, -52, 1.4],
    [-12, -68, 1.1],
    [-24, -80, 1.5],
    [-22, -16, 1.2],
  ].forEach(([bx, bz, s]) => addBloodDecal(bx, bz, s));

  // Spawn Pickups across the Open World (Player starts EMPTY-HANDED!)
  const pickupDefs: { id: string; itemId: ItemId; count: number; x: number; y: number; z: number }[] = [
    // Right in front of Reception Lobby so player finds Flashlight first!
    { id: 'pk_flashlight', itemId: 'flashlight', count: 1, x: 2.5, y: 1.12, z: 8.8 },
    // Paper Map & Revolver in Hospital Wings
    { id: 'pk_map', itemId: 'map', count: 1, x: 20, y: 0.9, z: 12 },
    { id: 'pk_revolver', itemId: 'revolver', count: 1, x: -16, y: 0.9, z: 14 },
    { id: 'pk_ammo_1', itemId: 'revolver_ammo', count: 2, x: -28, y: 0.9, z: 16 },
    { id: 'pk_ammo_2', itemId: 'revolver_ammo', count: 1, x: 76, y: 0.9, z: 44 },
    // Batteries
    { id: 'pk_bat_1', itemId: 'battery', count: 1, x: 18, y: 0.9, z: -18 },
    { id: 'pk_bat_2', itemId: 'battery', count: 1, x: -18, y: 0.9, z: 54 },
    { id: 'pk_bat_3', itemId: 'battery', count: 1, x: 58, y: 0.9, z: 68 },
    // Flare Gun & Shells
    { id: 'pk_flare_gun', itemId: 'flare_gun', count: 1, x: -24, y: 0.9, z: -56 },
    { id: 'pk_flare_1', itemId: 'flare_ammo', count: 1, x: 26, y: 0.9, z: -64 },
    { id: 'pk_flare_2', itemId: 'flare_ammo', count: 1, x: 20, y: 0.9, z: 64 },
    // Glass Bottles (decoys)
    { id: 'pk_bot_1', itemId: 'bottle', count: 1, x: 6, y: 0.9, z: -10 },
    { id: 'pk_bot_2', itemId: 'bottle', count: 1, x: -28, y: 0.9, z: 42 },
    { id: 'pk_bot_3', itemId: 'bottle', count: 1, x: 55, y: 0.9, z: 38 },
    // Bandages & Sedatives
    { id: 'pk_band_1', itemId: 'bandage', count: 1, x: -28, y: 0.9, z: -12 },
    { id: 'pk_band_2', itemId: 'bandage', count: 1, x: 28, y: 0.9, z: 4 },
    { id: 'pk_band_3', itemId: 'bandage', count: 1, x: 10, y: 0.9, z: -82 },
    { id: 'pk_sed_1', itemId: 'sedative', count: 1, x: -30, y: 0.9, z: -26 },
    { id: 'pk_sed_2', itemId: 'sedative', count: 1, x: 28, y: 0.9, z: -96 },
    // Master Key in Morgue Autopsy Table!
    { id: 'pk_master_key', itemId: 'master_key', count: 1, x: -28, y: 1.05, z: -86 },
  ];

  const pickupBaseGeo = new THREE.BoxGeometry(0.45, 0.25, 0.32);
  const pickupRingGeo = new THREE.TorusGeometry(0.28, 0.03, 6, 16);
  disposables.push(pickupBaseGeo, pickupRingGeo);

  const itemColorMap: Record<ItemId, number> = {
    flashlight: 0xfacc15,
    battery: 0x22d3ee,
    map: 0xd6c08d,
    revolver: 0x94a3b8,
    revolver_ammo: 0xd97706,
    flare_gun: 0xef4444,
    flare_ammo: 0xf97316,
    bottle: 0x34d399,
    bandage: 0xf8fafc,
    sedative: 0x818cf8,
    master_key: 0xfbbf24,
  };

  pickupDefs.forEach((def) => {
    const g = new THREE.Group();
    const col = itemColorMap[def.itemId];
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.4,
    });
    const box = new THREE.Mesh(pickupBaseGeo, mat);
    g.add(box);

    const ringMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6 });
    const ring = new THREE.Mesh(pickupRingGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.05;
    g.add(ring);

    // Subtle beacon glint for Flashlight & Key so players don't miss them in pitch darkness
    if (def.itemId === 'flashlight' || def.itemId === 'master_key') {
      const glint = new THREE.PointLight(col, 1.1, 4.5, 2);
      glint.position.y = 0.4;
      g.add(glint);
    }

    g.position.set(def.x, def.y, def.z);
    addToChunk(g, def.x, def.z);
    disposables.push(mat, ringMat);

    pickups.push({
      ...def,
      collected: false,
      mesh: g,
    });
  });

  // Chunk streaming function (activates 3x3 chunks around player)
  let lastCx = -999;
  let lastCz = -999;
  const updateChunks = (px: number, pz: number) => {
    const [cx, cz] = getChunkCoords(px, pz);
    if (cx === lastCx && cz === lastCz) return;
    lastCx = cx;
    lastCz = cz;

    chunks.forEach((group, key) => {
      const [kx, kz] = key.split(',').map(Number);
      const visible = Math.abs(kx - cx) <= 1 && Math.abs(kz - cz) <= 1;
      group.visible = visible;
    });
  };

  const masterGate = {
    x: 0,
    z: 115,
    leftWing,
    rightWing,
    floodLights,
    unlocked: false,
    opened: false,
  };

  const updateAnimations = (time: number, dt: number) => {
    // Animate hinged doors smoothly
    doors.forEach((d) => {
      if (Math.abs(d.currentAngle - d.targetAngle) > 0.005) {
        d.currentAngle = THREE.MathUtils.damp(d.currentAngle, d.targetAngle, 9, dt);
        d.pivot.rotation.y = d.currentAngle;
      }
      // Disable collider when open
      const col = colliders[d.colliderIndex];
      if (d.isOpen) {
        col.minX = 9999;
        col.maxX = 9999;
      } else {
        // Restore collider around hinge
        const isX = Math.abs(d.pivot.position.z - d.z) < 0.05;
        col.minX = isX ? d.x - 1.7 : d.x - 0.25;
        col.maxX = isX ? d.x + 1.7 : d.x + 0.25;
        col.minZ = isX ? d.z - 0.25 : d.z - 1.7;
        col.maxZ = isX ? d.z + 0.25 : d.z + 1.7;
      }
    });

    // Main gate open animation
    if (masterGate.opened) {
      leftWing.rotation.y = THREE.MathUtils.damp(leftWing.rotation.y, -Math.PI * 0.48, 3.2, dt);
      rightWing.rotation.y = THREE.MathUtils.damp(rightWing.rotation.y, Math.PI * 0.48, 3.2, dt);
      colliders[gateColliderIdx].minX = 9999;
      colliders[gateColliderIdx].maxX = 9999;
    }

    // Animate water surface UVs
    textures.floodWater.offset.x = Math.sin(time * 0.2) * 0.08;
    textures.floodWater.offset.y = time * 0.03;

    // Hover-bob uncollected pickups gently
    pickups.forEach((p, idx) => {
      if (!p.collected) {
        p.mesh.position.y = p.y + Math.sin(time * 2.2 + idx) * 0.06;
        p.mesh.rotation.y = time * 0.9 + idx;
      }
    });

    // Flicker eerie hospital lights
    flickerLights.forEach((fl) => {
      const f = Math.sin(time * 13 + fl.seed) * Math.cos(time * 27 + fl.seed * 2);
      fl.light.intensity = f > 0.72 ? fl.baseIntensity * 0.12 : fl.baseIntensity;
    });
  };

  const getZoneAt = (x: number, z: number): ZoneId => {
    if (x >= -44 && x <= 44 && z >= -110 && z <= -35) return 'FLOODED_MORGUE';
    if (x >= -36 && x <= 36 && z >= -35 && z <= 28) return 'CENTRAL_HOSPITAL';
    if ((x >= 46 && x <= 98 && z >= 28 && z <= 82) || (x >= -26 && x <= 26 && z >= 95)) {
      return 'SUBSTATION_GATE';
    }
    return 'PINE_COURTYARD';
  };

  const isIndoors = (x: number, z: number): boolean => {
    const inHosp = x >= -36 && x <= 36 && z >= -34 && z <= 28;
    const inTunnel = x >= -6 && x <= 6 && z >= -42 && z <= -34;
    const inMorgue = x >= -44 && x <= 44 && z >= -110 && z <= -42;
    return inHosp || inTunnel || inMorgue;
  };

  const isInWater = (x: number, z: number): boolean => {
    return x >= -44 && x <= 44 && z >= -110 && z <= -34;
  };

  return {
    root,
    colliders,
    doors,
    generators,
    pickups,
    hideSpots,
    masterGate,
    waterMesh,
    flickerLights,
    updateChunks,
    updateAnimations,
    getZoneAt,
    isIndoors,
    isInWater,
    addBloodDecal,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
