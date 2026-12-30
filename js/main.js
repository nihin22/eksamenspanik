import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { initAudio, sfx, line, hasLine, setMusic, setTension, setListener, toggleMusic } from "./audio.js";
import { QUESTIONS, NAMES, LEVELS, grade } from "./data.js";
import { person, pose, setFace } from "./people.js";

// ---------------------------------------------------------------- helpers
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const LETTERS = ["A", "B", "C", "D"];
function toast(text, bad) { const d = document.createElement("div"); d.className = "toast" + (bad ? " bad" : ""); d.textContent = text; $("toasts").appendChild(d); setTimeout(() => d.remove(), 4200); }
const PROG_KEY = "eksamenspanik.unlocked";
let unlocked = 1; try { unlocked = Math.max(1, parseInt(localStorage.getItem(PROG_KEY) || "1", 10)); } catch (e) {}

// ---------------------------------------------------------------- renderer
// low: no shadows, lower resolution. normal: shadows drawn once per room, not every frame. high: everything live.
const QUALITY = { low: { ratio: 0.7, aa: false, shadows: false }, normal: { ratio: 1, aa: false, shadows: "baked" }, high: { ratio: Math.min(devicePixelRatio, 2), aa: true, shadows: "live" } };
let qName = "normal"; try { qName = localStorage.getItem("eksamenspanik.quality") || "normal"; } catch (e) {}
if (!QUALITY[qName]) qName = "normal";
const Q = QUALITY[qName];
const canvas = $("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: "high-performance" });
let pixelRatio = Q.ratio; renderer.setPixelRatio(pixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = !!Q.shadows; renderer.shadowMap.type = Q.shadows === "live" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = Q.shadows === "live";
const LIVE_SHADOWS = Q.shadows === "live";
const refreshShadows = () => { renderer.shadowMap.needsUpdate = true; };
// things that move only cast shadows when shadows are live, otherwise they would leave a shadow behind
const castIfLive = (obj) => obj.traverse((o) => { if (o.isMesh) o.castShadow = LIVE_SHADOWS && o.castShadow; });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c7);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(72, 1, 0.03, 200);
camera.rotation.order = "YXZ"; scene.add(camera);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

const hemi = new THREE.HemisphereLight(0xfff6e5, 0x6d6452, 0.55); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 1.6); sun.position.set(-40, 30, 92); sun.castShadow = true;
sun.shadow.mapSize.set(LIVE_SHADOWS ? 2048 : 1024, LIVE_SHADOWS ? 2048 : 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 120 }); sun.shadow.bias = -0.0005;
sun.target.position.set(0, 0, 98); scene.add(sun, sun.target);
// one pool of four ceiling lights that moves to the room you are in (fewer lights = much faster)
const lamps = [];
for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xfff5df, 10, 16, 1.6); scene.add(l); lamps.push(l); }
function placeLamps(where) {
  const P = where === "hub" ? [[-12, 2.9, 0], [-4, 2.9, 0], [4, 2.9, 0], [12, 2.9, 0]] : [[-5.5, 3.3, 93], [5.5, 3.3, 93], [-5.5, 3.3, 103.5], [5.5, 3.3, 103.5]];
  lamps.forEach((l, i) => { l.position.set(...P[i]); l.distance = where === "hub" ? 13 : 19; if (where === "hub") l.intensity = 9; });
}
placeLamps("hub");
// everything for each room lives in its own group, so the room you are not in is not drawn at all
const hubGroup = new THREE.Group(), hallGroup = new THREE.Group(); scene.add(hubGroup, hallGroup);
function showRoom(where) { hubGroup.visible = where === "hub"; hallGroup.visible = where !== "hub"; placeLamps(where); }
// ---------------------------------------------------------------- textures (drawn in code)
function tex(w, h, draw, rep) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.userData = { canvas: c, ctx: g }; return t;
}
const noise = (g, w, h, a) => { for (let i = 0; i < w * h / 30; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } };
const T = {
  lino: tex(256, 256, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? "#dcd5c3" : "#a39a84"; g.fillRect(x * 64, y * 64, 64, 64); g.strokeStyle = "rgba(0,0,0,.12)"; g.strokeRect(x * 64 + 0.5, y * 64 + 0.5, 63, 63); } noise(g, w, h, 0.07); }, [24, 6]),
  parquet: tex(512, 512, (g, w, h) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 5; x++) { const l = 140 + Math.random() * 40; g.fillStyle = `rgb(${l},${Math.round(l * 0.68)},${Math.round(l * 0.4)})`; const off = (y % 2) * 64; g.fillRect(x * 128 + off - 128, y * 32, 126, 30); } for (let i = 0; i < 300; i++) { g.strokeStyle = `rgba(70,40,15,${Math.random() * 0.15})`; g.beginPath(); const y = Math.random() * h; g.moveTo(Math.random() * w, y); g.lineTo(Math.random() * w, y + 1); g.stroke(); } }, [6, 6]),
  wall: tex(256, 256, (g, w, h) => { g.fillStyle = "#ece4cf"; g.fillRect(0, 0, w, h); noise(g, w, h, 0.025); g.fillStyle = "#6f8f7a"; g.fillRect(0, h * 0.72, w, h * 0.28); g.fillStyle = "#4f6b5a"; g.fillRect(0, h * 0.72, w, 5); g.fillStyle = "#3d5245"; g.fillRect(0, h - 10, w, 10); }, [8, 1]),
  ceil: tex(256, 256, (g, w, h) => { g.fillStyle = "#f2efe8"; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } g.strokeStyle = "#bdb6a8"; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } }, [10, 3]),
  locker: tex(128, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#2f5f96"); gr.addColorStop(0.5, "#4176b3"); gr.addColorStop(1, "#2f5f96"); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = "#24497a"; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h); g.fillRect(0, h - 4, w, 4); for (let i = 0; i < 6; i++) { g.fillStyle = "#1d3c64"; g.fillRect(30, 20 + i * 8, 68, 3); g.fillStyle = "#5a8ccc"; g.fillRect(30, 23 + i * 8, 68, 1); } g.fillStyle = "#c9ced6"; g.fillRect(w - 26, h * 0.5, 8, 26); g.fillStyle = "#fff"; g.fillRect(48, h - 40, 32, 14); g.fillStyle = "#333"; g.font = "bold 10px sans-serif"; g.fillText(String(100 + Math.floor(Math.random() * 300)), 52, h - 29); }, [1, 1]),
  chalk: tex(1024, 384, (g, w, h) => { g.fillStyle = "#24402f"; g.fillRect(0, 0, w, h); noise(g, w, h, 0.25); for (let i = 0; i < 30; i++) { g.fillStyle = "rgba(255,255,255,.04)"; g.fillRect(Math.random() * w, Math.random() * h, 120, 20); } g.fillStyle = "rgba(255,255,255,.88)"; g.font = "bold 58px 'Comic Sans MS', cursive"; g.fillText("EKSAMEN", 60, 95); g.font = "34px 'Comic Sans MS', cursive"; g.fillText("Mobiltelefoner afleveres ved katederet", 60, 170); g.fillText("Ingen snyd. Jeg ser ALT.  - Hr. Krage", 60, 225); g.fillText("Tid: 3 timer (eller til jeg bliver sur)", 60, 280); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 4; g.strokeRect(780, 60, 180, 120); g.fillText("x² = ?", 800, 130); }),
  poster: (title, color, sub) => tex(256, 352, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.font = "bold 30px sans-serif"; g.textAlign = "center"; title.split("|").forEach((l, i) => g.fillText(l, w / 2, 70 + i * 36)); g.font = "18px sans-serif"; sub.split("|").forEach((l, i) => g.fillText(l, w / 2, 230 + i * 24)); }),
  window: tex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#9fcdf5"); gr.addColorStop(1, "#e6f3ff"); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = "#6f9a5c"; g.fillRect(0, h * 0.72, w, h); g.fillStyle = "#4e7a3f"; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 32 + 10, h * 0.72, 18 + Math.random() * 14, Math.PI, 0); g.fill(); } g.fillStyle = "#f5f5f0"; g.fillRect(w / 2 - 4, 0, 8, h); g.fillRect(0, h / 2 - 4, w, 8); g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h); }),
  cork: tex(256, 160, (g, w, h) => { g.fillStyle = "#b8895a"; g.fillRect(0, 0, w, h); noise(g, w, h, 0.25); }),
  door: tex(128, 256, (g, w, h) => { g.fillStyle = "#8a5a33"; g.fillRect(0, 0, w, h); g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 4; g.strokeRect(14, 14, w - 28, h * 0.42); g.strokeRect(14, h * 0.5, w - 28, h * 0.44); g.fillStyle = "#cfe8ff"; g.fillRect(30, 30, w - 60, 60); g.fillStyle = "#d8c27a"; g.fillRect(w - 26, h * 0.52, 12, 8); }),
};
const M = {
  lino: new THREE.MeshStandardMaterial({ map: T.lino, roughness: 0.35 }),
  parquet: new THREE.MeshStandardMaterial({ map: T.parquet, roughness: 0.45 }),
  wall: new THREE.MeshStandardMaterial({ map: T.wall, roughness: 0.95 }),
  ceil: new THREE.MeshStandardMaterial({ map: T.ceil, roughness: 1 }),
  locker: new THREE.MeshStandardMaterial({ map: T.locker, roughness: 0.35, metalness: 0.5 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x8b9199, roughness: 0.35, metalness: 0.7 }),
  desk: new THREE.MeshStandardMaterial({ color: 0xd8c49b, roughness: 0.6 }),
  chair: new THREE.MeshStandardMaterial({ color: 0x2f5d8a, roughness: 0.5 }),
  chalk: new THREE.MeshStandardMaterial({ map: T.chalk, roughness: 0.9 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.6 }),
  window: new THREE.MeshBasicMaterial({ map: T.window }),
  light: new THREE.MeshBasicMaterial({ color: 0xfffdf3 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xfbfaf4, roughness: 0.9 }),
  cork: new THREE.MeshStandardMaterial({ map: T.cork, roughness: 1 }),
  door: new THREE.MeshStandardMaterial({ map: T.door, roughness: 0.7 }),
  radiator: new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.4, metalness: 0.3 }),
};

// ---------------------------------------------------------------- world building
const colliders = [];
function box(w, h, d, mat, x, y, z, collide = true, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m);
  if (collide) colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top: y + h / 2 });
  return m;
}
function plane(w, d, mat, x, y, z, rx, ry = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; scene.add(m); return m; }
const measure = document.createElement("canvas").getContext("2d");
function label(text, size = 0.35, color = "#fff", bg = "rgba(0,0,0,.55)") {
  measure.font = "bold 50px sans-serif"; const W = Math.max(512, Math.min(1400, Math.ceil(measure.measureText(text).width) + 80));
  const t = tex(W, 128, (g, w, h) => { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 20, w - 8, h - 40, 30); g.fill(); g.fillStyle = color; g.font = "bold 50px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, h / 2); });
  t.anisotropy = 1; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(size * W / 128, size, 1); s.renderOrder = 10; return s;
}
function room(x0, x1, z0, z1, h, floorMat, wallMat, tile) {
  const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const f = plane(W, D, floorMat, cx, 0, cz, -Math.PI / 2); f.material = floorMat.clone(); f.material.map = floorMat.map.clone(); f.material.map.repeat.set(W / tile, D / tile); f.material.map.needsUpdate = true;
  plane(W, D, M.ceil, cx, h, cz, Math.PI / 2);
  const wm = (len) => { const m = wallMat.clone(); m.map = wallMat.map.clone(); m.map.repeat.set(len / 3, 1); m.map.needsUpdate = true; return m; };
  box(W, h, 0.2, wm(W), cx, h / 2, z0 - 0.1); box(W, h, 0.2, wm(W), cx, h / 2, z1 + 0.1);
  box(0.2, h, D, wm(D), x0 - 0.1, h / 2, cz); box(0.2, h, D, wm(D), x1 + 0.1, h / 2, cz);
  for (let x = x0 + 2; x < x1 - 1; x += 4) for (let z = z0 + 2; z < z1 - 1; z += 4) { box(1.25, 0.06, 0.62, M.metal, x, h - 0.03, z, false); box(1.15, 0.02, 0.52, M.light, x, h - 0.065, z, false); }
}

// --- Hub: school hallway
const HUB = { x0: -16, x1: 16, z0: -3.5, z1: 3.5, h: 3.2, spawn: new THREE.Vector3(-13, 0, 0) };
room(HUB.x0, HUB.x1, HUB.z0, HUB.z1, HUB.h, M.lino, M.wall, 1.4);
for (let x = -12; x <= 12; x += 6) { const l = new THREE.PointLight(0xfff5df, 9, 14, 1.6); l.position.set(x, 2.9, 0); scene.add(l); }
for (let x = -15; x < -3; x += 0.62) box(0.6, 1.9, 0.5, M.locker, x + 0.3, 0.95, HUB.z0 + 0.25);
for (let x = 4; x < 15.4; x += 0.62) box(0.6, 1.9, 0.5, M.locker, x + 0.3, 0.95, HUB.z0 + 0.25);
for (let x = -5; x < 15; x += 4) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), M.window); w.position.set(x, 1.9, HUB.z1 - 0.01); w.rotation.y = Math.PI; scene.add(w); box(2.3, 0.06, 0.25, M.radiator, x, 0.95, HUB.z1 - 0.13, false); box(1.6, 0.6, 0.12, M.radiator, x, 0.55, HUB.z1 - 0.08); }
box(3.2, 1.6, 0.06, M.cork, 0, 1.55, HUB.z0 + 0.04, false);
box(3.4, 1.8, 0.04, M.frame, 0, 1.55, HUB.z0 + 0.02, false);
const signTex = tex(512, 640, () => {});
const signSheet = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.95), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.9 }));
signSheet.position.set(-0.6, 1.5, HUB.z0 + 0.09); scene.add(signSheet);
[["SKOLEFEST|fredag", "#c0392b", "Husk billet|Ingen eksamen"], ["HUSK", "#2e6f4e", "Snyd er forbudt|(Det ved du godt)"]].forEach(([a, c, b], i) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.75), new THREE.MeshStandardMaterial({ map: T.poster(a, c, b) })); p.position.set(0.45 + i * 0.7, 1.6, HUB.z0 + 0.09); scene.add(p); });
const hubSignLbl = label("Tilmelding til eksamen", 0.16); hubSignLbl.position.set(-0.6, 2.25, HUB.z0 + 0.3); scene.add(hubSignLbl);
const lvlTex = tex(1024, 640, () => {});
const lvlBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshStandardMaterial({ map: lvlTex, roughness: 0.8 }));
lvlBoard.position.set(-8, 1.6, HUB.z1 - 0.05); lvlBoard.rotation.y = Math.PI; scene.add(lvlBoard);
box(2.75, 1.75, 0.03, M.frame, -8, 1.6, HUB.z1 - 0.02, false);
const infoTex = tex(1024, 640, (g, w, h) => {
  g.fillStyle = "#24402f"; g.fillRect(0, 0, w, h); noise(g, w, h, 0.2);
  g.fillStyle = "#fff"; g.font = "bold 56px 'Comic Sans MS', cursive"; g.fillText("Sådan snyder du", 40, 74);
  g.font = "37px 'Comic Sans MS', cursive";
  ["1. Skriv dig på listen (opslagstavlen)", "2. Vælg niveau på tavlen ved siden af", "3. Gå til døren for enden af gangen", "Hold E ved en elev: kig på svarene", "C: gå på hug og gem dig bag bordene", "Køb guffer i slikautomaten (E)", "Sidder Hr. Krage ved katederet? Giv ham en guffer", "Bøger i hovedet: han er slået ud i 10 sek."].forEach((l, i) => { g.fillStyle = i < 3 ? "#f1c40f" : "rgba(255,255,255,.92)"; g.fillText(l, 50, 140 + i * 62, 930); });
});
const infoBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshStandardMaterial({ map: infoTex, roughness: 0.85 }));
infoBoard.position.set(-12.3, 1.6, HUB.z1 - 0.05); infoBoard.rotation.y = Math.PI; scene.add(infoBoard);
box(2.75, 1.75, 0.03, M.frame, -12.3, 1.6, HUB.z1 - 0.02, false);
const doorMesh = box(1.2, 2.2, 0.08, M.door, HUB.x1 - 0.05, 1.1, 0, false); doorMesh.rotation.y = Math.PI / 2;
const doorLbl = label("Eksamenslokale 2.14", 0.22); doorLbl.position.set(HUB.x1 - 0.4, 2.55, 0); scene.add(doorLbl);
box(1.6, 1.8, 0.5, new THREE.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 0.5 }), 9.5, 0.9, HUB.z1 - 0.3);
for (let i = 0; i < 3; i++) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.25, 16), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.25 })); cup.position.set(9 + i * 0.5, 1.95, HUB.z1 - 0.3); scene.add(cup); }
box(2.4, 0.45, 0.45, new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.6 }), -4, 0.22, HUB.z1 - 0.4);

