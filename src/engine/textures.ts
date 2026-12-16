import * as THREE from 'three';

export interface ProceduralTextureSet {
  bambooAlbedo: THREE.CanvasTexture;
  bambooBump: THREE.CanvasTexture;
  thatchAlbedo: THREE.CanvasTexture;
  tinAlbedo: THREE.CanvasTexture;
  tinBump: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  terrainAlbedo: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Woven Bamboo / Ikra Wall Texture
  const [bCanvas, bCtx] = makeCanvas(256);
  const [bBumpCanvas, bBumpCtx] = makeCanvas(256);
  bCtx.fillStyle = '#b49a73';
  bCtx.fillRect(0, 0, 256, 256);
  bBumpCtx.fillStyle = '#707070';
  bBumpCtx.fillRect(0, 0, 256, 256);

  const strip = 16;
  for (let y = 0; y < 256; y += strip) {
    for (let x = 0; x < 256; x += strip) {
      const over = ((x / strip + y / strip) | 0) % 2 === 0;
      const shade = ((x * 13 + y * 7) % 20) - 10;
      bCtx.fillStyle = over
        ? `rgb(${184 + shade}, ${157 + shade}, ${116 + shade})`
        : `rgb(${156 + shade}, ${130 + shade}, ${94 + shade})`;
      bCtx.fillRect(x + 1, y + 1, strip - 2, strip - 2);

      bBumpCtx.fillStyle = over ? '#d8d8d8' : '#8a8a8a';
      bBumpCtx.fillRect(x + 1, y + 1, strip - 2, strip - 2);
    }
  }
  const bambooAlbedo = configureTexture(bCanvas, true, 2, 2, aniso);
  const bambooBump = configureTexture(bBumpCanvas, false, 2, 2, aniso);

  // 2. Weathered Thatch Roof
  const [tCanvas, tCtx] = makeCanvas(256);
  tCtx.fillStyle = '#6f5a3c';
  tCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 41) % 256;
    const len = 10 + (i % 18);
    const v = (i % 35) - 15;
    tCtx.strokeStyle = `rgb(${110 + v}, ${91 + v}, ${59 + v})`;
    tCtx.lineWidth = 1.5;
    tCtx.beginPath();
    tCtx.moveTo(x, y);
    tCtx.lineTo(x + ((i % 5) - 2), y + len);
    tCtx.stroke();
  }
  const thatchAlbedo = configureTexture(tCanvas, true, 3, 2, aniso);

  // 3. Corrugated Tin Roof (with weathering & subtle rust)
  const [tinCanvas, tinCtx] = makeCanvas(256);
  const [tinBumpCanvas, tinBumpCtx] = makeCanvas(256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 32) * 0.5 + 0.5;
    const base = Math.round(95 + wave * 42);
    tinCtx.fillStyle = `rgb(${base - 8}, ${base}, ${base + 4})`;
    tinCtx.fillRect(x, 0, 1, 256);
    const bVal = Math.round(70 + wave * 165);
    tinBumpCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
    tinBumpCtx.fillRect(x, 0, 1, 256);
  }
  // Weathering patches
  for (let i = 0; i < 42; i++) {
    const rx = (i * 97) % 240;
    const ry = (i * 59) % 240;
    tinCtx.fillStyle = i % 3 === 0 ? 'rgba(116, 67, 46, 0.24)' : 'rgba(64, 82, 62, 0.18)';
    tinCtx.fillRect(rx, ry, 14 + (i % 18), 10 + (i % 16));
  }
  const tinAlbedo = configureTexture(tinCanvas, true, 3, 2, aniso);
  const tinBump = configureTexture(tinBumpCanvas, false, 3, 2, aniso);

  // 4. Moss-Draped Khasi Slate Stone
  const [sCanvas, sCtx] = makeCanvas(256);
  sCtx.fillStyle = '#5c6266';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 320; i++) {
    const x = (i * 53) % 256;
    const y = (i * 89) % 256;
    const w = 12 + (i % 24);
    const h = 8 + (i % 14);
    sCtx.fillStyle =
      i % 5 === 0
        ? 'rgba(72, 102, 58, 0.45)'
        : i % 2 === 0
          ? 'rgba(110, 116, 120, 0.35)'
          : 'rgba(58, 63, 66, 0.4)';
    sCtx.fillRect(x, y, w, h);
  }
  const stoneAlbedo = configureTexture(sCanvas, true, 2, 2, aniso);

  // 5. Terrain Micro-Relief Albedo & Bump
  const [gaCanvas, gaCtx] = makeCanvas(512);
  gaCtx.fillStyle = '#dde5d7';
  gaCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = (i * 197) % 512;
    const y = (i * 283) % 512;
    const shade = 195 + ((i * 29) % 40);
    gaCtx.fillStyle = i % 2 === 0
      ? `rgba(${shade - 18}, ${shade + 6}, ${shade - 20}, 0.24)`
      : `rgba(${shade + 8}, ${shade + 6}, ${shade - 4}, 0.2)`;
    gaCtx.beginPath();
    gaCtx.ellipse(x, y, 2.5, 5.5, (i % 6) * 0.4, 0, Math.PI * 2);
    gaCtx.fill();
  }
  const terrainAlbedo = configureTexture(gaCanvas, true, 28, 28, aniso);

  const [gCanvas, gCtx] = makeCanvas(256);
  gCtx.fillStyle = '#808080';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 131) % 256;
    const y = (i * 193) % 256;
    const v = 75 + (i % 105);
    gCtx.fillStyle = `rgb(${v},${v},${v})`;
    gCtx.fillRect(x, y, 2, 2);
  }
  const terrainBump = configureTexture(gCanvas, false, 32, 32, aniso);

  // 6. Soft Radial Contact Shadow Disc
  const [cCanvas, cCtx] = makeCanvas(128);
  const grad = cCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(6, 10, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 10, 14, 0.34)');
  grad.addColorStop(1, 'rgba(6, 10, 14, 0.0)');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, 128, 128);
  const contactShadowTex = new THREE.CanvasTexture(cCanvas);
  contactShadowTex.colorSpace = THREE.SRGBColorSpace;
  contactShadowTex.needsUpdate = true;

  return {
    bambooAlbedo,
    bambooBump,
    thatchAlbedo,
    tinAlbedo,
    tinBump,
    stoneAlbedo,
    terrainAlbedo,
    terrainBump,
    contactShadowTex,
    dispose: () => {
      bambooAlbedo.dispose();
      bambooBump.dispose();
      thatchAlbedo.dispose();
      tinAlbedo.dispose();
      tinBump.dispose();
      stoneAlbedo.dispose();
      terrainAlbedo.dispose();
      terrainBump.dispose();
      contactShadowTex.dispose();
    },
  };
}
