/**
 * Taipei101Shen — 3D 互動臺北101 跨年煙火與祈福天燈核心主程式
 * 使用 Three.js + OrbitControls + UnrealBloomPass
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { audioEngine } from './audio.js';
import { initMascot, resetMascotPosition } from './mascot.js';
import { initCaptureStudio } from './capture.js';

// ========================================================
// 狀態設定與臺北101 主題色盤
// ========================================================
const THEMES = {
  classic: {
    name: '翡翠經典',
    bgHex: 0x050b18,
    fogHex: 0x050b18,
    lights: [0x00f5d4, 0xffd166, 0x38d9a9, 0x4ea8de, 0xff9f1c],
    towerColors: [0x0d4f52, 0x105b5e, 0x13676a, 0x167376, 0x197f82, 0x1c8b8e, 0x20979a, 0x25a4a7],
    spireColor: 0xffd166,
    bloomStrength: 0.76
  },
  neon: {
    name: '賽博信義',
    bgHex: 0x070417,
    fogHex: 0x070417,
    lights: [0xff007f, 0x00f5d4, 0x9b5de5, 0x00bbf9, 0xfee440],
    towerColors: [0x141b41, 0x18224f, 0x1d295e, 0x22306e, 0x27377d, 0x2c3f8d, 0x32479e, 0x3950b0],
    spireColor: 0x00f5d4,
    bloomStrength: 1.02
  },
  aurora: {
    name: '極光藍調',
    bgHex: 0x041220,
    fogHex: 0x041220,
    lights: [0x72efdd, 0x64dfdf, 0x80ffdb, 0xcaf0f8, 0x48bfe3],
    towerColors: [0x0f3b54, 0x134866, 0x185678, 0x1d648a, 0x23739d, 0x2982b0, 0x3192c4, 0x3ba3d8],
    spireColor: 0xcaf0f8,
    bloomStrength: 0.86
  },
  candy: {
    name: '璀璨跨年',
    bgHex: 0x140718,
    fogHex: 0x140718,
    lights: [0xff4d6d, 0xffd166, 0xff8fab, 0xc8b6ff, 0xff9f1c],
    towerColors: [0x3b1f3b, 0x472547, 0x542b54, 0x613261, 0x6e396e, 0x7c407c, 0x8a488a, 0x995199],
    spireColor: 0xffb3c6,
    bloomStrength: 0.88
  }
};

const DEFAULT_TEXT_FIREWORKS = [
  { id: 'fw-1', text: 'TAIPEI 101', color: '#00f5d4', selected: true, isCustom: false },
  { id: 'fw-2', text: '新年快樂', color: '#ff6b8b', selected: true, isCustom: false },
  { id: 'fw-3', text: '臺灣加油', color: '#ffe066', selected: false, isCustom: false },
  { id: 'fw-4', text: '節節高升', color: '#ffb74d', selected: false, isCustom: false },
  { id: 'fw-5', text: '平安順心', color: '#80ffdb', selected: false, isCustom: false },
  { id: 'fw-6', text: '快樂鯉魚秋老虎', color: '#e0aaff', selected: true, isCustom: false }
];

const DEFAULT_TPAD_FACES = [
  { label: '正面', text: '成為快樂神\n不再只是夢想', vertical: true, color: 'white', enabled: true },
  { label: '右面', text: '新年快樂\n萬事如意', vertical: true, color: 'gold', enabled: true },
  { label: '背面', text: 'TAIPEI\n101', vertical: true, color: 'cyan', enabled: true },
  { label: '左面', text: '臺灣加油\n平安順心', vertical: true, color: 'pink', enabled: true }
];

const state = {
  selectedOrnament: 'view',
  selectedWishTheme: 'gold',
  theme: 'classic',
  lightMode: 'twinkle',
  starLevel: 2, // 0: 關閉, 1: 微光, 2: 璀璨
  lanternsEnabled: true,
  autoRotate: true,
  autoTextFireworks: false,
  autoShowFireworks: false,
  starMagicTime: 0,
  activeTpadFace: 0,
  tpadFaces: DEFAULT_TPAD_FACES.map((f) => ({ ...f })),
  placedOrnaments: [],
  wishLanterns: [],
  damperBabies: [],
  wishes: [],
  textFireworkPresets: DEFAULT_TEXT_FIREWORKS.map((item) => ({ ...item }))
};

let autoFwTimer = null;
let autoFwPlayCursor = 0;
let autoShowTimer = null;
let autoShowStep = 0;

// 跨年超繽紛七彩煙火高飽和色盤
const FESTIVE_FW_COLORS = [
  0xff2e63, 0xff9f1c, 0xffe066, 0x00f5d4,
  0x00bbf9, 0x9b5de5, 0xff6bd6, 0x80ffdb, 0xff595e
];

const WISH_LANTERN_THEMES = {
  gold: { bg1: '#fff3c4', bg2: '#f4a236', border: '#ffe58f', text: '#3d1e00', glow: 0xffb703 },
  red: { bg1: '#ff9ebb', bg2: '#c9184a', border: '#ffd166', text: '#fff8eb', glow: 0xff4d6d },
  cyan: { bg1: '#caf0f8', bg2: '#0077b6', border: '#72efdd', text: '#ffffff', glow: 0x00f5d4 },
  pink: { bg1: '#ffe5ec', bg2: '#ff5d8f', border: '#fff0f3', text: '#4a081c', glow: 0xff8fab }
};

// 臺北101 八節幾何常數
const TOWER_TIERS = Array.from({ length: 8 }, (_, i) => ({
  index: i,
  yBottom: 1.65 + i * 0.75,
  yCenter: 1.65 + i * 0.75 + 0.375,
  height: 0.75,
  bottomHalfW: 0.76 - i * 0.012,
  topHalfW: 0.90 - i * 0.012
}));

// Three.js 核心變數
let scene, camera, renderer, composer, bloomPass, controls;
let towerGroup, towerTierMeshes = [], facadeLights = [], topSpireGroup, topSpireLight;
let tpadDisplays = [];
let starfieldPoints;
let fireworks = [];
let spiralRockets = [];
let textFireworks = [];
let magicBursts = [];
let skyLanternGroup = null;
let skyLanternList = [];
let trafficCars = [];
let pedestrians = [];
let lanternOrbitAngle = 0;
let lanternTrailAccum = 0;
let studioController = null;

// 鏡頭平滑轉向目標（用於切換 T-Pad 四面分頁時自動轉正面向該面）
let camAnimTargetPos = null;
let camAnimTargetLook = null;

function focusCameraOnTowerFace(faceIdx) {
  const dist = 17.2;
  const y = 6.2;
  // 0: 正面(+Z), 1: 右面(+X), 2: 背面(-Z), 3: 左面(-X)
  const angles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const ang = angles[faceIdx % 4];
  camAnimTargetPos = new THREE.Vector3(Math.sin(ang) * dist, y, Math.cos(ang) * dist);
  camAnimTargetLook = new THREE.Vector3(0, 4.9, 0);
  // 編輯該面時自動暫停旋轉，避免畫面轉走看不清剛打的字
  if (state.autoRotate) {
    state.autoRotate = false;
    document.getElementById('btn-rotate')?.classList.remove('active');
  }
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const clock = new THREE.Clock();

let pointerDownPos = { x: 0, y: 0 };
let toastTimer = null;

// ========================================================
// 工具函式：發光粒子貼圖、101 帷幕貼圖、周邊大樓夜景窗燈貼圖
// ========================================================
function createGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.3, 'rgba(255, 255, 255, 0.8)');
  gradient.addColorStop(0.7, 'rgba(255, 255, 255, 0.2)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

/** 產生臺北101 玻璃帷幕窗格貼圖 */
function createCurtainWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#d8f3f0';
  ctx.fillRect(0, 0, 256, 128);

  const rows = 8;
  const cols = 10;
  const rowH = 128 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = (r * 7 + c * 13) % 5 === 0;
      ctx.fillStyle = lit ? 'rgba(255, 240, 195, 0.92)' : 'rgba(180, 225, 228, 0.55)';
      ctx.fillRect(c * colW + 2, r * rowH + 2, colW - 4, rowH - 4);
    }
    ctx.fillStyle = 'rgba(10, 28, 38, 0.72)';
    ctx.fillRect(0, r * rowH, 256, 2.2);
  }

  for (let c = 0; c <= cols; c++) {
    ctx.fillStyle = c === 0 || c === cols || c === cols / 2
      ? 'rgba(12, 30, 42, 0.85)'
      : 'rgba(20, 45, 58, 0.45)';
    ctx.fillRect(c * colW - 1, 0, 2.2, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 產生信義區摩天商辦低調寫實夜景玻璃帷幕窗燈貼圖（512×512 細密格紋、低亮不搶眼） */
function createOfficeWindowTexture(tint = '#0c1524', warmRatio = 0.55, seed = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // 深邃暮夜玻璃底色
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 512, 512);

  const rows = 28;
  const cols = 18;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  for (let r = 0; r < rows; r++) {
    // 每 7 層一道機械層暗帶（真實摩天大樓特徵）
    const isMechFloor = r % 7 === 0;
    for (let c = 0; c < cols; c++) {
      if (isMechFloor) {
        ctx.fillStyle = 'rgba(7, 12, 22, 0.92)';
      } else {
        const hash = Math.abs(Math.sin((r + 1) * 12.9898 + (c + 1) * 78.233 + seed * 37.719) * 43758.5453) % 1;
        if (hash < 0.34) {
          // 寫實都會微弱辦公窗燈火（低調清晰、絕不刺眼）
          const isWarm = hash < 0.34 * warmRatio;
          ctx.fillStyle = isWarm
            ? `rgba(255, 224, 158, ${0.42 + hash * 0.9})`
            : `rgba(176, 218, 252, ${0.36 + hash * 0.85})`;
        } else {
          ctx.fillStyle = 'rgba(20, 34, 56, 0.7)';
        }
      }
      ctx.fillRect(c * colW + 3, r * rowH + 3.5, colW - 6, rowH - 7);
    }
    // 水平樓板深色結構樑
    ctx.fillStyle = 'rgba(5, 10, 18, 0.88)';
    ctx.fillRect(0, r * rowH, 512, 3);
  }

  // 垂直帷幕鋁料細柱
  for (let c = 0; c <= cols; c++) {
    ctx.fillStyle = c % 3 === 0 ? 'rgba(6, 12, 22, 0.85)' : 'rgba(10, 18, 30, 0.55)';
    ctx.fillRect(c * colW, 0, c % 3 === 0 ? 3 : 1.5, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const glowTexture = createGlowTexture();
const curtainWallTexture = createCurtainWallTexture();
const officeTexBlue = createOfficeWindowTexture('#0b1422', 0.48, 1);
const officeTexWarm = createOfficeWindowTexture('#0e1624', 0.72, 2);
const officeTexSilver = createOfficeWindowTexture('#0d1726', 0.35, 3);

/** 顯示頂部即時提示訊息 */
function showToast(message) {
  const toast = document.getElementById('toast-message');
  const textEl = document.getElementById('toast-text');
  if (!toast || !textEl) return;

  textEl.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 3200);
}

/** 更新裝飾品數量顯示 */
function updateOrnamentCount() {
  const el = document.getElementById('ornament-count');
  if (el) {
    el.textContent = `${state.placedOrnaments.length} 個`;
  }
}

// ========================================================
// 初始化 Three.js 場景
// ========================================================
function initScene() {
  const container = document.getElementById('canvas-container');
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(THEMES.classic.bgHex);
  scene.fog = new THREE.FogExp2(THEMES.classic.fogHex, 0.015);

  camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
  camera.position.set(0, 6.2, 17.8);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // 後處理輝光（UnrealBloomPass）
  composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    THEMES.classic.bloomStrength * 0.72,
    0.45,
    0.45
  );
  composer.addPass(bloomPass);

  // 軌道控制器
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.target.set(0, 4.9, 0);
  controls.minDistance = 5.2;
  controls.maxDistance = 42;
  controls.maxPolarAngle = Math.PI * 0.54;
  controls.minPolarAngle = Math.PI * 0.08;
  controls.autoRotate = state.autoRotate;
  controls.autoRotateSpeed = 0.6;

  // 環境與主光源
  const ambientLight = new THREE.AmbientLight(0x88b4dd, 0.78);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xfff5e0, 1.45);
  dirLight.position.set(10, 16, 12);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  scene.add(dirLight);

  const rimLight = new THREE.DirectionalLight(0x00f5d4, 0.75);
  rimLight.position.set(-10, 10, -9);
  scene.add(rimLight);

  // 建立場景元素（純淨臺北星空＋真實信義區地標天際線＋路燈車流與行人＋高仿真臺北101＋T-Pad 像素字＋祈福天燈）
  buildXinyiPlazaAndSkyline();
  buildStreetLife();
  buildStarfield();
  buildTaipei101();
  buildSkyLanternFleet();

  // 綁定畫布互動與視窗縮放事件
  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
  renderer.domElement.addEventListener('pointerup', onCanvasPointerUp);
  window.addEventListener('resize', onWindowResize);
}

// ========================================================
// 建構真實信義計畫區夜景廣場與周邊真實地標建築群
// 含：臺北南山廣場、臺北天空塔、富邦信義 A25、國泰置地廣場、遠雄金融中心、世貿一館、TICC、新光三越群落與 101 廣場 LOVE 雕塑
// ========================================================
function buildXinyiPlazaAndSkyline() {
  // 1. 信義計畫區夜景基座
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(28, 72),
    new THREE.MeshStandardMaterial({ color: 0x091120, roughness: 0.82, metalness: 0.22 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 101 廣場石材階梯基座（乾淨俐落、無任何發光大光圈）
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.14, 8.8),
    new THREE.MeshStandardMaterial({ color: 0x131d2e, roughness: 0.72, metalness: 0.18 })
  );
  plaza.position.y = 0.07;
  plaza.receiveShadow = true;
  scene.add(plaza);

  const plazaBorder = new THREE.Mesh(
    new THREE.BoxGeometry(9.05, 0.08, 9.05),
    new THREE.MeshStandardMaterial({ color: 0x1c293e, roughness: 0.8, metalness: 0.12 })
  );
  plazaBorder.position.y = 0.04;
  plazaBorder.receiveShadow = true;
  scene.add(plazaBorder);

  // 信義區井字大道（柏油深色路面＋雙向微光分隔虛線）
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x101826, roughness: 0.88, metalness: 0.1 });
  const laneLineMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.22 });
  [
    { w: 46, d: 1.05, x: 0, z: 5.5, horizontal: true },
    { w: 46, d: 1.05, x: 0, z: -5.5, horizontal: true },
    { w: 1.05, d: 46, x: 5.4, z: 0, horizontal: false },
    { w: 1.05, d: 46, x: -5.4, z: 0, horizontal: false }
  ].forEach((r) => {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), asphaltMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(r.x, 0.014, r.z);
    scene.add(road);

    const centerLine = new THREE.Mesh(
      new THREE.PlaneGeometry(r.horizontal ? r.w : 0.04, r.horizontal ? 0.04 : r.d),
      laneLineMat
    );
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.set(r.x, 0.018, r.z);
    scene.add(centerLine);
  });

  // 2. 臺北101 廣場真實 3D 立體《LOVE》雕塑（松智路側廣場空地，與阻尼寶寶錯開）
  buildLoveSculpture(-2.45, 0.14, 2.85);

  // 3. 真實信義計畫區周邊地標摩天大樓群
  // (A) 臺北南山廣場（微風南山，272m）：雙手合十祈禱尖斜頂造型，位於 101 東北側
  buildNanShanPlaza(7.5, -2.2);

  // (B) 臺北天空塔（The Sky Taipei，280m）：綠竹筍／雙重皺褶收尖造型，位於松智路北側
  buildSkyTaipei(4.2, -8.8);

  // (C) 富邦信義 A25 總部（266m）：優雅弧頂＋銀白垂直格柵，位於東北外圍
  buildFubonA25(10.6, -7.2);

  // (D) 國泰置地廣場（微風信義，212m）：雙階梯退縮塔頂＋發光冠框，位於西北側
  buildCathayLandmark(-5.6, -8.4);

  // (E) 遠雄金融中心（208m）：斜切鑽石冠頂，位於西側
  buildFargloryCenter(-8.8, -2.0);

  // (F) 臺北世貿一館（TWTC Hall 1）：標誌性方正階梯金字塔展館屋頂，位於西南側
  buildTWTC(-7.6, 5.6);

  // (G) 臺北國際會議中心（TICC）：斜面階梯劇場建築，位於南側
  buildTICC(-1.4, 9.4);

  // (H) 新光三越信義新天地（A4/A8/A9/A11）、遠百信義 A13 與周邊低調商辦群落
  const retailBlocks = [
    { x: 0.4, z: -9.8, w: 2.3, h: 2.25, d: 1.85, tex: officeTexWarm },
    { x: -2.5, z: -10.9, w: 2.1, h: 1.95, d: 1.8, tex: officeTexBlue },
    { x: 7.5, z: 3.6, w: 2.1, h: 2.05, d: 1.8, tex: officeTexWarm },
    { x: 10.4, z: 2.3, w: 2.2, h: 2.75, d: 2.0, tex: officeTexSilver },
    { x: 6.4, z: 8.8, w: 2.4, h: 2.35, d: 1.95, tex: officeTexWarm },
    { x: -11.0, z: 2.2, w: 2.0, h: 2.8, d: 1.9, tex: officeTexBlue },
    { x: 12.4, z: -1.8, w: 2.1, h: 3.1, d: 2.1, tex: officeTexSilver }
  ];

  const roofConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x0e1826,
    roughness: 0.78,
    metalness: 0.25
  });

  retailBlocks.forEach((b) => {
    const mat = createSubtleBuildingMat(b.tex, 0x3b4f69);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    mesh.position.set(b.x, b.h / 2, b.z);
    scene.add(mesh);

    // 寫實屋頂女兒牆與退縮機房（絕不使用發光色板）
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.04, 0.08, b.d + 0.04), roofConcreteMat);
    parapet.position.set(b.x, b.h + 0.03, b.z);
    scene.add(parapet);

    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.56, 0.24, b.d * 0.56), roofConcreteMat);
    penthouse.position.set(b.x, b.h + 0.14, b.z);
    scene.add(penthouse);
  });
}

/** 建立低調寫實夜景玻璃建築材質（帶微弱都會窗燈火、不觸發 Bloom 過曝） */
function createSubtleBuildingMat(tex, tintHex = 0x526d8a) {
  return new THREE.MeshStandardMaterial({
    color: tintHex,
    map: tex,
    emissive: 0x263c58,
    emissiveMap: tex,
    emissiveIntensity: 0.38,
    metalness: 0.48,
    roughness: 0.36
  });
}

/** 寫實深色鋼構框架／屋頂機房材質 */
const DARK_STEEL_MAT = new THREE.MeshStandardMaterial({
  color: 0x101a28,
  metalness: 0.65,
  roughness: 0.42
});

