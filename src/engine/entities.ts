import * as THREE from 'three';
import { Difficulty, MonsterType } from '../types/game';
import { ProceduralTextures } from './textures';

export interface MonsterEntity {
  type: MonsterType;
  name: string;
  group: THREE.Group;
  headGroup: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  stunTimer: number;
  alertTarget: THREE.Vector3 | null;
  alertTimer: number;
  patrolPoints: THREE.Vector3[];
  patrolIndex: number;
  baseSpeed: number;
  chaseSpeed: number;
  // Eel trailing segments
  segments?: THREE.Group[];
  segmentPositions?: THREE.Vector3[];
  // Nurse limbs
  sawArm?: THREE.Group;
  // Shark tail
  tailGroup?: THREE.Group;
  breachPhase?: number;
  lastCueTime: number;
}

export function createMonsters(textures: ProceduralTextures, difficulty: Difficulty): {
  monsters: MonsterEntity[];
  dispose: () => void;
} {
  const disposables: { dispose: () => void }[] = [];
  const speedMult = difficulty === 'nightmare' ? 1.24 : 1.0;

  // Shared Horror Materials
  const paleFleshMat = new THREE.MeshStandardMaterial({
    color: 0xc2b9ae,
    roughness: 0.62,
    metalness: 0.05,
  });
  const bloodRedMat = new THREE.MeshStandardMaterial({
    color: 0x6b0d12,
    roughness: 0.35,
    metalness: 0.1,
  });
  const blackEyeMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const bloodEyeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const teethMat = new THREE.MeshStandardMaterial({ color: 0xd6d3c9, roughness: 0.4 });
  const eelSkinMat = new THREE.MeshStandardMaterial({
    map: textures.eelSkin,
    roughness: 0.26,
    metalness: 0.14,
  });
  const nurseDressMat = new THREE.MeshStandardMaterial({
    map: textures.nurseUniform,
    roughness: 0.85,
  });
  const sharkSkinMat = new THREE.MeshStandardMaterial({
    map: textures.sharkSkin,
    roughness: 0.32,
    metalness: 0.12,
  });
  const sawMetalMat = new THREE.MeshStandardMaterial({
    map: textures.rustMetal,
    roughness: 0.45,
    metalness: 0.78,
  });

  disposables.push(
    paleFleshMat,
    bloodRedMat,
    blackEyeMat,
    bloodEyeMat,
    teethMat,
    eelSkinMat,
    nurseDressMat,
    sharkSkinMat,
    sawMetalMat
  );

  // =========================================================================
  // 1. MASSIVE "LEVIATHAN" HUMAN-HEADED EEL (~2m thick, 8m long)
  // =========================================================================
  const eelGroup = new THREE.Group();
  const eelHead = new THREE.Group();
  const headSkullGeo = new THREE.SphereGeometry(0.95, 14, 12);
  const headSkull = new THREE.Mesh(headSkullGeo, paleFleshMat);
  headSkull.scale.set(0.92, 1.18, 1.05);
  eelHead.add(headSkull);

  // Sunken dark sockets + staring red pinpricks
  const socketGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const pupilGeo = new THREE.SphereGeometry(0.08, 8, 8);
  [-0.36, 0.36].forEach((ex) => {
    const s = new THREE.Mesh(socketGeo, blackEyeMat);
    s.position.set(ex, 0.22, 0.84);
    eelHead.add(s);
    const p = new THREE.Mesh(pupilGeo, bloodEyeMat);
    p.position.set(ex, 0.22, 0.98);
    eelHead.add(p);
  });

  // Gaping Maw + Teeth
  const mawGeo = new THREE.SphereGeometry(0.42, 10, 8);
  const maw = new THREE.Mesh(mawGeo, blackEyeMat);
  maw.scale.set(1.1, 1.35, 0.7);
  maw.position.set(0, -0.35, 0.78);
  eelHead.add(maw);

  const toothGeo = new THREE.ConeGeometry(0.055, 0.24, 5);
  for (let t = -3; t <= 3; t++) {
    const topT = new THREE.Mesh(toothGeo, teethMat);
    topT.rotation.x = Math.PI;
    topT.position.set(t * 0.1, -0.1, 0.98);
    eelHead.add(topT);

    const botT = new THREE.Mesh(toothGeo, teethMat);
    botT.position.set(t * 0.1, -0.58, 0.95);
    eelHead.add(botT);
  }
  eelHead.position.set(0, 1.8, 0);
  eelGroup.add(eelHead);

  // 12 Multi-segment slithering body + tiny wall-clawing human hands
  const segments: THREE.Group[] = [];
  const segmentPositions: THREE.Vector3[] = [];
  const segBodyGeo = new THREE.CylinderGeometry(0.88, 0.92, 0.85, 12);
  const finGeo = new THREE.BoxGeometry(0.08, 0.55, 0.72);
  const armGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.62, 6);
  disposables.push(headSkullGeo, socketGeo, pupilGeo, mawGeo, toothGeo, segBodyGeo, finGeo, armGeo);

  for (let i = 0; i < 12; i++) {
    const sg = new THREE.Group();
    const taper = 1 - i * 0.062;
    const segMesh = new THREE.Mesh(segBodyGeo, eelSkinMat);
    segMesh.rotation.x = Math.PI / 2;
    segMesh.scale.set(taper, 1, taper);
    sg.add(segMesh);

    const dorsal = new THREE.Mesh(finGeo, bloodRedMat);
    dorsal.position.y = 0.9 * taper;
    sg.add(dorsal);

    // Tiny pale wall-clawing human hands on anterior segments!
    if (i > 0 && i < 6) {
      [-1, 1].forEach((side) => {
        const hand = new THREE.Mesh(armGeo, paleFleshMat);
        hand.rotation.z = side * 1.1;
        hand.position.set(side * 0.95 * taper, -0.15, 0);
        sg.add(hand);
      });
    }

    const startPos = new THREE.Vector3(-42, 1.6, 50 - i * 0.72);
    sg.position.copy(startPos);
    eelGroup.add(sg);
    segments.push(sg);
    segmentPositions.push(startPos.clone());
  }

  const eelEntity: MonsterEntity = {
    type: 'eel',
    name: 'Lươn Đầu Người Khổng Lồ',
    group: eelGroup,
    headGroup: eelHead,
    position: new THREE.Vector3(-42, 1.6, 50),
    velocity: new THREE.Vector3(),
    stunTimer: 0,
    alertTarget: null,
    alertTimer: 0,
    patrolPoints: [
      new THREE.Vector3(-44, 1.6, 48),
      new THREE.Vector3(-28, 1.6, 92),
      new THREE.Vector3(28, 1.6, 92),
      new THREE.Vector3(44, 1.6, 36),
      new THREE.Vector3(0, 1.6, -18),
      new THREE.Vector3(-24, 1.6, -24),
    ],
    patrolIndex: 0,
    baseSpeed: 4.1 * speedMult,
    chaseSpeed: 6.1 * speedMult,
    segments,
    segmentPositions,
    lastCueTime: 0,
  };

  // =========================================================================
  // 2. THE TWISTED NURSE (Quái Vật Y Tá)
  // =========================================================================
  const nurseGroup = new THREE.Group();
  const torsoGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.15, 10);
  const torso = new THREE.Mesh(torsoGeo, nurseDressMat);
  torso.position.y = 1.05;
  nurseGroup.add(torso);

  const nurseLegGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.8, 7);
  [-0.14, 0.14].forEach((lx) => {
    const leg = new THREE.Mesh(nurseLegGeo, paleFleshMat);
    leg.position.set(lx, 0.4, 0);
    nurseGroup.add(leg);
  });

  // Bandaged head with 1 bloodshot eye + cap
  const nurseHead = new THREE.Group();
  const nSkullGeo = new THREE.SphereGeometry(0.22, 12, 10);
  const nSkull = new THREE.Mesh(nSkullGeo, nurseDressMat);
  nurseHead.add(nSkull);

  const eyeBallGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const eyeBall = new THREE.Mesh(eyeBallGeo, bloodEyeMat);
  eyeBall.position.set(0.08, 0.04, 0.19);
  nurseHead.add(eyeBall);

  const capGeo = new THREE.BoxGeometry(0.28, 0.11, 0.16);
  const cap = new THREE.Mesh(capGeo, nurseDressMat);
  cap.position.set(0, 0.24, -0.02);
  nurseHead.add(cap);
  nurseHead.position.set(0, 1.82, 0.05);
  nurseGroup.add(nurseHead);

  // Saw arm + surgical bone saw
  const sawArm = new THREE.Group();
  sawArm.position.set(0.32, 1.48, 0);
  const nArmGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.72, 6);
  const nArm = new THREE.Mesh(nArmGeo, paleFleshMat);
  nArm.rotation.x = Math.PI / 2.6;
  nArm.position.set(0, -0.15, 0.28);
  sawArm.add(nArm);

  const bladeGeo = new THREE.BoxGeometry(0.04, 0.18, 0.92);
  const blade = new THREE.Mesh(bladeGeo, sawMetalMat);
  blade.position.set(0, -0.35, 0.85);
  sawArm.add(blade);
  nurseGroup.add(sawArm);

  // Left twitching arm
  const lArm = new THREE.Mesh(nArmGeo, paleFleshMat);
  lArm.position.set(-0.32, 1.2, 0.12);
  lArm.rotation.x = 0.45;
  nurseGroup.add(lArm);

  nurseGroup.position.set(-22, 0, -14);
  disposables.push(torsoGeo, nurseLegGeo, nSkullGeo, eyeBallGeo, capGeo, nArmGeo, bladeGeo);

  const nurseEntity: MonsterEntity = {
    type: 'nurse',
    name: 'Quái Vật Y Tá',
    group: nurseGroup,
    headGroup: nurseHead,
    position: new THREE.Vector3(-22, 0, -14),
    velocity: new THREE.Vector3(),
    stunTimer: 0,
    alertTarget: null,
    alertTimer: 0,
    patrolPoints: [
      new THREE.Vector3(-22, 0, -14),
      new THREE.Vector3(0, 0, -12),
      new THREE.Vector3(24, 0, -10),
      new THREE.Vector3(24, 0, 14),
      new THREE.Vector3(-22, 0, 14),
    ],
    patrolIndex: 0,
    baseSpeed: 3.4 * speedMult,
    chaseSpeed: 6.35 * speedMult,
    sawArm,
    lastCueTime: 0,
  };

  // =========================================================================
  // 3. CRIMSON HUMAN-HEADED GREAT WHITE SHARK (~3.5m)
  // =========================================================================
  const sharkGroup = new THREE.Group();
  const sharkBodyGeo = new THREE.CylinderGeometry(0.68, 0.25, 2.7, 12);
  const sharkBody = new THREE.Mesh(sharkBodyGeo, sharkSkinMat);
  sharkBody.rotation.x = Math.PI / 2;
  sharkBody.scale.set(1, 1, 0.85);
  sharkGroup.add(sharkBody);

  // Dorsal Fin & Pectoral Fins
  const dorsalFinGeo = new THREE.ConeGeometry(0.32, 1.15, 4);
  const dorsalFin = new THREE.Mesh(dorsalFinGeo, sharkSkinMat);
  dorsalFin.position.set(0, 0.88, -0.1);
  dorsalFin.rotation.x = -0.35;
  sharkGroup.add(dorsalFin);

  const pecGeo = new THREE.BoxGeometry(1.1, 0.08, 0.52);
  [-0.75, 0.75].forEach((px) => {
    const fin = new THREE.Mesh(pecGeo, sharkSkinMat);
    fin.position.set(px, -0.18, 0.3);
    fin.rotation.z = px > 0 ? -0.35 : 0.35;
    sharkGroup.add(fin);
  });

  // Thrashing Tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0, -1.35);
  const tailGeo = new THREE.ConeGeometry(0.45, 1.05, 4);
  const tailFin = new THREE.Mesh(tailGeo, bloodRedMat);
  tailFin.rotation.x = Math.PI / 2;
  tailFin.scale.set(0.25, 1, 1.3);
  tailFin.position.z = -0.45;
  tailGroup.add(tailFin);
  sharkGroup.add(tailGroup);

  // Pale-Red Grotesque Human Head fused to snout
  const sharkHead = new THREE.Group();
  const sHeadGeo = new THREE.SphereGeometry(0.68, 12, 10);
  const sHeadMat = new THREE.MeshStandardMaterial({ color: 0xa64b4e, roughness: 0.42 });
  const sHead = new THREE.Mesh(sHeadGeo, sHeadMat);
  sHead.scale.set(0.95, 1.05, 1.18);
  sharkHead.add(sHead);

  [-0.25, 0.25].forEach((ex) => {
    const e = new THREE.Mesh(pupilGeo, blackEyeMat);
    e.scale.setScalar(1.8);
    e.position.set(ex, 0.2, 0.65);
    sharkHead.add(e);
  });

  const sJaw = new THREE.Mesh(mawGeo, blackEyeMat);
  sJaw.scale.set(0.9, 0.85, 0.65);
  sJaw.position.set(0, -0.22, 0.56);
  sharkHead.add(sJaw);

  for (let t = -3; t <= 3; t++) {
    const st = new THREE.Mesh(toothGeo, teethMat);
    st.rotation.x = Math.PI;
    st.position.set(t * 0.085, -0.02, 0.72);
    sharkHead.add(st);
  }
  sharkHead.position.set(0, 0.08, 1.45);
  sharkGroup.add(sharkHead);
  sharkGroup.position.set(16, 0.55, -72);
  disposables.push(sharkBodyGeo, dorsalFinGeo, pecGeo, tailGeo, sHeadGeo, sHeadMat);

  const sharkEntity: MonsterEntity = {
    type: 'shark',
    name: 'Cá Mập Trắng Đầu Người Màu Đỏ',
    group: sharkGroup,
    headGroup: sharkHead,
    position: new THREE.Vector3(16, 0.55, -72),
    velocity: new THREE.Vector3(),
    stunTimer: 0,
    alertTarget: null,
    alertTimer: 0,
    patrolPoints: [
      new THREE.Vector3(24, 0.55, -72),
      new THREE.Vector3(-24, 0.55, -72),
      new THREE.Vector3(-24, 0.55, -96),
      new THREE.Vector3(24, 0.55, -96),
      new THREE.Vector3(0, 0.55, -52),
    ],
    patrolIndex: 0,
    baseSpeed: 4.5 * speedMult,
    chaseSpeed: 6.9 * speedMult,
    tailGroup,
    breachPhase: 0,
    lastCueTime: 0,
  };

  return {
    monsters: [eelEntity, nurseEntity, sharkEntity],
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