// --- small props that make the school feel lived in (all static, merged into a few meshes later)
const C = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const MC = { red: C(0xc0392b, 0.5), black: C(0x1d1d1d, 0.5), bin: C(0x5d6d7e, 0.4, 0.6), white: C(0xf2f2f2, 0.4), yellow: C(0xf4c20d, 0.5), wood: C(0x8a5a33, 0.6), steel: C(0xb8bec6, 0.3, 0.8), apple: C(0xb3202a, 0.35), bottle: C(0x4aa3df, 0.15) };
const BAGS = [0x2c3e50, 0xc0392b, 0x27ae60, 0x8e44ad, 0xd35400, 0x16a085, 0x34495e].map((c) => C(c, 0.85));
const JACKETS = [0x1f3a5f, 0x7b241c, 0x145a32, 0x4d4d4d, 0xb9770e, 0x6c3483].map((c) => C(c, 0.9));
function mesh(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; scene.add(m); return m; }
function cyl(rt, rb, h, mat, x, y, z, collide = false, seg = 12) { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z); if (collide) colliders.push({ x0: x - rb, x1: x + rb, z0: z - rb, z1: z + rb, top: y + h / 2 }); return m; }
function picture(w, h, texture, x, y, z, ry, basic) { const m = mesh(new THREE.PlaneGeometry(w, h), basic ? new THREE.MeshBasicMaterial({ map: texture }) : new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 }), x, y, z, 0, ry); m.castShadow = false; return m; }
function bag(x, z, ry, k) { const mt = BAGS[k % BAGS.length]; mesh(new THREE.BoxGeometry(0.32, 0.4, 0.2), mt, x, 0.2, z, -0.12, ry); mesh(new THREE.BoxGeometry(0.24, 0.17, 0.07), mt, x + Math.sin(ry) * 0.13, 0.14, z + Math.cos(ry) * 0.13, 0, ry); }
function bin(x, z) { cyl(0.2, 0.17, 0.5, MC.bin, x, 0.25, z, true); cyl(0.205, 0.205, 0.03, MC.black, x, 0.5, z); }
function jacket(x, y, z, ry, k) { const j = mesh(new THREE.CapsuleGeometry(0.15, 0.45, 4, 8), JACKETS[k % JACKETS.length], x, y, z, 0, ry); j.scale.set(1, 1, 0.45); mesh(new THREE.SphereGeometry(0.1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), JACKETS[k % JACKETS.length], x, y + 0.36, z, 0, ry).scale.set(1.2, 0.8, 0.6); }
const poster = (title, color, sub) => T.poster(title, color, sub);
// hub: the end wall with coats, an exit sign, bins, a water fountain, a banner and posters
cyl(0.015, 0.015, 4, MC.steel, HUB.x0 + 0.15, 1.75, 0, false, 6).rotation.x = Math.PI / 2;
for (let i = 0; i < 7; i++) if (i !== 3) jacket(HUB.x0 + 0.25, 1.32, -1.8 + i * 0.6, Math.PI / 2, i);
for (let i = 0; i < 4; i++) bag(HUB.x0 + 0.35, [-2.6, -1.2, 1.4, 2.6][i], Math.PI / 2 + (Math.random() - 0.5), i + 2);
picture(0.8, 0.28, tex(256, 90, (g, w) => { g.fillStyle = "#1e8449"; g.fillRect(0, 0, w, 90); g.fillStyle = "#fff"; g.font = "bold 46px sans-serif"; g.textAlign = "center"; g.fillText("UDGANG", w / 2, 64); }), HUB.x0 + 0.02, 2.75, 0, Math.PI / 2, true);
bin(-2.4, HUB.z0 + 0.35); bin(3.5, HUB.z0 + 0.35); bin(HUB.x0 + 0.4, 2.9); bin(15.4, 2.9);
box(0.5, 0.85, 0.38, MC.white, 2.6, 0.43, HUB.z0 + 0.22); box(0.5, 0.06, 0.4, MC.steel, 2.6, 0.88, HUB.z0 + 0.24, false); cyl(0.012, 0.012, 0.1, MC.steel, 2.6, 0.95, HUB.z0 + 0.3, false, 6);
mesh(new THREE.BoxGeometry(0.34, 0.6, 0.02), MC.yellow, 2.4, 0.3, -2.3, -0.25, 0.4); mesh(new THREE.BoxGeometry(0.34, 0.6, 0.02), MC.yellow, 2.4, 0.3, -2.12, 0.25, 0.4);
const wet = label("Vådt gulv!", 0.12, "#222", "rgba(244,194,13,.95)"); wet.position.set(2.33, 0.75, -2.2); scene.add(wet);
const banner = mesh(new THREE.PlaneGeometry(4.2, 0.55), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, map: tex(1024, 134, (g, w) => { g.fillStyle = "#fbfaf4"; g.fillRect(0, 0, w, 134); g.fillStyle = "#c0392b"; g.font = "bold 70px 'Comic Sans MS', cursive"; g.textAlign = "center"; g.fillText("HELD OG LYKKE TIL EKSAMEN!", w / 2, 92); }) }), 6, 2.8, 0, 0, -Math.PI / 2); banner.castShadow = false;
[[-3, "STUDIE-|VEJLEDNING", "#2471a3", "Bange for eksamen?|Det er vi også"], [1, "KANTINEN", "#ca6f1e", "Onsdag:|Fiskefrikadeller"], [5, "FODBOLD", "#1e8449", "Frikvarter|Alle kan være med"]].forEach(([x, a, c, b]) => picture(0.55, 0.75, poster(a, c, b), x, 1.75, HUB.z1 - 0.02, Math.PI));
[[-10.5, "MISTET", "#7d3c98", "Grå hættetrøje|Lugter af kaffe"], [-6.5, "GUFFER", "#c0392b", "Slikautomaten|ved døren"], [7, "TERMINS-|PRØVE", "#34495e", "Uge 3|Lokale 2.14"], [11, "KOR", "#d4ac0d", "Torsdag 14.00|Vi synger falsk"]].forEach(([x, a, c, b]) => picture(0.42, 0.58, poster(a, c, b), x, 2.45, HUB.z0 + 0.02, 0));
const hubClockTex = tex(256, 256, (g) => { g.fillStyle = "#fff"; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.strokeStyle = "#222"; g.lineWidth = 12; g.stroke(); g.lineCap = "round"; g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(178, 108); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(120, 33); g.stroke(); });
mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ map: hubClockTex }), 0, 2.75, HUB.z0 + 0.02);
for (let i = 0; i < 5; i++) bag(-14 + i * 2.3 + Math.random() * 0.5, HUB.z0 + 0.7, Math.random() * 0.8 - 0.4, i);
for (let i = 0; i < 3; i++) bag(5 + i * 3.1, HUB.z0 + 0.7, Math.random() * 0.8 - 0.4, i + 3);
bag(-5.5, HUB.z1 - 0.4, 0.3, 1);
cyl(0.09, 0.09, 0.5, MC.red, HUB.x1 - 0.2, 0.5, -1.4, false); cyl(0.04, 0.05, 0.1, MC.black, HUB.x1 - 0.2, 0.8, -1.4, false);
picture(0.7, 0.95, poster("STILLE", "#922b21", "Eksamen|i gang"), HUB.x1 - 0.02, 1.6, 1.3, -Math.PI / 2);
// the sweets machine
const VEND = { x: 13.7, z: HUB.z1 - 0.48 };
box(0.95, 1.95, 0.8, C(0xb03a2e, 0.35, 0.3), VEND.x, 0.975, VEND.z);
picture(0.82, 1.6, tex(256, 512, (g, w) => { g.fillStyle = "#1b2631"; g.fillRect(0, 0, w, 512); g.fillStyle = "#fff"; g.font = "bold 44px sans-serif"; g.textAlign = "center"; g.fillText("GUFFER", w / 2 - 20, 52); const cols = ["#e74c3c", "#f1c40f", "#2ecc71", "#9b59b6", "#e67e22", "#3498db"]; for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) { g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(14 + c * 48, 80 + r * 78, 42, 66); g.fillStyle = cols[(r * 4 + c) % 6]; g.fillRect(20 + c * 48, 96 + r * 78, 30, 40); } g.fillStyle = "#7f8c8d"; g.fillRect(208, 90, 38, 160); g.fillStyle = "#111"; g.fillRect(30, 480, 150, 24); }), VEND.x, 1.05, VEND.z - 0.41, Math.PI, true);
const vendLbl = label("Slikautomat", 0.16); vendLbl.position.set(VEND.x, 2.25, VEND.z - 0.3); scene.add(vendLbl);

// --- Exam hall
const HALL = { x0: -11, x1: 11, z0: 88, z1: 108, h: 3.6 };
room(HALL.x0, HALL.x1, HALL.z0, HALL.z1, HALL.h, M.parquet, M.wall, 4);
const hallLights = lamps;
box(6, 1.6, 0.05, M.chalk, 0, 1.75, HALL.z0 + 0.03, false); box(6.2, 1.8, 0.04, M.frame, 0, 1.75, HALL.z0 + 0.01, false); box(6, 0.05, 0.12, M.frame, 0, 0.93, HALL.z0 + 0.07, false);
box(2.2, 0.8, 0.9, new THREE.MeshStandardMaterial({ color: 0x6e4a2a, roughness: 0.5 }), 0, 0.4, 90.6);
for (let z = 91; z < 107; z += 3.2) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), M.window); w.position.set(HALL.x0 + 0.01, 2, z + 1.2); w.rotation.y = Math.PI / 2; scene.add(w); box(0.12, 0.6, 1.6, M.radiator, HALL.x0 + 0.08, 0.55, z + 1.2); box(0.3, 0.05, 2.5, M.radiator, HALL.x0 + 0.15, 1.18, z + 1.2, false); }
const clockTex = tex(256, 256, () => {});
const clock = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), new THREE.MeshBasicMaterial({ map: clockTex })); clock.position.set(4.5, 2.8, HALL.z0 + 0.02); scene.add(clock);
function drawClock(sec) { const g = clockTex.userData.ctx; g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256); g.strokeStyle = "#222"; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 118, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillStyle = "#222"; g.fillRect(128 + Math.sin(a) * 96 - 3, 128 - Math.cos(a) * 96 - 3, 6, 6); } const m = Math.max(0, sec) / 60; const a = (m % 60) / 60 * Math.PI * 2; g.strokeStyle = "#c0392b"; g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * 90, 128 - Math.cos(a) * 90); g.stroke(); g.fillStyle = "#222"; g.font = "bold 34px sans-serif"; g.textAlign = "center"; const mm = Math.floor(sec / 60), ss = Math.floor(sec % 60); g.fillText(`${mm}:${String(ss).padStart(2, "0")}`, 128, 190); clockTex.needsUpdate = true; }
drawClock(600);
const trayPos = new THREE.Vector3(HALL.x0 + 0.5, 0.9, 106.5);
box(0.5, 0.9, 0.6, M.metal, trayPos.x, 0.45, trayPos.z);
for (let i = 0; i < 6; i++) box(0.3, 0.01, 0.4, M.paper, trayPos.x, 0.91 + i * 0.012, trayPos.z, false);
const trayLbl = label("Papir", 0.16); trayLbl.position.set(trayPos.x, 1.4, trayPos.z); scene.add(trayLbl);
const shelfFallback = [];
for (let z = 93.5; z < 106; z += 2.2) shelfFallback.push(box(0.5, 2.0, 1.4, new THREE.MeshStandardMaterial({ color: 0x7a5530 }), HALL.x1 - 0.3, 1.0, z));
shelfFallback.forEach((m) => (m.userData.dynamic = true));