/** 臺北101 廣場真實 3D 立體《LOVE》公共藝術雕塑（Robert Indiana 經典雙層紅字＋傾斜 O） */
function buildLoveSculpture(x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = 0.52;

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.75, metalness: 0.15 });
  const redFrontMat = new THREE.MeshStandardMaterial({
    color: 0xd90429,
    emissive: 0x45000b,
    emissiveIntensity: 0.45,
    metalness: 0.32,
    roughness: 0.28
  });
  const silverSideMat = new THREE.MeshStandardMaterial({
    color: 0xb8c2d0,
    emissive: 0x1c2430,
    metalness: 0.72,
    roughness: 0.3
  });

  // 雙層花崗岩階梯底座
  const baseLower = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.56), stoneMat);
  baseLower.position.y = 0.04;
  const baseUpper = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.42), stoneMat);
  baseUpper.position.y = 0.12;
  group.add(baseLower, baseUpper);

  const depth = 0.24;
  const extrudeOpts = {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2
  };
  const letterMats = [redFrontMat, silverSideMat];

  // 輔助函式：建立 3D 擠出字母並置中深度
  const makeExtruded = (shape) => {
    const geo = new THREE.ExtrudeGeometry(shape, extrudeOpts);
    geo.translate(0, 0, -depth / 2);
    const mesh = new THREE.Mesh(geo, letterMats);
    mesh.castShadow = true;
    return mesh;
  };

  // --- 下排左：V ---
  const vShape = new THREE.Shape();
  vShape.moveTo(-0.18, 0.19);
  vShape.lineTo(-0.07, 0.19);
  vShape.lineTo(0.0, -0.06);
  vShape.lineTo(0.07, 0.19);
  vShape.lineTo(0.18, 0.19);
  vShape.lineTo(0.055, -0.19);
  vShape.lineTo(-0.055, -0.19);
  vShape.closePath();
  const meshV = makeExtruded(vShape);
  meshV.position.set(-0.21, 0.35, 0);
  group.add(meshV);

  // --- 下排右：E ---
  const eShape = new THREE.Shape();
  eShape.moveTo(-0.15, -0.19);
  eShape.lineTo(0.16, -0.19);
  eShape.lineTo(0.16, -0.105);
  eShape.lineTo(-0.04, -0.105);
  eShape.lineTo(-0.04, -0.038);
  eShape.lineTo(0.12, -0.038);
  eShape.lineTo(0.12, 0.042);
  eShape.lineTo(-0.04, 0.042);
  eShape.lineTo(-0.04, 0.105);
  eShape.lineTo(0.16, 0.105);
  eShape.lineTo(0.16, 0.19);
  eShape.lineTo(-0.15, 0.19);
  eShape.closePath();
  const meshE = makeExtruded(eShape);
  meshE.position.set(0.21, 0.35, 0);
  group.add(meshE);

  // --- 上排左：L ---
  const lShape = new THREE.Shape();
  lShape.moveTo(-0.15, -0.19);
  lShape.lineTo(0.16, -0.19);
  lShape.lineTo(0.16, -0.095);
  lShape.lineTo(-0.035, -0.095);
  lShape.lineTo(-0.035, 0.19);
  lShape.lineTo(-0.15, 0.19);
  lShape.closePath();
  const meshL = makeExtruded(lShape);
  meshL.position.set(-0.21, 0.74, 0);
  group.add(meshL);

  // --- 上排右：標誌性向右傾斜約 24 度的鏤空立體 O ---
  const oShape = new THREE.Shape();
  oShape.absellipse(0, 0, 0.185, 0.2, 0, Math.PI * 2, false, 0);
  const oHole = new THREE.Path();
  oHole.absellipse(0, 0, 0.082, 0.115, 0, Math.PI * 2, true, 0);
  oShape.holes.push(oHole);
  const meshO = makeExtruded(oShape);
  meshO.position.set(0.22, 0.75, 0);
  meshO.rotation.z = -0.42; // 經典向右傾斜角度
  group.add(meshO);

  // 柔和地面景觀投射小光點亮立體 LOVE 雕塑
  const spotLight = new THREE.PointLight(0xffe8d6, 0.9, 3.2);
  spotLight.position.set(0, 0.6, 0.55);
  group.add(spotLight);

  scene.add(group);
}

/** 臺北南山廣場（微風南山，272m）：寫實雙手合十祈禱尖頂＋結構鋼骨 */
function buildNanShanPlaza(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = -0.35;

  const glassMat = createSubtleBuildingMat(officeTexSilver, 0x4c6682);

  // 主塔身
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 3.65, 1.35), glassMat);
  body.position.y = 1.825;
  g.add(body);

  // 標誌性「雙手合十」內收尖斜頂
  const crownGeo = new THREE.CylinderGeometry(0.14, 1.04, 1.85, 4);
  crownGeo.rotateY(Math.PI / 4);
  crownGeo.scale(1.06, 1, 0.92);
  const crown = new THREE.Mesh(crownGeo, glassMat);
  crown.position.y = 3.65 + 0.925;
  g.add(crown);

  // 四角深色結構鋼柱
  [[-0.77, -0.67], [0.77, -0.67], [-0.77, 0.67], [0.77, 0.67]].forEach(([cx, cz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.68, 0.07), DARK_STEEL_MAT);
    col.position.set(cx, 1.84, cz);
    g.add(col);
  });

  // 頂部極細航空警示紅點
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b3b })
  );
  beacon.position.y = 5.56;
  g.add(beacon);

  // 微風南山鑽石低矮裙樓
  const podium = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.72, 1.85), glassMat);
  podium.position.set(-0.35, 0.36, 0.45);
  const podiumRoof = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.06, 1.89), DARK_STEEL_MAT);
  podiumRoof.position.set(-0.35, 0.73, 0.45);
  g.add(podium, podiumRoof);

  scene.add(g);
}

/** 臺北天空塔（The Sky Taipei，280m）：寫實綠竹筍螺旋皺褶建築（無刺眼色環） */
function buildSkyTaipei(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const mat = createSubtleBuildingMat(officeTexBlue, 0x436075);

  const segCount = 6;
  const segH = 0.88;
  for (let i = 0; i < segCount; i++) {
    const rBot = 0.96 - i * 0.1;
    const rTop = 0.86 - i * 0.11;
    const geo = new THREE.CylinderGeometry(rTop, rBot, segH, 4);
    geo.rotateY(Math.PI / 4 + i * 0.11);
    const seg = new THREE.Mesh(geo, mat);
    seg.position.y = segH / 2 + i * segH;
    g.add(seg);

    // 寫實深色金屬收邊環
    const frameRing = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop + 0.015, rTop + 0.015, 0.04, 4),
      DARK_STEEL_MAT
    );
    frameRing.rotation.y = Math.PI / 4 + i * 0.11;
    frameRing.position.y = (i + 1) * segH - 0.02;
    g.add(frameRing);
  }

  scene.add(g);
}

/** 富邦信義 A25 總部（266m）：寫實弧頂＋垂直金屬細肋 */
function buildFubonA25(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const mat = createSubtleBuildingMat(officeTexSilver, 0x4b627a);

  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.75, 1.45), mat);
  tower.position.y = 2.375;
  g.add(tower);

  // 優雅弧形玻璃屋頂
  const arch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.74, 1.45, 18, 1, false, 0, Math.PI),
    mat
  );
  arch.rotation.z = Math.PI / 2;
  arch.rotation.y = Math.PI / 2;
  arch.position.y = 4.75;
  g.add(arch);

  // 垂直細鋼骨肋條
  [-0.5, 0, 0.5].forEach((ox) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 4.76, 1.49), DARK_STEEL_MAT);
    fin.position.set(ox, 2.38, 0);
    g.add(fin);
  });

  scene.add(g);
}

/** 國泰置地廣場（微風信義，212m）：寫實雙階梯退縮塔頂 */
function buildCathayLandmark(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const mat = createSubtleBuildingMat(officeTexWarm, 0x445a73);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.9, 1.45), mat);
  lower.position.y = 1.45;
  const midTrim = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.07, 1.49), DARK_STEEL_MAT);
  midTrim.position.y = 2.9;

  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.15, 1.2), mat);
  upper.position.y = 2.9 + 0.575;
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.08, 1.24), DARK_STEEL_MAT);
  topTrim.position.y = 4.06;

  const penthouse = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 0.75), DARK_STEEL_MAT);
  penthouse.position.y = 4.22;

  g.add(lower, midTrim, upper, topTrim, penthouse);
  scene.add(g);
}

/** 遠雄金融中心（208m）：寫實斜切鑽石冠頂 */
function buildFargloryCenter(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const mat = createSubtleBuildingMat(officeTexBlue, 0x425b78);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.45, 1.45), mat);
  body.position.y = 1.725;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 1.5), DARK_STEEL_MAT);
  cornice.position.y = 3.46;

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.04, 0.72, 4), mat);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 3.45 + 0.36;

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.45, 6), DARK_STEEL_MAT);
  spire.position.y = 4.38;

  g.add(body, cornice, cap, spire);
  scene.add(g);
}

/** 臺北世貿一館（TWTC Hall 1）：寫實階梯展館大屋頂 */
function buildTWTC(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const wallMat = createSubtleBuildingMat(officeTexWarm, 0x3b4d63);

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 3.4), wallMat);
  base.position.y = 0.525;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.08, 3.48), DARK_STEEL_MAT);
  cornice.position.y = 1.06;

  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.35, 0.52, 4), DARK_STEEL_MAT);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 1.08 + 0.26;

  g.add(base, cornice, roof);
  scene.add(g);
}

/** 臺北國際會議中心（TICC）：寫實斜面階梯展館 */
function buildTICC(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const mat = createSubtleBuildingMat(officeTexSilver, 0x3d5166);

  const b1 = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.72, 2.2), mat);
  b1.position.y = 0.36;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 1.5), mat);
  b2.position.set(0, 0.95, 0.28);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.08, 1.56), DARK_STEEL_MAT);
  roof.position.set(0, 1.29, 0.28);

  g.add(b1, b2, roof);
  scene.add(g);
}

// ========================================================
// 信義區街道生氣元素：暖黃路燈、雙向車流（含臺灣小黃與公車）、散步與打卡行人
// ========================================================
function buildStreetLife() {
  buildStreetLamps();
  buildTrafficCars();
  buildPedestrians();
}

/** 1. 沿井字大道人行道整齊排列的暖黃現代路燈 */
function buildStreetLamps() {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a3545, metalness: 0.72, roughness: 0.35 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTexture,
    color: 0xffd080,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const poleGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.68, 6);
  const armGeo = new THREE.BoxGeometry(0.16, 0.02, 0.022);
  const headGeo = new THREE.BoxGeometry(0.085, 0.022, 0.045);
  const poolGeo = new THREE.PlaneGeometry(0.85, 0.85);

  const addLamp = (x, z, armDirX, armDirZ) => {
    const g = new THREE.Group();
    g.position.set(x, 0.02, z);

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 0.34;
    g.add(pole);

    const arm = new THREE.Mesh(armGeo, poleMat);
    if (armDirZ !== 0) arm.rotation.y = Math.PI / 2;
    arm.position.set(armDirX * 0.075, 0.66, armDirZ * 0.075);
    g.add(arm);

    const head = new THREE.Mesh(headGeo, bulbMat);
    if (armDirZ !== 0) head.rotation.y = Math.PI / 2;
    head.position.set(armDirX * 0.14, 0.648, armDirZ * 0.14);
    g.add(head);

    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(armDirX * 0.16, 0.008, armDirZ * 0.16);
    g.add(pool);

    scene.add(g);
  };

  // 東西向大道（z = ±5.5）兩側路燈（避開十字路口 x = ±5.4）
  const xs = [-13.5, -9.5, -2.8, 0.0, 2.8, 9.5, 13.5];
  xs.forEach((x) => {
    addLamp(x, 4.82, 0, 1);
    addLamp(x, 6.18, 0, -1);
    addLamp(x, -4.82, 0, -1);
    addLamp(x, -6.18, 0, 1);
  });

  // 南北向大道（x = ±5.4）兩側路燈（避開十字路口 z = ±5.5）
  const zs = [-13.5, -9.5, -2.6, 0.0, 2.6, 9.5, 13.5];
  zs.forEach((z) => {
    addLamp(4.72, z, 1, 0);
    addLamp(6.08, z, -1, 0);
    addLamp(-4.72, z, -1, 0);
    addLamp(-6.08, z, 1, 0);
  });
}

/** 2. 信義大道雙向流動 3D 車流（含臺灣小黃計程車、轎車與低底盤公車） */
function createVehicleMesh(isBus = false, bodyColorHex = 0xf4c430) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColorHex,
    metalness: 0.45,
    roughness: 0.35
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x1e2c3e,
    metalness: 0.65,
    roughness: 0.2
  });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a3c });

  if (isBus) {
    // 臺北低底盤公車（車長沿 +Z 方向行進）
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.72), bodyMat);
    body.position.y = 0.14;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.248, 0.08, 0.62), cabinMat);
    win.position.y = 0.18;
    g.add(body, win);

    [-0.075, 0.075].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.02), headMat);
      hl.position.set(lx, 0.09, 0.365);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.02), tailMat);
      tl.position.set(lx, 0.09, -0.365);
      g.add(hl, tl);
    });
  } else {
    // 轎車／臺灣小黃計程車
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.095, 0.42), bodyMat);
    body.position.y = 0.075;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.22), cabinMat);
    cabin.position.set(0, 0.145, -0.02);
    g.add(body, cabin);

    // 若為小黃計程車，車頂加一顆發光小燈殼
    if (bodyColorHex === 0xf4c430) {
      const taxiSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.028, 0.04),
        new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
      );
      taxiSign.position.set(0, 0.195, 0.01);
      g.add(taxiSign);
    }

    [-0.068, 0.068].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.024, 0.02), headMat);
      hl.position.set(lx, 0.08, 0.215);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.024, 0.02), tailMat);
      tl.position.set(lx, 0.08, -0.215);
      g.add(hl, tl);
    });
  }
  return g;
}

function buildTrafficCars() {
  trafficCars = [];
  const carPalette = [0xf4c430, 0xf4c430, 0xd8e2ec, 0x2b3e54, 0x8d2336, 0x3a6ea5, 0x1d2633];

  // 四條大道雙向 8 條車道（臺灣靠右行駛！）
  const lanes = [
    { axis: 'x', fixed: 5.76, dir: 1 },   // 前方大道東向
    { axis: 'x', fixed: 5.24, dir: -1 },  // 前方大道西向
    { axis: 'x', fixed: -5.24, dir: 1 },  // 後方大道東向
    { axis: 'x', fixed: -5.76, dir: -1 }, // 後方大道西向
    { axis: 'z', fixed: 5.14, dir: 1 },   // 右側大道南向
    { axis: 'z', fixed: 5.66, dir: -1 },  // 右側大道北向
    { axis: 'z', fixed: -5.66, dir: 1 },  // 左側大道南向
    { axis: 'z', fixed: -5.14, dir: -1 }  // 左側大道北向
  ];

  lanes.forEach((lane, lIdx) => {
    const carsInLane = 2;
    for (let c = 0; c < carsInLane; c++) {
      const isBus = (lIdx + c) % 6 === 0;
      const colorHex = isBus ? 0xe8eef5 : carPalette[(lIdx * 3 + c * 2) % carPalette.length];
      const car = createVehicleMesh(isBus, colorHex);

      const posAlong = -16 + c * 16 + (lIdx % 3) * 3.8;
      if (lane.axis === 'x') {
        car.position.set(posAlong, 0.02, lane.fixed);
        car.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        car.position.set(lane.fixed, 0.02, posAlong);
        car.rotation.y = lane.dir > 0 ? 0 : Math.PI;
      }

      car.userData = {
        axis: lane.axis,
        fixed: lane.fixed,
        dir: lane.dir,
        posAlong,
        speed: isBus ? 1.55 : (2.15 + ((lIdx + c) % 3) * 0.42),
        bound: 19.5
      };
      scene.add(car);
      trafficCars.push(car);
    }
  });
}

/** 3. 101 廣場人行道悠閒散步＆LOVE 雕塑前看煙火打卡的 3D 微型行人 */
function createPedestrianMesh(coatColorHex) {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColorHex, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd9bd, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.8 });

  const legGeo = new THREE.CylinderGeometry(0.018, 0.015, 0.11, 6);
  legGeo.translate(0, -0.055, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.022, 0.11, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.022, 0.11, 0);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.15, 8), coatMat);
  torso.position.y = 0.18;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), skinMat);
  head.position.y = 0.295;

  g.add(leftLeg, rightLeg, torso, head);
  g.userData = { leftLeg, rightLeg };
  return g;
}

function buildPedestrians() {
  pedestrians = [];
  const coatColors = [0xe63946, 0x4ea8de, 0xffb703, 0x2ec4b6, 0x9b5de5, 0xff758f, 0xe2e8f0, 0xf77f00];

  // (A) 沿著 101 石材廣場外圍人行道（±4.15）悠閒散步的 14 位行人
  const walkPaths = [
    { axis: 'x', fixed: 4.18, dir: 1, min: -4.1, max: 4.1 },
    { axis: 'x', fixed: 4.18, dir: -1, min: -4.1, max: 4.1 },
    { axis: 'x', fixed: -4.18, dir: 1, min: -4.1, max: 4.1 },
    { axis: 'z', fixed: 4.18, dir: 1, min: -4.1, max: 4.1 },
    { axis: 'z', fixed: -4.18, dir: -1, min: -4.1, max: 4.1 }
  ];

  let idx = 0;
  walkPaths.forEach((p, pIdx) => {
    const count = pIdx === 0 || pIdx === 1 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const person = createPedestrianMesh(coatColors[idx % coatColors.length]);
      const posAlong = p.min + ((k + 0.5) / count) * (p.max - p.min);
      if (p.axis === 'x') {
        person.position.set(posAlong, 0.14, p.fixed);
        person.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        person.position.set(p.fixed, 0.14, posAlong);
        person.rotation.y = p.dir > 0 ? 0 : Math.PI;
      }
      person.userData.walking = true;
      person.userData.axis = p.axis;
      person.userData.fixed = p.fixed;
      person.userData.dir = p.dir;
      person.userData.min = p.min;
      person.userData.max = p.max;
      person.userData.posAlong = posAlong;
      person.userData.speed = 0.36 + (idx % 4) * 0.08;
      person.userData.phase = idx * 1.3;
      scene.add(person);
      pedestrians.push(person);
      idx++;
    }
  });

  // (B) 在 LOVE 雕塑旁與廣場角落停步抬頭欣賞 101 煙火打卡的 6 位觀眾（避開阻尼寶寶站位）
  const viewers = [
    { x: -1.65, z: 3.15, lookX: -2.45, lookZ: 2.85 },
    { x: -1.85, z: 3.35, lookX: -2.45, lookZ: 2.85 },
    { x: -3.2, z: 3.35, lookX: 0, lookZ: 0 },
    { x: 3.55, z: 3.45, lookX: 0, lookZ: 0 },
    { x: 3.35, z: 3.62, lookX: 0, lookZ: 0 },
    { x: -3.55, z: -3.45, lookX: 0, lookZ: 0 }
  ];
  viewers.forEach((v, i) => {
    const person = createPedestrianMesh(coatColors[(idx + i) % coatColors.length]);
    person.position.set(v.x, 0.14, v.z);
    person.lookAt(v.lookX, 0.14, v.lookZ);
    person.userData.walking = false;
    person.userData.phase = i * 1.1;
    scene.add(person);
    pedestrians.push(person);
  });
}

// ========================================================
// 建構純淨臺北夜空繁星（取代下雪，提供璀璨／微光／關閉）
// ========================================================
function buildStarfield() {
  const count = 1100;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const r = 32 + Math.random() * 58;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.48;

    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) + 4.5;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    // 混合星光冷藍白與柔和暖金星點
    const isWarm = i % 5 === 0;
    const c = isWarm
      ? new THREE.Color().setHSL(0.12 + Math.random() * 0.04, 0.65, 0.85)
      : new THREE.Color().setHSL(0.56 + Math.random() * 0.14, 0.48, 0.82 + Math.random() * 0.18);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.44,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  starfieldPoints = new THREE.Points(geo, mat);
  scene.add(starfieldPoints);
}

