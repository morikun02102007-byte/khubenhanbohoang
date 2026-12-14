import * as THREE from 'three';

export interface ProceduralTextures {
  hospitalTile: THREE.CanvasTexture;
  hospitalWall: THREE.CanvasTexture;
  rustMetal: THREE.CanvasTexture;
  forestGround: THREE.CanvasTexture;
  courtyardAsphalt: THREE.CanvasTexture;
  floodWater: THREE.CanvasTexture;
  pineBark: THREE.CanvasTexture;
  pineNeedles: THREE.CanvasTexture;
  eelSkin: THREE.CanvasTexture;
  nurseUniform: THREE.CanvasTexture;
  sharkSkin: THREE.CanvasTexture;
  bloodSplatter: THREE.CanvasTexture;
  paperMap: THREE.CanvasTexture;
  paperMapCanvas: HTMLCanvasElement;
  signs: Record<string, THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createHospitalTile(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#474c48';
  ctx.fillRect(0, 0, 512, 512);

  const tiles = 4;
  const step = 512 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const shade = 62 + ((x * 7 + y * 13) % 18);
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade - 2})`;
      ctx.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);

      // Grime patches
      ctx.fillStyle = 'rgba(20, 22, 18, 0.25)';
      ctx.beginPath();
      ctx.arc(x * step + 64, y * step + 64, 24 + ((x + y) % 3) * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cracks and dried stains
  ctx.strokeStyle = 'rgba(15, 15, 15, 0.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    let cx = (i * 97) % 512;
    let cy = (i * 151) % 512;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += Math.sin(i * 3 + s) * 25;
      cy += Math.cos(i * 5 + s) * 25;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  return finalizeTexture(c, anisotropy, 6, 6);
}

function createHospitalWall(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Upper peeling paint
  ctx.fillStyle = '#5a6058';
  ctx.fillRect(0, 0, 512, 300);
  // Lower institutional green wainscoting
  ctx.fillStyle = '#2d3b34';
  ctx.fillRect(0, 300, 512, 212);
  ctx.fillStyle = '#1c2420';
  ctx.fillRect(0, 294, 512, 10);

  // Mold & water damage
  for (let i = 0; i < 65; i++) {
    const x = (i * 73) % 512;
    const y = (i * 41) % 512;
    const r = 12 + (i % 28);
    ctx.fillStyle = i % 5 === 0 ? 'rgba(65, 12, 12, 0.22)' : 'rgba(18, 22, 18, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical grime streaks
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = 'rgba(12, 14, 12, 0.18)';
    ctx.fillRect((i * 37) % 512, 40 + (i % 100), 3 + (i % 5), 140 + (i % 120));
  }
  return finalizeTexture(c, anisotropy, 2, 1);
}

function createRustMetal(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#313538';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    const x = (i * 53) % 512;
    const y = (i * 89) % 512;
    const r = 8 + (i % 34);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 42, 18, 0.32)' : 'rgba(20, 22, 24, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rivets & seam lines
  ctx.strokeStyle = 'rgba(12, 12, 12, 0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 504, 504);
  return finalizeTexture(c, anisotropy, 1, 1);
}

function createForestGround(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#1b2016';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 450; i++) {
    const x = (i * 113) % 512;
    const y = (i * 197) % 512;
    const w = 4 + (i % 14);
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(34, 46, 26, 0.45)' : i % 3 === 1 ? 'rgba(42, 32, 22, 0.45)' : 'rgba(12, 15, 10, 0.4)';
    ctx.fillRect(x, y, w, w);
  }
  return finalizeTexture(c, anisotropy, 24, 24);
}

function createCourtyardAsphalt(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#252729';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 600; i++) {
    const x = (i * 67) % 512;
    const y = (i * 109) % 512;
    const v = 25 + (i % 30);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(x, y, 3, 3);
  }
  // Cracked lines
  ctx.strokeStyle = 'rgba(8, 8, 8, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(130, 180);
  ctx.lineTo(110, 360);
  ctx.lineTo(240, 512);
  ctx.stroke();
  return finalizeTexture(c, anisotropy, 10, 10);
}

function createFloodWater(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#091518';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    const x = (i * 83) % 512;
    const y = (i * 131) % 512;
    ctx.strokeStyle = i % 7 === 0 ? 'rgba(110, 18, 22, 0.28)' : 'rgba(35, 78, 88, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 22 + (i % 25), 6 + (i % 8), 0.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  return finalizeTexture(c, anisotropy, 8, 8);
}

function createPineBark(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#291d14';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1c120c' : '#3a291d';
    ctx.fillRect((i * 19) % 256, (i * 37) % 256, 6, 42);
  }
  return finalizeTexture(c, anisotropy, 1, 2);
}

function createPineNeedles(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#112217';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1a3423' : '#0b1810';
    ctx.fillRect((i * 23) % 256, (i * 41) % 256, 8, 12);
  }
  return finalizeTexture(c, anisotropy, 2, 2);
}

function createEelSkin(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#1a1f1c';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 18) {
    ctx.fillStyle = y % 36 === 0 ? 'rgba(40, 52, 46, 0.4)' : 'rgba(8, 10, 9, 0.55)';
    ctx.fillRect(0, y, 512, 10);
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(130, 140, 125, 0.16)';
    ctx.beginPath();
    ctx.arc((i * 71) % 512, (i * 113) % 512, 10 + (i % 14), 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, anisotropy, 2, 2);
}

function createNurseUniform(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#a3a098';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(115, 10, 14, 0.55)' : 'rgba(42, 38, 32, 0.35)';
    ctx.beginPath();
    ctx.arc((i * 61) % 512, (i * 97) % 512, 10 + (i % 32), 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, anisotropy, 1, 1);
}

function createSharkSkin(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#6e1116';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(155, 22, 28, 0.4)' : 'rgba(38, 6, 8, 0.45)';
    ctx.fillRect((i * 43) % 512, (i * 67) % 512, 26, 6);
  }
  return finalizeTexture(c, anisotropy, 2, 2);
}

function createBloodSplatter(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(115, 8, 12, 0.85)';
  ctx.beginPath();
  ctx.arc(128, 128, 52, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const dist = 42 + ((i * 19) % 62);
    ctx.fillStyle = 'rgba(95, 6, 10, 0.78)';
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * dist, 128 + Math.sin(a) * dist, 4 + (i % 12), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createSignTexture(text: string, bg: string, fg: string, anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = fg;
  ctx.font = 'bold 34px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  // Grime overlay
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let i = 0; i < 18; i++) {
    ctx.fillRect((i * 47) % 512, (i * 29) % 128, 14, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function updatePaperMapCanvas(
  canvas: HTMLCanvasElement,
  tex: THREE.CanvasTexture,
  playerX: number,
  playerZ: number,
  playerYaw: number,
  generators: [boolean, boolean, boolean],
  hasKey: boolean
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Aged parchment paper
  ctx.fillStyle = '#d4c49c';
  ctx.fillRect(0, 0, 512, 512);

  // Paper wear & blood smudges
  ctx.fillStyle = 'rgba(105, 82, 48, 0.25)';
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillRect(0, 488, 512, 24);
  ctx.fillStyle = 'rgba(120, 14, 14, 0.28)';
  ctx.beginPath();
  ctx.arc(410, 415, 36, 0, Math.PI * 2);
  ctx.fill();

  const worldToMap = (wx: number, wz: number): [number, number] => [
    256 + (wx / 150) * 230,
    256 + (wz / 150) * 230,
  ];

  // Grid lines
  ctx.strokeStyle = 'rgba(55, 45, 32, 0.22)';
  ctx.lineWidth = 1;
  for (let g = -100; g <= 100; g += 50) {
    const [mx, my] = worldToMap(g, g);
    ctx.beginPath();
    ctx.moveTo(mx, 20);
    ctx.lineTo(mx, 492);
    ctx.moveTo(20, my);
    ctx.lineTo(492, my);
    ctx.stroke();
  }

  // Zones outlines
  const drawZone = (x1: number, z1: number, x2: number, z2: number, label: string, color: string) => {
    const [mx1, my1] = worldToMap(x1, z1);
    const [mx2, my2] = worldToMap(x2, z2);
    ctx.fillStyle = color;
    ctx.fillRect(mx1, my1, mx2 - mx1, my2 - my1);
    ctx.strokeStyle = '#33291e';
    ctx.lineWidth = 2;
    ctx.strokeRect(mx1, my1, mx2 - mx1, my2 - my1);
    ctx.fillStyle = '#241c14';
    ctx.font = 'bold 14px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, (mx1 + mx2) / 2, (my1 + my2) / 2);
  };

  drawZone(-45, -110, 45, -42, 'NHÀ XÁC & HẦM NGẬP', 'rgba(40, 70, 75, 0.28)');
  drawZone(-36, -34, 36, 28, 'BỆNH VIỆN TRUNG TÂM', 'rgba(70, 62, 50, 0.26)');
  drawZone(48, 30, 96, 80, 'TRẠM BIẾN ÁP', 'rgba(110, 72, 24, 0.25)');
  drawZone(-24, 96, 24, 126, 'CỔNG CHÍNH', 'rgba(115, 24, 24, 0.25)');

  // Generators
  const genPositions: [number, number, string][] = [
    [-24, -18, 'MP1'],
    [22, -88, 'MP2'],
    [72, 55, 'MP3'],
  ];
  genPositions.forEach(([gx, gz, tag], idx) => {
    const [mx, my] = worldToMap(gx, gz);
    ctx.fillStyle = generators[idx] ? '#15803d' : '#b91c1c';
    ctx.beginPath();
    ctx.arc(mx, my, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(tag, mx, my + 3);
  });

  // Master key marker if not collected yet
  if (!hasKey) {
    const [kx, ky] = worldToMap(-28, -86);
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('CHÌA KHÓA', kx, ky - 10);
    ctx.beginPath();
    ctx.arc(kx, ky, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player arrow
  const [px, py] = worldToMap(playerX, playerZ);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-playerYaw);
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(8, 9);
  ctx.lineTo(0, 5);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Header
  ctx.fillStyle = '#241c14';
  ctx.font = 'bold 16px "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SƠ ĐỒ KHU BỆNH ÁN', 22, 34);

  tex.needsUpdate = true;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const [paperMapCanvas] = makeCanvas(512, 512);
  const paperMap = new THREE.CanvasTexture(paperMapCanvas);
  paperMap.colorSpace = THREE.SRGBColorSpace;
  paperMap.anisotropy = anisotropy;

  const signs: Record<string, THREE.CanvasTexture> = {
    exit: createSignTexture('LỐI THOÁT HIỂM', '#0b2f1c', '#4ade80', anisotropy),
    isolation: createSignTexture('KHU CÁCH LY ĐẶC BIỆT', '#3b0a0a', '#fca5a5', anisotropy),
    restricted: createSignTexture('CẤM PHẬN SỰ MIỄN VÀO', '#271a08', '#fbbf24', anisotropy),
    morgue: createSignTexture('NHÀ XÁC — HẦM NGẦM', '#131d22', '#94a3b8', anisotropy),
    substation: createSignTexture('TRẠM BIẾN ÁP ĐIỆN CAO THẾ', '#2e1f05', '#facc15', anisotropy),
    gate: createSignTexture('CỔNG CHÍNH', '#240707', '#f87171', anisotropy),
  };

  const textures: ProceduralTextures = {
    hospitalTile: createHospitalTile(anisotropy),
    hospitalWall: createHospitalWall(anisotropy),
    rustMetal: createRustMetal(anisotropy),
    forestGround: createForestGround(anisotropy),
    courtyardAsphalt: createCourtyardAsphalt(anisotropy),
    floodWater: createFloodWater(anisotropy),
    pineBark: createPineBark(anisotropy),
    pineNeedles: createPineNeedles(anisotropy),
    eelSkin: createEelSkin(anisotropy),
    nurseUniform: createNurseUniform(anisotropy),
    sharkSkin: createSharkSkin(anisotropy),
    bloodSplatter: createBloodSplatter(anisotropy),
    paperMap,
    paperMapCanvas,
    signs,
    dispose: () => {
      textures.hospitalTile.dispose();
      textures.hospitalWall.dispose();
      textures.rustMetal.dispose();
      textures.forestGround.dispose();
      textures.courtyardAsphalt.dispose();
      textures.floodWater.dispose();
      textures.pineBark.dispose();
      textures.pineNeedles.dispose();
      textures.eelSkin.dispose();
      textures.nurseUniform.dispose();
      textures.sharkSkin.dispose();
      textures.bloodSplatter.dispose();
      textures.paperMap.dispose();
      Object.values(textures.signs).forEach((s) => s.dispose());
    },
  };

  return textures;
}