const COLS = [-8, -4, 0, 4, 8], ROWS = [94, 97.5, 101, 104.5];
const CHAIR_OFF = 0.62, CHAIR_RY = Math.PI; // the chair stands just behind the sitting student
const TEACHER_SEAT = { x: 0, z: 89.7 }, DESK_SIDE = 1.75; // where Hr. Krage sits behind his desk, and the aisle he uses to get there
const SEATS = [], deskFallback = [];
ROWS.forEach((z) => COLS.forEach((x) => {
  deskFallback.push(box(1.1, 0.04, 0.65, M.desk, x, 0.74, z), box(0.04, 0.72, 0.04, M.metal, x - 0.5, 0.36, z - 0.28, false), box(0.04, 0.72, 0.04, M.metal, x + 0.5, 0.36, z - 0.28, false), box(0.04, 0.72, 0.04, M.metal, x - 0.5, 0.36, z + 0.28, false), box(0.04, 0.72, 0.04, M.metal, x + 0.5, 0.36, z + 0.28, false), box(0.45, 0.04, 0.42, M.chair, x, 0.45, z + 0.62, false), box(0.45, 0.45, 0.04, M.chair, x, 0.7, z + 0.85, false));
  const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.004, 0.42), M.paper); p.position.set(x + 0.1, 0.765, z); p.rotation.y = 0.1; p.receiveShadow = true; scene.add(p);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0x1f4fa8 })); pen.rotation.set(0, 0.4, Math.PI / 2); pen.position.set(x - 0.25, 0.768, z + 0.05); scene.add(pen);
  SEATS.push({ x, z, sit: new THREE.Vector3(x, 0, z + 0.55), top: 0.76 });
  // what students bring: a bag by the chair, a water bottle, a pencil case, a calculator
  bag(x + 0.55, z + 0.8, Math.random() * 6, Math.floor(Math.random() * 7));
  if (Math.random() < 0.6) { cyl(0.032, 0.032, 0.2, MC.bottle, x - 0.42, 0.86, z - 0.2, false, 10); cyl(0.02, 0.02, 0.03, MC.white, x - 0.42, 0.975, z - 0.2, false, 8); }
  if (Math.random() < 0.5) mesh(new THREE.BoxGeometry(0.2, 0.05, 0.07), BAGS[Math.floor(Math.random() * 7)], x - 0.3, 0.785, z + 0.18, 0, Math.random());
  if (Math.random() < 0.3) mesh(new THREE.BoxGeometry(0.08, 0.012, 0.13), MC.black, x + 0.38, 0.766, z + 0.12, 0, Math.random() - 0.5);
}));
deskFallback.forEach((m) => (m.userData.dynamic = true));
// the teacher's desk: coffee, an apple, a stack of papers, a bell and a globe
cyl(0.045, 0.04, 0.1, MC.white, 0.75, 0.85, 90.4, false); mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 12), MC.white, 0.8, 0.85, 90.4, 0, 0, Math.PI / 2);
mesh(new THREE.SphereGeometry(0.05, 12, 10), MC.apple, -0.85, 0.85, 90.3); cyl(0.004, 0.004, 0.04, MC.wood, -0.85, 0.91, 90.3, false, 5);
for (let i = 0; i < 8; i++) mesh(new THREE.BoxGeometry(0.3, 0.006, 0.42), M.paper, 0.2 + (Math.random() - 0.5) * 0.03, 0.805 + i * 0.007, 90.7, 0, (Math.random() - 0.5) * 0.15);
cyl(0.04, 0.05, 0.03, MC.steel, -0.3, 0.815, 90.35, false); mesh(new THREE.SphereGeometry(0.035, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), MC.steel, -0.3, 0.83, 90.35);
const globeTex = tex(256, 128, (g, w, h) => { g.fillStyle = "#2e86c1"; g.fillRect(0, 0, w, h); g.fillStyle = "#58a55c"; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(Math.random() * w, 20 + Math.random() * 88, 10 + Math.random() * 26, 6 + Math.random() * 16, Math.random(), 0, 7); g.fill(); } });
mesh(new THREE.SphereGeometry(0.13, 20, 14), new THREE.MeshStandardMaterial({ map: globeTex, roughness: 0.5 }), -0.65, 1.05, 90.85, 0.4); cyl(0.01, 0.01, 0.13, MC.wood, -0.65, 0.87, 90.85, false, 6); cyl(0.07, 0.08, 0.02, MC.wood, -0.65, 0.81, 90.85);
// walls of the hall: Danish flag, posters, a coat rack, bins, a door, a projector
const flag = tex(148, 112, (g) => { g.fillStyle = "#c8102e"; g.fillRect(0, 0, 148, 112); g.fillStyle = "#fff"; g.fillRect(40, 0, 16, 112); g.fillRect(0, 48, 148, 16); });
picture(0.6, 0.45, flag, -4.5, 2.6, HALL.z0 + 0.03, 0);
const periodic = tex(512, 320, (g, w, h) => { g.fillStyle = "#fdfefe"; g.fillRect(0, 0, w, h); g.fillStyle = "#222"; g.font = "bold 26px sans-serif"; g.fillText("Det periodiske system (uofficielt)", 20, 34); const cols = ["#f5b7b1", "#aed6f1", "#a9dfbf", "#f9e79f", "#d7bde2"]; const el = ["Ag", "Øv", "Kf", "Zz", "Tr", "Pz", "Gf", "Nb", "Sk", "Lø"]; for (let r = 0; r < 6; r++) for (let c = 0; c < 18; c++) { if (r === 0 && c > 0 && c < 17) continue; if (r < 3 && c > 1 && c < 12) continue; g.fillStyle = cols[(r + c) % 5]; g.fillRect(14 + c * 27, 56 + r * 42, 24, 38); g.fillStyle = "#333"; g.font = "12px sans-serif"; g.fillText(el[(r * 7 + c) % el.length], 18 + c * 27, 80 + r * 42); } });
picture(2.0, 1.25, periodic, -6, 1.9, HALL.z1 - 0.02, Math.PI);
const worldMap = tex(512, 320, (g, w, h) => { g.fillStyle = "#aed6f1"; g.fillRect(0, 0, w, h); g.fillStyle = "#7dcea0"; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(40 + Math.random() * 430, 40 + Math.random() * 240, 30 + Math.random() * 60, 20 + Math.random() * 50, Math.random() * 3, 0, 7); g.fill(); } g.fillStyle = "#222"; g.font = "bold 22px sans-serif"; g.fillText("Verden (ca.)", 16, 30); g.fillStyle = "#c0392b"; g.beginPath(); g.arc(262, 92, 6, 0, 7); g.fill(); g.font = "16px sans-serif"; g.fillText("Du er her (desværre)", 272, 98); });
picture(1.8, 1.15, worldMap, -1.5, 1.9, HALL.z1 - 0.02, Math.PI);
picture(0.6, 0.85, poster("DU KAN|GODT!", "#16a085", "(måske)|(nok ikke)"), 2, 1.8, HALL.z1 - 0.02, Math.PI);
picture(0.6, 0.85, poster("STILLE!", "#922b21", "Eksamen|i gang"), 3.2, 1.8, HALL.z1 - 0.02, Math.PI);
mesh(new THREE.BoxGeometry(1.0, 2.1, 0.06), M.door, 7.5, 1.05, HALL.z1 - 0.04);
cyl(0.025, 0.025, 1.8, MC.wood, 9.6, 0.9, 107.4, false, 6); cyl(0.25, 0.28, 0.04, MC.wood, 9.6, 0.02, 107.4, false); for (let i = 0; i < 4; i++) jacket(9.6 + Math.cos(i * 1.6) * 0.18, 1.45, 107.4 + Math.sin(i * 1.6) * 0.18, i * 1.6, i + 1);
bin(-10.4, 107.5); bin(10.5, 89); bin(-10.5, 89);
box(0.35, 0.18, 0.3, MC.black, 0, 3.15, 96.5, false); cyl(0.015, 0.015, 0.35, MC.steel, 0, 3.42, 96.5, false, 6);
// a slow ceiling fan and dust floating in the sunlight
const fan = new THREE.Group(); fan.position.set(0, 3.38, 101); scene.add(fan);
fan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 12), MC.steel));
for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.015, 0.16), MC.wood); b.position.set(Math.cos(i * Math.PI / 2) * 0.5, -0.03, Math.sin(i * Math.PI / 2) * 0.5); b.rotation.y = -i * Math.PI / 2; fan.add(b); }
const dustGeo = new THREE.BufferGeometry(); const dustPos = new Float32Array(240 * 3);
for (let i = 0; i < 240; i++) { dustPos[i * 3] = HALL.x0 + 0.5 + Math.random() * 6; dustPos[i * 3 + 1] = 0.5 + Math.random() * 2.8; dustPos[i * 3 + 2] = 89 + Math.random() * 18; }
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff6d8, size: 0.018, transparent: true, opacity: 0.55, depthWrite: false })); scene.add(dust);

function bakeStatic() {
  scene.updateMatrixWorld(true);
  const buckets = new Map();
  scene.children.slice().forEach((o) => {
    if (o === camera || o.isLight || o === hubGroup || o === hallGroup || o === sun.target) return;
    const into = o.position.z > 50 ? hallGroup : hubGroup;
    if (!o.isMesh || o.userData.dynamic) { into.add(o); return; }
    const key = (into === hallGroup ? "h" : "u") + o.material.uuid + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0);
    if (!buckets.has(key)) buckets.set(key, { into, material: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] });
    buckets.get(key).geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); scene.remove(o);
  });
  buckets.forEach((b) => {
    let geos = b.geos; if (!geos.every((g) => g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], b.material); m.castShadow = b.cast; m.receiveShadow = b.recv; b.into.add(m);
  });
}
bakeStatic();

// ---------------------------------------------------------------- CC0 models from Poly Haven (the boxes above stay if loading fails)
const loader = new GLTFLoader();
const models = {};
const loadModel = (id) => new Promise((res) => loader.load(`./assets/${id}/${id}.gltf`, (g) => { g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); models[id] = g.scene; res(g.scene); }, undefined, () => res(null)));
function placeModel(src, x, y, z, ry = 0, s = [1, 1, 1]) { const m = src.clone(true); m.position.set(x, y, z); m.rotation.y = ry; m.scale.set(...s); (z > 50 ? hallGroup : hubGroup).add(m); return m; }
// the same model many times = one draw call per part (instancing), instead of one per copy
const mtx = (x, y, z, ry = 0, s = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(...s));
function instanceModel(src, mats, group = hallGroup) {
  src.updateMatrixWorld(true);
  src.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld))); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); });
}
const assetsReady = Promise.all(["small_wooden_table_01", "painted_wooden_chair_01", "wooden_bookshelf_worn", "drawer_cabinet", "potted_plant_02", "clipboard"].map(loadModel)).then(() => {
  if (models.small_wooden_table_01 && models.painted_wooden_chair_01) {
    deskFallback.forEach((m) => (m.visible = false));
    instanceModel(models.small_wooden_table_01, SEATS.map((s) => mtx(s.x, 0, s.z, 0, [1.2, 1.4, 1.48])));
    instanceModel(models.painted_wooden_chair_01, [...SEATS.map((s) => mtx(s.x, 0, s.z + CHAIR_OFF, CHAIR_RY, [1, 0.95, 1])), mtx(TEACHER_SEAT.x, 0, TEACHER_SEAT.z - (CHAIR_OFF - 0.55), CHAIR_RY + Math.PI, [1.05, 1, 1.05])]);
  }
  if (models.wooden_bookshelf_worn) {
    shelfFallback.forEach((m) => (m.visible = false));
    const shelves = [];
    for (let z = 93.5; z < 106; z += 2.2) shelves.push(mtx(HALL.x1 - 0.3, 0, z, -Math.PI / 2));
    instanceModel(models.wooden_bookshelf_worn, shelves);
    shelfBooks();
  }
  if (models.drawer_cabinet) placeModel(models.drawer_cabinet, -3.2, 0, HALL.z0 + 0.3, 0, [0.8, 0.8, 0.8]);
  if (models.potted_plant_02) [[HALL.x0 + 0.6, HALL.z0 + 0.6], [HALL.x1 - 0.7, HALL.z1 - 0.7], [-15, HUB.z1 - 0.6], [15, HUB.z0 + 0.9], [3, HUB.z1 - 0.6]].forEach(([x, z]) => placeModel(models.potted_plant_02, x, 0.1, z, Math.random() * 6, [1.3, 1.6, 1.3]));
  if (models.clipboard) placeModel(models.clipboard, -0.5, 0.805, 90.5, 0.4);
  $("loading").textContent = "";
  refreshShadows();
});

// simple books on the shelves: a few hundred boxes in one draw call (a detailed book model cost over a million triangles)
function shelfBooks() {
  const spines = [0x8e2b2b, 0x2b4d8e, 0x2e6f4e, 0x8e7a2b, 0x5b2b8e, 0x7a3b1e, 0x1f2f3f, 0xb9a27a, 0x6d1a1a].map((c) => new THREE.Color(c));
  const books = [];
  // the shelf boards of the bookshelf model are at these heights, with this much room above each
  for (let z = 93.5; z < 106; z += 2.2) for (const [y, room] of [[0.06, 0.32], [0.38, 0.27], [0.65, 0.3], [0.95, 0.31], [1.26, 0.39]]) {
    if (Math.random() < 0.2) continue;
    let p = z - 0.6;
    while (p < z + 0.57) { const w = 0.03 + Math.random() * 0.035, h = room * (0.62 + Math.random() * 0.3); if (Math.random() < 0.06) { p += 0.08; continue; } books.push([HALL.x1 - 0.32, y + h / 2, p + w / 2, w, h, 0]); p += w + 0.003; }
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.75 }), books.length);
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  books.forEach(([x, y, z, w, h, lean], i) => { im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(lean, 0, 0)), new THREE.Vector3(0.17 + Math.random() * 0.04, h, w))); im.setColorAt(i, spines[i % spines.length]); });
  im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); hallGroup.add(im);
}

// ---------------------------------------------------------------- characters
const SKIN = [0xf1c9a5, 0xe0ac7e, 0xc68a5b, 0x8d5a3b, 0xf5d7bd, 0xd9a07a];
const HAIR = [0x2b1d12, 0x6b4423, 0xd9b26a, 0x111111, 0xa0522d, 0xc9a26b, 0x3b2a1a];
const STYLES = ["short", "long", "bun", "spiky", "curly", "short", "long"];