function syncStarfieldAppearance() {
  if (!starfieldPoints) return;
  starfieldPoints.visible = state.starLevel > 0;
  if (state.starLevel === 2) {
    starfieldPoints.material.opacity = 0.92;
    starfieldPoints.material.size = 0.46;
  } else if (state.starLevel === 1) {
    starfieldPoints.material.opacity = 0.48;
    starfieldPoints.material.size = 0.34;
  }
}

// ========================================================
// 建構高仿真 3D 臺北101 摩天大樓
// 含：W 形雙折鋸齒切角八節竹節、巨型結構柱、古銅錢、如意飾件、細長 LED 眉燈光帶、T-Pad 外牆像素字牆、雙層觀景臺與多節塔尖
// ========================================================

/** 建立真實臺北101 經典「W 形鋸齒切角」倒梯形單節幾何體 */
function createTaipei101TierGeometry(botHW, topHW, height) {
  // 20 頂點順時針輪廓（四個角落各有 W 形雙折內縮鋸齒切角）
  const makeProfile = (hw) => {
    const a = hw;
    const b = hw * 0.86;
    const c = hw * 0.74;
    return [
      [-c, a], [c, a], [c, b], [b, b], [b, c],
      [a, c], [a, -c], [b, -c], [b, -b], [c, -b],
      [c, -a], [-c, -a], [-c, -b], [-b, -b], [-b, -c],
      [-a, -c], [-a, c], [-b, c], [-b, b], [-c, b]
    ];
  };

  const botPts = makeProfile(botHW);
  const topPts = makeProfile(topHW);
  const n = botPts.length;
  const positions = [];
  const uvs = [];
  const halfH = height / 2;

  // 側面（每段獨立頂點以確保清晰法線與連續窗格 UV）
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [bx0, bz0] = botPts[i];
    const [bx1, bz1] = botPts[j];
    const [tx0, tz0] = topPts[i];
    const [tx1, tz1] = topPts[j];

    const u0 = (i / n) * 4;
    const u1 = ((i + 1) / n) * 4;

    // 兩個三角形組成一個梯形側面（面向外側）
    positions.push(
      bx0, -halfH, bz0,  bx1, -halfH, bz1,  tx1, halfH, tz1,
      bx0, -halfH, bz0,  tx1, halfH, tz1,   tx0, halfH, tz0
    );
    uvs.push(
      u0, 0,  u1, 0,  u1, 1,
      u0, 0,  u1, 1,  u0, 1
    );
  }

  // 頂面封蓋（扇形三角化）
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [tx0, tz0] = topPts[i];
    const [tx1, tz1] = topPts[j];
    positions.push(
      0, halfH, 0,
      tx1, halfH, tz1,
      tx0, halfH, tz0
    );
    uvs.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
  }

  // 底面封蓋
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [bx0, bz0] = botPts[i];
    const [bx1, bz1] = botPts[j];
    positions.push(
      0, -halfH, 0,
      bx0, -halfH, bz0,
      bx1, -halfH, bz1
    );
    uvs.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

function buildTaipei101() {
  towerGroup = new THREE.Group();
  scene.add(towerGroup);

  const theme = THEMES[state.theme];
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6bc5c,
    emissive: 0x5c3d00,
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.24
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x162938,
    metalness: 0.78,
    roughness: 0.28
  });
  const megaColMat = new THREE.MeshStandardMaterial({
    color: 0x203b4c,
    metalness: 0.72,
    roughness: 0.3
  });
  const redAviMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });

  // 1. 高大穩重梯形裙樓底座（1~25 樓，y = 0.14 ~ 1.66）
  const podiumGeo = createTaipei101TierGeometry(1.36, 0.92, 1.52);
  const podiumMat = new THREE.MeshStandardMaterial({
    color: theme.towerColors[0],
    map: curtainWallTexture,
    metalness: 0.56,
    roughness: 0.26,
    emissive: new THREE.Color(theme.towerColors[0]),
    emissiveIntensity: 0.16
  });
  const podium = new THREE.Mesh(podiumGeo, podiumMat);
  podium.position.y = 0.14 + 0.76;
  podium.castShadow = true;
  podium.receiveShadow = true;
  podium.userData = { isTowerBody: true, tierIndex: 0 };
  towerGroup.add(podium);
  towerTierMeshes.push(podium);

  // 裙樓大廳溫潤低調玻璃迎賓光帶（不再過度刺眼）
  const lobbyGlow = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.18, 2.55),
    new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xd99b26,
      emissiveIntensity: 0.45,
      roughness: 0.35
    })
  );
  lobbyGlow.position.y = 0.24;
  towerGroup.add(lobbyGlow);

  // 101 購物中心側翼裙樓（附階梯玻璃天窗感）
  const mallWing = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.72, 1.65),
    new THREE.MeshStandardMaterial({
      color: 0x123244,
      map: curtainWallTexture,
      metalness: 0.52,
      roughness: 0.3
    })
  );
  mallWing.position.set(1.74, 0.5, 0);
  mallWing.castShadow = true;
  mallWing.receiveShadow = true;
  towerGroup.add(mallWing);

  // 2. 經典 8 節「W 形鋸齒切角」倒梯形竹節塔身（26~88 樓）
  TOWER_TIERS.forEach((tier, idx) => {
    const geo = createTaipei101TierGeometry(tier.bottomHalfW, tier.topHalfW, tier.height);
    const mat = new THREE.MeshStandardMaterial({
      color: theme.towerColors[idx],
      map: curtainWallTexture,
      roughness: 0.22,
      metalness: 0.62,
      emissive: new THREE.Color(theme.towerColors[idx]),
      emissiveIntensity: 0.18
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = tier.yCenter;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { isTowerBody: true, tierIndex: idx };
    towerGroup.add(mesh);
    towerTierMeshes.push(mesh);

    // 每節頂部深色鋼構外簷壓條
    const lipGeo = createTaipei101TierGeometry(tier.topHalfW + 0.025, tier.topHalfW + 0.03, 0.048);
    const lip = new THREE.Mesh(lipGeo, frameMat);
    lip.position.y = tier.yBottom + tier.height - 0.01;
    towerGroup.add(lip);

    // 每節四個轉角立體「如意」金屬捲雲飾件＋極細微紅色航空障礙點燈（如實景照片）
    [
      [1, 1], [1, -1], [-1, 1], [-1, -1]
    ].forEach(([sx, sz]) => {
      const ruyi = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), goldMat);
      ruyi.scale.set(0.7, 1.45, 0.7);
      ruyi.position.set(
        sx * (tier.topHalfW * 0.92),
        tier.yBottom + tier.height - 0.07,
        sz * (tier.topHalfW * 0.92)
      );
      towerGroup.add(ruyi);

      if (idx % 2 === 1) {
        const aviDot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), redAviMat);
        aviDot.position.set(
          sx * (tier.topHalfW * 0.96),
          tier.yBottom + tier.height + 0.01,
          sz * (tier.topHalfW * 0.96)
        );
        towerGroup.add(aviDot);
      }
    });

    // 每節四面中央下方古銅錢圓徽
    const coinY = tier.yBottom + 0.13;
    const coinDist = tier.bottomHalfW + 0.03;
    const coinGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 18);
    [
      { pos: [0, coinY, coinDist], rotY: 0 },
      { pos: [0, coinY, -coinDist], rotY: Math.PI },
      { pos: [coinDist, coinY, 0], rotY: Math.PI / 2 },
      { pos: [-coinDist, coinY, 0], rotY: -Math.PI / 2 }
    ].forEach((f) => {
      const coin = new THREE.Mesh(coinGeo, goldMat);
      coin.position.set(...f.pos);
      coin.rotation.y = f.rotY;
      towerGroup.add(coin);
    });
  });

  // 3. 89~91 樓觀景臺與 92~100 樓雙層退縮通訊方塔
  const crown1 = new THREE.Mesh(
    createTaipei101TierGeometry(0.66, 0.62, 0.34),
    new THREE.MeshStandardMaterial({
      color: theme.towerColors[7],
      map: curtainWallTexture,
      metalness: 0.62,
      roughness: 0.22,
      emissive: new THREE.Color(theme.towerColors[7]),
      emissiveIntensity: 0.22
    })
  );
  crown1.position.y = 7.82;
  crown1.userData = { isTowerBody: true, tierIndex: 7 };
  towerGroup.add(crown1);
  towerTierMeshes.push(crown1);

  const crown2 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 0.84), frameMat);
  crown2.position.y = 8.16;
  towerGroup.add(crown2);

  const crown3 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.24, 0.52), megaColMat);
  crown3.position.y = 8.44;
  towerGroup.add(crown3);

  // 4. 外牆細長條狀動態 LED 眉燈光帶（仿真實 101 外簷燈槽）
  buildFacadeLights();

  // 5. 正面外牆 T-Pad LED 像素點陣文字牆（支援自訂直書／橫書像素字）
  buildTPadDisplay();

  // 6. 多節細長避雷針塔尖與頂端光球
  buildTopSpire();
}

function buildFacadeLights() {
  const palette = THEMES[state.theme].lights;

  TOWER_TIERS.forEach((tier, tierIdx) => {
    const t = tierIdx / (TOWER_TIERS.length - 1);
    const y = tier.yBottom + tier.height - 0.04;
    const hw = tier.topHalfW + 0.032;
    const stripLen = hw * 1.48;

    for (let side = 0; side < 4; side++) {
      const colorIndex = tierIdx % palette.length;
      const baseColor = new THREE.Color(palette[colorIndex]);
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 1.45,
        roughness: 0.2
      });

      const isZSide = side === 0 || side === 2;
      const geo = isZSide
        ? new THREE.BoxGeometry(stripLen, 0.032, 0.028)
        : new THREE.BoxGeometry(0.028, 0.032, stripLen);

      const strip = new THREE.Mesh(geo, mat);
      if (side === 0) strip.position.set(0, y, hw);
      else if (side === 1) strip.position.set(hw, y, 0);
      else if (side === 2) strip.position.set(0, y, -hw);
      else strip.position.set(-hw, y, 0);

      strip.userData = {
        t,
        tierIdx,
        phase: tierIdx * 0.72 + side * 0.4,
        colorIndex
      };
      towerGroup.add(strip);
      facadeLights.push(strip);
    }
  });
}

// ========================================================
// 臺北101 四面外牆獨立 T-Pad LED 像素點陣文字引擎（四面皆可獨立設定不同文字與燈色）
// ========================================================
function buildTPadDisplay() {
  tpadDisplays = [];
  const facePlacements = [
    { pos: [0, 5.02, 0.945], rotY: 0 },              // 0: 正面 (+Z)
    { pos: [0.945, 5.02, 0], rotY: Math.PI / 2 },    // 1: 右面 (+X)
    { pos: [0, 5.02, -0.945], rotY: Math.PI },       // 2: 背面 (-Z)
    { pos: [-0.945, 5.02, 0], rotY: -Math.PI / 2 }   // 3: 左面 (-X)
  ];

  const planeGeo = new THREE.PlaneGeometry(1.32, 5.15);

  facePlacements.forEach((cfg, faceIdx) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 1664;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide
    });

    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.position.set(...cfg.pos);
    mesh.rotation.y = cfg.rotY;
    towerGroup.add(mesh);

    tpadDisplays.push({ mesh, canvas, texture });
    renderTPadFace(faceIdx);
  });
}

function renderTPadFace(faceIdx) {
  const display = tpadDisplays[faceIdx];
  const faceCfg = state.tpadFaces[faceIdx];
  if (!display || !faceCfg) return;

  const { canvas, texture, mesh } = display;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  if (!faceCfg.enabled || !faceCfg.text.trim()) {
    mesh.visible = false;
    texture.needsUpdate = true;
    return;
  }
  mesh.visible = true;

  // 1. 先在適中解析度的 LED 像素矩陣畫布上繪製俐落中粗體文字（兼顧繁體筆畫清晰度與真實 LED 顆粒感）
  const cols = 72;
  const rows = 234;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = cols;
  srcCanvas.height = rows;
  const sctx = srcCanvas.getContext('2d');
  sctx.clearRect(0, 0, cols, rows);
  sctx.fillStyle = '#ffffff';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';

  const rawLines = faceCfg.text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (faceCfg.vertical) {
    // 經典臺北101 直書排版（由右至左分欄，每欄由上至下逐字排列）
    const numCols = Math.min(rawLines.length, 3);
    const maxChars = Math.max(...rawLines.slice(0, numCols).map((l) => [...l].length), 1);
    const charSize = Math.min(
      Math.floor((cols - 8) / numCols),
      Math.floor((rows - 24) / maxChars),
      30
    );
    const safeCharSize = Math.max(14, charSize);
    sctx.font = `600 ${safeCharSize}px "Noto Sans TC", sans-serif`;

    const colSpan = (cols - 6) / numCols;
    for (let c = 0; c < numCols; c++) {
      const x = cols - 3 - colSpan * (c + 0.5);
      const chars = [...rawLines[c]];
      const stepY = Math.min(safeCharSize * 1.18, (rows - 22) / Math.max(chars.length, 1));
      const startY = rows / 2 - ((chars.length - 1) * stepY) / 2;
      chars.forEach((ch, idx) => {
        sctx.fillText(ch, x, startY + idx * stepY);
      });
    }
  } else {
    // 橫書置中排版
    const numLines = Math.min(rawLines.length, 6);
    const maxLen = Math.max(...rawLines.slice(0, numLines).map((l) => [...l].length), 1);
    const fontSize = Math.max(12, Math.min(Math.floor((cols - 6) / maxLen), Math.floor((rows - 28) / numLines), 24));
    sctx.font = `600 ${fontSize}px "Noto Sans TC", sans-serif`;
    const stepY = fontSize * 1.45;
    const startY = rows / 2 - ((numLines - 1) * stepY) / 2;
    rawLines.slice(0, numLines).forEach((line, idx) => {
      sctx.fillText(line, cols / 2, startY + idx * stepY);
    });
  }

  // 2. 將矩陣轉繪成高解析度 LED 像素燈珠點陣（筆畫清晰不黏連）
  const imgData = sctx.getImageData(0, 0, cols, rows).data;
  const cellW = W / cols;
  const cellH = H / rows;

  const colorMap = {
    white: '#f2fbff',
    gold: '#ffd666',
    cyan: '#2ef5d8',
    pink: '#ff6ba8'
  };

  // 背景低調霓虹 LED 小圈圈裝飾
  const decoDots = [
    { cx: 12, cy: 20, r: 5, col: '#00f5d4' },
    { cx: 13, cy: 38, r: 5, col: '#ff2e93' },
    { cx: 60, cy: 170, r: 5, col: '#00f5d4' },
    { cx: 58, cy: 188, r: 5, col: '#ff2e93' },
    { cx: 12, cy: 210, r: 5, col: '#00e5ff' }
  ];
  decoDots.forEach((d) => {
    ctx.fillStyle = d.col;
    for (let dy = -d.r; dy <= d.r; dy++) {
      for (let dx = -d.r; dx <= d.r; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist >= d.r - 1.2 && dist <= d.r + 0.3) {
          const gx = d.cx + dx;
          const gy = d.cy + dy;
          if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
            ctx.fillRect(gx * cellW + 1.2, gy * cellH + 1.2, cellW - 2.4, cellH - 2.4);
          }
        }
      }
    }
  });

  // 繪製主文字發光 LED 像素點陣
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const alpha = imgData[(r * cols + c) * 4 + 3];
      if (alpha > 135) {
        if (faceCfg.color === 'rainbow') {
          const hue = ((r / rows) * 300 + (c / cols) * 60) % 360;
          ctx.fillStyle = `hsl(${hue}, 95%, 68%)`;
        } else {
          ctx.fillStyle = colorMap[faceCfg.color] || '#f2fbff';
        }
        const px = c * cellW + cellW * 0.17;
        const py = r * cellH + cellH * 0.17;
        const pw = cellW * 0.66;
        const ph = cellH * 0.66;
        ctx.fillRect(px, py, pw, ph);
      }
    }
  }

  // 底部仿照真實 101 T-Pad 細長小字點綴
  ctx.fillStyle = '#72efdd';
  ctx.font = '900 32px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAIPEI 101', W / 2, H - 36);

  texture.needsUpdate = true;
}

function renderAllTPadFaces() {
  for (let i = 0; i < 4; i++) {
    renderTPadFace(i);
  }
}

function createStarShape(outerRadius, innerRadius, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function buildTopSpire() {
  topSpireGroup = new THREE.Group();
  topSpireGroup.position.set(0, 8.56, 0);

  const spireMat = new THREE.MeshStandardMaterial({
    color: 0xdbe7f5,
    emissive: THEMES[state.theme].spireColor,
    emissiveIntensity: 0.25,
    metalness: 0.88,
    roughness: 0.18
  });

  // 三段階梯式銀白避雷針塔尖
  const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 0.36, 8), spireMat);
  s1.position.y = 0.18;
  s1.userData = { isTopSpire: true };

  const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.1, 0.42, 8), spireMat);
  s2.position.y = 0.56;
  s2.userData = { isTopSpire: true };

  const s3 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.045, 0.46, 8), spireMat);
  s3.position.y = 0.98;
  s3.userData = { isTopSpire: true };
  topSpireGroup.add(s1, s2, s3);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: THEMES[state.theme].spireColor,
    emissive: THEMES[state.theme].spireColor,
    emissiveIntensity: 1.35,
    metalness: 0.4,
    roughness: 0.15
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), beaconMat);
  beacon.position.y = 1.24;
  beacon.userData = { isTopSpire: true, isBeacon: true };
  topSpireGroup.add(beacon);

  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: THEMES[state.theme].spireColor,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.y = 1.24;
  halo.scale.set(0.95, 0.95, 1);
  halo.userData = { isTopSpire: true };
  topSpireGroup.add(halo);

  topSpireLight = new THREE.PointLight(THEMES[state.theme].spireColor, 1.8, 9);
  topSpireLight.position.y = 1.24;
  topSpireGroup.add(topSpireLight);

  towerGroup.add(topSpireGroup);
}

// ========================================================
// 3D 毛筆字天燈貼圖與細分梯形建構（消除對角線歪斜、呈現正統繁體毛筆書法字）
// ========================================================
const CALLIGRAPHY_FONT = '"Yuji Syuku", "LXGW WenKai TC", "DFKai-SB", "BiauKai", "標楷體", serif';

function createLanternFaceTexture(text, author = '', themeKey = 'gold') {
  const palette = WISH_LANTERN_THEMES[themeKey] || WISH_LANTERN_THEMES.gold;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // 柔和宣紙天燈底色（適度克制亮度，避免過曝吃掉毛筆筆畫）
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, palette.bg2);
  grad.addColorStop(0.58, palette.bg1);
  grad.addColorStop(1, '#f8e6b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 細緻竹骨宣紙框線
  ctx.strokeStyle = 'rgba(92, 42, 8, 0.42)';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, 472, 472);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(36, 36, 440, 440);

  // 願望主文（濃墨毛筆書法字體，端正居中）
  const clean = (text || '').trim();
  const inkColor = themeKey === 'red' || themeKey === 'cyan' ? '#fffaf0' : '#1b0d03';
  ctx.fillStyle = inkColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (clean.length <= 4) {
    // 1~4 字：傳統平溪天燈大號毛筆直書
    ctx.font = `700 94px ${CALLIGRAPHY_FONT}`;
    const stepY = 96;
    const startY = 256 - ((clean.length - 1) * stepY) / 2;
    for (let i = 0; i < clean.length; i++) {
      ctx.fillText(clean[i], 256, startY + i * stepY);
    }
  } else {
    // 5 字以上：端正毛筆書法橫排置中
    const fontSize = clean.length <= 8 ? 66 : clean.length <= 16 ? 52 : 42;
    ctx.font = `700 ${fontSize}px ${CALLIGRAPHY_FONT}`;
    const maxW = 380;
    const lines = [];
    let curr = '';
    for (const ch of clean) {
      const test = curr + ch;
      if (ctx.measureText(test).width > maxW && curr.length > 0) {
        lines.push(curr);
        curr = ch;
      } else {
        curr = test;
      }
    }
    if (curr) lines.push(curr);
    const visible = lines.slice(0, 4);
    const lineH = fontSize * 1.32;
    const centerY = author ? 236 : 256;
    const startY = centerY - ((visible.length - 1) * lineH) / 2;
    visible.forEach((line, i) => {
      ctx.fillText(line, 256, startY + i * lineH);
    });
  }

  // 傳統朱紅小印章（左下角增添書法韻味）
  ctx.save();
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.75)';
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 412, 42, 42);
  ctx.fillStyle = 'rgba(185, 28, 28, 0.85)';
  ctx.font = `700 22px ${CALLIGRAPHY_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('福', 75, 434);
  ctx.restore();

  // 署名落款（毛筆書法體）
  if (author) {
    ctx.fillStyle = inkColor;
    ctx.globalAlpha = 0.88;
    ctx.font = `700 32px ${CALLIGRAPHY_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`— ${author}`, 454, 436);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 建立 8×8 細分梯形網格（徹底解決單一梯形四邊形 UV 對角線歪斜扭曲問題） */
function createSubdividedTrapezoidFace(botHW, topHW, h, segX = 8, segY = 8) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0(底部) -> 1(頂部)
    const y = v * h;
    const hw = THREE.MathUtils.lerp(botHW, topHW, v);
    const z = hw;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0(左) -> 1(右)
      const x = (u * 2 - 1) * hw;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

const SHARED_LANTERN_FACE_GEO = createSubdividedTrapezoidFace(0.24, 0.31, 0.68, 8, 8);

/** 建立四面端正毛筆文字的 3D 許願天燈 */
function createTextSkyLanternMesh(text, author = '', themeKey = 'gold', scale = 1.0, wishId = null) {
  const palette = WISH_LANTERN_THEMES[themeKey] || WISH_LANTERN_THEMES.gold;
  const lantern = new THREE.Group();

  const topHW = 0.31;
  const botHW = 0.24;
  const h = 0.68;

  const faceTex = createLanternFaceTexture(text, author, themeKey);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissive: new THREE.Color(palette.glow),
    emissiveMap: faceTex,
    emissiveIntensity: 0.36,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide
  });

  // 四面使用 8×8 細分梯形網格，確保毛筆文字完全端正筆直、零歪斜
  const sideAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  sideAngles.forEach((rotY) => {
    const sideMesh = new THREE.Mesh(SHARED_LANTERN_FACE_GEO, faceMat);
    sideMesh.rotation.y = rotY;
    lantern.add(sideMesh);
  });

  // 天燈頂蓋
  const topCapMat = new THREE.MeshStandardMaterial({
    color: palette.glow,
    emissive: palette.glow,
    emissiveIntensity: 0.34,
    roughness: 0.6
  });
  const topCap = new THREE.Mesh(new THREE.ConeGeometry(topHW * Math.SQRT2, 0.14, 4), topCapMat);
  topCap.rotation.y = Math.PI / 4;
  topCap.position.y = h + 0.07;
  lantern.add(topCap);

  // 底部竹圈與搖曳金色火芯
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(botHW * 0.92, 0.015, 6, 16),
    new THREE.MeshStandardMaterial({ color: 0x7f4f24, roughness: 0.8 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.02;
  lantern.add(rim);

  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe8a3 })
  );
  flame.position.y = 0.1;
  lantern.add(flame);

  lantern.scale.setScalar(scale);
  lantern.userData = {
    flame,
    faceMat,
    topCapMat,
    wishId,
    isUserWish: Boolean(wishId),
    text,
    author,
    themeKey
  };

  lantern.traverse((child) => {
    if (child.isMesh) {
      if (wishId) {
        child.userData.isWishLantern = true;
        child.userData.wishId = wishId;
        child.userData.wishLanternRoot = lantern;
      } else {
        child.userData.isSkyLantern = true;
      }
    }
  });

  return lantern;
}

/** 建立 6 盞預設平溪祈福天燈（每盞都印有臺灣祈福四字詞） */
function buildSkyLanternFleet() {
  skyLanternGroup = new THREE.Group();
  skyLanternList = [];

  const configs = [
    { angleOffset: 0.0, radius: 5.1, baseY: 5.8, theme: 'gold', text: '平安順心', scale: 1.05 },
    { angleOffset: 1.05, radius: 5.7, baseY: 6.9, theme: 'red', text: '節節高升', scale: 0.96 },
    { angleOffset: 2.1, radius: 4.85, baseY: 4.9, theme: 'pink', text: '心想事成', scale: 0.92 },
    { angleOffset: 3.15, radius: 5.55, baseY: 6.3, theme: 'gold', text: '財源廣進', scale: 1.02 },
    { angleOffset: 4.2, radius: 5.05, baseY: 7.4, theme: 'cyan', text: '臺灣加油', scale: 0.94 },
    { angleOffset: 5.25, radius: 5.65, baseY: 5.3, theme: 'red', text: '幸福美滿', scale: 0.98 }
  ];

  configs.forEach((cfg, idx) => {
    const lantern = createTextSkyLanternMesh(cfg.text, '', cfg.theme, cfg.scale, null);
    lantern.userData.cfg = cfg;
    lantern.userData.phase = idx * 1.15;
    skyLanternGroup.add(lantern);
    skyLanternList.push(lantern);
  });

  const fleetLight = new THREE.PointLight(0xffb703, 1.35, 8);
  fleetLight.position.set(0, 6.2, 0);
  skyLanternGroup.add(fleetLight);

  skyLanternGroup.visible = state.lanternsEnabled;
  scene.add(skyLanternGroup);
}

/** 施放使用者專屬的 3D 文字許願天燈（緩緩升空並環繞臺北101 飛翔） */
function launchWishLantern(wishObj, customOrbit = null, silent = false) {
  const themeKey = wishObj.theme || 'gold';
  const palette = WISH_LANTERN_THEMES[themeKey] || WISH_LANTERN_THEMES.gold;
  const idx = state.wishLanterns.length;

  const orbitCfg = customOrbit && typeof customOrbit.angleOffset === 'number'
    ? customOrbit
    : {
        angleOffset: idx * 1.35 + 0.4,
        radius: 3.6 + (idx % 3) * 0.65,
        targetY: 3.4 + (idx % 5) * 1.15
      };

  const lantern = createTextSkyLanternMesh(wishObj.text, wishObj.author || '', themeKey, 1.36, wishObj.id);
  lantern.userData.orbitCfg = orbitCfg;
  lantern.userData.phase = Math.random() * Math.PI * 2;
  lantern.userData.riseProgress = silent ? 1 : 0;

  // 初始位於廣場升空點
  const startAngle = lanternOrbitAngle + orbitCfg.angleOffset;
  const startY = silent ? orbitCfg.targetY : 1.1;
  lantern.position.set(
    Math.cos(startAngle) * orbitCfg.radius,
    startY,
    Math.sin(startAngle) * orbitCfg.radius
  );

  scene.add(lantern);
  state.wishLanterns.push(lantern);

  if (!silent) {
    spawnMagicBurst(lantern.position.clone().add(new THREE.Vector3(0, 0.4, 0)), 32, palette.glow);
    audioEngine.playStarMagic();
  }
}

/** 編輯後即時更新對應 3D 許願天燈四面文字與配色 */
function updateWishLantern(wishObj) {
  const lantern = state.wishLanterns.find((l) => l.userData.wishId === wishObj.id);
  if (!lantern || !lantern.userData.faceMat) return;

  const palette = WISH_LANTERN_THEMES[wishObj.theme] || WISH_LANTERN_THEMES.gold;
  const newTex = createLanternFaceTexture(wishObj.text, wishObj.author || '', wishObj.theme);
  if (lantern.userData.faceMat.map) lantern.userData.faceMat.map.dispose();
  lantern.userData.faceMat.map = newTex;
  lantern.userData.faceMat.emissiveMap = newTex;
  lantern.userData.faceMat.emissive.setHex(palette.glow);
  lantern.userData.faceMat.needsUpdate = true;

  if (lantern.userData.topCapMat) {
    lantern.userData.topCapMat.color.setHex(palette.glow);
    lantern.userData.topCapMat.emissive.setHex(palette.glow);
  }

  spawnMagicBurst(lantern.position.clone().add(new THREE.Vector3(0, 0.4, 0)), 24, palette.glow);
}

/** 依 wishId 刪除願望與空中對應 3D 許願天燈 */
function deleteWishById(wishId, silent = false) {
  const wishIdx = state.wishes.findIndex((w) => w.id === wishId);
  if (wishIdx !== -1) state.wishes.splice(wishIdx, 1);

  const lanternIdx = state.wishLanterns.findIndex((l) => l.userData.wishId === wishId);
  if (lanternIdx !== -1) {
    const lantern = state.wishLanterns[lanternIdx];
    const worldPos = lantern.position.clone().add(new THREE.Vector3(0, 0.4, 0));
    scene.remove(lantern);
    state.wishLanterns.splice(lanternIdx, 1);
    if (!silent) {
      spawnMagicBurst(worldPos, 20, 0xff4d6d);
      audioEngine.playMascotPop();
    }
  }
  if (typeof window.__renderWishHistory === 'function') {
    window.__renderWishHistory();
  }
  if (!silent) showToast('已刪除該筆願望與許願天燈');
}

// ========================================================
// 建構可愛 3D 臺北101 風阻尼球寶寶（開闊信義廣場擺放，絕不卡在任何物件上）
// ========================================================
function createDamperBabyMesh(accentColorHex, styleType = 'gold') {
  const group = new THREE.Group();

  const bodyColor = styleType === 'gold' ? 0xffd166 : accentColorHex;
  const ballMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    emissive: bodyColor,
    emissiveIntensity: 0.16,
    metalness: 0.72,
    roughness: 0.22
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.35 });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xff4d6d,
    emissive: 0xff4d6d,
    emissiveIntensity: 0.25,
    roughness: 0.45
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.2
  });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 22, 20), ballMat);
  body.position.y = 0.62;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  [-0.14, 0.14].forEach((dy) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.018, 8, 24), silverMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.62 + dy;
    group.add(ring);
  });

  [-0.16, 0.16].forEach((fx) => {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.22, 12), silverMat);
    foot.position.set(fx, 0.12, 0.04);
    group.add(foot);
  });

  [-0.14, 0.14].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), darkMat);
    eye.position.set(ex, 0.69, 0.41);
    group.add(eye);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), cheekMat);
    cheek.scale.set(1.25, 0.72, 0.5);
    cheek.position.set(ex * 1.62, 0.58, 0.39);
    group.add(cheek);
  });

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.036, 0.36, 8), silverMat);
  antenna.position.y = 1.24;
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 10),
    new THREE.MeshStandardMaterial({
      color: accentColorHex,
      emissive: accentColorHex,
      emissiveIntensity: 1.2,
      roughness: 0.2
    })
  );
  tip.position.y = 1.44;
  group.add(antenna, tip);

  const armGeo = new THREE.CapsuleGeometry(0.052, 0.2, 6, 10);
  armGeo.translate(0, 0.12, 0);
  const leftArm = new THREE.Mesh(armGeo, silverMat);
  leftArm.position.set(-0.44, 0.64, 0);
  leftArm.rotation.z = 1.05;
  const rightArm = new THREE.Mesh(armGeo, silverMat);
  rightArm.position.set(0.44, 0.64, 0);
  rightArm.rotation.z = -1.05;
  group.add(leftArm, rightArm);

  group.userData = {
    popProgress: 0,
    bounceTime: 0,
    swayOffset: Math.random() * Math.PI * 2,
    leftArm,
    rightArm,
    accentColor: accentColorHex,
    styleType
  };

  group.traverse((child) => {
    if (child.isMesh) {
      child.userData.damperRoot = group;
    }
  });

  group.scale.setScalar(0.01);
  return group;
}

function updateDamperBtnLabel() {
  const btn = document.getElementById('btn-add-snowman');
  if (!btn) return;
  const count = state.damperBabies.length;
  btn.innerHTML = count > 0
    ? `<i class="fa-solid fa-face-smile-beam"></i> 阻尼寶寶 (${count})`
    : '<i class="fa-solid fa-face-smile-beam"></i> 阻尼寶寶';
  btn.classList.toggle('active', count > 0);
}

// 預先規劃 12 個信義廣場開闊站位（避開 101 購物中心側翼與 LOVE 雕塑，彼此不重疊）
const DAMPER_PLAZA_SLOTS = [
  [1.45, 3.35],
  [-0.35, 3.65],
  [2.95, 2.25],
  [-3.35, 1.05],
  [2.65, -2.55],
  [-2.75, -2.45],
  [0.25, -3.55],
  [3.65, 1.35],
  [-3.45, -0.75],
  [1.75, -3.35],
  [-1.65, -3.35],
  [3.35, -1.65]
];

function addDamperBaby(customConfig = null, silent = false) {
  if (!customConfig && state.damperBabies.length >= DAMPER_PLAZA_SLOTS.length) {
    showToast('101 廣場已經有 12 隻阻尼寶寶在開派對囉！可用「指定移除」清出空間');
    return;
  }

  const palette = [0x00f5d4, 0xff4d6d, 0x4ea8de, 0xff9f1c, 0x9b5de5, 0x2ec4b6];
  const accentColor = customConfig?.accentColor ?? customConfig?.scarfColor ?? palette[state.damperBabies.length % palette.length];
  const styleType = customConfig?.styleType ?? (state.damperBabies.length % 2 === 0 ? 'gold' : 'color');

  const baby = createDamperBabyMesh(accentColor, styleType);

  let posX, posZ;
  if (customConfig && Array.isArray(customConfig.position) && customConfig.position.length >= 2) {
    posX = customConfig.position[0];
    posZ = customConfig.position[1];
  } else {
    const slot = DAMPER_PLAZA_SLOTS[state.damperBabies.length % DAMPER_PLAZA_SLOTS.length];
    posX = slot[0];
    posZ = slot[1];
  }

  baby.position.set(posX, 0.14, posZ);
  baby.lookAt(posX * 2, 0.14, posZ * 2);

  if (silent) {
    baby.userData.popProgress = 1;
    baby.scale.setScalar(1);
  }

  scene.add(baby);
  state.damperBabies.push(baby);
  updateDamperBtnLabel();

  if (!silent) {
    audioEngine.playPlaceOrnament();
    spawnMagicBurst(new THREE.Vector3(posX, 0.9, posZ), 24, 0xffd166);
    showToast(`可愛 101 阻尼寶寶登場！目前共有 ${state.damperBabies.length} 隻，點它還會開心跳躍喔！`);
  }
}

// ========================================================
// 建立 5 種 3D 臺北101 主題裝飾品工廠（不含禮物盒）
// ========================================================
function createOrnamentMesh(type) {
  const group = new THREE.Group();
  const palette = THEMES[state.theme].lights;
  const colorHex = palette[Math.floor(Math.random() * palette.length)];

  if (type === 'bauble') {
    // 發光霓虹燈球
    const ballMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.42,
      metalness: 0.85,
      roughness: 0.14
    });
    group.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 18), ballMat));

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.018, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.9, roughness: 0.2 })
    );
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
  } else if (type === 'star') {
    // 發光許願星
    const shape = createStarShape(0.19, 0.08, 5);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015
    });
    geo.center();
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.55,
      metalness: 0.5,
      roughness: 0.2
    });
    group.add(new THREE.Mesh(geo, mat));
  } else if (type === 'candy') {
    // 喜慶發光紅燈籠
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      emissive: 0xd62828,
      emissiveIntensity: 0.75,
      roughness: 0.3
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0x885500,
      metalness: 0.85,
      roughness: 0.2
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 14), lanternMat);
    body.scale.set(1, 1.2, 1);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.04, 10), goldMat);
    capTop.position.y = 0.17;
    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.04, 10), goldMat);
    capBot.position.y = -0.17;
    const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.032, 0.14, 8), goldMat);
    tassel.position.y = -0.25;
    group.add(body, capTop, capBot, tassel);
  } else if (type === 'bell') {
    // 發光 3D 立體愛心（呼應 101 廣場 LOVE 地標）
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, 0.06);
    heartShape.bezierCurveTo(0, 0.14, -0.14, 0.16, -0.15, 0.04);
    heartShape.bezierCurveTo(-0.16, -0.06, -0.04, -0.13, 0, -0.17);
    heartShape.bezierCurveTo(0.04, -0.13, 0.16, -0.06, 0.15, 0.04);
    heartShape.bezierCurveTo(0.14, 0.16, 0, 0.14, 0, 0.06);
    const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3
    });
    heartGeo.center();
    const heartMat = new THREE.MeshStandardMaterial({
      color: 0xff2e63,
      emissive: 0xd90429,
      emissiveIntensity: 0.72,
      metalness: 0.45,
      roughness: 0.2
    });
    group.add(new THREE.Mesh(heartGeo, heartMat));
  } else if (type === 'gift') {
    // 101 招財古銅錢（外圓內方立體金幣）
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0x996600,
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.18
    });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.042, 10, 22), goldMat);
    const innerSq = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 6, 4), goldMat);
    innerSq.rotation.z = Math.PI / 4;
    group.add(outerRing, innerSq);
  }

  group.userData = {
    popProgress: 0,
    targetScale: 1,
    swayOffset: Math.random() * Math.PI * 2,
    type
  };
  group.traverse((child) => {
    if (child.isMesh) {
      child.userData.ornamentRoot = group;
    }
  });
  group.scale.setScalar(0.01);
  return group;
}

/** 在指定 3D 座標掛上裝飾品 */
function placeOrnamentAt(worldPoint, normal, type, silent = false) {
  const ornament = createOrnamentMesh(type);
  const offsetPoint = worldPoint.clone();
  if (normal) {
    offsetPoint.add(normal.clone().multiplyScalar(0.11));
  }
  towerGroup.worldToLocal(offsetPoint);
  ornament.position.copy(offsetPoint);

  const outward = normal
    ? normal.clone()
    : new THREE.Vector3(offsetPoint.x, 0, offsetPoint.z).normalize();
  ornament.lookAt(offsetPoint.clone().add(outward));

  towerGroup.add(ornament);
  state.placedOrnaments.push(ornament);
  updateOrnamentCount();

  if (!silent) {
    audioEngine.playPlaceOrnament();
    spawnMagicBurst(worldPoint, 16, 0xffd166);
  }
}