// ---------------------------------------------------------------- students hanging out in the hallway
const HUB_LINES = ["Har du læst?", "Nej. Har du?", "Jeg har kun læst forsiden...", "Hr. Krage er SÅ creepy", "Han elsker guffer, siger de", "Giv ham en guffer, når han sidder ned!", "Slikautomaten virker!", "Gå på hug bag bordene (C)", "Hvem har noter??", "Jeg tror, det handler om agurker", "Min mor tror, jeg har læst", "Bøger i hovedet virker. Bare sig det", "Kig på nørderne, de har ret", "Den stressede pige græder altid"];
const hubNPCs = [], hubBubbles = {};
let hubTalkT = 2, hubTalker = null;
[[-5.3, -2.35, 1, "stand"], [-4.5, -2.0, 0, "stand"], [5.5, 1.9, 3, "stand"], [6.3, 2.35, 2, "stand"], [-4, 3.12, -1, "sit"], [11.6, -2.4, 6, "stand"], [12.3, -2.0, 5, "stand"], [-8, 0.9, -1, "walk"]].forEach(([x, z, look, kind], k) => {
  const r = (n) => (k * 7 + n * 3) % 8;
  const m = person({ shirt: [0x3a6ea5, 0xa53a3a, 0x3aa56a, 0xa58a3a, 0x6a3aa5, 0xdddddd, 0x2b2b2b, 0xe58fb0][r(1)], pants: [0x2d3440, 0x3b4f6b, 0x4a3b2b][k % 3], skin: SKIN[r(2) % SKIN.length], hair: HAIR[r(3) % HAIR.length], hairStyle: STYLES[k % STYLES.length], glasses: k % 4 === 1, expr: ["neutral", "smug", "goofy", "focus", "bored", "stress", "neutral", "bored"][k] });
  m.position.set(x, 0, z); hubGroup.add(m);
  if (kind === "stand") colliders.push({ x0: x - 0.25, x1: x + 0.25, z0: z - 0.25, z1: z + 0.25, top: 1.7 });
  if (kind === "walk") castIfLive(m);
  hubNPCs.push({ m, kind, look, x, z, t: k * 1.3, dir: 1 });
});
hubNPCs.forEach((n) => { if (n.look >= 0) { const o = hubNPCs[n.look]; n.m.rotation.y = Math.atan2(-(o.x - n.x), -(o.z - n.z)); } });
function updateHub(dt, now) {
  hubNPCs.forEach((n) => {
    n.t += dt;
    if (n.kind === "walk") {
      n.m.position.x += n.dir * dt * 1.1; if (n.m.position.x > 12) n.dir = -1; if (n.m.position.x < -10) n.dir = 1;
      n.m.rotation.y = n.dir > 0 ? -Math.PI / 2 : Math.PI / 2; pose(n.m, "walk", n.t);
    } else {
      pose(n.m, n.kind, 0);
      const talking = hubTalker === n;
      if (n.kind === "stand" && talking) { n.m.userData.armR.sh.rotation.set(0.6 + Math.sin(n.t * 7) * 0.25, 0, 0.3); n.m.userData.armR.elbow.rotation.set(1.2, 0, 0); }
      n.m.userData.head.rotation.y = Math.sin(n.t * 0.7) * 0.25; n.m.userData.head.rotation.x = talking ? Math.sin(n.t * 9) * 0.05 : 0;
    }
  });
  hubTalkT -= dt;
  if (hubTalkT <= 0) {
    Object.values(hubBubbles).forEach((b) => (b.visible = false));
    hubTalker = hubNPCs[Math.floor(Math.random() * 7)];
    let said = HUB_LINES[Math.floor(Math.random() * HUB_LINES.length)];
    const voiced = ["hub1", "hub2", "hub3"].filter(hasLine), close = me.scene === "hub" && Math.hypot(hubTalker.m.position.x - me.pos.x, hubTalker.m.position.z - me.pos.z) < 8;
    if (voiced.length && close && Math.random() < 0.6) { line(voiced[Math.floor(Math.random() * voiced.length)], { pos: [hubTalker.m.position.x, hubTalker.m.position.z], rate: 0.88 + (hubNPCs.indexOf(hubTalker) % 5) * 0.06 }); said = "..."; }
    let b = hubBubbles[said]; if (!b) { b = hubBubbles[said] = label(said, 0.13, "#222", "rgba(255,255,255,.92)"); hubGroup.add(b); }
    b.position.set(hubTalker.m.position.x, 2.05, hubTalker.m.position.z); b.visible = true; hubTalkT = 3.2;
  }
}

// ---------------------------------------------------------------- game state
const me = { id: "host", name: "", pos: HUB.spawn.clone(), yaw: -Math.PI / 2, pitch: 0, seated: false, scene: "hub", signed: false, answers: {}, strikes: 0, done: false, grade: null, correct: 0, sheets: 3, hints: {}, sus: 0, held: null, crouch: false, candy: 0, bribes: 0 };
const G = { phase: "menu", isHost: true, online: false, code: "", level: 1, seed: 1, timeLeft: 0, seats: {}, players: {}, guards: [], cam: { yaw: 0 }, npcs: [], items: [], questions: [], signups: [], results: null };
const remote = {};
let moving = false, bob = 0;

// ---------------------------------------------------------------- exam setup (same on every client from the seed)
const npcGroup = new THREE.Group(); hallGroup.add(npcGroup);
const itemGroup = new THREE.Group(); hallGroup.add(itemGroup);
const guardGroup = new THREE.Group(); hallGroup.add(guardGroup);
const BOOK_SPOTS = [[HALL.x1 - 0.9, 0.05, 95], [HALL.x1 - 0.9, 0.05, 102], [-10.4, 0.05, 93], [-10.4, 0.05, 100], [0.6, 0.82, 90.5], [-0.7, 0.82, 90.7], [-10, 0.05, 107.3], [10, 0.05, 107.3], [-6, 0.05, 107.5], [6, 0.05, 89], [-9.5, 0.05, 89.5], [3, 0.05, 107.6], [HALL.x1 - 0.9, 0.05, 99], [-2, 0.05, 89.4], [-10.7, 1.22, 96], [-10.7, 1.22, 103]];
let cameraMesh = null;
const BOOK_COLORS = [0x8e2b2b, 0x2b4d8e, 0x2e6f4e, 0x8e7a2b, 0x5b2b8e, 0x7a3b1e];
function bookMesh(k) {
  const g = new THREE.Group();
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.045, 0.24), new THREE.MeshStandardMaterial({ color: BOOK_COLORS[k % BOOK_COLORS.length], roughness: 0.6 }));
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.036, 0.226), new THREE.MeshStandardMaterial({ color: 0xf3ecd8, roughness: 0.9 })); pages.position.x = 0.006;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.047, 0.02), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.3 })); band.position.z = -0.08;
  cover.castShadow = true; g.add(cover, pages, band); return g;
}
function candyMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0xe84393, roughness: 0.3 })); body.rotation.z = Math.PI / 2; g.add(body);
  [-1, 1].forEach((sd) => { const w = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.06, 8), new THREE.MeshStandardMaterial({ color: 0xfdcb6e, roughness: 0.3 })); w.rotation.z = sd * Math.PI / 2; w.position.x = sd * 0.085; g.add(w); });
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g;
}
const NEWS_TEX = tex(256, 176, (g, w, h) => { g.fillStyle = "#ece9df"; g.fillRect(0, 0, w, h); g.fillStyle = "#333"; g.fillRect(12, 10, w - 24, 22); for (let c = 0; c < 3; c++) for (let r = 0; r < 12; r++) { g.fillStyle = "rgba(60,60,60,.55)"; g.fillRect(12 + c * 80, 44 + r * 10, 70 - (r % 4 === 3 ? 30 : 0), 4); } g.fillStyle = "#8a8a8a"; g.fillRect(172, 44, 70, 52); });
function noteBall() {
  const geo = new THREE.IcosahedronGeometry(0.055, 2); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const f = 0.75 + Math.random() * 0.45; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
  geo.computeVertexNormals(); const m = new THREE.Mesh(geo, M.paper); m.castShadow = true; return m;
}

function setupExam(level, seed, seats) {
  const L = LEVELS[level - 1], r = rng(seed);
  G.level = level; G.seed = seed; G.seats = seats; G.timeLeft = L.time; G.results = null;
  G.questions = shuffle(QUESTIONS, r).slice(0, L.qs);
  npcGroup.clear(); G.npcs = [];
  const taken = new Set(Object.values(seats));
  const names = shuffle(NAMES, r);
  SEATS.forEach((s, i) => {
    if (taken.has(i) || r() < 0.12) return;
    const kind = r() < 0.2 ? "nerd" : r() < 0.65 ? "normal" : "clown";
    const acc = kind === "nerd" ? 0.9 : kind === "normal" ? 0.55 : 0.15;
    const answers = G.questions.map((q) => (r() < acc ? q.c : (q.c + 1 + Math.floor(r() * 3)) % 4));
    const base = kind === "nerd" ? (r() < 0.5 ? "smug" : "focus") : kind === "normal" ? (r() < 0.6 ? "stress" : "focus") : (r() < 0.5 ? "goofy" : "bored");
    const mesh = person({ shirt: [0x3a6ea5, 0xa53a3a, 0x3aa56a, 0xa58a3a, 0x6a3aa5, 0xdddddd, 0x2b2b2b, 0xe58fb0][Math.floor(r() * 8)], pants: [0x2d3440, 0x3b4f6b, 0x4a3b2b][Math.floor(r() * 3)], skin: SKIN[Math.floor(r() * SKIN.length)], hair: HAIR[Math.floor(r() * HAIR.length)], hairStyle: STYLES[Math.floor(r() * STYLES.length)], glasses: kind === "nerd", expr: base });
    mesh.position.copy(s.sit); pose(mesh, "sit"); npcGroup.add(mesh);
    const bubble = label("LÆRER! Hun/han kigger!", 0.24, "#fff", "rgba(192,57,43,.9)"); bubble.position.set(s.sit.x, 2.05, s.sit.z); bubble.visible = false; npcGroup.add(bubble);
    G.npcs.push({ i, seat: s, name: names[G.npcs.length % names.length], kind, base, answers, mesh, bubble, annoy: 0, yellT: 0, t: r() * 10, sobT: 0, cried: false, warned: false, rate: 0.86 + (i % 6) * 0.06 });
  });
  itemGroup.clear(); G.items = [];
  const spots = shuffle(BOOK_SPOTS, r);
  spots.slice(0, 7).forEach((p, k) => {
    const qi = Math.floor(r() * G.questions.length), lie = r() < (L.lie || 0);
    const q = G.questions[qi]; const wrong = [0, 1, 2, 3].filter((x) => x !== q.c);
    const keep = lie ? wrong[Math.floor(r() * 3)] : q.c;
    const other = shuffle([0, 1, 2, 3].filter((x) => x !== keep), r)[0];
    const mesh = bookMesh(k); mesh.position.set(p[0], p[1] + 0.023, p[2]); mesh.rotation.y = r() * 3; castIfLive(mesh); itemGroup.add(mesh);
    G.items.push({ id: "b" + k, type: "book", mesh, pos: mesh.position.clone(), vel: new THREE.Vector3(), rest: true, holder: null, qi, options: [keep, other].sort(), age: 0 });
  });
  { const p = spots[7], mesh = candyMesh(); mesh.position.set(p[0], p[1] + 0.05, p[2]); mesh.rotation.y = r() * 3; castIfLive(mesh); itemGroup.add(mesh); G.items.push({ id: "c0", type: "candy", mesh, pos: mesh.position.clone(), vel: new THREE.Vector3(), rest: true, holder: null, age: 0 }); }
  guardGroup.clear(); G.guards = [];
  const routes = [[[-6, 92], [-6, 106.5], [-2, 106.5], [-2, 92], [2, 92], [2, 106.5], [6, 106.5], [6, 92]], [[10, 106.5], [10, 92], [-10, 92], [-10, 106.5]], [[0, 107], [-10, 107], [-10, 92.5], [10, 92.5], [10, 107]]];
  for (let k = 0; k < L.guards; k++) {
    const mesh = person({ teacher: true, tall: 1.13, thin: 0.82, skin: [0xd9d2bd, 0xd2c3a6, 0xc4ad8f][k % 3], pants: 0x2e2a22, expr: "teacher" });
    if (models.clipboard) { const cb = models.clipboard.clone(true); cb.rotation.set(-1.2, 0, 0); cb.position.set(0.02, -0.33, -0.08); mesh.userData.armL.fore.add(cb); mesh.userData.clipboard = cb; }
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.34), new THREE.MeshStandardMaterial({ map: NEWS_TEX, side: THREE.DoubleSide, roughness: 0.9 }));
    paper.position.set(0, 0.32, -0.42); paper.rotation.x = -0.35; paper.visible = false; mesh.userData.torso.add(paper);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan((L.fov / 2) * Math.PI / 180) * L.range, L.range, 32, 1, true), new THREE.MeshBasicMaterial({ color: L.dark ? 0xfff3b0 : 0xff4d4d, transparent: true, opacity: L.dark ? 0.12 : 0.06, side: THREE.DoubleSide, depthWrite: false }));
    cone.rotation.x = Math.PI / 2; cone.position.set(0, 1.45, -L.range / 2); mesh.add(cone);
    if (L.dark) { const fl = new THREE.SpotLight(0xfff3c4, 30, L.range + 2, (L.fov / 2) * Math.PI / 180, 0.4, 1.2); fl.position.set(0, 1.4, 0); fl.target.position.set(0, 0.5, -3); mesh.add(fl, fl.target); }
    const stars = label("* * *", 0.22, "#ffd84d", "rgba(0,0,0,0)"); stars.position.y = 2.15; stars.visible = false; mesh.add(stars);
    const route = routes[k % routes.length];
    // only the first teacher takes breaks at his desk
    const st = { x: route[0][0], z: route[0][1], yaw: Math.PI, route, wp: 1, mode: "patrol", target: null, wait: 0, spinT: 6 + k * 3, spinning: 0, ko: 0, mesh, cone, stars, paper, walkT: 0, stepT: 0, path: [], sitting: false, sitT: 0, deskIn: k === 0 ? 18 + r() * 14 : Infinity, happy: 0 };
    castIfLive(mesh); mesh.position.set(st.x, 0, st.z); guardGroup.add(mesh); G.guards.push(st);
  }
  if (cameraMesh) { cameraMesh.parent.remove(cameraMesh); cameraMesh = null; }
  if (L.camera) {
    cameraMesh = new THREE.Group(); cameraMesh.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.2, 0.4), M.metal));
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 })); led.position.set(0.08, 0.06, -0.2); cameraMesh.add(led);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(25 * Math.PI / 180) * 12, 12, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x4da3ff, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }));
    cone.rotation.x = Math.PI / 2; cone.position.z = -6; cameraMesh.add(cone);
    cameraMesh.position.set(10.5, 3.2, 88.5); hallGroup.add(cameraMesh);
  }
  const dark = !!L.dark; hallLights.forEach((l) => (l.intensity = dark ? 0.3 : 15)); sun.intensity = dark ? 0.05 : 1.6; hemi.intensity = dark ? 0.05 : 0.55; scene.environmentIntensity = dark ? 0.04 : 0.55;
  scene.fog = dark ? new THREE.Fog(0x05070a, 2, 12) : null; scene.background = new THREE.Color(dark ? 0x05070a : 0x9fb4c7);
  me.answers = {}; me.strikes = 0; me.done = false; me.grade = null; me.correct = 0; me.sheets = 3; me.hints = {}; me.sus = 0; me.bribes = 0; me.crouch = false; setHeld(null);
  refreshShadows();
}
function resetLights() { sun.intensity = 1.6; hemi.intensity = 0.55; scene.environmentIntensity = 0.55; scene.fog = null; scene.background = new THREE.Color(0x9fb4c7); }