/** 計算臺北101 指定樓節某個外牆面的隨機貼附點與法向量 */
function samplePointOnTowerFacade(tierIdx, sideIdx = Math.floor(Math.random() * 4), u = (Math.random() * 1.4 - 0.7)) {
  const tier = TOWER_TIERS[tierIdx % TOWER_TIERS.length];
  const fracY = 0.25 + Math.random() * 0.55;
  const y = tier.yBottom + fracY * tier.height;
  const halfW = THREE.MathUtils.lerp(tier.bottomHalfW, tier.topHalfW, fracY) + 0.03;

  let point, normal;
  if (sideIdx === 0) {
    point = new THREE.Vector3(u * halfW, y, halfW);
    normal = new THREE.Vector3(0, 0, 1);
  } else if (sideIdx === 1) {
    point = new THREE.Vector3(halfW, y, -u * halfW);
    normal = new THREE.Vector3(1, 0, 0);
  } else if (sideIdx === 2) {
    point = new THREE.Vector3(-u * halfW, y, -halfW);
    normal = new THREE.Vector3(0, 0, -1);
  } else {
    point = new THREE.Vector3(-halfW, y, u * halfW);
    normal = new THREE.Vector3(-1, 0, 0);
  }
  return { point, normal };
}

/** 一鍵隨機掛滿 101 塔身裝飾品 */
function autoDecorateTower(count = 16, silent = false) {
  const types = ['bauble', 'star', 'candy', 'bell', 'gift'];
  for (let i = 0; i < count; i++) {
    const tierIdx = i % TOWER_TIERS.length;
    const sideIdx = Math.floor(Math.random() * 4);
    const { point, normal } = samplePointOnTowerFacade(tierIdx, sideIdx);
    const worldPt = towerGroup.localToWorld(point.clone());
    const type = types[Math.floor(Math.random() * types.length)];
    placeOrnamentAt(worldPt, normal, type, true);
  }
  if (!silent) {
    audioEngine.playStarMagic();
    showToast(`已自動幫臺北101 塔身掛上 ${count} 個閃亮裝飾！`);
  }
}

function undoLastOrnament() {
  const last = state.placedOrnaments.pop();
  if (last) {
    towerGroup.remove(last);
    updateOrnamentCount();
    showToast('已撤銷上一個裝飾品');
  } else {
    showToast('目前塔身上還沒有可撤銷的裝飾品');
  }
}

function clearAllOrnaments() {
  while (state.placedOrnaments.length > 0) {
    const item = state.placedOrnaments.pop();
    towerGroup.remove(item);
  }
  updateOrnamentCount();
  showToast('已清空所有裝飾品，重新發揮創意吧！');
}

// ========================================================
// 臺北101 天燈許願卡片高畫質匯出（1080×720 PNG）
// ========================================================
function drawFireworkBurstVector(ctx, cx, cy, r, color, alpha = 0.65) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = Math.max(1.2, r * 0.12);
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.25);
    ctx.lineTo(0, -r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMiniTaipei101(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = '#0d4f52';
  ctx.fillRect(-10 * s, 12 * s, 20 * s, 9 * s);

  for (let i = 0; i < 5; i++) {
    const yBot = 12 * s - i * 6.5 * s;
    const yTop = yBot - 6.5 * s;
    const wBot = (6.8 - i * 0.25) * s;
    const wTop = (8.6 - i * 0.25) * s;
    ctx.fillStyle = i % 2 === 0 ? '#167376' : '#20979a';
    ctx.beginPath();
    ctx.moveTo(-wBot, yBot);
    ctx.lineTo(wBot, yBot);
    ctx.lineTo(wTop, yTop);
    ctx.lineTo(-wTop, yTop);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffd166';
    ctx.fillRect(-wTop, yTop, wTop * 2, 1.3 * s);
  }

  ctx.fillStyle = '#e6f1ff';
  ctx.fillRect(-1.2 * s, -30 * s, 2.4 * s, 10 * s);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(0, -31 * s, 2.8 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawWishCardOnCanvas(canvas, text, author = '', themeKey = 'gold') {
  const palette = WISH_LANTERN_THEMES[themeKey] || WISH_LANTERN_THEMES.gold;
  const w = canvas.width;
  const h = canvas.height;
  const scale = w / 360;
  const ctx = canvas.getContext('2d');
  const radius = 44 * scale;

  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(6 * scale, 6 * scale, w - 12 * scale, h - 12 * scale, radius);
  ctx.clip();

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, palette.bg1);
  grad.addColorStop(1, palette.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  [
    [65, 95, 28, 0.14], [295, 110, 34, 0.12], [180, 195, 42, 0.1],
    [120, 62, 16, 0.12], [250, 175, 22, 0.14]
  ].forEach(([bx, by, br, ba]) => {
    ctx.fillStyle = `rgba(255,255,255,${ba})`;
    ctx.beginPath();
    ctx.arc(bx * scale, by * scale, br * scale, 0, Math.PI * 2);
    ctx.fill();
  });

  drawFireworkBurstVector(ctx, 54 * scale, 68 * scale, 15 * scale, '#ffffff', 0.45);
  drawFireworkBurstVector(ctx, 306 * scale, 68 * scale, 16 * scale, '#ffffff', 0.45);
  drawFireworkBurstVector(ctx, 298 * scale, 164 * scale, 11 * scale, '#ffffff', 0.38);
  drawMiniTaipei101(ctx, 46 * scale, 184 * scale, 0.9 * scale);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 2 * scale;
  ctx.setLineDash([6 * scale, 5 * scale]);
  ctx.beginPath();
  ctx.roundRect(19 * scale, 19 * scale, w - 38 * scale, h - 38 * scale, 34 * scale);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = palette.text;
  ctx.globalAlpha = 0.78;
  ctx.font = `800 ${Math.round(15 * scale)}px "Noto Sans TC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAIPEI 101 SKY LANTERN WISH', w / 2, 54 * scale);
  ctx.globalAlpha = 1;

  ctx.fillStyle = palette.text;
  ctx.font = `800 ${Math.round(26 * scale)}px "Noto Sans TC", sans-serif`;
  const maxWidth = 246 * scale;
  const lines = [];
  let current = '';
  for (const ch of text) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const visibleLines = lines.slice(0, 3);
  const lineHeight = 35 * scale;
  const centerY = author ? 124 * scale : 134 * scale;
  const startY = centerY - ((visibleLines.length - 1) * lineHeight) / 2;
  visibleLines.forEach((line, idx) => {
    ctx.fillText(line, w / 2, startY + idx * lineHeight);
  });

  if (author) {
    ctx.fillStyle = palette.text;
    ctx.globalAlpha = 0.88;
    ctx.font = `700 ${Math.round(17 * scale)}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(`— ${author}`, w - 36 * scale, 192 * scale);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = palette.text;
  ctx.globalAlpha = 0.56;
  ctx.textAlign = 'left';
  ctx.font = `600 ${Math.round(12 * scale)}px "Noto Sans TC", sans-serif`;
  ctx.fillText('Taipei101Shen', 72 * scale, 195 * scale);
  ctx.globalAlpha = 1;

  ctx.restore();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 6.5 * scale;
  ctx.beginPath();
  ctx.roundRect(8 * scale, 8 * scale, w - 16 * scale, h - 16 * scale, radius);
  ctx.stroke();
}

function exportWishCardImage(wishObj) {
  if (!wishObj) return;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 720;
  drawWishCardOnCanvas(canvas, wishObj.text, wishObj.author || '', wishObj.theme || 'gold');

  const link = document.createElement('a');
  link.download = `Taipei101Shen-lantern-wish-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  audioEngine.playPlaceOrnament();
  showToast('已匯出圓角臺北101 天燈許願卡片 PNG！');
}

// ========================================================
// 3D 彩色文字造型煙火
// ========================================================
const TEXT_FW_SLOTS = [
  { rx: 0, y: 11.1, zBias: 0 },
  { rx: -4.8, y: 12.2, zBias: -0.6 },
  { rx: 4.8, y: 12.2, zBias: -0.6 },
  { rx: 0, y: 13.3, zBias: -1.1 },
  { rx: -5.2, y: 9.8, zBias: 0.4 },
  { rx: 5.2, y: 9.8, zBias: 0.4 }
];
let lastTextFwSlot = -1;

function pickNonOverlappingSlot() {
  const occupied = new Set(textFireworks.map((fw) => fw.slotIndex));
  for (let offset = 1; offset <= TEXT_FW_SLOTS.length; offset++) {
    const idx = (lastTextFwSlot + offset) % TEXT_FW_SLOTS.length;
    if (!occupied.has(idx)) {
      lastTextFwSlot = idx;
      return idx;
    }
  }
  let oldest = textFireworks[0];
  for (const fw of textFireworks) {
    if (fw.age > oldest.age) oldest = fw;
  }
  lastTextFwSlot = oldest ? oldest.slotIndex : 0;
  return lastTextFwSlot;
}

function spawnTextFirework(text, primaryColorHex = '#ff4d6d') {
  const cleanText = (text || '').trim();
  if (!cleanText) return;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const fontSize = cleanText.length >= 7 ? 56 : 72;
  ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(cleanText, canvas.width / 2, canvas.height / 2);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const targets = [];
  const step = 4;

  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x += step) {
      const alpha = imgData[(y * canvas.width + x) * 4 + 3];
      if (alpha > 120) {
        targets.push({
          x: (x - canvas.width / 2) * 0.024,
          y: (canvas.height / 2 - y) * 0.024
        });
      }
    }
  }

  if (targets.length === 0) return;

  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  const rightVec = new THREE.Vector3().crossVectors(camDir, camera.up).normalize();
  const upVec = new THREE.Vector3().crossVectors(rightVec, camDir).normalize();

  const slotIndex = pickNonOverlappingSlot();
  const slot = TEXT_FW_SLOTS[slotIndex];
  const center = new THREE.Vector3(0, slot.y, 0)
    .addScaledVector(rightVec, slot.rx)
    .addScaledVector(camDir, slot.zBias);

  const count = targets.length;
  const positions = new Float32Array(count * 3);
  const startPositions = new Float32Array(count * 3);
  const targetPositions = new Float32Array(count * 3);
  const driftVelocities = [];
  const colors = new Float32Array(count * 3);

  const baseColor = new THREE.Color(primaryColorHex);
  const hsl = {};
  baseColor.getHSL(hsl);

  for (let i = 0; i < count; i++) {
    const pt = targets[i];
    const worldTarget = center
      .clone()
      .addScaledVector(rightVec, pt.x)
      .addScaledVector(upVec, pt.y)
      .addScaledVector(camDir, (Math.random() - 0.5) * 0.18);

    positions[i * 3] = center.x;
    positions[i * 3 + 1] = center.y;
    positions[i * 3 + 2] = center.z;

    startPositions[i * 3] = center.x;
    startPositions[i * 3 + 1] = center.y;
    startPositions[i * 3 + 2] = center.z;

    targetPositions[i * 3] = worldTarget.x;
    targetPositions[i * 3 + 1] = worldTarget.y;
    targetPositions[i * 3 + 2] = worldTarget.z;

    driftVelocities.push(new THREE.Vector3(
      (Math.random() - 0.5) * 0.6,
      -0.35 - Math.random() * 0.55,
      (Math.random() - 0.5) * 0.6
    ));

    const c = new THREE.Color().setHSL((hsl.h + pt.x * 0.05 + 1) % 1, 0.95, 0.62);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.25,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);

  textFireworks.push({
    points,
    startPositions,
    targetPositions,
    driftVelocities,
    slotIndex,
    age: 0,
    maxAge: 3.85
  });

  document.getElementById('toast-message')?.classList.remove('show');
  document.getElementById('wish-banner')?.classList.add('hidden');
  spawnFirework(center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.5, 0.6, -1.2)));
}

// ========================================================
// 3D 粒子特效：臺北101 跨年煙火 & 八節塔身 360 度噴射煙火大秀
// ========================================================
function spawnFirework(origin) {
  const pos = origin || new THREE.Vector3(
    (Math.random() - 0.5) * 11,
    8.5 + Math.random() * 4.2,
    (Math.random() - 0.5) * 6.5 - 1.2
  );

  const count = 130;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  const colors = new Float32Array(count * 3);
  const baseIdx = Math.floor(Math.random() * FESTIVE_FW_COLORS.length);
  const c1 = new THREE.Color(FESTIVE_FW_COLORS[baseIdx]);
  const c2 = new THREE.Color(FESTIVE_FW_COLORS[(baseIdx + 2) % FESTIVE_FW_COLORS.length]);
  const c3 = new THREE.Color(FESTIVE_FW_COLORS[(baseIdx + 5) % FESTIVE_FW_COLORS.length]);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;

    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    // 雙層綻放（內圈＋外圈繽紛彩球）
    const isOuter = i % 3 !== 0;
    const speed = isOuter ? (3.0 + Math.random() * 3.4) : (1.5 + Math.random() * 1.8);

    velocities.push(new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta) * speed,
      Math.sin(phi) * Math.sin(theta) * speed,
      Math.cos(phi) * speed
    ));

    const c = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.38,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);
  fireworks.push({ points, velocities, life: 1.0 });
  audioEngine.playFirework();
}

function spawnTowerSideBurst(tierIdx) {
  const tier = TOWER_TIERS[tierIdx % TOWER_TIERS.length];
  const y = tier.yBottom + tier.height;
  const r = tier.topHalfW + 0.1;
  const count = 112;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(angle) * r;

    const speed = 3.4 + Math.random() * 2.6;
    velocities.push(new THREE.Vector3(
      Math.cos(angle) * speed,
      1.2 + Math.random() * 1.8,
      Math.sin(angle) * speed
    ));

    // 360 度彩虹繽紛環狀漸層色
    const c = new THREE.Color().setHSL(((i / count) + tierIdx * 0.14) % 1, 0.96, 0.62);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.36,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);
  fireworks.push({ points, velocities, life: 1.0 });
  audioEngine.playFirework();
}

/** 施放臺北101 招牌「七彩三螺旋旋轉往上攀升」特效煙火 */
function spawnSpiralFirework() {
  audioEngine.playSleighBells();
  document.getElementById('toast-message')?.classList.remove('show');
  // 3 條相位錯開 120 度的繽紛螺旋光束，由塔底盤旋高速上升至塔尖
  const strandCount = 3;
  const baseHue = Math.random();
  for (let s = 0; s < strandCount; s++) {
    spiralRockets.push({
      progress: 0,
      duration: 2.1,
      angleOffset: (s / strandCount) * Math.PI * 2,
      hueOffset: (baseHue + s * 0.33) % 1,
      emitAccum: 0,
      isLeader: s === 0
    });
  }
}

/** 在螺旋上升過程中噴灑一簇繽紛彩色火花 */
function spawnSpiralSparkCluster(origin, hue) {
  const count = 18;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  const colors = new Float32Array(count * 3);
  const outwardDir = new THREE.Vector3(origin.x, 0, origin.z).normalize();

  for (let i = 0; i < count; i++) {
    positions[i * 3] = origin.x;
    positions[i * 3 + 1] = origin.y;
    positions[i * 3 + 2] = origin.z;

    const spread = 1.4 + Math.random() * 2.2;
    velocities.push(new THREE.Vector3(
      outwardDir.x * spread + (Math.random() - 0.5) * 1.5,
      0.5 + Math.random() * 1.6,
      outwardDir.z * spread + (Math.random() - 0.5) * 1.5
    ));

    const c = new THREE.Color().setHSL((hue + (Math.random() - 0.5) * 0.14 + 1) % 1, 0.98, 0.64);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.32,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);
  fireworks.push({ points, velocities, life: 0.82 });
}

function spawnMagicBurst(origin, count = 45, colorHex = 0xffd166) {
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = origin.x;
    positions[i * 3 + 1] = origin.y;
    positions[i * 3 + 2] = origin.z;

    velocities.push(new THREE.Vector3(
      (Math.random() - 0.5) * 3.5,
      Math.random() * 2.8 + 0.4,
      (Math.random() - 0.5) * 3.5
    ));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.28,
    map: glowTexture,
    color: colorHex,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);
  magicBursts.push({ points, velocities, life: 1.0 });
}

function triggerTowerShow() {
  state.starMagicTime = 4.2;
  audioEngine.playStarMagic();
  document.getElementById('toast-message')?.classList.remove('show');

  // 先啟動七彩三螺旋旋轉往上攀升特效煙火！
  spawnSpiralFirework();

  const spirePos = new THREE.Vector3(0, 9.8, 0);
  spawnMagicBurst(spirePos, 85, THEMES[state.theme].spireColor);

  // 同步由下而上逐節噴發 360 度七彩跨年煙火
  [1, 3, 5, 7].forEach((tierIdx, step) => {
    setTimeout(() => spawnTowerSideBurst(tierIdx), 240 + step * 240);
  });

  setTimeout(() => {
    spawnFirework(new THREE.Vector3(-3.6, 10.6, -1.0));
    spawnFirework(new THREE.Vector3(3.6, 10.8, -1.0));
  }, 1150);
}

// ========================================================
// 切換燈光主題
// ========================================================
function applyTheme(themeKey) {
  if (!THEMES[themeKey]) return;
  state.theme = themeKey;
  const theme = THEMES[themeKey];

  scene.background.setHex(theme.bgHex);
  scene.fog.color.setHex(theme.fogHex);
  bloomPass.strength = theme.bloomStrength * 0.72;

  towerTierMeshes.forEach((mesh) => {
    const idx = mesh.userData.tierIndex ?? 0;
    const hex = theme.towerColors[idx % theme.towerColors.length];
    mesh.material.color.setHex(hex);
    mesh.material.emissive.setHex(hex);
  });

  facadeLights.forEach((bulb) => {
    const c = new THREE.Color(theme.lights[bulb.userData.colorIndex % theme.lights.length]);
    bulb.material.color.copy(c);
    bulb.material.emissive.copy(c);
  });

  topSpireGroup.children.forEach((child) => {
    if (child.isMesh && child.userData.isBeacon) {
      child.material.color.setHex(theme.spireColor);
      child.material.emissive.setHex(theme.spireColor);
    } else if (child.isMesh) {
      child.material.emissive.setHex(theme.spireColor);
    } else if (child.isSprite) {
      child.material.color.setHex(theme.spireColor);
    }
  });
  topSpireLight.color.setHex(theme.spireColor);

  showToast(`已切換為「${theme.name}」101 點燈風格`);
}

// ========================================================
// 畫布點擊互動（Raycasting）
// ========================================================
function onCanvasPointerDown(e) {
  pointerDownPos.x = e.clientX;
  pointerDownPos.y = e.clientY;
}

function onCanvasPointerUp(e) {
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (dist > 6) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  // 0. 「指定移除」模式：移除裝飾品、許願天燈或阻尼寶寶
  if (state.selectedOrnament === 'remove') {
    const ornHits = raycaster.intersectObjects(state.placedOrnaments, true);
    if (ornHits.length > 0) {
      const targetRoot = ornHits[0].object.userData.ornamentRoot;
      if (targetRoot) {
        const worldPos = new THREE.Vector3();
        targetRoot.getWorldPosition(worldPos);
        towerGroup.remove(targetRoot);
        const idx = state.placedOrnaments.indexOf(targetRoot);
        if (idx !== -1) state.placedOrnaments.splice(idx, 1);
        updateOrnamentCount();
        spawnMagicBurst(worldPos, 18, 0xff4d6d);
        audioEngine.playMascotPop();
        showToast('已移除指定的裝飾品');
        return;
      }
    }

    const wishRemHits = raycaster.intersectObjects(state.wishLanterns, true);
    if (wishRemHits.length > 0) {
      const wishId = wishRemHits[0].object.userData.wishId;
      if (wishId) {
        deleteWishById(wishId);
        return;
      }
    }

    const damperRemHits = raycaster.intersectObjects(state.damperBabies, true);
    if (damperRemHits.length > 0) {
      const damperRoot = damperRemHits[0].object.userData.damperRoot;
      if (damperRoot) {
        const pos = damperRoot.position.clone().add(new THREE.Vector3(0, 0.8, 0));
        scene.remove(damperRoot);
        const idx = state.damperBabies.indexOf(damperRoot);
        if (idx !== -1) state.damperBabies.splice(idx, 1);
        updateDamperBtnLabel();
        spawnMagicBurst(pos, 20, 0xffd166);
        audioEngine.playMascotPop();
        showToast('已移除指定的阻尼寶寶');
        return;
      }
    }
    return;
  }

  // 1. 檢查是否點到使用者的 3D 文字許願天燈（優先檢視／編輯）
  const wishHits = raycaster.intersectObjects(state.wishLanterns, true);
  if (wishHits.length > 0) {
    const wishId = wishHits[0].object.userData.wishId;
    const wishObj = state.wishes.find((w) => w.id === wishId);
    if (wishObj) {
      openWishDetailModal(wishObj);
      return;
    }
  }

  // 2. 檢查是否點到環繞飛翔的預設平溪祈福天燈
  if (skyLanternGroup && state.lanternsEnabled) {
    const lanternHits = raycaster.intersectObjects(skyLanternGroup.children, true);
    if (lanternHits.length > 0) {
      triggerLanternSurprise(lanternHits[0].point);
      return;
    }
  }

  // 3. 檢查是否點到 101 塔尖避雷針
  const spireHits = raycaster.intersectObjects(topSpireGroup.children, true);
  if (spireHits.length > 0) {
    triggerTowerShow();
    return;
  }

  // 4. 檢查是否點到廣場上的可愛 3D 風阻尼球寶寶
  const damperHits = raycaster.intersectObjects(state.damperBabies, true);
  if (damperHits.length > 0) {
    const damperRoot = damperHits[0].object.userData.damperRoot;
    if (damperRoot) {
      damperRoot.userData.bounceTime = 1.0;
      audioEngine.playMascotPop();
      spawnMagicBurst(damperRoot.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 24, 0xffd166);
      return;
    }
  }

  // 5. 檢查是否點到臺北101 塔身（非純瀏覽模式才掛裝飾）
  if (state.selectedOrnament !== 'view') {
    const towerHits = raycaster.intersectObjects(towerTierMeshes, false);
    if (towerHits.length > 0) {
      const hit = towerHits[0];
      const worldNormal = hit.face
        ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
        : null;
      placeOrnamentAt(hit.point, worldNormal, state.selectedOrnament);
    }
  }
}

let activeBlessingWish = null;

function setBlessingModalExtra(wishObj = null) {
  activeBlessingWish = wishObj;
  const authorEl = document.getElementById('blessing-author');
  const actionsEl = document.getElementById('blessing-wish-actions');
  if (wishObj) {
    if (authorEl) {
      if (wishObj.author) {
        authorEl.textContent = `— ${wishObj.author}`;
        authorEl.classList.remove('hidden');
      } else {
        authorEl.classList.add('hidden');
      }
    }
    actionsEl?.classList.remove('hidden');
  } else {
    authorEl?.classList.add('hidden');
    actionsEl?.classList.add('hidden');
  }
}

function triggerLanternSurprise(hitPoint) {
  audioEngine.playSleighBells();
  const pos = hitPoint || new THREE.Vector3(0, 6.2, 0);
  spawnMagicBurst(pos, 48, 0xffd166);
  spawnMagicBurst(pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 28, 0xff6b35);

  const modal = document.getElementById('blessing-modal');
  const iconEl = document.getElementById('blessing-icon');
  const titleEl = document.getElementById('blessing-title');
  const contentEl = document.getElementById('blessing-content');
  if (modal && iconEl && titleEl && contentEl) {
    setBlessingModalExtra(null);
    iconEl.className = 'fa-solid fa-fire-flame-curved';
    titleEl.textContent = '平溪祈福天燈環繞 101 送好運！';
    contentEl.textContent = '六盞溫暖發光的祈福天燈正載著滿滿心願冉冉升空，你也可以按「放天燈許願」把專屬文字寫在天燈上喔！';
    modal.classList.remove('hidden');
  }
}

function openWishDetailModal(wishObj) {
  audioEngine.playStarMagic();
  const modal = document.getElementById('blessing-modal');
  const iconEl = document.getElementById('blessing-icon');
  const titleEl = document.getElementById('blessing-title');
  const contentEl = document.getElementById('blessing-content');

  if (modal && iconEl && titleEl && contentEl) {
    setBlessingModalExtra(wishObj);
    iconEl.className = 'fa-solid fa-fire-flame-curved';
    titleEl.textContent = '臺北101 夜空中的許願天燈';
    contentEl.textContent = `「${wishObj.text}」`;
    modal.classList.remove('hidden');
  }
}

// ========================================================
// 主動畫循環
// ========================================================
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  controls.autoRotate = state.autoRotate;
  if (camAnimTargetPos && camAnimTargetLook) {
    camera.position.lerp(camAnimTargetPos, Math.min(1, delta * 5.5));
    controls.target.lerp(camAnimTargetLook, Math.min(1, delta * 5.5));
    if (camera.position.distanceTo(camAnimTargetPos) < 0.08) {
      camera.position.copy(camAnimTargetPos);
      controls.target.copy(camAnimTargetLook);
      camAnimTargetPos = null;
      camAnimTargetLook = null;
    }
  }
  controls.update();

  if (state.starMagicTime > 0) {
    state.starMagicTime = Math.max(0, state.starMagicTime - delta);
  }
  const isMagic = state.starMagicTime > 0;

  // 塔尖信標脈動
  if (topSpireGroup) {
    const pulse = 1 + Math.sin(elapsed * (isMagic ? 14 : 3.6)) * (isMagic ? 0.28 : 0.08);
    topSpireGroup.children.forEach((child) => {
      if (child.isSprite) {
        child.scale.setScalar(1.15 * pulse);
      }
    });
  }

  // 外牆 LED 眉燈動態效果
  const palette = THEMES[state.theme].lights;
  const tempColor = new THREE.Color();
  facadeLights.forEach((bulb) => {
    const { t, phase, colorIndex } = bulb.userData;
    if (state.lightMode === 'rainbow' || isMagic) {
      const hue = (t * 1.1 - elapsed * (isMagic ? 1.25 : 0.35)) % 1;
      tempColor.setHSL(hue < 0 ? hue + 1 : hue, 0.95, 0.58);
      bulb.material.color.copy(tempColor);
      bulb.material.emissive.copy(tempColor);
      bulb.material.emissiveIntensity = isMagic ? 2.9 : 2.0;
    } else if (state.lightMode === 'wave') {
      const baseC = palette[colorIndex % palette.length];
      bulb.material.color.setHex(baseC);
      bulb.material.emissive.setHex(baseC);
      const wave = 0.5 + 0.5 * Math.sin(t * 14 - elapsed * 5.4);
      bulb.material.emissiveIntensity = 0.35 + wave * 2.5;
    } else {
      const baseC = palette[colorIndex % palette.length];
      bulb.material.color.setHex(baseC);
      bulb.material.emissive.setHex(baseC);
      const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 3.6 + phase);
      bulb.material.emissiveIntensity = 0.55 + twinkle * 1.95;
    }
  });

  // 裝飾品彈出動畫
  state.placedOrnaments.forEach((item) => {
    if (item.userData.popProgress < 1) {
      item.userData.popProgress = Math.min(1, item.userData.popProgress + delta * 4.5);
      const p = item.userData.popProgress;
      const overshoot = 1 + Math.sin(p * Math.PI) * 0.25;
      item.scale.setScalar(p * overshoot * item.userData.targetScale);
    }
  });

  // 可愛 3D 風阻尼球寶寶揮手與點擊跳躍動畫
  state.damperBabies.forEach((baby) => {
    if (baby.userData.popProgress < 1) {
      baby.userData.popProgress = Math.min(1, baby.userData.popProgress + delta * 4.2);
      const p = baby.userData.popProgress;
      const overshoot = 1 + Math.sin(p * Math.PI) * 0.24;
      baby.scale.setScalar(p * overshoot);
    }
    const wave = Math.sin(elapsed * 3.4 + baby.userData.swayOffset);
    if (baby.userData.leftArm && baby.userData.rightArm) {
      baby.userData.leftArm.rotation.z = 1.05 + wave * 0.26;
      baby.userData.rightArm.rotation.z = -1.05 - wave * 0.26;
    }
    if (baby.userData.bounceTime > 0) {
      baby.userData.bounceTime = Math.max(0, baby.userData.bounceTime - delta * 2.0);
      baby.position.y = 0.14 + Math.abs(Math.sin(baby.userData.bounceTime * Math.PI * 2)) * 0.55;
      baby.rotation.y += delta * 6.2;
    } else {
      baby.position.y = 0.14;
    }
  });

  // 環繞 101 飛翔的預設平溪祈福天燈＋使用者專屬文字許願天燈
  lanternOrbitAngle += delta * 0.24;

  if (skyLanternGroup) {
    skyLanternGroup.visible = state.lanternsEnabled;
    if (state.lanternsEnabled) {
      skyLanternList.forEach((lantern) => {
        const { cfg, phase, flame } = lantern.userData;
        const ang = lanternOrbitAngle + cfg.angleOffset;
        lantern.position.set(
          Math.cos(ang) * cfg.radius,
          cfg.baseY + Math.sin(elapsed * 1.4 + phase) * 0.42,
          Math.sin(ang) * cfg.radius
        );
        lantern.rotation.y = -ang + elapsed * 0.32;
        if (flame) {
          flame.scale.setScalar(0.88 + Math.sin(elapsed * 12 + phase) * 0.18);
        }
      });

      lanternTrailAccum += delta;
      if (lanternTrailAccum >= 0.28 && skyLanternList.length > 0) {
        lanternTrailAccum = 0;
        const pick = skyLanternList[Math.floor(Math.random() * skyLanternList.length)];
        const worldPos = new THREE.Vector3();
        pick.getWorldPosition(worldPos);
        spawnMagicBurst(worldPos.add(new THREE.Vector3(0, -0.05, 0)), 3, 0xffd166);
      }
    }
  }

  // 使用者專屬 3D 文字許願天燈（平滑升空＋緩緩環繞旋轉展示四面文字）
  state.wishLanterns.forEach((lantern) => {
    const { orbitCfg, phase, flame } = lantern.userData;
    if (lantern.userData.riseProgress < 1) {
      lantern.userData.riseProgress = Math.min(1, lantern.userData.riseProgress + delta * 0.65);
    }
    const ease = 1 - Math.pow(1 - lantern.userData.riseProgress, 3);
    const currY = THREE.MathUtils.lerp(1.1, orbitCfg.targetY, ease);
    const ang = lanternOrbitAngle * 0.85 + orbitCfg.angleOffset;

    lantern.position.set(
      Math.cos(ang) * orbitCfg.radius,
      currY + Math.sin(elapsed * 1.5 + phase) * 0.32,
      Math.sin(ang) * orbitCfg.radius
    );
    lantern.rotation.y = -ang + elapsed * 0.42;
    if (flame) {
      flame.scale.setScalar(0.9 + Math.sin(elapsed * 12 + phase) * 0.18);
    }
  });

  // 信義大道雙向流動車流更新
  trafficCars.forEach((car) => {
    const d = car.userData;
    d.posAlong += d.dir * d.speed * delta;
    if (d.posAlong > d.bound) d.posAlong = -d.bound;
    if (d.posAlong < -d.bound) d.posAlong = d.bound;
    if (d.axis === 'x') {
      car.position.x = d.posAlong;
    } else {
      car.position.z = d.posAlong;
    }
  });

  // 廣場人行道行人散步與駐足觀賞微動動畫
  pedestrians.forEach((person) => {
    const d = person.userData;
    if (d.walking) {
      d.posAlong += d.dir * d.speed * delta;
      if (d.posAlong > d.max) {
        d.posAlong = d.max;
        d.dir = -1;
        person.rotation.y = d.axis === 'x' ? -Math.PI / 2 : Math.PI;
      } else if (d.posAlong < d.min) {
        d.posAlong = d.min;
        d.dir = 1;
        person.rotation.y = d.axis === 'x' ? Math.PI / 2 : 0;
      }
      if (d.axis === 'x') person.position.x = d.posAlong;
      else person.position.z = d.posAlong;

      const stride = Math.sin(elapsed * 7.5 + d.phase);
      d.leftLeg.rotation.x = stride * 0.48;
      d.rightLeg.rotation.x = -stride * 0.48;
      person.position.y = 0.14 + Math.abs(stride) * 0.012;
    } else {
      // 停步拍照看煙火的行人微微晃動
      person.position.y = 0.14 + Math.sin(elapsed * 2.4 + d.phase) * 0.008;
    }
  });

  // 臺北夜空繁星緩慢旋轉與微微呼吸
  if (starfieldPoints && state.starLevel > 0) {
    starfieldPoints.rotation.y += delta * 0.018;
    const baseOp = state.starLevel === 2 ? 0.9 : 0.46;
    starfieldPoints.material.opacity = baseOp + Math.sin(elapsed * 1.8) * 0.06;
  }

  // 3D 旋轉往上螺旋煙火火箭更新
  for (let i = spiralRockets.length - 1; i >= 0; i--) {
    const r = spiralRockets[i];
    r.progress += delta / r.duration;
    r.emitAccum += delta;

    if (r.progress >= 1) {
      if (r.isLeader) {
        // 攀升抵達塔尖瞬間引爆雙發高空繽紛壓軸煙火
        spawnFirework(new THREE.Vector3(0, 10.5, 0));
        setTimeout(() => spawnFirework(new THREE.Vector3(-2.4, 11.1, -0.8)), 160);
        setTimeout(() => spawnFirework(new THREE.Vector3(2.4, 11.1, -0.8)), 300);
      }
      spiralRockets.splice(i, 1);
      continue;
    }

    if (r.emitAccum >= 0.042) {
      r.emitAccum = 0;
      const p = r.progress;
      const y = THREE.MathUtils.lerp(1.55, 9.65, p);
      const radius = THREE.MathUtils.lerp(1.55, 0.72, p);
      const angle = r.angleOffset + p * Math.PI * 6.5; // 盤旋 3.25 圈高速衝上塔尖
      const pos = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      const hue = (r.hueOffset + p * 0.9) % 1;
      spawnSpiralSparkCluster(pos, hue);
    }
  }

  // 3D 煙火粒子更新
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const fw = fireworks[i];
    fw.life -= delta * 0.72;
    if (fw.life <= 0) {
      scene.remove(fw.points);
      fw.points.geometry.dispose();
      fw.points.material.dispose();
      fireworks.splice(i, 1);
      continue;
    }
    const posAttr = fw.points.geometry.attributes.position;
    for (let j = 0; j < fw.velocities.length; j++) {
      const v = fw.velocities[j];
      v.y -= 3.2 * delta;
      v.multiplyScalar(0.985);
      posAttr.setXYZ(
        j,
        posAttr.getX(j) + v.x * delta,
        posAttr.getY(j) + v.y * delta,
        posAttr.getZ(j) + v.z * delta
      );
    }
    posAttr.needsUpdate = true;
    fw.points.material.opacity = fw.life;
  }

  // 3D 彩色文字煙火更新
  for (let i = textFireworks.length - 1; i >= 0; i--) {
    const tfw = textFireworks[i];
    tfw.age += delta;
    if (tfw.age >= tfw.maxAge) {
      scene.remove(tfw.points);
      tfw.points.geometry.dispose();
      tfw.points.material.dispose();
      textFireworks.splice(i, 1);
      continue;
    }

    const posAttr = tfw.points.geometry.attributes.position;
    if (tfw.age < 0.55) {
      const ease = 1 - Math.pow(1 - tfw.age / 0.55, 3);
      for (let j = 0; j < posAttr.count; j++) {
        const idx = j * 3;
        posAttr.setXYZ(
          j,
          THREE.MathUtils.lerp(tfw.startPositions[idx], tfw.targetPositions[idx], ease),
          THREE.MathUtils.lerp(tfw.startPositions[idx + 1], tfw.targetPositions[idx + 1], ease),
          THREE.MathUtils.lerp(tfw.startPositions[idx + 2], tfw.targetPositions[idx + 2], ease)
        );
      }
      tfw.points.material.opacity = 1;
    } else if (tfw.age < 2.55) {
      tfw.points.material.opacity = 0.88 + Math.sin(elapsed * 20) * 0.12;
    } else {
      const fadeProgress = (tfw.age - 2.55) / (tfw.maxAge - 2.55);
      for (let j = 0; j < posAttr.count; j++) {
        const v = tfw.driftVelocities[j];
        posAttr.setXYZ(
          j,
          posAttr.getX(j) + v.x * delta,
          posAttr.getY(j) + v.y * delta,
          posAttr.getZ(j) + v.z * delta
        );
      }
      tfw.points.material.opacity = Math.max(0, 1 - fadeProgress);
    }
    posAttr.needsUpdate = true;
  }

  // 魔法粒子更新
  for (let i = magicBursts.length - 1; i >= 0; i--) {
    const mb = magicBursts[i];
    mb.life -= delta * 1.25;
    if (mb.life <= 0) {
      scene.remove(mb.points);
      mb.points.geometry.dispose();
      mb.points.material.dispose();
      magicBursts.splice(i, 1);
      continue;
    }
    const posAttr = mb.points.geometry.attributes.position;
    for (let j = 0; j < mb.velocities.length; j++) {
      const v = mb.velocities[j];
      posAttr.setXYZ(
        j,
        posAttr.getX(j) + v.x * delta,
        posAttr.getY(j) + v.y * delta,
        posAttr.getZ(j) + v.z * delta
      );
    }
    posAttr.needsUpdate = true;
    mb.points.material.opacity = mb.life;
  }

  composer.render();
}

function onWindowResize() {
  const container = document.getElementById('canvas-container');
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  composer.setSize(width, height);
}

// ========================================================
// 綁定 UI 控制面板與按鈕互動
// ========================================================
function bindUI() {
  const canvasContainer = document.getElementById('canvas-container');
  // 預設純瀏覽模式，避免使用者想旋轉欣賞 101 時誤觸在塔身掛上裝飾

  // 使用者手動拖曳鏡頭時，立即取消自動轉鏡插值
  renderer.domElement.addEventListener('pointerdown', () => {
    camAnimTargetPos = null;
    camAnimTargetLook = null;
  });

  // 0. 臺北101 四面外牆獨立 T-Pad LED 像素字點燈控制
  const tpadInput = document.getElementById('tpad-text-input');
  const btnTpadApply = document.getElementById('btn-tpad-apply');
  const btnTpadOrient = document.getElementById('btn-tpad-orient');
  const btnTpadClear = document.getElementById('btn-tpad-clear');
  const btnTpadApplyAll = document.getElementById('btn-tpad-apply-all');

  const getActiveFace = () => state.tpadFaces[state.activeTpadFace] || state.tpadFaces[0];

  const syncTPadUI = () => {
    const face = getActiveFace();
    document.querySelectorAll('.tpad-face-tab').forEach((tab) => {
      tab.classList.toggle('active', Number(tab.dataset.tpadFace) === state.activeTpadFace);
    });
    if (tpadInput) tpadInput.value = face.text;
    btnTpadApply?.classList.toggle('active', face.enabled);
    if (btnTpadOrient) {
      btnTpadOrient.innerHTML = face.vertical
        ? '<i class="fa-solid fa-arrows-up-down"></i> 直書'
        : '<i class="fa-solid fa-arrows-left-right"></i> 橫書';
    }
    document.querySelectorAll('.tpad-color-dot').forEach((d) => {
      d.classList.toggle('active', d.dataset.tpadColor === face.color);
    });
  };
  window.__syncTPadUI = syncTPadUI;

  // 切換正面 / 右面 / 背面 / 左面分頁（自動將 3D 鏡頭平滑轉向該面，所見即所得！）
  document.querySelectorAll('.tpad-face-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.activeTpadFace = Number(tab.dataset.tpadFace) || 0;
      syncTPadUI();
      focusCameraOnTowerFace(state.activeTpadFace);
      showToast(`已轉向臺北101「${getActiveFace().label}」，輸入文字即時顯示`);
    });
  });

  btnTpadApply?.addEventListener('click', () => {
    const face = getActiveFace();
    const val = (tpadInput?.value || '').trim();
    face.text = val;
    face.enabled = Boolean(val);
    renderTPadFace(state.activeTpadFace);
    syncTPadUI();
    audioEngine.playPlaceOrnament();
    showToast(face.enabled ? `已點亮臺北101「${face.label}」像素字！` : `已熄滅「${face.label}」像素字`);
  });

  tpadInput?.addEventListener('input', () => {
    const face = getActiveFace();
    face.text = tpadInput.value;
    face.enabled = Boolean(tpadInput.value.trim());
    renderTPadFace(state.activeTpadFace);
    btnTpadApply?.classList.toggle('active', face.enabled);
  });

  btnTpadOrient?.addEventListener('click', () => {
    const face = getActiveFace();
    face.vertical = !face.vertical;
    renderTPadFace(state.activeTpadFace);
    syncTPadUI();
    showToast(`「${face.label}」已切換為${face.vertical ? '經典直書' : '橫書'}像素字`);
  });

  btnTpadClear?.addEventListener('click', () => {
    const face = getActiveFace();
    face.enabled = false;
    renderTPadFace(state.activeTpadFace);
    syncTPadUI();
    showToast(`已熄滅臺北101「${face.label}」像素字`);
  });

  btnTpadApplyAll?.addEventListener('click', () => {
    const src = getActiveFace();
    state.tpadFaces.forEach((f, idx) => {
      f.text = src.text;
      f.vertical = src.vertical;
      f.color = src.color;
      f.enabled = src.enabled;
      renderTPadFace(idx);
    });
    audioEngine.playStarMagic();
    showToast('已將目前文字與燈色同步套用到 101 全部四面！');
  });

  document.querySelectorAll('.tpad-color-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      const face = getActiveFace();
      face.color = dot.dataset.tpadColor || 'white';
      face.enabled = true;
      renderTPadFace(state.activeTpadFace);
      syncTPadUI();
    });
  });

  document.querySelectorAll('.tpad-preset-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const face = getActiveFace();
      face.text = chip.dataset.tpadPreset || '';
      face.enabled = true;
      renderTPadFace(state.activeTpadFace);
      syncTPadUI();
      audioEngine.playPlaceOrnament();
      showToast(`已點亮「${face.label}」像素字！`);
    });
  });

  syncTPadUI();

  // 1. 裝飾品選擇按鈕
  document.querySelectorAll('.ornament-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.ornament-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.selectedOrnament = btn.dataset.ornament;

      if (state.selectedOrnament === 'view') {
        canvasContainer.classList.remove('decorating', 'removing');
        showToast('已切換為「純瀏覽模式」，可自由旋轉欣賞臺北101');
      } else if (state.selectedOrnament === 'remove') {
        canvasContainer.classList.remove('decorating');
        canvasContainer.classList.add('removing');
        showToast('已切換為「指定移除模式」，直接點擊塔上裝飾、阻尼寶寶或許願天燈即可移除！');
      } else {
        canvasContainer.classList.remove('removing');
        canvasContainer.classList.add('decorating');
        showToast(`已選擇「${btn.textContent.trim()}」，直接點擊 101 塔身即可掛上！`);
      }
    });
  });

  document.getElementById('btn-auto-decorate')?.addEventListener('click', () => autoDecorateTower(16));
  document.getElementById('btn-undo-ornament')?.addEventListener('click', undoLastOrnament);
  document.getElementById('btn-clear-ornaments')?.addEventListener('click', clearAllOrnaments);

  // 2. 燈光主題切換
  document.querySelectorAll('.theme-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.theme-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      applyTheme(btn.dataset.theme);
    });
  });

  // 3. 外牆眉燈動態效果切換
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.lightMode = btn.dataset.lightMode;
      showToast(`外牆眉燈已切換為「${btn.textContent.trim()}」模式`);
    });
  });

  // 4. 持續煙火（一直放模式）＋ 螺旋煙火 ＋ 祈福天燈 ＋ 阻尼寶寶
  const autoShowBtn = document.getElementById('btn-auto-show');

  const stopAutoShowFireworks = () => {
    state.autoShowFireworks = false;
    if (autoShowTimer) {
      clearInterval(autoShowTimer);
      autoShowTimer = null;
    }
    if (autoShowBtn) {
      autoShowBtn.classList.remove('active');
      autoShowBtn.innerHTML = '<i class="fa-solid fa-infinity"></i> 持續煙火';
    }
  };
  window.__stopAutoShowFireworks = stopAutoShowFireworks;

  const fireNextAutoShowWave = () => {
    const step = autoShowStep % 4;
    autoShowStep++;
    if (step === 0) {
      spawnSpiralFirework();
    } else if (step === 1) {
      spawnTowerSideBurst(Math.floor(Math.random() * 4) * 2 + 1);
      setTimeout(() => spawnFirework(), 260);
    } else if (step === 2) {
      spawnFirework(new THREE.Vector3(-3.8 + Math.random() * 2, 9.6 + Math.random() * 2.4, -1));
      setTimeout(() => spawnFirework(new THREE.Vector3(2.2 + Math.random() * 2, 9.8 + Math.random() * 2.4, -1)), 300);
    } else {
      spawnTowerSideBurst(2);
      setTimeout(() => spawnTowerSideBurst(6), 240);
    }
  };

  autoShowBtn?.addEventListener('click', () => {
    if (state.autoShowFireworks) {
      stopAutoShowFireworks();
      showToast('已停止 101 持續煙火模式');
      return;
    }
    state.autoShowFireworks = true;
    autoShowStep = 0;
    autoShowBtn.classList.add('active');
    autoShowBtn.innerHTML = '<i class="fa-solid fa-stop"></i> 停止煙火';
    fireNextAutoShowWave();
    autoShowTimer = setInterval(fireNextAutoShowWave, 1650);
    showToast('已開啟 101 跨年持續煙火模式！繽紛與螺旋煙火不間斷綻放！');
  });

  document.getElementById('btn-spiral-fw')?.addEventListener('click', () => {
    spawnSpiralFirework();
  });

  const lanternBtn = document.getElementById('btn-santa');
  lanternBtn?.addEventListener('click', () => {
    state.lanternsEnabled = !state.lanternsEnabled;
    lanternBtn.classList.toggle('active', state.lanternsEnabled);
    if (state.lanternsEnabled) {
      audioEngine.playSleighBells();
      showToast('平溪祈福天燈升空囉！點擊天燈還能領取 101 驚喜祝福！');
    } else {
      showToast('已暫時收起背景祈福天燈');
    }
  });

  document.getElementById('btn-add-snowman')?.addEventListener('click', () => addDamperBaby());

  // 4c. 潔淨夜景背景模式切換
  const cleanExitWrap = document.getElementById('clean-mode-exit');
  const setCleanMode = (enabled) => {
    if (enabled) studioController?.closeStudio();
    document.body.classList.toggle('clean-mode', enabled);
    cleanExitWrap?.classList.toggle('hidden', !enabled);
    if (!enabled && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  document.getElementById('btn-clean-mode')?.addEventListener('click', () => setCleanMode(true));
  document.getElementById('btn-exit-clean-mode')?.addEventListener('click', () => setCleanMode(false));
  document.getElementById('btn-toggle-fullscreen')?.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('clean-mode')) {
      setCleanMode(false);
    }
  });

  // 4b. 純淨臺北星空切換（璀璨 -> 微光 -> 關閉）
  const starBtn = document.getElementById('btn-snow');
  starBtn?.addEventListener('click', () => {
    state.starLevel = (state.starLevel + 2) % 3; // 2 -> 1 -> 0 -> 2
    const labels = ['星空：關閉', '星空：微光', '星空：璀璨'];
    starBtn.innerHTML = `<i class="fa-solid fa-star"></i> ${labels[state.starLevel]}`;
    starBtn.classList.toggle('active', state.starLevel > 0);
    syncStarfieldAppearance();
  });

  // 5. 自動旋轉切換
  const rotateBtn = document.getElementById('btn-rotate');
  rotateBtn?.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    rotateBtn.classList.toggle('active', state.autoRotate);
  });

  // 6. 101 塔身跨年大秀按鈕
  document.getElementById('btn-star-magic')?.addEventListener('click', triggerTowerShow);

  // 7. 重設視角按鈕
  document.getElementById('btn-reset-cam')?.addEventListener('click', () => {
    camera.position.set(0, 6.2, 17.8);
    controls.target.set(0, 4.9, 0);
    controls.update();
    showToast('已重設為臺北101 最佳觀賞視角');
  });

  // 8. 八音盒音樂控制
  const musicBtn = document.getElementById('btn-music');
  const songSelect = document.getElementById('song-select');
  const btnPrevSong = document.getElementById('btn-prev-song');
  const btnPlaySong = document.getElementById('btn-play-song');
  const btnNextSong = document.getElementById('btn-next-song');

  function syncMusicUI() {
    const playing = audioEngine.musicPlaying;
    if (musicBtn) {
      musicBtn.classList.toggle('active', playing);
      musicBtn.setAttribute('aria-pressed', String(playing));
    }
    if (songSelect) {
      songSelect.value = String(audioEngine.currentSongIndex);
    }
    if (btnPlaySong) {
      btnPlaySong.classList.toggle('active', playing);
      btnPlaySong.innerHTML = playing
        ? '<i class="fa-solid fa-pause"></i> 暫停'
        : '<i class="fa-solid fa-play"></i> 播放';
    }
  }

  const toggleMusicAction = () => {
    const playing = audioEngine.toggleMusic();
    syncMusicUI();
    showToast(playing ? `正在播放：${audioEngine.currentSong.title}` : '已暫停 101 慶典音樂盒');
  };

  musicBtn?.addEventListener('click', toggleMusicAction);
  btnPlaySong?.addEventListener('click', toggleMusicAction);

  songSelect?.addEventListener('change', () => {
    const song = audioEngine.selectSong(Number(songSelect.value), true);
    syncMusicUI();
    showToast(`已切換並播放：${song.title}`);
  });

  btnPrevSong?.addEventListener('click', () => {
    const song = audioEngine.prevSong();
    syncMusicUI();
    showToast(`已切換至上一首：${song.title}`);
  });

  btnNextSong?.addEventListener('click', () => {
    const song = audioEngine.nextSong();
    syncMusicUI();
    showToast(`已切換至下一首：${song.title}`);
  });

  // 9. 音效開關
  const soundBtn = document.getElementById('btn-sound');
  soundBtn?.addEventListener('click', () => {
    const enabled = audioEngine.toggleSfx();
    soundBtn.classList.toggle('active', enabled);
    soundBtn.setAttribute('aria-pressed', String(enabled));
    const icon = soundBtn.querySelector('i');
    if (icon) {
      icon.className = enabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
    }
    showToast(enabled ? '已開啟互動音效' : '已關閉互動音效');
  });

  // 10. 施放 101 跨年煙火
  document.getElementById('btn-firework')?.addEventListener('click', () => {
    document.getElementById('toast-message')?.classList.remove('show');
    spawnTowerSideBurst(Math.floor(Math.random() * TOWER_TIERS.length));
    setTimeout(() => spawnFirework(), 220);
    setTimeout(() => spawnFirework(), 480);
  });

  // 11. 攝影棚初始化
  studioController = initCaptureStudio({
    getCanvas: () => renderer.domElement,
    renderNow: () => composer.render(),
    showToast,
    adjustCameraZoom: (factor) => {
      const offset = camera.position.clone().sub(controls.target);
      const nextLen = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
      offset.setLength(nextLen);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    },
    resetCamera: () => {
      camera.position.set(0, 6.2, 17.8);
      controls.target.set(0, 4.9, 0);
      controls.update();
    }
  });

  // 11b. 彩色文字煙火控制
  const fwContainer = document.getElementById('color-text-fireworks');
  const customFwForm = document.getElementById('custom-fw-form');
  const customFwInput = document.getElementById('custom-fw-input');
  const btnSaveFwText = document.getElementById('btn-save-fw-text');
  const btnAutoFw = document.getElementById('btn-auto-fw');
  const btnSelectAllFw = document.getElementById('btn-select-all-fw');
  const fwColorPalette = ['#00f5d4', '#ff6b8b', '#ffe066', '#ffb74d', '#80ffdb', '#e0aaff', '#4ea8de'];

  function renderTextFireworkButtons() {
    if (!fwContainer) return;
    fwContainer.innerHTML = state.textFireworkPresets
      .map((item) => {
        const delBtn = item.isCustom
          ? `<button type="button" class="fw-delete-btn" data-fw-action="delete" title="刪除此自訂文字按鈕"><i class="fa-solid fa-xmark"></i></button>`
          : '';
        return `
          <div class="fw-chip-wrap ${item.selected ? 'selected' : ''}" data-fw-id="${escapeHtml(item.id)}" style="--fw-color: ${escapeHtml(item.color)}">
            <button type="button" class="fw-select-toggle" data-fw-action="toggle" title="${item.selected ? '已選取自動輪播（點擊取消）' : '加入自動輪播'}">
              <i class="fa-solid ${item.selected ? 'fa-circle-check' : 'fa-circle'}"></i>
            </button>
            <button type="button" class="text-fw-btn" data-fw-action="fire" title="點擊立即施放此彩色文字煙火">${escapeHtml(item.text)}</button>
            ${delBtn}
          </div>`;
      })
      .join('');
    updateSelectAllFwLabel();
  }
  window.__renderTextFireworkButtons = renderTextFireworkButtons;

  function updateSelectAllFwLabel() {
    if (!btnSelectAllFw) return;
    const allSelected = state.textFireworkPresets.length > 0 && state.textFireworkPresets.every((p) => p.selected);
    btnSelectAllFw.innerHTML = allSelected
      ? '<i class="fa-solid fa-ban"></i> 取消全選'
      : '<i class="fa-solid fa-check-double"></i> 全選';
  }

  function stopAutoTextFireworks() {
    state.autoTextFireworks = false;
    if (autoFwTimer) {
      clearInterval(autoFwTimer);
      autoFwTimer = null;
    }
    if (btnAutoFw) {
      btnAutoFw.classList.remove('active');
      btnAutoFw.innerHTML = '<i class="fa-solid fa-play"></i> 自動輪播所選';
    }
  }
  window.__stopAutoTextFireworks = stopAutoTextFireworks;

  function fireNextSelectedTextFirework() {
    const selectedList = state.textFireworkPresets.filter((p) => p.selected);
    if (selectedList.length === 0) {
      stopAutoTextFireworks();
      return;
    }
    const item = selectedList[autoFwPlayCursor % selectedList.length];
    autoFwPlayCursor = (autoFwPlayCursor + 1) % selectedList.length;
    spawnTextFirework(item.text, item.color);
  }

  function toggleAutoTextFireworks() {
    if (state.autoTextFireworks) {
      stopAutoTextFireworks();
      showToast('已停止自動輪播文字煙火');
      return;
    }
    const selectedList = state.textFireworkPresets.filter((p) => p.selected);
    if (selectedList.length === 0) {
      showToast('請先點選文字左側圓點，勾選至少一組要輪播的文字煙火！');
      return;
    }
    state.autoTextFireworks = true;
    autoFwPlayCursor = 0;
    if (btnAutoFw) {
      btnAutoFw.classList.add('active');
      btnAutoFw.innerHTML = '<i class="fa-solid fa-stop"></i> 停止輪播';
    }
    fireNextSelectedTextFirework();
    autoFwTimer = setInterval(fireNextSelectedTextFirework, 950);
  }

  fwContainer?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fw-action]');
    if (!btn) return;
    const wrap = btn.closest('.fw-chip-wrap');
    const id = wrap?.dataset.fwId;
    const idx = state.textFireworkPresets.findIndex((p) => p.id === id);
    if (idx === -1) return;

    const action = btn.dataset.fwAction;
    if (action === 'fire') {
      spawnTextFirework(state.textFireworkPresets[idx].text, state.textFireworkPresets[idx].color);
    } else if (action === 'toggle') {
      state.textFireworkPresets[idx].selected = !state.textFireworkPresets[idx].selected;
      renderTextFireworkButtons();
    } else if (action === 'delete') {
      state.textFireworkPresets.splice(idx, 1);
      renderTextFireworkButtons();
      showToast('已刪除該自訂文字煙火按鈕');
    }
  });

  btnSaveFwText?.addEventListener('click', () => {
    const val = (customFwInput?.value || '').trim();
    if (!val) {
      showToast('請先輸入想儲存的煙火文字');
      customFwInput?.focus();
      return;
    }
    const color = fwColorPalette[state.textFireworkPresets.length % fwColorPalette.length];
    state.textFireworkPresets.push({
      id: `fw-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text: val,
      color,
      selected: true,
      isCustom: true
    });
    customFwInput.value = '';
    renderTextFireworkButtons();
    spawnTextFirework(val, color);
  });

  customFwForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = customFwInput.value.trim();
    if (!val) return;
    const c = fwColorPalette[Math.floor(Math.random() * fwColorPalette.length)];
    spawnTextFirework(val, c);
    customFwInput.value = '';
  });

  btnAutoFw?.addEventListener('click', toggleAutoTextFireworks);
  btnSelectAllFw?.addEventListener('click', () => {
    const allSelected = state.textFireworkPresets.every((p) => p.selected);
    state.textFireworkPresets.forEach((p) => {
      p.selected = !allSelected;
    });
    renderTextFireworkButtons();
  });

  renderTextFireworkButtons();

  // 11c. 匯出／匯入設定 JSON 與一鍵清除所有設定
  document.getElementById('btn-export-json')?.addEventListener('click', exportAllSettingsJson);
  const inputImportJson = document.getElementById('input-import-json');
  document.getElementById('btn-import-json')?.addEventListener('click', () => {
    inputImportJson?.click();
  });
  inputImportJson?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        importAllSettingsJson(parsed);
      } catch (_) {
        showToast('匯入失敗：JSON 檔案格式不正確');
      }
      inputImportJson.value = '';
    };
    reader.readAsText(file, 'utf-8');
  });

  // 兩段式防誤觸清除所有設定（第一次點擊進入 3 秒確認狀態）
  const resetAllBtn = document.getElementById('btn-reset-all');
  let resetConfirmTimer = null;
  resetAllBtn?.addEventListener('click', () => {
    if (!resetAllBtn.classList.contains('confirming')) {
      resetAllBtn.classList.add('confirming');
      resetAllBtn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> 確定清除全部？（再點一次）';
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = setTimeout(() => {
        resetAllBtn.classList.remove('confirming');
        resetAllBtn.innerHTML = '<i class="fa-solid fa-broom"></i> 一鍵清除所有設定';
      }, 3200);
      return;
    }
    clearTimeout(resetConfirmTimer);
    resetAllBtn.classList.remove('confirming');
    resetAllBtn.innerHTML = '<i class="fa-solid fa-broom"></i> 一鍵清除所有設定';
    resetAllSettings();
  });

  // 12. 全尺寸點燈工坊面板開關（桌機支援收合展開，手機為底部抽屜）
  const panel = document.getElementById('control-panel');
  const togglePanelBtn = document.getElementById('btn-toggle-panel');
  const closePanelBtn = document.getElementById('btn-close-panel');

  const syncPanelToggleState = () => {
    const isMobile = window.innerWidth <= 768;
    const isOpen = isMobile
      ? panel.classList.contains('open')
      : !panel.classList.contains('desktop-collapsed');
    togglePanelBtn?.classList.toggle('active', isOpen);
    togglePanelBtn?.setAttribute('aria-expanded', String(isOpen));
  };

  togglePanelBtn?.addEventListener('click', () => {
    const isMobile = window.innerWidth <= 768;
    if (isMobile) {
      panel.classList.toggle('open');
    } else {
      panel.classList.toggle('desktop-collapsed');
    }
    syncPanelToggleState();
  });

  closePanelBtn?.addEventListener('click', () => {
    const isMobile = window.innerWidth <= 768;
    if (isMobile) {
      panel.classList.remove('open');
    } else {
      panel.classList.add('desktop-collapsed');
    }
    syncPanelToggleState();
  });

  window.addEventListener('resize', syncPanelToggleState);
  syncPanelToggleState();

  // 13. 祝福彈窗關閉
  const blessingModal = document.getElementById('blessing-modal');
  const closeBlessing = () => blessingModal?.classList.add('hidden');
  document.getElementById('btn-close-blessing')?.addEventListener('click', closeBlessing);
  document.getElementById('btn-ok-blessing')?.addEventListener('click', closeBlessing);
  blessingModal?.addEventListener('click', (e) => {
    if (e.target === blessingModal) closeBlessing();
  });

  // 14. 天燈許願彈窗互動
  const wishModal = document.getElementById('wish-modal');
  const wishForm = document.getElementById('wish-form');
  const wishInput = document.getElementById('wish-input');
  const wishAuthorInput = document.getElementById('wish-author-input');
  const wishHistory = document.getElementById('wish-history');
  const wishBanner = document.getElementById('wish-banner');
  const wishBannerText = document.getElementById('wish-banner-text');
  const btnWishSubmit = document.getElementById('btn-wish-submit');
  const btnWishCancelEdit = document.getElementById('btn-wish-cancel-edit');
  let bannerTimer = null;
  let editingWishId = null;

  function setWishThemeUI(themeKey) {
    state.selectedWishTheme = themeKey || 'gold';
    document.querySelectorAll('.wish-color-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.wishTheme === state.selectedWishTheme);
    });
  }

  function resetWishFormMode() {
    editingWishId = null;
    if (wishInput) wishInput.value = '';
    if (wishAuthorInput) wishAuthorInput.value = '';
    setWishThemeUI('gold');
    if (btnWishSubmit) btnWishSubmit.innerHTML = '<i class="fa-solid fa-paper-plane"></i> 施放許願天燈';
    btnWishCancelEdit?.classList.add('hidden');
  }

  function startEditWish(wishObj) {
    if (!wishObj) return;
    editingWishId = wishObj.id;
    if (wishInput) wishInput.value = wishObj.text;
    if (wishAuthorInput) wishAuthorInput.value = wishObj.author || '';
    setWishThemeUI(wishObj.theme || 'gold');
    if (btnWishSubmit) btnWishSubmit.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> 儲存修改';
    btnWishCancelEdit?.classList.remove('hidden');
    wishModal?.classList.remove('hidden');
    setTimeout(() => wishInput?.focus(), 80);
  }

  function renderWishHistory() {
    if (!wishHistory) return;
    if (state.wishes.length === 0) {
      wishHistory.innerHTML = '';
      return;
    }
    wishHistory.innerHTML = state.wishes
      .map((w) => {
        const authorHtml = w.author
          ? `<span class="wish-item-author">— ${escapeHtml(w.author)}</span>`
          : '';
        return `
          <div class="wish-item" data-wish-id="${escapeHtml(w.id)}">
            <div class="wish-item-main">
              <div class="wish-item-text">
                <i class="fa-solid fa-fire-flame-curved"></i>
                <span>${escapeHtml(w.text)}</span>
              </div>
              ${authorHtml}
            </div>
            <div class="wish-item-actions">
              <button type="button" class="wish-mini-btn" data-wish-action="export" title="匯出許願卡片 PNG">
                <i class="fa-solid fa-image"></i>
              </button>
              <button type="button" class="wish-mini-btn" data-wish-action="edit" title="編輯修改此願望">
                <i class="fa-solid fa-pen-to-square"></i>
              </button>
              <button type="button" class="wish-mini-btn danger" data-wish-action="delete" title="刪除此許願天燈">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          </div>`;
      })
      .join('');
  }
  window.__renderWishHistory = renderWishHistory;

  wishHistory?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wish-action]');
    if (!btn) return;
    const itemEl = btn.closest('.wish-item');
    const wishId = itemEl?.dataset.wishId;
    const wishObj = state.wishes.find((w) => w.id === wishId);
    if (!wishObj) return;

    const action = btn.dataset.wishAction;
    if (action === 'export') {
      exportWishCardImage(wishObj);
    } else if (action === 'edit') {
      startEditWish(wishObj);
    } else if (action === 'delete') {
      if (editingWishId === wishId) resetWishFormMode();
      deleteWishById(wishId);
    }
  });

  document.getElementById('btn-blessing-export-card')?.addEventListener('click', () => {
    if (activeBlessingWish) exportWishCardImage(activeBlessingWish);
  });
  document.getElementById('btn-blessing-edit-wish')?.addEventListener('click', () => {
    const target = activeBlessingWish;
    closeBlessing();
    if (target) startEditWish(target);
  });

  document.getElementById('btn-wish')?.addEventListener('click', () => {
    renderWishHistory();
    wishModal?.classList.remove('hidden');
    setTimeout(() => wishInput?.focus(), 100);
  });

  const closeWish = () => {
    wishModal?.classList.add('hidden');
    resetWishFormMode();
  };
  document.getElementById('btn-close-wish')?.addEventListener('click', closeWish);
  btnWishCancelEdit?.addEventListener('click', resetWishFormMode);
  wishModal?.addEventListener('click', (e) => {
    if (e.target === wishModal) closeWish();
  });

  document.querySelectorAll('.wish-color-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      setWishThemeUI(chip.dataset.wishTheme || 'gold');
    });
  });

  wishForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = wishInput.value.trim();
    const author = (wishAuthorInput?.value || '').trim();
    if (!text) return;

    if (editingWishId) {
      const target = state.wishes.find((w) => w.id === editingWishId);
      if (target) {
        target.text = text;
        target.author = author;
        target.theme = state.selectedWishTheme;
        updateWishLantern(target);
        renderWishHistory();
        resetWishFormMode();
        showToast('已更新願望文字與夜空中的 3D 許願天燈！');
      }
      return;
    }

    const newWish = {
      id: `wish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      author,
      theme: state.selectedWishTheme
    };
    state.wishes.unshift(newWish);
    resetWishFormMode();
    renderWishHistory();
    wishModal?.classList.add('hidden');

    launchWishLantern(newWish);
    spawnFirework();

    if (wishBanner && wishBannerText) {
      const signSuffix = author ? `（— ${author}）` : '';
      wishBannerText.textContent = `已施放文字許願天燈：${text}${signSuffix}`;
      wishBanner.classList.remove('hidden');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => wishBanner.classList.add('hidden'), 4600);
    }
  });
}

// ========================================================
// 匯出／匯入完整 JSON 設定檔
// ========================================================
function exportAllSettingsJson() {
  const payload = {
    app: 'Taipei101Shen',
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: {
      theme: state.theme,
      lightMode: state.lightMode,
      starLevel: state.starLevel,
      lanternsEnabled: state.lanternsEnabled,
      autoRotate: state.autoRotate,
      songIndex: audioEngine.currentSongIndex,
      tpadFaces: state.tpadFaces.map((f) => ({ ...f }))
    },
    ornaments: state.placedOrnaments.map((o) => ({
      type: o.userData.type || 'bauble',
      position: [
        Number(o.position.x.toFixed(4)),
        Number(o.position.y.toFixed(4)),
        Number(o.position.z.toFixed(4))
      ]
    })),
    damperBabies: state.damperBabies.map((b) => ({
      accentColor: b.userData.accentColor,
      styleType: b.userData.styleType,
      position: [Number(b.position.x.toFixed(4)), Number(b.position.z.toFixed(4))]
    })),
    textFireworkPresets: state.textFireworkPresets.map((p) => ({ ...p })),
    wishes: state.wishes.map((w) => {
      const lantern = state.wishLanterns.find((l) => l.userData.wishId === w.id);
      return {
        id: w.id,
        text: w.text,
        author: w.author || '',
        theme: w.theme || 'gold',
        orbit: lantern?.userData?.orbitCfg || null
      };
    })
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = `Taipei101Shen-config-${Date.now()}.json`;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  audioEngine.playPlaceOrnament();
  showToast('已匯出 Taipei101Shen 完整設定與許願天燈 JSON 檔！');
}

function importAllSettingsJson(data) {
  if (!data || typeof data !== 'object') {
    showToast('無效的設定檔內容');
    return;
  }

  while (state.placedOrnaments.length > 0) {
    towerGroup.remove(state.placedOrnaments.pop());
  }
  while (state.wishLanterns.length > 0) {
    scene.remove(state.wishLanterns.pop());
  }
  while (state.damperBabies.length > 0) {
    scene.remove(state.damperBabies.pop());
  }
  state.wishes = [];

  const cfg = data.settings || {};
  if (cfg.theme && THEMES[cfg.theme]) {
    applyTheme(cfg.theme);
    document.querySelectorAll('.theme-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.theme === cfg.theme);
    });
  }
  if (cfg.lightMode && ['twinkle', 'wave', 'rainbow'].includes(cfg.lightMode)) {
    state.lightMode = cfg.lightMode;
    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.lightMode === cfg.lightMode);
    });
  }
  if (typeof cfg.starLevel === 'number') {
    state.starLevel = Math.max(0, Math.min(2, Math.round(cfg.starLevel)));
    const starBtn = document.getElementById('btn-snow');
    const labels = ['星空：關閉', '星空：微光', '星空：璀璨'];
    if (starBtn) {
      starBtn.innerHTML = `<i class="fa-solid fa-star"></i> ${labels[state.starLevel]}`;
      starBtn.classList.toggle('active', state.starLevel > 0);
    }
    syncStarfieldAppearance();
  }
  const lanternVal = typeof cfg.lanternsEnabled === 'boolean' ? cfg.lanternsEnabled : cfg.santaEnabled;
  if (typeof lanternVal === 'boolean') {
    state.lanternsEnabled = lanternVal;
    document.getElementById('btn-santa')?.classList.toggle('active', state.lanternsEnabled);
  }
  if (typeof cfg.autoRotate === 'boolean') {
    state.autoRotate = cfg.autoRotate;
    document.getElementById('btn-rotate')?.classList.toggle('active', state.autoRotate);
  }
  if (typeof cfg.songIndex === 'number') {
    audioEngine.selectSong(cfg.songIndex, false);
    const songSelect = document.getElementById('song-select');
    if (songSelect) songSelect.value = String(audioEngine.currentSongIndex);
  }
  if (Array.isArray(cfg.tpadFaces) && cfg.tpadFaces.length === 4) {
    cfg.tpadFaces.forEach((f, idx) => {
      if (!f) return;
      state.tpadFaces[idx] = {
        ...state.tpadFaces[idx],
        text: typeof f.text === 'string' ? f.text : state.tpadFaces[idx].text,
        vertical: typeof f.vertical === 'boolean' ? f.vertical : true,
        color: typeof f.color === 'string' ? f.color : 'white',
        enabled: typeof f.enabled === 'boolean' ? f.enabled : true
      };
    });
  } else if (typeof cfg.tpadText === 'string') {
    state.tpadFaces[0].text = cfg.tpadText;
    if (typeof cfg.tpadVertical === 'boolean') state.tpadFaces[0].vertical = cfg.tpadVertical;
    if (typeof cfg.tpadColor === 'string') state.tpadFaces[0].color = cfg.tpadColor;
    if (typeof cfg.tpadEnabled === 'boolean') state.tpadFaces[0].enabled = cfg.tpadEnabled;
  }
  renderAllTPadFaces();
  window.__syncTPadUI?.();

  if (Array.isArray(data.ornaments)) {
    const validTypes = new Set(['bauble', 'star', 'candy', 'bell', 'gift']);
    data.ornaments.forEach((item) => {
      if (!item || !Array.isArray(item.position) || item.position.length !== 3) return;
      const type = validTypes.has(item.type) ? item.type : 'bauble';
      const ornament = createOrnamentMesh(type);
      const localPos = new THREE.Vector3(item.position[0], item.position[1], item.position[2]);
      ornament.position.copy(localPos);
      const outward = new THREE.Vector3(localPos.x, 0, localPos.z).normalize();
      ornament.lookAt(localPos.clone().add(outward));
      ornament.userData.popProgress = 1;
      ornament.scale.setScalar(1);
      towerGroup.add(ornament);
      state.placedOrnaments.push(ornament);
    });
  }
  updateOrnamentCount();

  const babiesList = Array.isArray(data.damperBabies) ? data.damperBabies : data.snowmen;
  if (Array.isArray(babiesList)) {
    babiesList.forEach((b) => addDamperBaby(b, true));
  }
  updateDamperBtnLabel();

  if (Array.isArray(data.textFireworkPresets) && data.textFireworkPresets.length > 0) {
    state.textFireworkPresets = data.textFireworkPresets
      .filter((p) => p && typeof p.text === 'string' && p.text.trim())
      .map((p, idx) => ({
        id: p.id || `fw-imp-${idx}-${Date.now()}`,
        text: p.text.trim(),
        color: p.color || '#ffd166',
        selected: Boolean(p.selected),
        isCustom: Boolean(p.isCustom)
      }));
    window.__renderTextFireworkButtons?.();
  }

  if (Array.isArray(data.wishes)) {
    data.wishes.forEach((w) => {
      if (!w || typeof w.text !== 'string' || !w.text.trim()) return;
      const wishObj = {
        id: w.id || `wish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: w.text.trim(),
        author: typeof w.author === 'string' ? w.author.trim() : '',
        theme: WISH_LANTERN_THEMES[w.theme] ? w.theme : 'gold'
      };
      state.wishes.push(wishObj);
      launchWishLantern(wishObj, w.orbit || null, true);
    });
  }
  if (typeof window.__renderWishHistory === 'function') {
    window.__renderWishHistory();
  }

  audioEngine.playStarMagic();
  showToast(`已成功匯入設定（${state.placedOrnaments.length} 個裝飾、${state.wishes.length} 盞許願天燈）！`);
}