// ---------------------------------------------------------------- live textures
function drawSignSheet() {
  const g = signTex.userData.ctx, w = 512, h = 640; g.fillStyle = "#fbfaf4"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#c0392b"; g.font = "bold 40px sans-serif"; g.fillText("TILMELDING", 30, 60); g.fillStyle = "#333"; g.font = "22px sans-serif"; g.fillText("Eksamen, lokale 2.14", 30, 95);
  g.strokeStyle = "#9bb3d6"; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(30, 140 + i * 40); g.lineTo(w - 30, 140 + i * 40); g.stroke(); }
  g.fillStyle = "#1b3a8a"; g.font = "32px 'Comic Sans MS', cursive"; G.signups.slice(0, 11).forEach((n, i) => g.fillText(`${i + 1}. ${n}`, 40, 172 + i * 40));
  signTex.needsUpdate = true;
}
let boardKey = "";
function drawLevelBoard() {
  const key = G.level + ":" + unlocked; if (key === boardKey) return; boardKey = key;
  const g = lvlTex.userData.ctx, w = 1024; g.fillStyle = "#24402f"; g.fillRect(0, 0, w, 640); noise(g, w, 640, 0.15);
  g.fillStyle = "#fff"; g.font = "bold 56px 'Comic Sans MS', cursive"; g.fillText("Vælg niveau", 40, 70);
  g.font = "26px 'Comic Sans MS', cursive"; g.fillStyle = "rgba(255,255,255,.8)"; g.fillText(`Tryk E her. Låst op: ${unlocked}/10`, 560, 66);
  LEVELS.forEach((L, i) => { const x = 40 + (i % 2) * 490, y = 140 + Math.floor(i / 2) * 98; const sel = G.level === i + 1; g.fillStyle = sel ? "#f1c40f" : i + 1 <= unlocked ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.35)"; g.font = (sel ? "bold " : "") + "36px 'Comic Sans MS', cursive"; g.fillText(`${sel ? "> " : ""}${i + 1}. ${L.name}`, x, y, 450); g.font = "23px 'Comic Sans MS', cursive"; g.fillText(i + 1 > unlocked ? "Låst" : L.desc, x, y + 33, 450); });
  lvlTex.needsUpdate = true;
}
drawSignSheet(); drawLevelBoard();

// ---------------------------------------------------------------- networking (PeerJS: the host is the authority)
let peer = null, conns = [], hostConn = null;
const PREFIX = "eksamenspanik-v1-";
function makeCode() { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
function send(msg) { if (G.isHost) handleEvent(msg, "host"); else if (hostConn && hostConn.open) hostConn.send(msg); }
function broadcast(msg) { conns.forEach((c) => c.open && c.send(msg)); }
function startHost(online) {
  G.isHost = true; G.online = online; me.id = "host";
  if (!online) { enterHub(); return; }
  G.code = makeCode(); peer = new Peer(PREFIX + G.code);
  $("menu-msg").textContent = "Opretter lobby...";
  peer.on("open", () => { enterHub(); toast(`Lobby oprettet. Giv dine venner koden ${G.code}`); });
  peer.on("error", (e) => { $("menu-msg").textContent = "Kunne ikke oprette lobby (" + e.type + "). Prøv igen, eller spil alene."; });
  peer.on("connection", (c) => {
    c.on("open", () => { conns.push(c); });
    c.on("data", (d) => { if (d && d.t === "me") G.players[c.peer] = Object.assign(G.players[c.peer] || {}, d.s, { at: performance.now() }); else if (d && d.t === "ev") handleEvent(d, c.peer); });
    c.on("close", () => { conns = conns.filter((x) => x !== c); delete G.players[c.peer]; removeRemote(c.peer); G.items.forEach((it) => { if (it.holder === c.peer) send({ t: "ev", e: "place", id: it.id, by: c.peer, p: [it.pos.x, 0.05, it.pos.z] }); }); toast("En spiller forlod lobbyen"); });
  });
}
function joinHost(code) {
  G.isHost = false; G.online = true; G.code = code.toUpperCase();
  $("menu-msg").textContent = "Forbinder til " + G.code + "...";
  peer = new Peer();
  peer.on("open", (id) => {
    me.id = id; hostConn = peer.connect(PREFIX + G.code, { reliable: true });
    const fail = setTimeout(() => { if (!hostConn.open) $("menu-msg").textContent = "Fandt ingen lobby med den kode. Tjek koden."; }, 9000);
    hostConn.on("open", () => { clearTimeout(fail); enterHub(); toast("Du er med i lobbyen " + G.code); });
    hostConn.on("data", (d) => { if (d.t === "snap") applySnap(d); else if (d.t === "ev") handleEvent(d, "host-echo"); });
    hostConn.on("close", () => { toast("Forbindelsen til værten blev afbrudt", true); });
  });
  peer.on("error", (e) => { $("menu-msg").textContent = e.type === "peer-unavailable" ? "Fandt ingen lobby med den kode." : "Forbindelsesfejl (" + e.type + ")."; });
}
function myState() { return { n: me.name, x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2), yaw: +me.yaw.toFixed(2), seated: me.seated, sc: me.scene, signed: me.signed, ans: me.answers, st: me.strikes, done: me.done, gr: me.grade, cor: me.correct, mv: moving, cr: me.crouch }; }
function snapshot() {
  return { t: "snap", phase: G.phase, level: G.level, seed: G.seed, time: Math.round(G.timeLeft), signups: G.signups, players: G.players,
    guards: G.guards.map((g) => ({ x: +g.x.toFixed(2), z: +g.z.toFixed(2), yaw: +g.yaw.toFixed(2), ko: +g.ko.toFixed(1), m: g.mode, s: g.sitting ? 1 : 0, h: +g.happy.toFixed(1) })), cam: +G.cam.yaw.toFixed(2), results: G.results };
}
function applySnap(d) {
  if (d.phase === "hub" && G.phase === "exam") toHub();
  G.level = d.level; G.timeLeft = d.time; G.cam.yaw = d.cam;
  if (JSON.stringify(d.signups) !== JSON.stringify(G.signups)) { G.signups = d.signups; drawSignSheet(); }
  drawLevelBoard();
  G.players = d.players || {};
  d.guards.forEach((s, k) => { const g = G.guards[k]; if (g) { g.nx = s.x; g.nz = s.z; g.nyaw = s.yaw; g.ko = s.ko; g.mode = s.m; g.sitting = !!s.s; g.happy = s.h || 0; } });
  if (d.results && !G.results && G.phase === "exam") showResults(d.results);
}
function handleEvent(ev, from) {
  if (G.isHost && from !== "host-echo") { hostLogic(ev, from); const echo = Object.assign({}, ev, { from }); broadcast(echo); applyEvent(echo); }
  else if (!G.isHost) applyEvent(ev);
}
function hostLogic(ev, from) {
  if (ev.e === "sign" && !G.signups.includes(ev.name)) { G.signups.push(ev.name); drawSignSheet(); }
  if (ev.e === "level" && from === "host") { G.level = ev.level; drawLevelBoard(); }
  if ((ev.e === "seen" || ev.e === "noise" || ev.e === "yell") && G.phase === "exam") {
    const range = ev.e === "noise" ? 6 : 99;
    G.guards.forEach((g) => { if (g.ko <= 0 && g.happy <= 0 && Math.hypot(g.x - ev.x, g.z - ev.z) < range) { g.path = g.sitting ? [[DESK_SIDE, TEACHER_SEAT.z], [DESK_SIDE, 92.3]] : []; g.sitting = false; g.deskIn = 30 + Math.random() * 20; g.mode = ev.e === "seen" ? "chase" : "investigate"; g.target = [ev.x, ev.z]; g.wait = 0; } });
  }
  if (ev.e === "ko") { const g = G.guards[ev.g]; if (g && g.ko <= 0) { g.ko = 10; g.revenge = [ev.x, ev.z]; } else ev.denied = true; }
  if (ev.e === "start") {
    const ids = ["host", ...conns.map((c) => c.peer)];
    const order = [6, 12, 8, 16, 2, 18, 10, 4];
    ev.seats = {}; ids.forEach((id, k) => (ev.seats[id] = order[k % order.length]));
    ev.seed = Math.floor(Math.random() * 1e9); ev.level = G.level;
  }
  if (ev.e === "tohub") G.results = null;
  if (ev.e === "bribe") { const g = G.guards[ev.g]; if (g) g.happy = 7; }
  if (ev.e === "pick") { const it = G.items.find((x) => x.id === ev.id); if (!it || it.holder) ev.denied = true; }
}
function applyEvent(ev) {
  const it = ev.id ? G.items.find((x) => x.id === ev.id) : null;
  if (ev.e === "start") startExam(ev.level, ev.seed, ev.seats);
  else if (ev.e === "tohub") toHub();
  else if (ev.e === "sign" && !G.isHost) { if (!G.signups.includes(ev.name)) G.signups.push(ev.name); drawSignSheet(); }
  else if (ev.e === "note") { if (ev.by === me.id) sfx.crumple(); const mesh = noteBall(); castIfLive(mesh); mesh.visible = false; itemGroup.add(mesh); const n = { id: ev.id, type: "note", mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rest: true, holder: ev.by, text: ev.text, byName: ev.byName, age: 0 }; G.items.push(n); if (ev.by === me.id) setHeld(n); }
  else if (ev.e === "pick" && it && !ev.denied) {
    it.holder = ev.by; it.mesh.visible = false; sfx.pick([it.pos.x, it.pos.z]);
    if (ev.by === me.id && it.type === "candy") { me.candy = Math.min(5, me.candy + 1); toast("Du fandt en guffer! Giv den til Hr. Krage, når han sidder ved katederet."); }
    else if (ev.by === me.id) { setHeld(it); onPickedUp(it); }
  }
  else if (ev.e === "pick" && ev.denied && ev.by === me.id) toast("En anden nåede at tage den først.");
  else if (ev.e === "throw" && it) { it.holder = null; it.thrower = ev.by; it.throwerName = ev.byName; it.hit = false; it.pos.set(...ev.p); it.vel.set(...ev.v); it.rest = false; it.age = 0; it.mesh.visible = true; it.mesh.position.copy(it.pos); if (ev.by === me.id) setHeld(null); sfx.whoosh([ev.p[0], ev.p[2]]); }
  else if (ev.e === "place" && it) { it.holder = null; it.pos.set(...ev.p); it.vel.set(0, 0, 0); it.rest = true; it.mesh.visible = true; it.mesh.position.copy(it.pos); it.mesh.rotation.set(0, ev.ry || 0, 0); if (ev.by === me.id) setHeld(null); sfx.thud([ev.p[0], ev.p[2]], it.type === "book"); }
  else if (ev.e === "yell") { const n = G.npcs.find((x) => x.i === ev.npc); if (n) { n.bubble.visible = true; n.yellT = 3; sfx.yellBeep([n.seat.sit.x, n.seat.sit.z]); } if (ev.from === me.id) { toast(`${n ? n.name : "En elev"} råber på læreren!`, true); line("yell", { pos: n ? [n.seat.sit.x, n.seat.sit.z] : undefined, rate: n ? n.rate : 1 }); } }
  else if (ev.e === "bribe") { const g = G.guards[ev.g]; if (g) sfx.jingle([g.x, g.z]); if (ev.from !== me.id) toast(`${ev.byName || "Nogen"} gav Hr. Krage en guffer. Han smiler...`); }
  else if (ev.e === "ko" && !ev.denied) { const g = G.guards[ev.g]; if (g) { sfx.bonk([g.x, g.z]); line("ko", { pos: [g.x, g.z] }); } if (ev.from === me.id) toast("PLADASK! Hr. Krage er slået ud i 10 sekunder. Skynd dig!"); else toast(`${ev.byName || "Nogen"} slog Hr. Krage ud med en bog!`); }
  else if (ev.e === "hit") { if (ev.target === me.id) { sfx.thud(null, ev.kind === "book"); if (ev.kind === "book") toast(`AV! ${ev.byName} ramte dig med en bog.`, true); else { $("read-title").textContent = `${ev.byName} ramte dig med en seddel`; $("read-text").textContent = ev.text || "(tom seddel)"; openModal("m-read"); } } }
}
setInterval(() => {
  if (G.phase === "menu") return;
  if (G.isHost) { G.players.host = Object.assign(myState(), { at: performance.now() }); if (G.online) broadcast(snapshot()); }
  else if (hostConn && hostConn.open) hostConn.send({ t: "me", s: myState() });
}, 100);

// ---------------------------------------------------------------- remote players
const COLORS = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf39c12, 0x9b59b6, 0x1abc9c, 0xe67e22, 0xecf0f1];
function hashId(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }
function removeRemote(id) { const r = remote[id]; if (r) { scene.remove(r.mesh); delete remote[id]; } }
function syncRemotes(dt, now) {
  Object.entries(G.players).forEach(([id, p]) => {
    if (id === me.id || !p || p.sc !== me.scene) { if (remote[id]) remote[id].mesh.visible = false; return; }
    let r = remote[id];
    if (!r) { const h = hashId(id); const mesh = person({ shirt: COLORS[h % COLORS.length], hair: HAIR[h % HAIR.length], hairStyle: STYLES[h % STYLES.length], skin: SKIN[h % SKIN.length], expr: "focus" }); castIfLive(mesh); const lbl = label(p.n || "Spiller", 0.2); lbl.position.y = 2.1; mesh.add(lbl); scene.add(mesh); r = remote[id] = { mesh, lbl }; }
    r.mesh.visible = true;
    r.mesh.position.x = lerp(r.mesh.position.x, p.x, Math.min(1, dt * 10)); r.mesh.position.z = lerp(r.mesh.position.z, p.z, Math.min(1, dt * 10));
    r.mesh.rotation.y = p.yaw; pose(r.mesh, p.seated ? "sit" : p.cr ? "crouch" : p.mv ? "walk" : "stand", now / 1000);
  });
  Object.keys(remote).forEach((id) => { if (!G.players[id]) removeRemote(id); });
}

// ---------------------------------------------------------------- input
const keys = {};
let locked = false, anyModal = false;
canvas.addEventListener("click", () => { initAudio(); if (G.phase !== "menu" && !anyModal && !locked) canvas.requestPointerLock(); });
document.addEventListener("pointerlockchange", () => { locked = document.pointerLockElement === canvas; $("lock").hidden = locked || anyModal || G.phase === "menu"; });
document.addEventListener("mousemove", (e) => { if (!locked) return; me.yaw -= e.movementX * 0.0022; me.pitch = clamp(me.pitch - e.movementY * 0.0022, -1.3, 1.3); });
document.addEventListener("mousedown", (e) => { if (locked && e.button === 0 && me.held) throwHeld(); });
const typing = () => { const a = document.activeElement; return !!a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && a.type !== "radio")); };
addEventListener("keydown", (e) => {
  if (typing()) { if (e.key === "Enter" && !e.shiftKey) { if (!$("m-note").hidden) { e.preventDefault(); confirmNote(); } else if (!$("m-sign").hidden) { e.preventDefault(); confirmSign(); } } if (e.key === "Escape") closeModals(); return; }
  const k = e.key.toLowerCase(); keys[k] = true;
  if (G.phase === "menu") return;
  if (k === "e" && !e.repeat) { if (!$("m-paper").hidden) { closeModal("m-paper"); return; } if (anyModal) return; interact(); }
  if (k === "f" && !e.repeat) { if (!$("m-read").hidden) { closeModal("m-read"); return; } if (!anyModal && me.held && me.held.type === "note") unfoldNote(); }
  if (k === "g" && !e.repeat && !anyModal && me.held) dropHeld();
  if (k === " " && me.seated && !e.repeat) { e.preventDefault(); standUp(); }
  if (k === "t" && !anyModal && !e.repeat) writeNote();
  if (k === "c" && !anyModal && !e.repeat && !me.seated) { me.crouch = !me.crouch; }
  if (k === "m" && !e.repeat) toast(toggleMusic() ? "Musik til (M)" : "Musik fra (M)");
  if (k === "escape") closeModals();
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });

// ---------------------------------------------------------------- modals
function openModal(id) { $(id).hidden = false; anyModal = true; document.exitPointerLock && document.exitPointerLock(); }
function closeModal(id) { $(id).hidden = true; anyModal = [...document.querySelectorAll(".modal")].some((m) => !m.hidden); if (!anyModal && G.phase !== "menu") $("lock").hidden = locked; }
function closeModals() { document.querySelectorAll(".modal").forEach((m) => { if (m.id !== "m-results") m.hidden = true; }); anyModal = !$("m-results").hidden; }

// ---------------------------------------------------------------- scenes
function enterHub() { $("menu").hidden = true; $("hud").hidden = false; G.phase = "hub"; toHub(); }
function toHub() {
  G.phase = "hub"; me.scene = "hub"; me.seated = false; me.crouch = false; me.pos.copy(HUB.spawn); me.yaw = -Math.PI / 2; me.pitch = 0; me.signed = false;
  resetLights(); showRoom("hub"); setMusic("hub"); closeModals(); $("m-results").hidden = true; anyModal = false; $("peek").hidden = true; setHeld(null);
  if (G.isHost) { G.signups = []; drawSignSheet(); }
  $("lock").hidden = locked;
}
function startExam(level, seed, seats) {
  setupExam(level, seed, seats);
  G.phase = "exam"; me.scene = "exam"; showRoom("exam"); setMusic("exam");
  me.seat = SEATS[seats[me.id] ?? 6];
  sitDown();
  toast(`Niveau ${level}: ${LEVELS[level - 1].name}. ${LEVELS[level - 1].desc}`);
}
function sitDown() { if (!me.seated) sfx.chair([me.seat.sit.x, me.seat.sit.z]); me.seated = true; me.crouch = false; me.pos.copy(me.seat.sit); me.yaw = 0; me.pitch = -0.5; openPaper(); }
function standUp() { if (!me.seated) return; me.seated = false; me.pos.set(me.seat.sit.x + 0.95, 0, me.seat.sit.z + 0.15); me.yaw = -Math.PI / 2; me.pitch = -0.1; sfx.chair([me.pos.x, me.pos.z]); closeModal("m-paper"); }

// ---------------------------------------------------------------- the exam paper
function openPaper() {
  if (me.done) { toast("Du har allerede afleveret."); return; }
  const L = LEVELS[G.level - 1];
  $("paper-title").textContent = `Eksamen, niveau ${G.level}: ${L.name}`;
  $("paper-meta").textContent = `${Object.keys(me.answers).length}/${G.questions.length} besvaret`;
  const boxEl = $("paper-qs"); boxEl.textContent = "";
  G.questions.forEach((q, i) => {
    const d = document.createElement("div"); d.className = "q";
    const p = document.createElement("p"); p.textContent = `${i + 1}. ${q.q}`; d.appendChild(p);
    q.a.forEach((a, j) => { const l = document.createElement("label"); const r = document.createElement("input"); r.type = "radio"; r.name = "q" + i; r.style.width = "auto"; r.checked = me.answers[i] === j; r.onchange = () => { me.answers[i] = j; $("paper-meta").textContent = `${Object.keys(me.answers).length}/${G.questions.length} besvaret`; }; const s = document.createElement("span"); s.textContent = `${LETTERS[j]}) ${a}`; l.append(r, s); d.appendChild(l); });
    if (me.hints[i]) { const h = document.createElement("div"); h.className = "hint"; h.textContent = me.hints[i]; d.appendChild(h); }
    boxEl.appendChild(d);
  });
  $("handin-confirm").hidden = true;
  openModal("m-paper");
}
$("b-close-paper").onclick = () => closeModal("m-paper");
$("b-stand").onclick = () => standUp();
$("b-handin").onclick = () => { if ($("handin-confirm").hidden) { $("handin-confirm").hidden = false; return; } handIn(false); };
function handIn(expelled) {
  me.done = true; me.correct = G.questions.reduce((s, q, i) => s + (me.answers[i] === q.c ? 1 : 0), 0);
  me.grade = expelled ? "-3" : grade(me.correct / G.questions.length);
  closeModal("m-paper");
  toast(expelled ? "Du er blevet bortvist fra eksamen!" : "Afleveret. Vent på de andre.", expelled);
}

// ---------------------------------------------------------------- held items (shown in your hand)
const handSlot = new THREE.Group(); handSlot.position.set(0.26, -0.24, -0.5); camera.add(handSlot);
function setHeld(it) {
  me.held = it; handSlot.clear();
  if (it) { const v = it.type === "book" ? bookMesh(parseInt(it.id.slice(1), 10) || 0) : noteBall(); v.traverse((o) => { o.castShadow = false; }); if (it.type === "book") { v.rotation.set(0.6, -0.5, 0.2); v.scale.setScalar(1.2); } else v.scale.setScalar(1.5); handSlot.add(v); }
  $("held").hidden = !it;
  if (it) $("held").textContent = it.type === "book" ? "Du holder en bog. Venstreklik: kast · E ved dit bord: læg den der · G: læg ned" : "Du holder en krøllet seddel. F: fold ud · Venstreklik: kast · G: læg ned";
}
function onPickedUp(it) {
  if (it.type === "book" && it.qi !== undefined && !me.hints[it.qi]) {
    me.hints[it.qi] = `Note fra bogen: svaret er ${LETTERS[it.options[0]]} eller ${LETTERS[it.options[1]]}.`;
    toast(`Der ligger en note i bogen om spørgsmål ${it.qi + 1}: ${LETTERS[it.options[0]]} eller ${LETTERS[it.options[1]]}`);
  }
  if (it.type === "note") toast("Du samlede en seddel op. Tryk F for at folde den ud.");
}
// giving Hr. Krage a sweet while he sits at his desk: he whispers some answers (the first time two, then one)
function bribe(k) {
  if (me.bribes >= 3) { toast("Hr. Krage: \"Nej tak. Jeg er mæt.\""); line("full"); return; }
  me.candy--; me.bribes++; me.sus = 0;
  const open = G.questions.map((_, i) => i).filter((i) => !(me.hints[i] || "").startsWith("Hr. Krage"));
  const picked = shuffle(open, Math.random).slice(0, me.bribes === 1 ? 2 : 1).sort((a, b) => a - b);
  picked.forEach((i) => (me.hints[i] = `Hr. Krage hviskede: svaret er ${LETTERS[G.questions[i].c]}.`));
  send({ t: "ev", e: "bribe", g: k, by: me.id, byName: me.name });
  const said = picked.map((i) => `nummer ${i + 1} er ${LETTERS[G.questions[i].c]}`).join(", og ");
  toast(picked.length ? `Hr. Krage tager guffen og hvisker: "${said}." Det står nu på dit papir.` : "Hr. Krage spiser guffen. Du har allerede fået alle hans svar.");
  line("bribe", { text: picked.length ? `Mmm. Guffer. ${said}.` : "Mmm. Guffer." });
}
function unfoldNote() { const it = me.held; $("read-title").textContent = it.byName ? `Seddel fra ${it.byName}` : "Din seddel"; $("read-text").textContent = it.text || "(tom seddel)"; openModal("m-read"); }
$("b-read-ok").onclick = () => closeModal("m-read");
function writeNote() {
  if (G.phase !== "exam") { toast("Sedler kan kun bruges til eksamen."); return; }
  if (me.held) { toast("Du har allerede noget i hånden. Kast det eller læg det ned (G)."); return; }
  if (me.sheets <= 0) { toast("Du har ikke mere papir. Hent mere ved papirbakken."); return; }
  $("note-text").value = ""; openModal("m-note"); setTimeout(() => $("note-text").focus(), 30);
}
function confirmNote() { const text = $("note-text").value.trim().slice(0, 120); me.sheets--; closeModal("m-note"); send({ t: "ev", e: "note", id: "n" + me.id.slice(-4) + Date.now().toString(36), by: me.id, byName: me.name, text }); canvas.requestPointerLock(); }
$("b-note-ok").onclick = confirmNote; $("b-note-cancel").onclick = () => closeModal("m-note");
function throwHeld() {
  const it = me.held; if (!it) return;
  const power = it.type === "book" ? 7.5 : 8;
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(me.pitch + 0.1, me.yaw, 0, "YXZ"));
  const pos = eyePos().addScaledVector(dir, 0.45);
  send({ t: "ev", e: "throw", id: it.id, by: me.id, byName: me.name, p: [pos.x, pos.y, pos.z], v: [dir.x * power, dir.y * power + 1.4, dir.z * power] });
  thrownWhileWatched();
}
function dropHeld() { const it = me.held; const d = lookDir(); send({ t: "ev", e: "place", id: it.id, by: me.id, p: [me.pos.x + d.x * 0.5, it.type === "book" ? 0.023 : 0.05, me.pos.z + d.z * 0.5], ry: me.yaw }); }
function placeOnDesk() { const it = me.held; send({ t: "ev", e: "place", id: it.id, by: me.id, p: [me.seat.x + 0.38, me.seat.top + 0.023, me.seat.z - 0.05], ry: 0.3 }); toast("Bogen ligger nu på dit bord. Noten står på dit eksamenspapir."); }

// ---------------------------------------------------------------- physics for thrown things
function stepItems(dt) {
  G.items.forEach((b) => {
    if (b.holder || b.rest) return; b.age += dt;
    const R = b.type === "book" ? 0.1 : 0.055;
    const prevY = b.pos.y; b.vel.y -= 9.8 * dt; b.vel.multiplyScalar(1 - (b.type === "book" ? 0.05 : 0.18) * dt); b.pos.addScaledVector(b.vel, dt);
    const B = HALL;
    if (b.pos.x < B.x0 + R) { b.pos.x = B.x0 + R; b.vel.x *= -0.4; } if (b.pos.x > B.x1 - R) { b.pos.x = B.x1 - R; b.vel.x *= -0.4; }
    if (b.pos.z < B.z0 + R) { b.pos.z = B.z0 + R; b.vel.z *= -0.4; } if (b.pos.z > B.z1 - R) { b.pos.z = B.z1 - R; b.vel.z *= -0.4; }
    if (b.pos.y > B.h - R) { b.pos.y = B.h - R; b.vel.y *= -0.3; }
    for (const c of colliders) {
      if (b.pos.x > c.x0 - R && b.pos.x < c.x1 + R && b.pos.z > c.z0 - R && b.pos.z < c.z1 + R && b.pos.y < c.top + R && b.pos.y > c.top - 0.7) {
        if (prevY >= c.top + R - 0.03) { b.pos.y = c.top + R * (b.type === "book" ? 0.25 : 1); b.vel.y *= b.type === "book" ? -0.1 : -0.3; b.vel.x *= 0.5; b.vel.z *= 0.5; }
        else { const dx = Math.min(b.pos.x - c.x0, c.x1 - b.pos.x), dz = Math.min(b.pos.z - c.z0, c.z1 - b.pos.z); if (dx < dz) b.vel.x *= -0.4; else b.vel.z *= -0.4; b.pos.addScaledVector(b.vel, dt * 2); }
      }
    }
    const floorY = b.type === "book" ? 0.023 : R;
    if (b.pos.y < floorY) { b.pos.y = floorY; b.vel.y *= b.type === "book" ? -0.15 : -0.35; b.vel.x *= 0.6; b.vel.z *= 0.6; }
    if (b.vel.lengthSq() < 0.02 && b.age > 0.3) { b.rest = true; b.vel.set(0, 0, 0); if (b.type === "book") b.mesh.rotation.set(0, b.mesh.rotation.y, 0); }
    if (!b.hit && b.age > 0.1) {
      if (b.thrower !== me.id && me.scene === "exam") { const ep = eyePos(); if (Math.hypot(ep.x - b.pos.x, ep.z - b.pos.z) < 0.42 && b.pos.y > 0.6 && b.pos.y < ep.y + 0.3) { b.hit = true; b.vel.multiplyScalar(-0.2); send({ t: "ev", e: "hit", kind: b.type, target: me.id, byName: b.throwerName, text: b.text }); } }
      if (b.thrower === me.id) {
        G.guards.forEach((g, k) => { if (b.hit || g.ko > 0) return; const hy = 1.92; if (Math.hypot(g.x - b.pos.x, g.z - b.pos.z) < 0.34 && Math.abs(b.pos.y - hy) < 0.32) { b.hit = true; b.vel.multiplyScalar(-0.25); if (b.type === "book") send({ t: "ev", e: "ko", g: k, byName: me.name, x: me.pos.x, z: me.pos.z }); else { send({ t: "ev", e: "seen", x: me.pos.x, z: me.pos.z }); me.sus = Math.min(1, me.sus + 0.35); toast("Du ramte Hr. Krage med en seddel. Han er IKKE glad.", true); } } });
        if (!b.hit) for (const n of G.npcs) { if (Math.hypot(n.seat.sit.x - b.pos.x, n.seat.sit.z - b.pos.z) < 0.35 && b.pos.y > 0.7 && b.pos.y < 1.5) { b.hit = true; b.vel.multiplyScalar(-0.2); n.annoy = Math.min(1.2, n.annoy + (b.type === "book" ? 0.9 : 0.5)); toast(`Du ramte ${n.name}. ${n.name} kigger sur på dig.`); line("hit", { pos: [n.seat.sit.x, n.seat.sit.z], rate: n.rate }); if (n.annoy >= 1) npcYell(n); break; } }
      }
    }
    b.mesh.position.copy(b.pos);
    if (!b.rest) { b.mesh.rotation.x += b.vel.z * dt * (b.type === "book" ? 3 : 6); b.mesh.rotation.z -= b.vel.x * dt * (b.type === "book" ? 3 : 6); }
  });
}

// ---------------------------------------------------------------- interactions
function eyePos() { return new THREE.Vector3(me.pos.x, me.seated ? 1.15 : me.crouch ? 0.95 : 1.62, me.pos.z); }
function lookDir() { return new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(me.pitch, me.yaw, 0, "YXZ")); }
function facing(x, z, max = 1.6) { const d = Math.hypot(x - me.pos.x, z - me.pos.z); if (d > max) return -1; if (d < 0.25) return 1; const dir = lookDir(); const v = new THREE.Vector2(x - me.pos.x, z - me.pos.z).normalize(); const f = new THREE.Vector2(dir.x, dir.z).normalize(); return v.dot(f); }
function nearestInteract() {
  if (me.scene === "hub") {
    if (Math.hypot(me.pos.x - -0.6, me.pos.z - HUB.z0) < 2.2) return { label: me.signed ? "Du står på listen" : "[E] Skriv dig på tilmeldingslisten", act: () => { if (!me.signed) { $("sign-name").value = me.name; openModal("m-sign"); setTimeout(() => $("sign-name").focus(), 30); } } };
    if (Math.hypot(me.pos.x - -8, me.pos.z - HUB.z1) < 2.4) return { label: "[E] Vælg niveau", act: openLevels };
    if (Math.hypot(me.pos.x - VEND.x, me.pos.z - VEND.z) < 1.5) return { label: me.candy >= 5 ? "Dine lommer er fulde af guffer (5)" : `[E] Tag en guffer fra slikautomaten (du har ${me.candy})`, act: () => { if (me.candy >= 5) return; me.candy++; sfx.vend(); toast(me.candy === 1 ? "Klonk! En guffer. Giv den til Hr. Krage, når han sidder ved katederet." : `Klonk! Du har ${me.candy} guffer.`); } };
    if (Math.hypot(me.pos.x - HUB.x1, me.pos.z) < 2.2) return { label: G.isHost ? "[E] Start eksamen for alle" : "[E] Gå til eksamen (værten starter)", act: tryStart };
    return null;
  }
  if (me.done) return null;
  const atDesk = me.seat && Math.hypot(me.pos.x - me.seat.x, me.pos.z - me.seat.z) < 1.3;
  if (atDesk && !me.seated && me.held && me.held.type === "book") return { label: "[E] Læg bogen på dit bord", act: placeOnDesk };
  if (atDesk && !me.seated) return { label: "[E] Sæt dig og skriv", act: sitDown };
  if (me.seated) return { label: "[E] Opgaven · [Mellemrum] Rejs dig · [T] Seddel", act: openPaper };
  const sg = G.guards.findIndex((g) => g.sitting && g.ko <= 0 && Math.hypot(g.x - me.pos.x, g.z - me.pos.z) < 2.1);
  if (sg >= 0) return me.candy > 0 ? { label: `[E] Giv Hr. Krage en guffer (du har ${me.candy})`, act: () => bribe(sg) } : { label: "Hr. Krage læser avis. Havde du bare en guffer...", act: () => {} };
  if (Math.hypot(me.pos.x - trayPos.x, me.pos.z - trayPos.z) < 1.4) return { label: "[E] Tag papir", act: () => { me.sheets = 3; toast("Du har 3 stykker papir. Tryk T for at skrive en seddel."); } };
  if (!me.held) {
    let best = null, bf = 0.35;
    for (const it of G.items) { if (it.holder || !it.rest) continue; const f = facing(it.pos.x, it.pos.z, 1.5); if (f > bf) { bf = f; best = it; } }
    if (best) return { label: best.type === "book" ? "[E] Saml bogen op" : best.type === "candy" ? "[E] Tag guffen" : "[E] Saml sedlen op", act: () => send({ t: "ev", e: "pick", id: best.id, by: me.id }) };
  }
  const pt = peekTarget(); if (pt) return { label: `Hold [E] for at kigge på ${pt.name}s besvarelse`, act: () => {} };
  return null;
}
function peekTarget() {
  if (me.scene !== "exam" || me.seated || me.done) return null;
  let best = null, bf = 0.55;
  for (const n of G.npcs) { const f = facing(n.seat.x, n.seat.z, 1.6); if (f > bf) { bf = f; best = { name: n.name, kind: n.kind, answers: n.answers, npc: n }; } }
  for (const [id, p] of Object.entries(G.players)) { if (id === me.id || !p || p.sc !== "exam" || !p.seated) continue; const f = facing(p.x, p.z - 0.55, 1.6); if (f > bf) { bf = f; best = { name: p.n || "Spiller", kind: "player", answers: G.questions.map((_, i) => (p.ans ? p.ans[i] : undefined)), pid: id }; } }
  return best;
}
const peekState = { key: null, t: 0 };
function updatePeek(dt) {
  const pt = keys["e"] ? peekTarget() : null;
  if (!pt) { $("peek").hidden = true; peekState.key = null; peekState.drawn = null; G.npcs.forEach((n) => (n.annoy = Math.max(0, n.annoy - dt * 0.12))); return; }
  const key = pt.npc ? "n" + pt.npc.i : "p" + pt.pid;
  if (peekState.key !== key) { peekState.key = key; peekState.t = 0; }
  peekState.t += dt * (keys["shift"] ? 0.7 : 1);
  const per = 1.6, shown = Math.min(G.questions.length, Math.floor(peekState.t / per));
  $("peek").hidden = false;
  if (peekState.drawn !== key + ":" + shown) {
    peekState.drawn = key + ":" + shown;
    $("peek-name").textContent = pt.name; $("peek-kind").textContent = { nerd: "ser klog ud", normal: "ser stresset ud", clown: "tegner på papiret", player: "medspiller" }[pt.kind];
    const boxEl = $("peek-answers"); boxEl.textContent = "";
    G.questions.forEach((_, i) => { const s = document.createElement("span"); const a = pt.answers[i]; s.textContent = `${i + 1}: ${i < shown ? (a === undefined ? "-" : LETTERS[a]) : "?"}`; boxEl.appendChild(s); });
  }
  $("peek-prog").style.width = (Math.min(1, peekState.t / (per * G.questions.length)) * 100) + "%";
  if (pt.npc) {
    const n = pt.npc, L = LEVELS[G.level - 1];
    n.annoy += dt * 0.09 * L.annoy * (keys["shift"] ? 0.7 : 1);
    $("peek-annoy").style.width = Math.min(100, n.annoy * 100) + "%";
    if (n.annoy > 0.6 && !n.warned) { n.warned = true; line("peekwarn", { pos: [n.seat.sit.x, n.seat.sit.z], rate: n.rate }); }
    if (n.annoy < 0.3) n.warned = false;
    if (n.annoy >= 1) npcYell(n);
  } else $("peek-annoy").style.width = "0%";
}
function npcYell(n) { n.annoy = 0.3; send({ t: "ev", e: "yell", npc: n.i, x: me.pos.x, z: me.pos.z }); }

// ---------------------------------------------------------------- level select and start
function openLevels() {
  const boxEl = $("levels"); boxEl.textContent = "";
  $("levels-msg").textContent = G.isHost ? "Du er værten og vælger niveau for alle." : "Kun værten kan vælge niveau. Du kan se, hvad der er valgt.";
  LEVELS.forEach((L, i) => { const b = document.createElement("button"); b.className = "lvl" + (G.level === i + 1 ? " sel" : ""); b.disabled = !G.isHost || i + 1 > unlocked; const t = document.createElement("b"); t.textContent = `${i + 1}. ${L.name}`; const s = document.createElement("small"); s.textContent = L.desc + ` (${L.strikes} advarsler, ${Math.round(L.time / 60)} min)`; b.append(t, s); b.onclick = () => { send({ t: "ev", e: "level", level: i + 1 }); G.level = i + 1; drawLevelBoard(); openLevels(); }; boxEl.appendChild(b); });
  if (G.isHost && unlocked < 10) { const n = document.createElement("small"); n.className = "msg"; n.textContent = "Bestå et niveau (02 eller bedre) for at låse det næste op."; boxEl.appendChild(n); }
  openModal("m-levels");
}
$("b-levels-close").onclick = () => closeModal("m-levels");
function tryStart() {
  if (!me.signed) { toast("Du skal skrive dig på tilmeldingslisten først (opslagstavlen).", true); return; }
  if (!G.isHost) { toast("Du er klar. Værten starter eksamen."); return; }
  const unsigned = Object.entries(G.players).filter(([id, p]) => id !== "host" && p && !p.signed).length;
  if (unsigned) { toast(`${unsigned} spiller(e) mangler at skrive sig på listen.`, true); return; }
  send({ t: "ev", e: "start" });
}
function confirmSign() { const n = $("sign-name").value.trim().slice(0, 16); if (!n) return; me.name = n; me.signed = true; send({ t: "ev", e: "sign", name: n }); closeModal("m-sign"); toast("Du står nu på listen. Gå til døren i enden af gangen."); }
$("b-sign-ok").onclick = confirmSign; $("b-sign-cancel").onclick = () => closeModal("m-sign");

// ---------------------------------------------------------------- detection
let noiseT = 0, seenT = 0, heartT = 0, alarmed = false;
const SIT_RANGE = 3.5; // Hr. Krage behind his newspaper only notices what is close and in front of him
function strike(reason) {
  const L = LEVELS[G.level - 1]; me.strikes++; me.sus = 0;
  sfx.whistle(); line("strike");
  toast(`${reason} Advarsel ${me.strikes}/${L.strikes}.`, true);
  if (me.held) dropHeld();
  if (me.strikes >= L.strikes) { me.seated = true; me.pos.copy(me.seat.sit); handIn(true); return; }
  sitDown();
}
function seenBy(x, z, yaw, fov, range) {
  const dx = me.pos.x - x, dz = me.pos.z - z, d = Math.hypot(dx, dz); if (d > range) return 0;
  const a = Math.atan2(-dx, -dz); if (Math.abs(angDiff(a, yaw)) > (fov / 2) * Math.PI / 180) return 0;
  let v = 1 - d / range * 0.7;
  if (me.crouch) { if (behindDesk(x, z)) return 0; v *= 0.55; }
  return v;
}
function guardSees(g, L) { if (g.ko > 0 || g.happy > 0) return 0; return seenBy(g.x, g.z, g.yaw, L.fov, g.sitting ? SIT_RANGE : L.range); }
// crouching: a desk (or anything about desk height) between the watcher and you hides you completely
function behindDesk(x, z) { for (const c of colliders) if (c.top > 0.6 && c.top < 1.0 && segHitsBox(x, z, me.pos.x, me.pos.z, c)) return true; return false; }
function segHitsBox(x0, z0, x1, z1, c) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[x0, x1 - x0, c.x0, c.x1], [z0, z1 - z0, c.z0, c.z1]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return false;
  }
  return true;
}
function thrownWhileWatched() { const L = LEVELS[G.level - 1]; if (G.phase !== "exam") return; for (const g of G.guards) if (guardSees(g, L) > 0) { me.sus = Math.min(1, me.sus + 0.45); toast("Hr. Krage så dig kaste!", true); break; } }
function updateDetection(dt) {
  if (G.phase !== "exam" || me.done) { me.sus = 0; return; }
  const L = LEVELS[G.level - 1];
  let vis = 0, by = null;
  if (!me.seated) { for (const g of G.guards) { const v = guardSees(g, L); if (v > vis) { vis = v; by = g; } } if (L.camera) vis = Math.max(vis, 0.8 * seenBy(10.5, 88.5, G.cam.yaw, 50, 12)); }
  if (vis > 0) me.sus += dt * (0.35 + vis * 0.9) * (keys["shift"] ? 0.65 : 1); else me.sus -= dt * 0.18;
  me.sus = clamp(me.sus, 0, 1);
  if (me.sus > 0.3 && vis > 0 && !alarmed) { alarmed = true; sfx.spotted(); line("suspicious", { pos: by ? [by.x, by.z] : undefined }); } if (me.sus < 0.08) alarmed = false;
  heartT -= dt; if (me.sus > 0.12 && heartT <= 0) { sfx.heartbeat(me.sus); heartT = 1.0 - me.sus * 0.6; }
  seenT -= dt; if (me.sus > 0.3 && vis > 0 && seenT <= 0) { seenT = 1; send({ t: "ev", e: "seen", x: me.pos.x, z: me.pos.z }); }
  if (me.sus >= 1) strike("Hr. Krage: \"Hvad laver du? Sæt dig ned!\"");
  if (L.squeaky && !me.seated && moving && !keys["shift"] && !me.crouch) { noiseT -= dt; if (noiseT <= 0) { noiseT = 0.9; send({ t: "ev", e: "noise", x: me.pos.x, z: me.pos.z }); } }
}

// ---------------------------------------------------------------- guards (simulated by the host, others interpolate)
function updateGuards(dt, now) {
  const L = LEVELS[G.level - 1];
  G.guards.forEach((g) => {
    let walking = false;
    if (G.isHost) {
      if (g.happy > 0) g.happy = Math.max(0, g.happy - dt);
      if (g.ko > 0) { g.ko -= dt; if (g.ko <= 0) { g.ko = 0; if (g.revenge) { if (g.sitting) { g.sitting = false; g.path = [[DESK_SIDE, TEACHER_SEAT.z], [DESK_SIDE, 92.3]]; } g.mode = "investigate"; g.target = g.revenge; g.wait = 0; } } }
      else if (g.sitting) {
        g.x = TEACHER_SEAT.x; g.z = TEACHER_SEAT.z; g.yaw = Math.PI; g.sitT -= dt;
        if (g.sitT <= 0) {
          g.sitting = false; g.mode = "patrol"; g.deskIn = 35 + Math.random() * 25; g.path = [[DESK_SIDE, TEACHER_SEAT.z], [DESK_SIDE, 92.3]];
          let bi = 0; g.route.forEach((w, i) => { if (w[1] < 95 && Math.abs(w[0] - DESK_SIDE) < Math.abs(g.route[bi][0] - DESK_SIDE) + (g.route[bi][1] < 95 ? 0 : 99)) bi = i; }); g.wp = bi;
        }
      }
      else {
        let tx, tz, speed = 1.0 * L.speed;
        if (g.path.length) {
          [tx, tz] = g.path[0]; if (g.mode === "chase") speed *= 2;
          if (Math.hypot(tx - g.x, tz - g.z) < 0.3) { g.path.shift(); if (!g.path.length && g.mode === "desk") { g.sitting = true; g.sitT = 14 + Math.random() * 8; } }
        }
        else if (g.mode === "patrol") {
          const w = g.route[g.wp]; tx = w[0]; tz = w[1];
          if (Math.hypot(tx - g.x, tz - g.z) < 0.3) {
            g.wp = (g.wp + 1) % g.route.length;
            // time for a break: walk up the aisle, along the front and round the side of the desk
            if (g.deskIn <= 0) { const side = g.x >= 0 ? DESK_SIDE : -DESK_SIDE; g.mode = "desk"; g.path = [[g.x, 92.3], [side, 92.3], [side, TEACHER_SEAT.z], [TEACHER_SEAT.x, TEACHER_SEAT.z]]; }
          }
          g.deskIn -= dt;
        }
        else if (g.mode === "desk") { tx = g.x; tz = g.z; }
        else { tx = g.target[0]; tz = g.target[1]; speed *= g.mode === "chase" ? 2.0 : 1.5; if (Math.hypot(tx - g.x, tz - g.z) < 0.6) { g.wait += dt; g.yaw += dt * 1.8; if (g.wait > 3) { g.mode = "patrol"; g.wait = 0; } } }
        const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
        if (d > 0.3) { walking = true; const step = Math.min(d, speed * dt); const nx = g.x + dx / d * step, nz = g.z + dz / d * step; if (!hitsCollider(nx, nz, 0.3, HALL)) { g.x = nx; g.z = nz; } else { g.x += dz / d * step * 0.8; g.z -= dx / d * step * 0.8; } const want = Math.atan2(-dx, -dz); if (g.spinning <= 0) g.yaw += angDiff(want, g.yaw) * Math.min(1, dt * 5); }
        if (L.spin) { g.spinT -= dt; if (g.spinT <= 0) { g.spinning = 1.6; g.spinT = 6 + Math.random() * 6; g.yaw += Math.PI; } if (g.spinning > 0) g.spinning -= dt; }
        g.x = clamp(g.x, HALL.x0 + 0.4, HALL.x1 - 0.4); g.z = clamp(g.z, HALL.z0 + 0.4, HALL.z1 - 0.4);
      }
    } else if (g.nx !== undefined) { walking = !g.sitting && Math.hypot(g.nx - g.x, g.nz - g.z) > 0.01; g.x = lerp(g.x, g.nx, Math.min(1, dt * 8)); g.z = lerp(g.z, g.nz, Math.min(1, dt * 8)); g.yaw += angDiff(g.nyaw, g.yaw) * Math.min(1, dt * 8); }
    g.mesh.position.set(g.x, 0, g.z); g.mesh.rotation.y = g.yaw;
    const ko = g.ko > 0, happy = g.happy > 0; g.cone.visible = !ko && !happy; g.stars.visible = ko;
    if (g.sitting && !g.wasSit && me.scene === "exam") line("sit", { pos: [g.x, g.z] }); g.wasSit = g.sitting;
    g.paper.visible = g.sitting && !ko; if (g.mesh.userData.clipboard) g.mesh.userData.clipboard.visible = !g.sitting;
    const range = g.sitting ? SIT_RANGE : L.range; g.cone.scale.setScalar(range / L.range); g.cone.position.set(0, g.sitting ? 1.1 : 1.45, -range / 2);
    if (ko) { pose(g.mesh, "ko"); setFace(g.mesh, "ko"); g.stars.material.rotation = now / 300; }
    else if (g.sitting) { pose(g.mesh, "sit", 0); g.mesh.userData.head.rotation.x = 0.35; setFace(g.mesh, happy ? "teacherHappy" : "teacher"); }
    else { g.walkT += dt; pose(g.mesh, walking ? "walk" : "stand", g.walkT); g.mesh.userData.head.rotation.x = 0.12; setFace(g.mesh, happy ? "teacherHappy" : g.mode === "chase" || g.mode === "investigate" ? "teacherAngry" : "teacher"); }
    // you can hear him coming
    if (walking && !ko) { g.stepT -= dt; if (g.stepT <= 0) { g.stepT = g.mode === "chase" ? 0.24 : 0.45; if (me.scene === "exam") sfx.heavyStep([g.x, g.z]); } }
  });
  if (G.isHost && L.camera) G.cam.yaw = Math.PI * 0.75 + Math.sin(now / 2600) * 0.9;
  if (cameraMesh) cameraMesh.rotation.y = G.cam.yaw;
}