/** 一鍵清除所有設定並恢復預設狀態 */
function resetAllSettings() {
  while (state.placedOrnaments.length > 0) {
    towerGroup.remove(state.placedOrnaments.pop());
  }
  while (state.wishLanterns.length > 0) {
    scene.remove(state.wishLanterns.pop());
  }
  while (state.damperBabies.length > 0) {
    scene.remove(state.damperBabies.pop());
  }
  state.wishes = [];
  state.textFireworkPresets = DEFAULT_TEXT_FIREWORKS.map((item) => ({ ...item }));
  window.__stopAutoTextFireworks?.();
  window.__stopAutoShowFireworks?.();
  window.__renderTextFireworkButtons?.();
  updateOrnamentCount();
  updateDamperBtnLabel();

  const wishHistory = document.getElementById('wish-history');
  if (wishHistory) wishHistory.innerHTML = '';
  document.getElementById('wish-banner')?.classList.add('hidden');

  state.selectedOrnament = 'view';
  state.selectedWishTheme = 'gold';
  state.lightMode = 'twinkle';
  state.starLevel = 2;
  state.lanternsEnabled = true;
  state.autoRotate = true;
  state.starMagicTime = 0;

  state.activeTpadFace = 0;
  state.tpadFaces = DEFAULT_TPAD_FACES.map((f) => ({ ...f }));
  renderAllTPadFaces();
  window.__syncTPadUI?.();

  applyTheme('classic');
  syncStarfieldAppearance();

  audioEngine.selectSong(0, false);
  audioEngine.stopMusic();
  audioEngine.sfxEnabled = true;

  const canvasContainer = document.getElementById('canvas-container');
  canvasContainer?.classList.remove('removing', 'decorating');
  document.querySelectorAll('.ornament-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.ornament === 'view');
  });
  document.querySelectorAll('.theme-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.theme === 'classic');
  });
  document.querySelectorAll('.mode-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.lightMode === 'twinkle');
  });
  document.querySelectorAll('.wish-color-chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.wishTheme === 'gold');
  });

  document.getElementById('btn-santa')?.classList.add('active');
  const starBtn = document.getElementById('btn-snow');
  if (starBtn) {
    starBtn.innerHTML = '<i class="fa-solid fa-star"></i> 星空：璀璨';
    starBtn.classList.add('active');
  }
  document.getElementById('btn-rotate')?.classList.add('active');

  const musicBtn = document.getElementById('btn-music');
  if (musicBtn) {
    musicBtn.classList.remove('active');
    musicBtn.setAttribute('aria-pressed', 'false');
  }
  const songSelect = document.getElementById('song-select');
  if (songSelect) songSelect.value = '0';
  const btnPlaySong = document.getElementById('btn-play-song');
  if (btnPlaySong) {
    btnPlaySong.classList.remove('active');
    btnPlaySong.innerHTML = '<i class="fa-solid fa-play"></i> 播放';
  }
  const soundBtn = document.getElementById('btn-sound');
  if (soundBtn) {
    soundBtn.classList.add('active');
    soundBtn.setAttribute('aria-pressed', 'true');
    const icon = soundBtn.querySelector('i');
    if (icon) icon.className = 'fa-solid fa-volume-high';
  }

  camera.position.set(0, 6.2, 17.8);
  controls.target.set(0, 4.9, 0);
  controls.update();
  resetMascotPosition();
  studioController?.closeStudio();

  showToast('已一鍵清除所有設定，恢復最初潔淨狀態！');
}

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// ========================================================
// 啟動應用程式
// ========================================================
function bootstrap() {
  initScene();
  bindUI();
  initMascot();
  animate();

  // 待毛筆書法字體載入完成後自動刷新所有天燈貼圖，確保呈現最正統毛筆筆觸
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      [...skyLanternList, ...state.wishLanterns].forEach((lantern) => {
        if (!lantern?.userData?.faceMat) return;
        const { text, author, themeKey } = lantern.userData;
        const freshTex = createLanternFaceTexture(text, author || '', themeKey || 'gold');
        if (lantern.userData.faceMat.map) lantern.userData.faceMat.map.dispose();
        lantern.userData.faceMat.map = freshTex;
        lantern.userData.faceMat.emissiveMap = freshTex;
        lantern.userData.faceMat.needsUpdate = true;
      });
    });
  }

  const loading = document.getElementById('loading-overlay');
  if (loading) {
    setTimeout(() => {
      loading.classList.add('fade-out');
      showToast('歡迎來到 Taipei101Shen！施放文字許願天燈、點擊塔尖欣賞 101 跨年大秀！');
    }, 450);
  }
}

bootstrap();