// ---------------------------------------------------------------- students' faces follow their mood
function updateNPCs(dt, now) {
  const L = LEVELS[G.level - 1], late = G.timeLeft < L.time * 0.25;
  G.npcs.forEach((n) => {
    n.t += dt;
    if (n.yellT > 0) { n.yellT -= dt; if (n.yellT <= 0) n.bubble.visible = false; }
    // stressed students break down crying when someone hovers next to them
    const near = me.scene === "exam" && !me.seated && Math.hypot(me.pos.x - n.seat.sit.x, me.pos.z - n.seat.sit.z) < 2.6;
    const crying = n.kind === "normal" && (n.base === "stress" || late) && near && n.yellT <= 0 && n.annoy <= 0.55;
    const expr = n.yellT > 0 || n.annoy > 0.55 ? "angry" : crying ? "cry" : late && n.kind === "normal" ? "panic" : late && n.kind === "clown" ? "stress" : n.base;
    setFace(n.mesh, expr);
    pose(n.mesh, "sit", n.kind === "clown" ? n.t * 0.4 : n.t);
    const u = n.mesh.userData, h = u.head;
    if (crying) {
      u.armL.sh.rotation.set(1.45, 0, 0.4); u.armL.elbow.rotation.set(1.95, 0, 0); u.armR.sh.rotation.set(1.45, 0, -0.4); u.armR.elbow.rotation.set(1.95, 0, 0);
      u.torso.rotation.x = -0.28; u.torso.rotation.z = Math.sin(now / 70) * 0.025; h.rotation.set(0.4, 0, 0);
      n.sobT -= dt; if (n.sobT <= 0) { sfx.sob([n.seat.sit.x, n.seat.sit.z]); n.sobT = 2.3 + Math.random(); }
      if (!n.cried) { n.cried = true; toast(`${n.name} græder stille. ${n.name} har heller ikke læst.`); line("cry", { pos: [n.seat.sit.x, n.seat.sit.z], rate: n.rate }); n.sobT = 3; }
    } else { n.sobT = 0.4; h.rotation.y = Math.sin(now / 1300 + n.i) * (n.kind === "clown" ? 0.4 : 0.12); h.rotation.x = n.kind === "nerd" ? 0.25 : 0.12; }
  });
  ambientT -= dt;
  if (ambientT <= 0 && G.npcs.length) { const n = G.npcs[Math.floor(Math.random() * G.npcs.length)]; if (Math.random() < 0.1) sfx.cough([n.seat.sit.x, n.seat.sit.z]); else sfx.scribble([n.seat.sit.x, n.seat.sit.z]); ambientT = 0.5 + Math.random() * 1.2; }
}
let ambientT = 1;

// ---------------------------------------------------------------- movement
function hitsCollider(x, z, r, B) {
  B = B || (me.scene === "exam" ? HALL : HUB);
  if (x < B.x0 + r || x > B.x1 - r || z < B.z0 + r || z > B.z1 - r) return true;
  for (const c of colliders) if (c.top > 0.3 && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
  return false;
}
function updateMove(dt) {
  moving = false; if (anyModal || me.seated || (me.done && me.scene === "exam")) return;
  const f = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0), s = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
  if (!f && !s) return;
  const soft = keys["shift"] || me.crouch;
  const sp = (me.crouch ? 1.3 : keys["shift"] ? 1.4 : 3.2) * dt, len = Math.hypot(f, s);
  const dx = (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s) / len * sp, dz = (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * s) / len * sp;
  const stuck = hitsCollider(me.pos.x, me.pos.z, 0.28); // if you somehow end up inside something, you can always walk out
  if (stuck || !hitsCollider(me.pos.x + dx, me.pos.z, 0.28)) me.pos.x += dx;
  if (stuck || !hitsCollider(me.pos.x, me.pos.z + dz, 0.28)) me.pos.z += dz;
  const before = Math.sin(bob);
  moving = true; bob += dt * (soft ? 6 : 10);
  if (Math.sign(before) !== Math.sign(Math.sin(bob))) { sfx.step(soft); if (me.scene === "exam" && LEVELS[G.level - 1].squeaky && !soft) sfx.squeak(); }
}

// ---------------------------------------------------------------- results
function checkEnd(dt) {
  if (G.phase !== "exam") return;
  if (G.isHost) G.timeLeft -= dt;
  if (G.timeLeft <= 0 && !me.done) handIn(false);
  if (G.isHost && !G.results) {
    G.players.host = Object.assign(myState(), { at: performance.now() });
    const ps = Object.values(G.players).filter((p) => p && p.sc === "exam");
    if (G.timeLeft <= -1.5 || (ps.length && ps.every((p) => p.done))) { G.results = ps.map((p) => ({ n: p.n, gr: p.gr ?? "-3", cor: p.cor || 0, st: p.st || 0 })); showResults(G.results); }
  }
}
function showResults(res) {
  G.results = res;
  const L = LEVELS[G.level - 1]; const list = $("res-list"); list.textContent = "";
  $("res-title").textContent = `Resultater: niveau ${G.level}, ${L.name}`;
  const grid = document.createElement("div"); grid.className = "res";
  ["Navn", "Karakter", "Rigtige", "Advarsler"].forEach((h) => { const b = document.createElement("b"); b.textContent = h; grid.appendChild(b); });
  res.forEach((r) => { [r.n || "Spiller", r.gr, `${r.cor}/${G.questions.length}`, `${r.st}/${L.strikes}`].forEach((v, k) => { const s = document.createElement("span"); s.textContent = v; if (k === 1) s.className = "g"; grid.appendChild(s); }); });
  list.appendChild(grid);
  const mine = me.grade; const passed = mine && !["-3", "00"].includes(mine);
  const p = document.createElement("p"); p.className = "msg";
  p.textContent = passed ? (G.level === unlocked && unlocked < 10 ? `Bestået! Niveau ${G.level + 1} er låst op.` : "Bestået!") : "Ikke bestået. Prøv igen, eller kig lidt mere på naboen.";
  if (passed && G.level === unlocked && unlocked < 10) { unlocked++; try { localStorage.setItem(PROG_KEY, String(unlocked)); } catch (e) {} drawLevelBoard(); }
  list.appendChild(p);
  $("b-res-hub").textContent = G.isHost ? "Tilbage til forhallen (for alle)" : "Venter på værten...";
  $("b-res-hub").disabled = !G.isHost;
  openModal("m-results");
}
$("b-res-hub").onclick = () => { if (G.isHost) { $("m-results").hidden = true; send({ t: "ev", e: "tohub" }); } };

// ---------------------------------------------------------------- HUD
const shownText = {};
function txt(id, v) { if (shownText[id] !== v) { shownText[id] = v; $(id).textContent = v; } }
function updateHUD() {
  const inExam = G.phase === "exam", L = LEVELS[G.level - 1];
  txt("hud-level", inExam ? `Niveau ${G.level}: ${L.name}` : `Forhallen · Valgt niveau: ${G.level}. ${L.name}`);
  txt("hud-time", inExam ? `Tid ${Math.floor(Math.max(0, G.timeLeft) / 60)}:${String(Math.floor(Math.max(0, G.timeLeft) % 60)).padStart(2, "0")}` : "");
  txt("hud-strikes", inExam ? `Advarsler ${me.strikes}/${L.strikes}` : "");
  const koMax = Math.max(0, ...G.guards.map((g) => g.ko)), desk = G.guards.some((g) => g.sitting && g.ko <= 0);
  txt("hud-sheets", inExam ? `Papir ${me.sheets} · Guffer ${me.candy}${koMax > 0 ? ` · Hr. Krage er slået ud (${Math.ceil(koMax)} s)` : desk ? " · Hr. Krage sidder ved katederet" : ""}` : me.candy ? `Guffer ${me.candy}` : "");
  txt("hud-stance", me.crouch ? "På hug (C)" : "");
  $("sus").hidden = !inExam; const w = Math.round(me.sus * 100) + "%"; if (shownText.sus !== w) { shownText.sus = w; $("sus-fill").style.width = w; }
  const names = Object.entries(G.players).filter(([id]) => id !== me.id).map(([, p]) => (p && p.n) || "ukendt");
  txt("hud-lobby", G.online ? `Lobby ${G.code}${G.isHost ? " (du er vært)" : ""} · ${names.length + 1} spiller${names.length ? "e" : ""}` : "");
  const it = anyModal ? null : nearestInteract(); txt("prompt", it ? it.label : "");
}
function interact() { const it = nearestInteract(); if (it) it.act(); }

// ---------------------------------------------------------------- main loop
let last = performance.now(), clockAcc = 0;
const perf = { t: 0, n: 0, good: 0 };
// if the computer cannot keep up, draw fewer pixels; if it has room to spare, slowly go back up
function adaptResolution(realDt) {
  if (realDt > 0.25 || G.phase === "menu") return;
  perf.t += realDt; perf.n++; if (perf.t < 2) return;
  const fps = perf.n / perf.t; perf.t = perf.n = 0;
  if (fps < 42 && pixelRatio > 0.5) { pixelRatio = Math.max(0.5, +(pixelRatio - 0.15).toFixed(2)); perf.good = 0; renderer.setPixelRatio(pixelRatio); resize(); }
  else if (fps > 57 && pixelRatio < Q.ratio && ++perf.good >= 3) { pixelRatio = Math.min(Q.ratio, +(pixelRatio + 0.1).toFixed(2)); perf.good = 0; renderer.setPixelRatio(pixelRatio); resize(); }
}
function frame(now) {
  const realDt = (now - last) / 1000, dt = Math.min(0.05, realDt); last = now;
  adaptResolution(realDt);
  if (G.phase !== "menu") {
    updateMove(dt);
    if (G.phase === "exam") { updateGuards(dt, now); updateNPCs(dt, now); updateDetection(dt); updatePeek(dt); checkEnd(dt); clockAcc += dt; if (clockAcc > 1) { clockAcc = 0; drawClock(G.timeLeft); } fan.rotation.y += dt * 1.6; dust.position.y = Math.sin(now / 5000) * 0.15; }
    else updateHub(dt, now);
    stepItems(dt); syncRemotes(dt, now); updateHUD();
    setListener(me.pos.x, me.pos.z, me.yaw); setTension(G.phase === "exam" && !me.done ? me.sus : 0);
  }
  const e = eyePos(); if (moving) e.y += Math.sin(bob) * (me.crouch ? 0.015 : 0.035);
  camera.position.copy(e); camera.rotation.set(me.pitch, me.yaw, 0);
  handSlot.position.y = -0.24 + (moving ? Math.sin(bob) * 0.012 : 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- menu
try { $("nick").value = localStorage.getItem("eksamenspanik.name") || ""; } catch (e) {}
function takeName() { const n = $("nick").value.trim().slice(0, 16); if (!n) { $("menu-msg").textContent = "Skriv dit navn først."; return false; } me.name = n; try { localStorage.setItem("eksamenspanik.name", n); } catch (e) {} return true; }
$("quality").value = qName;
$("quality").onchange = () => { try { localStorage.setItem("eksamenspanik.quality", $("quality").value); } catch (e) {} location.reload(); };
$("b-host").onclick = () => { initAudio(); if (takeName()) { if (typeof Peer === "undefined") { $("menu-msg").textContent = "Multiplayer kunne ikke indlæses. Spil alene, eller genindlæs siden."; return; } startHost(true); } };
$("b-solo").onclick = () => { initAudio(); if (takeName()) startHost(false); };
$("b-join").onclick = () => { initAudio(); if (!takeName()) return; const c = $("code").value.trim().toUpperCase(); if (c.length !== 5) { $("menu-msg").textContent = "Koden har 5 tegn."; return; } if (typeof Peer === "undefined") { $("menu-msg").textContent = "Multiplayer kunne ikke indlæses. Genindlæs siden."; return; } joinHost(c); };

// test hook, only active with #debug in the address
if (location.hash === "#debug") window.__game = { me, G, interact, nearestInteract, confirmSign, tryStart, standUp, openPaper, keys, send, setHeld, assetsReady, throwHeld, bribe, sitDown, renderer, hubNPCs, get pixelRatio() { return pixelRatio; } };
