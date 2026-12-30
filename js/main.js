import * as THREE from "three";
import { QUESTIONS, NAMES, LEVELS, grade } from "./data.js";

// ---------------------------------------------------------------- helpers
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const LETTERS = ["A", "B", "C", "D"];
function toast(text, bad) { const d = document.createElement("div"); d.className = "toast" + (bad ? " bad" : ""); d.textContent = text; $("toasts").appendChild(d); setTimeout(() => d.remove(), 4200); }
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const PROG_KEY = "eksamenspanik.unlocked";
let unlocked = 1; try { unlocked = Math.max(1, parseInt(localStorage.getItem(PROG_KEY) || "1", 10)); } catch (e) {}

// ---------------------------------------------------------------- renderer
const canvas = $("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c7);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 200);
camera.rotation.order = "YXZ";
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

const hemi = new THREE.HemisphereLight(0xfff6e5, 0x6d6452, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 1.1); sun.position.set(-30, 40, 60); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 120 });
sun.target.position.set(0, 0, 98); scene.add(sun, sun.target);

// ---------------------------------------------------------------- textures (all drawn in code)
function tex(w, h, draw, rep) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.userData = { canvas: c, ctx: g }; return t;
}
const noise = (g, w, h, a) => { for (let i = 0; i < w * h / 30; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } };
const T = {
  lino: tex(256, 256, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? "#d9d2c0" : "#a9a08a"; g.fillRect(x * 64, y * 64, 64, 64); } noise(g, w, h, 0.08); }, [24, 6]),
  wood: tex(256, 256, (g, w, h) => { g.fillStyle = "#b07a45"; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(80,45,20,${0.15 + Math.random() * 0.2})`; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w / 3, y + 6, w * 2 / 3, y - 6, w, y + 2); g.stroke(); } for (let x = 0; x < w; x += 32) { g.fillStyle = "rgba(60,30,10,.35)"; g.fillRect(x, 0, 1, h); } }, [10, 10]),
  wall: tex(256, 256, (g, w, h) => { g.fillStyle = "#ece4cf"; g.fillRect(0, 0, w, h); noise(g, w, h, 0.03); g.fillStyle = "#6f8f7a"; g.fillRect(0, h * 0.72, w, h * 0.28); g.fillStyle = "#4f6b5a"; g.fillRect(0, h * 0.72, w, 5); }, [8, 1]),
  ceil: tex(256, 256, (g, w, h) => { g.fillStyle = "#f2efe8"; g.fillRect(0, 0, w, h); g.strokeStyle = "#cfc9bc"; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } noise(g, w, h, 0.05); }, [10, 3]),
  locker: tex(128, 256, (g, w, h) => { g.fillStyle = "#3d6fa8"; g.fillRect(0, 0, w, h); g.fillStyle = "#2c5683"; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h); for (let i = 0; i < 6; i++) g.fillRect(30, 20 + i * 8, 68, 3); g.fillStyle = "#c9ced6"; g.fillRect(w - 26, h * 0.5, 8, 26); g.fillStyle = "#fff"; g.fillRect(48, h - 40, 32, 14); g.fillStyle = "#333"; g.font = "bold 10px sans-serif"; g.fillText(String(100 + Math.floor(Math.random() * 300)), 52, h - 29); }, [1, 1]),
  chalk: tex(1024, 384, (g, w, h) => { g.fillStyle = "#24402f"; g.fillRect(0, 0, w, h); noise(g, w, h, 0.25); g.fillStyle = "rgba(255,255,255,.88)"; g.font = "bold 58px 'Comic Sans MS', cursive"; g.fillText("EKSAMEN", 60, 95); g.font = "34px 'Comic Sans MS', cursive"; g.fillText("Mobiltelefoner afleveres ved katederet", 60, 170); g.fillText("Ingen snyd. Vi holder øje.", 60, 225); g.fillText("Tid: 3 timer (eller indtil vagten er sur)", 60, 280); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 4; g.strokeRect(780, 60, 180, 120); g.fillText("x² = ?", 800, 130); }),
  poster: (title, color, sub) => tex(256, 352, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.font = "bold 30px sans-serif"; g.textAlign = "center"; title.split("|").forEach((l, i) => g.fillText(l, w / 2, 70 + i * 36)); g.font = "18px sans-serif"; sub.split("|").forEach((l, i) => g.fillText(l, w / 2, 230 + i * 24)); }),
  window: tex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#bfe0ff"); gr.addColorStop(1, "#eef7ff"); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = "#7fa36b"; g.fillRect(0, h * 0.78, w, h); g.fillStyle = "#fff"; g.fillRect(w / 2 - 3, 0, 6, h); g.fillRect(0, h / 2 - 3, w, 6); }),
  cork: tex(256, 160, (g, w, h) => { g.fillStyle = "#b8895a"; g.fillRect(0, 0, w, h); noise(g, w, h, 0.25); }),
  door: tex(128, 256, (g, w, h) => { g.fillStyle = "#8a5a33"; g.fillRect(0, 0, w, h); g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 4; g.strokeRect(14, 14, w - 28, h * 0.42); g.strokeRect(14, h * 0.5, w - 28, h * 0.44); g.fillStyle = "#cfe8ff"; g.fillRect(30, 30, w - 60, 60); g.fillStyle = "#d8c27a"; g.fillRect(w - 26, h * 0.52, 12, 8); }),
};
const M = {
  lino: new THREE.MeshStandardMaterial({ map: T.lino, roughness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.7 }),
  wall: new THREE.MeshStandardMaterial({ map: T.wall, roughness: 0.95 }),
  ceil: new THREE.MeshStandardMaterial({ map: T.ceil, roughness: 1 }),
  locker: new THREE.MeshStandardMaterial({ map: T.locker, roughness: 0.4, metalness: 0.4 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x8b9199, roughness: 0.4, metalness: 0.6 }),
  desk: new THREE.MeshStandardMaterial({ color: 0xd8c49b, roughness: 0.6 }),
  chair: new THREE.MeshStandardMaterial({ color: 0x2f5d8a, roughness: 0.5 }),
  chalk: new THREE.MeshStandardMaterial({ map: T.chalk, roughness: 0.9 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.6 }),
  window: new THREE.MeshBasicMaterial({ map: T.window }),
  light: new THREE.MeshBasicMaterial({ color: 0xfffdf3 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xfbfaf4, roughness: 0.9 }),
  cork: new THREE.MeshStandardMaterial({ map: T.cork, roughness: 1 }),
  door: new THREE.MeshStandardMaterial({ map: T.door, roughness: 0.7 }),
  radiator: new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.5, metalness: 0.2 }),
};

// ---------------------------------------------------------------- world building
const colliders = []; // {x0,x1,z0,z1,top}
function box(w, h, d, mat, x, y, z, collide = true, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m);
  if (collide) colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top: y + h / 2 });
  return m;
}
function plane(w, d, mat, x, y, z, rx, ry = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; scene.add(m); return m; }
function label(text, size = 0.35, color = "#fff", bg = "rgba(0,0,0,.55)") {
  const t = tex(512, 128, (g, w, h) => { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 20, w - 8, h - 40, 30); g.fill(); g.fillStyle = color; g.font = "bold 54px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, h / 2); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(size * 4, size, 1); s.renderOrder = 10; return s;
}
function room(x0, x1, z0, z1, h, floorMat, wallMat) {
  const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const f = plane(W, D, floorMat, cx, 0, cz, -Math.PI / 2); f.material = floorMat.clone(); f.material.map = floorMat.map.clone(); f.material.map.repeat.set(W / 1.4, D / 1.4); f.material.map.needsUpdate = true;
  plane(W, D, M.ceil, cx, h, cz, Math.PI / 2);
  const wm = (len) => { const m = wallMat.clone(); m.map = wallMat.map.clone(); m.map.repeat.set(len / 3, 1); m.map.needsUpdate = true; return m; };
  box(W, h, 0.2, wm(W), cx, h / 2, z0 - 0.1); box(W, h, 0.2, wm(W), cx, h / 2, z1 + 0.1);
  box(0.2, h, D, wm(D), x0 - 0.1, h / 2, cz); box(0.2, h, D, wm(D), x1 + 0.1, h / 2, cz);
  for (let x = x0 + 2; x < x1 - 1; x += 4) for (let z = z0 + 2; z < z1 - 1; z += 4) box(1.2, 0.05, 0.6, M.light, x, h - 0.03, z, false);
}

// --- Hub: school hallway
const HUB = { x0: -16, x1: 16, z0: -3.5, z1: 3.5, h: 3.2, spawn: new THREE.Vector3(-13, 0, 0) };
room(HUB.x0, HUB.x1, HUB.z0, HUB.z1, HUB.h, M.lino, M.wall);
for (let x = -12; x <= 12; x += 6) { const l = new THREE.PointLight(0xfff5df, 0.8, 14); l.position.set(x, 2.9, 0); scene.add(l); }
for (let x = -15; x < -3; x += 0.62) box(0.6, 1.9, 0.5, M.locker, x + 0.3, 0.95, HUB.z0 + 0.25);
for (let x = 4; x < 15.4; x += 0.62) box(0.6, 1.9, 0.5, M.locker, x + 0.3, 0.95, HUB.z0 + 0.25);
for (let x = -13; x < 15; x += 4) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), M.window); w.position.set(x, 1.9, HUB.z1 - 0.01); w.rotation.y = Math.PI; scene.add(w); box(2.3, 0.06, 0.25, M.radiator, x, 0.95, HUB.z1 - 0.13, false); box(1.6, 0.6, 0.12, M.radiator, x, 0.55, HUB.z1 - 0.08); }
// notice board with sign-up sheet
box(3.2, 1.6, 0.06, M.cork, 0, 1.55, HUB.z0 + 0.04, false);
box(3.4, 1.8, 0.04, M.frame, 0, 1.55, HUB.z0 + 0.02, false);
const signTex = tex(512, 640, () => {});
const signSheet = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.95), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.9 }));
signSheet.position.set(-0.6, 1.5, HUB.z0 + 0.09); scene.add(signSheet);
[["SKOLEFEST|fredag", "#c0392b", "Husk billet|Ingen eksamen"], ["HUSK", "#2e6f4e", "Snyd er forbudt|(Det ved du godt)"]].forEach(([a, c, b], i) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.75), new THREE.MeshStandardMaterial({ map: T.poster(a, c, b) })); p.position.set(0.45 + i * 0.7, 1.6, HUB.z0 + 0.09); scene.add(p); });
const hubSignLbl = label("Tilmelding til eksamen", 0.16); hubSignLbl.position.set(-0.6, 2.25, HUB.z0 + 0.3); scene.add(hubSignLbl);
// level board
const lvlTex = tex(1024, 640, () => {});
const lvlBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshStandardMaterial({ map: lvlTex, roughness: 0.8 }));
lvlBoard.position.set(-8, 1.6, HUB.z1 - 0.02); lvlBoard.rotation.y = Math.PI; scene.add(lvlBoard);
box(2.75, 1.75, 0.04, M.frame, -8, 1.6, HUB.z1 - 0.005, false);
// exam door at the east end
const doorMesh = box(1.2, 2.2, 0.08, M.door, HUB.x1 - 0.05, 1.1, 0, false); doorMesh.rotation.y = Math.PI / 2;
const doorLbl = label("Eksamenslokale 2.14", 0.3); doorLbl.position.set(HUB.x1 - 0.4, 2.55, 0); scene.add(doorLbl);
// trophy cabinet + bench for school feel
box(1.6, 1.8, 0.5, new THREE.MeshStandardMaterial({ color: 0x5b3a1e }), 9.5, 0.9, HUB.z1 - 0.3);
for (let i = 0; i < 3; i++) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.25, 12), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.9, roughness: 0.3 })); cup.position.set(9 + i * 0.5, 1.95, HUB.z1 - 0.3); scene.add(cup); }
box(2.4, 0.45, 0.45, M.wood, -4, 0.22, HUB.z1 - 0.4);

// --- Exam hall
const HALL = { x0: -11, x1: 11, z0: 88, z1: 108, h: 3.6 };
room(HALL.x0, HALL.x1, HALL.z0, HALL.z1, HALL.h, M.wood, M.wall);
const hallLights = [];
for (let z = 92; z < 108; z += 6) { const l = new THREE.PointLight(0xfff5df, 0.9, 22); l.position.set(0, 3.3, z); scene.add(l); hallLights.push(l); }
box(6, 1.6, 0.05, M.chalk, 0, 1.75, HALL.z0 + 0.03, false); box(6.2, 1.8, 0.04, M.frame, 0, 1.75, HALL.z0 + 0.01, false);
box(2.2, 0.8, 0.9, M.wood, 0, 0.4, 90.6); // teacher desk
for (let z = 91; z < 107; z += 3.2) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), M.window); w.position.set(HALL.x0 + 0.01, 2, z + 1.2); w.rotation.y = Math.PI / 2; scene.add(w); box(0.12, 0.6, 1.6, M.radiator, HALL.x0 + 0.08, 0.55, z + 1.2); }
for (let z = 93; z < 106; z += 2.2) { box(0.4, 2.0, 2.0, M.wood, HALL.x1 - 0.2, 1.0, z); for (let s = 0; s < 4; s++) for (let b = 0; b < 6; b++) { const bk = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.08), new THREE.MeshStandardMaterial({ color: [0x8e2b2b, 0x2b4d8e, 0x2e6f4e, 0x8e7a2b, 0x5b2b8e][(s * 6 + b) % 5] })); bk.position.set(HALL.x1 - 0.42, 0.25 + s * 0.48, z - 0.8 + b * 0.3); scene.add(bk); } }
// wall clock (its texture shows the remaining exam time)
const clockTex = tex(256, 256, () => {});
const clock = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), new THREE.MeshBasicMaterial({ map: clockTex })); clock.position.set(4.5, 2.8, HALL.z0 + 0.02); scene.add(clock);
function drawClock(sec) { const g = clockTex.userData.ctx; g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256); g.strokeStyle = "#222"; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 118, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillStyle = "#222"; g.fillRect(128 + Math.sin(a) * 96 - 3, 128 - Math.cos(a) * 96 - 3, 6, 6); } const m = Math.max(0, sec) / 60; const a = (m % 60) / 60 * Math.PI * 2; g.strokeStyle = "#c0392b"; g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * 90, 128 - Math.cos(a) * 90); g.stroke(); g.fillStyle = "#222"; g.font = "bold 34px sans-serif"; g.textAlign = "center"; const mm = Math.floor(sec / 60), ss = Math.floor(sec % 60); g.fillText(`${mm}:${String(ss).padStart(2, "0")}`, 128, 190); clockTex.needsUpdate = true; }
drawClock(600);
const trayPos = new THREE.Vector3(HALL.x0 + 0.5, 0.9, 106.5);
box(0.5, 0.9, 0.6, M.metal, trayPos.x, 0.45, trayPos.z);
for (let i = 0; i < 6; i++) box(0.3, 0.01, 0.4, M.paper, trayPos.x, 0.91 + i * 0.012, trayPos.z, false);
const trayLbl = label("Papir", 0.2); trayLbl.position.set(trayPos.x, 1.4, trayPos.z); scene.add(trayLbl);

// desks: 5 columns x 4 rows
const COLS = [-8, -4, 0, 4, 8], ROWS = [94, 97.5, 101, 104.5];
const SEATS = [];
ROWS.forEach((z) => COLS.forEach((x) => {
  box(1.1, 0.04, 0.65, M.desk, x, 0.74, z); box(0.04, 0.72, 0.04, M.metal, x - 0.5, 0.36, z - 0.28, false); box(0.04, 0.72, 0.04, M.metal, x + 0.5, 0.36, z - 0.28, false); box(0.04, 0.72, 0.04, M.metal, x - 0.5, 0.36, z + 0.28, false); box(0.04, 0.72, 0.04, M.metal, x + 0.5, 0.36, z + 0.28, false);
  box(0.45, 0.04, 0.42, M.chair, x, 0.45, z + 0.62, false); box(0.45, 0.45, 0.04, M.chair, x, 0.7, z + 0.85, false);
  const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.005, 0.42), M.paper); p.position.set(x, 0.765, z); scene.add(p);
  SEATS.push({ x, z, sit: new THREE.Vector3(x, 0, z + 0.62) });
}));

// ---------------------------------------------------------------- characters
const SKIN = [0xf1c9a5, 0xe0ac7e, 0xc68a5b, 0x8d5a3b, 0xf5d7bd];
const HAIR = [0x2b1d12, 0x6b4423, 0xd9b26a, 0x111111, 0xa0522d, 0x8a8a8a];
function person({ shirt = 0x3a6ea5, skin = SKIN[0], hair = HAIR[0], glasses = false, tall = 1 } = {}) {
  const g = new THREE.Group();
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55 * tall, 4, 10), mat(shirt)); body.position.y = 0.95 * tall; body.castShadow = true; g.add(body);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.6 * tall, 0.22), mat(0x2d3440)); legs.position.y = 0.32 * tall; g.add(legs);
  const head = new THREE.Group(); head.position.y = 1.5 * tall; g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mat(skin)); skull.castShadow = true; head.add(skull);
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(hair)); hairM.position.y = 0.02; hairM.rotation.x = 0.25; head.add(hairM);
  [-0.06, 0.06].forEach((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), mat(0x111111)); e.position.set(x, 0.02, -0.155); head.add(e); });
  if (glasses) { const gm = new THREE.MeshStandardMaterial({ color: 0x111111 }); [-0.06, 0.06].forEach((x) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 16), gm); r.position.set(x, 0.02, -0.165); head.add(r); }); }
  g.userData = { head, body, legs, tall };
  return g;
}
function seatPose(p, seated) { const u = p.userData; if (seated) { u.body.position.y = 0.78 * u.tall; u.head.position.y = 1.32 * u.tall; u.legs.visible = false; } else { u.body.position.y = 0.95 * u.tall; u.head.position.y = 1.5 * u.tall; u.legs.visible = true; } }

// ---------------------------------------------------------------- game state
const me = { id: "host", name: "", pos: HUB.spawn.clone(), yaw: -Math.PI / 2, pitch: 0, seated: false, scene: "hub", signed: false, answers: {}, strikes: 0, done: false, grade: null, correct: 0, sheets: 3, hints: {}, sus: 0 };
const G = { phase: "menu", isHost: true, online: false, code: "", level: 1, seed: 1, timeLeft: 0, seats: {}, players: {}, guards: [], cam: { yaw: 0 }, npcs: [], books: [], balls: [], questions: [], signups: [], results: null };
const remote = {}; // id -> {mesh, label, target}
let held = null; // note text ready to throw

// ---------------------------------------------------------------- exam setup (same on every client from the seed)
const npcGroup = new THREE.Group(); scene.add(npcGroup);
const bookGroup = new THREE.Group(); scene.add(bookGroup);
const guardGroup = new THREE.Group(); scene.add(guardGroup);
const ballGroup = new THREE.Group(); scene.add(ballGroup);
const BOOK_SPOTS = [[HALL.x1 - 0.6, 0.05, 95], [HALL.x1 - 0.6, 0.05, 102], [-10.4, 0.05, 93], [-10.4, 0.05, 100], [0.6, 0.82, 90.5], [-0.7, 0.82, 90.7], [-10, 0.05, 107.3], [10, 0.05, 107.3], [-6, 0.05, 107.5], [6, 0.05, 89], [-9.5, 0.05, 89.5], [3, 0.05, 107.6], [HALL.x1 - 0.6, 0.05, 99], [-2, 0.05, 89.4]];
let cameraMesh = null;

function setupExam(level, seed, seats) {
  const L = LEVELS[level - 1], r = rng(seed);
  G.level = level; G.seed = seed; G.seats = seats; G.timeLeft = L.time; G.results = null;
  G.questions = shuffle(QUESTIONS, r).slice(0, L.qs);
  // NPC students in every seat not taken by a player
  npcGroup.clear(); G.npcs = [];
  const taken = new Set(Object.values(seats));
  const names = shuffle(NAMES, r);
  SEATS.forEach((s, i) => {
    if (taken.has(i) || r() < 0.12) return;
    const kind = r() < 0.2 ? "nerd" : r() < 0.65 ? "normal" : "clown";
    const acc = kind === "nerd" ? 0.9 : kind === "normal" ? 0.55 : 0.15;
    const answers = G.questions.map((q) => (r() < acc ? q.c : (q.c + 1 + Math.floor(r() * 3)) % 4));
    const mesh = person({ shirt: [0x3a6ea5, 0xa53a3a, 0x3aa56a, 0xa58a3a, 0x6a3aa5, 0xdddddd][Math.floor(r() * 6)], skin: SKIN[Math.floor(r() * SKIN.length)], hair: HAIR[Math.floor(r() * HAIR.length)], glasses: kind === "nerd" });
    mesh.position.copy(s.sit); mesh.rotation.y = 0; seatPose(mesh, true); npcGroup.add(mesh);
    const bubble = label("LÆRER! Hun/han kigger!", 0.28, "#fff", "rgba(192,57,43,.9)"); bubble.position.set(s.sit.x, 2.05, s.sit.z); bubble.visible = false; npcGroup.add(bubble);
    G.npcs.push({ i, seat: s, name: names[G.npcs.length % names.length], kind, answers, mesh, bubble, annoy: 0, seen: 0, yellT: 0 });
  });
  // clue books
  bookGroup.clear(); G.books = [];
  shuffle(BOOK_SPOTS, r).slice(0, 6).forEach((p, k) => {
    const qi = Math.floor(r() * G.questions.length), lie = r() < (L.lie || 0);
    const q = G.questions[qi]; const wrong = [0, 1, 2, 3].filter((x) => x !== q.c);
    const keep = lie ? wrong[Math.floor(r() * 3)] : q.c; // the option the note says is right (a lying note points to a wrong one)
    const other = shuffle([0, 1, 2, 3].filter((x) => x !== keep), r)[0];
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.2), new THREE.MeshStandardMaterial({ color: [0xc0392b, 0x2980b9, 0x27ae60, 0xf39c12][k % 4], emissive: 0x222200 }));
    m.position.set(p[0], p[1] + 0.03, p[2]); m.rotation.y = r() * 3; bookGroup.add(m);
    G.books.push({ id: k, mesh: m, qi, options: [keep, other].sort(), taken: false });
  });
  // guards
  guardGroup.clear(); G.guards = [];
  const routes = [[[-6, 92], [-6, 106.5], [-2, 106.5], [-2, 92], [2, 92], [2, 106.5], [6, 106.5], [6, 92]], [[10, 106.5], [10, 92], [-10, 92], [-10, 106.5]], [[0, 107], [-10, 107], [-10, 92.5], [10, 92.5], [10, 107]]];
  for (let k = 0; k < L.guards; k++) {
    const mesh = person({ shirt: 0x2c2c34, skin: SKIN[k % SKIN.length], hair: 0x555555, glasses: k === 0, tall: 1.12 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan((L.fov / 2) * Math.PI / 180) * L.range, L.range, 24, 1, true), new THREE.MeshBasicMaterial({ color: L.dark ? 0xfff3b0 : 0xff4d4d, transparent: true, opacity: L.dark ? 0.16 : 0.07, side: THREE.DoubleSide, depthWrite: false }));
    cone.rotation.x = Math.PI / 2; cone.position.set(0, 1.4, -L.range / 2); mesh.add(cone);
    if (L.dark) { const fl = new THREE.SpotLight(0xfff3c4, 3, L.range + 2, (L.fov / 2) * Math.PI / 180, 0.4); fl.position.set(0, 1.4, 0); fl.target.position.set(0, 0.5, -3); mesh.add(fl, fl.target); }
    const route = routes[k % routes.length];
    const st = { x: route[0][0], z: route[0][1], yaw: Math.PI, route, wp: 1, mode: "patrol", target: null, wait: 0, spinT: 6 + k * 3, spinning: 0, mesh };
    mesh.position.set(st.x, 0, st.z); guardGroup.add(mesh); G.guards.push(st);
  }
  if (cameraMesh) { scene.remove(cameraMesh); cameraMesh = null; }
  if (L.camera) {
    cameraMesh = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.2, 0.4), M.metal); cameraMesh.add(body);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(25 * Math.PI / 180) * 12, 12, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x4da3ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    cone.rotation.x = Math.PI / 2; cone.position.z = -6; cameraMesh.add(cone);
    cameraMesh.position.set(10.5, 3.2, 88.5); scene.add(cameraMesh);
  }
  // lights for dark level
  const dark = !!L.dark; hallLights.forEach((l) => (l.intensity = dark ? 0.05 : 0.9)); sun.intensity = dark ? 0.08 : 1.1; hemi.intensity = dark ? 0.12 : 0.9;
  scene.fog = dark ? new THREE.Fog(0x05070a, 2, 12) : null; scene.background = new THREE.Color(dark ? 0x05070a : 0x9fb4c7);
  // reset me
  me.answers = {}; me.strikes = 0; me.done = false; me.grade = null; me.correct = 0; me.sheets = 3; me.hints = {}; me.sus = 0; held = null;
  G.balls.forEach((b) => ballGroup.remove(b.mesh)); G.balls = [];
}

function resetLights() { hallLights.forEach((l) => (l.intensity = 0.9)); sun.intensity = 1.1; hemi.intensity = 0.9; scene.fog = null; scene.background = new THREE.Color(0x9fb4c7); }

// ---------------------------------------------------------------- textures that show live state
function drawSignSheet() {
  const g = signTex.userData.ctx, w = 512, h = 640; g.fillStyle = "#fbfaf4"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#c0392b"; g.font = "bold 40px sans-serif"; g.fillText("TILMELDING", 30, 60); g.fillStyle = "#333"; g.font = "22px sans-serif"; g.fillText("Eksamen, lokale 2.14", 30, 95);
  g.strokeStyle = "#9bb3d6"; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(30, 140 + i * 40); g.lineTo(w - 30, 140 + i * 40); g.stroke(); }
  g.fillStyle = "#1b3a8a"; g.font = "32px 'Comic Sans MS', cursive"; G.signups.slice(0, 11).forEach((n, i) => g.fillText(`${i + 1}. ${n}`, 40, 172 + i * 40));
  signTex.needsUpdate = true;
}
function drawLevelBoard() {
  const g = lvlTex.userData.ctx, w = 1024, h = 640; g.fillStyle = "#24402f"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#fff"; g.font = "bold 54px 'Comic Sans MS', cursive"; g.fillText("Vælg niveau", 40, 70);
  LEVELS.forEach((L, i) => { const x = 40 + (i % 2) * 490, y = 130 + Math.floor(i / 2) * 100; const sel = G.level === i + 1; g.fillStyle = sel ? "#f1c40f" : i + 1 <= unlocked ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.35)"; g.font = (sel ? "bold " : "") + "34px 'Comic Sans MS', cursive"; g.fillText(`${i + 1}. ${L.name}`, x, y); g.font = "22px sans-serif"; g.fillText(L.desc.slice(0, 40), x, y + 32); });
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
    c.on("close", () => { conns = conns.filter((x) => x !== c); delete G.players[c.peer]; removeRemote(c.peer); toast("En spiller forlod lobbyen"); });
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
function myState() { return { n: me.name, x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2), yaw: +me.yaw.toFixed(2), seated: me.seated, sc: me.scene, signed: me.signed, ans: me.answers, st: me.strikes, done: me.done, gr: me.grade, cor: me.correct }; }
function snapshot() {
  return { t: "snap", phase: G.phase, level: G.level, seed: G.seed, time: Math.round(G.timeLeft), signups: G.signups, players: G.players,
    guards: G.guards.map((g) => ({ x: +g.x.toFixed(2), z: +g.z.toFixed(2), yaw: +g.yaw.toFixed(2) })), cam: +G.cam.yaw.toFixed(2), results: G.results };
}
function applySnap(d) {
  if (d.phase !== G.phase) {
    if (d.phase === "hub" && G.phase !== "menu") toHub();
  }
  G.level = d.level; G.timeLeft = d.time; G.cam.yaw = d.cam;
  if (JSON.stringify(d.signups) !== JSON.stringify(G.signups)) { G.signups = d.signups; drawSignSheet(); }
  drawLevelBoard();
  G.players = d.players || {};
  d.guards.forEach((s, k) => { const g = G.guards[k]; if (g) { g.nx = s.x; g.nz = s.z; g.nyaw = s.yaw; } });
  if (d.results && !G.results && G.phase === "exam") showResults(d.results);
}
// events are processed by the host and echoed to all clients
function handleEvent(ev, from) {
  if (G.isHost && from !== "host-echo") {
    hostLogic(ev, from);
    const echo = Object.assign({}, ev, { from }); broadcast(echo); applyEvent(echo);
  } else if (!G.isHost) applyEvent(ev);
}
function hostLogic(ev, from) {
  const L = LEVELS[G.level - 1];
  if (ev.e === "sign" && !G.signups.includes(ev.name)) { G.signups.push(ev.name); drawSignSheet(); }
  if (ev.e === "level" && from === "host") { G.level = ev.level; drawLevelBoard(); }
  if ((ev.e === "seen" || ev.e === "noise" || ev.e === "yell") && G.phase === "exam") {
    const range = ev.e === "noise" ? 6 : 99;
    G.guards.forEach((g) => { if (Math.hypot(g.x - ev.x, g.z - ev.z) < range) { g.mode = ev.e === "seen" ? "chase" : "investigate"; g.target = [ev.x, ev.z]; g.wait = 0; } });
  }
  if (ev.e === "start") {
    const ids = ["host", ...conns.map((c) => c.peer)];
    const order = [6, 12, 8, 16, 2, 18, 10, 4];
    ev.seats = {}; ids.forEach((id, k) => (ev.seats[id] = order[k % order.length]));
    ev.seed = Math.floor(Math.random() * 1e9); ev.level = G.level;
  }
  if (ev.e === "tohub") G.results = null;
}
function applyEvent(ev) {
  if (ev.e === "start") startExam(ev.level, ev.seed, ev.seats);
  else if (ev.e === "tohub") toHub();
  else if (ev.e === "sign" && !G.isHost) { if (!G.signups.includes(ev.name)) G.signups.push(ev.name); drawSignSheet(); }
  else if (ev.e === "throw") spawnBall(ev);
  else if (ev.e === "pick") { const b = G.balls.find((x) => x.id === ev.id); if (b) { ballGroup.remove(b.mesh); G.balls = G.balls.filter((x) => x !== b); } }
  else if (ev.e === "book") { const b = G.books[ev.id]; if (b) { b.taken = true; b.mesh.visible = false; } }
  else if (ev.e === "yell") { const n = G.npcs.find((x) => x.i === ev.npc); if (n) { n.bubble.visible = true; n.yellT = 3; } if (ev.from === me.id) toast(`${n ? n.name : "En elev"} råber på læreren!`, true); }
  else if (ev.e === "hit") { if (ev.target === me.id) { $("read-title").textContent = `${ev.byName} ramte dig med en seddel`; $("read-text").textContent = ev.text || "(tom seddel)"; openModal("m-read"); } }
}
setInterval(() => {
  if (G.phase === "menu") return;
  if (G.isHost) { G.players.host = Object.assign(myState(), { at: performance.now() }); if (G.online) broadcast(snapshot()); }
  else if (hostConn && hostConn.open) hostConn.send({ t: "me", s: myState() });
}, 100);

// ---------------------------------------------------------------- remote players
const COLORS = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf39c12, 0x9b59b6, 0x1abc9c, 0xe67e22, 0xecf0f1];
function colorFor(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return COLORS[Math.abs(h) % COLORS.length]; }
function removeRemote(id) { const r = remote[id]; if (r) { scene.remove(r.mesh); delete remote[id]; } }
function syncRemotes(dt) {
  Object.entries(G.players).forEach(([id, p]) => {
    if (id === me.id || !p || p.sc !== me.scene) { if (remote[id]) remote[id].mesh.visible = false; return; }
    let r = remote[id];
    if (!r) { const mesh = person({ shirt: colorFor(id), hair: HAIR[1] }); const lbl = label(p.n || "Spiller", 0.25); lbl.position.y = 2.05; mesh.add(lbl); scene.add(mesh); r = remote[id] = { mesh, lbl, name: p.n }; }
    r.mesh.visible = true;
    r.mesh.position.x = lerp(r.mesh.position.x, p.x, Math.min(1, dt * 10)); r.mesh.position.z = lerp(r.mesh.position.z, p.z, Math.min(1, dt * 10));
    r.mesh.rotation.y = p.yaw; seatPose(r.mesh, p.seated);
  });
  Object.keys(remote).forEach((id) => { if (!G.players[id]) removeRemote(id); });
}

// ---------------------------------------------------------------- input
const keys = {};
let locked = false, anyModal = false;
canvas.addEventListener("click", () => { if (G.phase !== "menu" && !anyModal) { if (held && locked) throwBall(); else canvas.requestPointerLock(); } });
document.addEventListener("pointerlockchange", () => { locked = document.pointerLockElement === canvas; $("lock").hidden = locked || anyModal || G.phase === "menu"; });
document.addEventListener("mousemove", (e) => { if (!locked) return; me.yaw -= e.movementX * 0.0022; me.pitch = clamp(me.pitch - e.movementY * 0.0022, -1.3, 1.3); });
document.addEventListener("mousedown", (e) => { if (locked && e.button === 0 && held) throwBall(); });
const typing = () => { const a = document.activeElement; return !!a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && a.type !== "radio")); };
addEventListener("keydown", (e) => {
  if (typing()) { if (e.key === "Enter" && !e.shiftKey) { if (!$("m-note").hidden) { e.preventDefault(); confirmNote(); } else if (!$("m-sign").hidden) { e.preventDefault(); confirmSign(); } } if (e.key === "Escape") closeModals(); return; }
  const k = e.key.toLowerCase(); keys[k] = true;
  if (G.phase === "menu") return;
  if (k === "e" && !e.repeat) { if (!$("m-paper").hidden) { closeModal("m-paper"); return; } if (anyModal) return; interact(); }
  if (k === " " && me.seated && !e.repeat) { e.preventDefault(); standUp(); }
  if (k === "t" && !anyModal && !e.repeat) writeNote();
  if (k === "escape") closeModals();
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });

// ---------------------------------------------------------------- modals
function openModal(id) { $(id).hidden = false; anyModal = true; document.exitPointerLock && document.exitPointerLock(); }
function closeModal(id) { $(id).hidden = true; anyModal = [...document.querySelectorAll(".modal")].some((m) => !m.hidden); if (!anyModal && G.phase !== "menu") { $("lock").hidden = locked; } }
function closeModals() { document.querySelectorAll(".modal").forEach((m) => { if (m.id !== "m-results") m.hidden = true; }); anyModal = !$("m-results").hidden; }

// ---------------------------------------------------------------- scenes
function enterHub() { $("menu").hidden = true; $("hud").hidden = false; G.phase = "hub"; toHub(); }
function toHub() {
  G.phase = "hub"; me.scene = "hub"; me.seated = false; me.pos.copy(HUB.spawn); me.yaw = -Math.PI / 2; me.pitch = 0; me.signed = false;
  resetLights(); closeModals(); $("m-results").hidden = true; anyModal = false; $("peek").hidden = true; held = null; $("held").hidden = true;
  if (G.isHost) { G.signups = []; drawSignSheet(); }
  $("lock").hidden = locked;
}
function startExam(level, seed, seats) {
  setupExam(level, seed, seats);
  G.phase = "exam"; me.scene = "exam";
  const si = seats[me.id] ?? 6; me.seat = SEATS[si];
  sitDown();
  toast(`Niveau ${level}: ${LEVELS[level - 1].name}. ${LEVELS[level - 1].desc}`);
}
function sitDown() { me.seated = true; me.pos.copy(me.seat.sit); me.yaw = 0; me.pitch = -0.5; openPaper(); }
function standUp() { if (!me.seated) return; me.seated = false; me.pos.set(me.seat.sit.x + 0.7, 0, me.seat.sit.z); closeModal("m-paper"); }

// ---------------------------------------------------------------- the exam paper
function openPaper() {
  if (me.done) { toast("Du har allerede afleveret."); return; }
  const L = LEVELS[G.level - 1];
  $("paper-title").textContent = `Eksamen, niveau ${G.level}: ${L.name}`;
  $("paper-meta").textContent = `${Object.keys(me.answers).length}/${G.questions.length} besvaret`;
  const box = $("paper-qs"); box.textContent = "";
  G.questions.forEach((q, i) => {
    const d = document.createElement("div"); d.className = "q";
    const p = document.createElement("p"); p.textContent = `${i + 1}. ${q.q}`; d.appendChild(p);
    q.a.forEach((a, j) => { const l = document.createElement("label"); const r = document.createElement("input"); r.type = "radio"; r.name = "q" + i; r.style.width = "auto"; r.checked = me.answers[i] === j; r.onchange = () => { me.answers[i] = j; $("paper-meta").textContent = `${Object.keys(me.answers).length}/${G.questions.length} besvaret`; }; const s = document.createElement("span"); s.textContent = `${LETTERS[j]}) ${a}`; l.append(r, s); d.appendChild(l); });
    if (me.hints[i]) { const h = document.createElement("div"); h.className = "hint"; h.textContent = me.hints[i]; d.appendChild(h); }
    box.appendChild(d);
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
  toast(expelled ? "Du er blevet bortvist fra eksamen!" : `Afleveret. Vent på de andre.`, expelled);
}

// ---------------------------------------------------------------- notes (write, crumple, throw)
function writeNote() { if (G.phase !== "exam") { toast("Sedler kan kun bruges til eksamen."); return; } if (held) { toast("Du holder allerede en seddel. Venstreklik for at kaste."); return; } if (me.sheets <= 0) { toast("Du har ikke mere papir. Hent mere ved papirbakken."); return; } $("note-text").value = ""; openModal("m-note"); setTimeout(() => $("note-text").focus(), 30); }
function confirmNote() { held = $("note-text").value.trim().slice(0, 120); me.sheets--; closeModal("m-note"); $("held").hidden = false; canvas.requestPointerLock(); }
$("b-note-ok").onclick = confirmNote; $("b-note-cancel").onclick = () => closeModal("m-note");
function throwBall() {
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(me.pitch + 0.12, me.yaw, 0, "YXZ"));
  const eye = eyePos();
  const pos = eye.clone().addScaledVector(dir, 0.4);
  send({ t: "ev", e: "throw", id: me.id + "-" + Date.now(), by: me.id, byName: me.name, text: held, p: [pos.x, pos.y, pos.z], v: [dir.x * 8, dir.y * 8 + 1.5, dir.z * 8] });
  held = null; $("held").hidden = true;
  thrownWhileWatched();
}
const ballGeo = new THREE.IcosahedronGeometry(0.06, 1);
function spawnBall(ev) {
  const g = ballGeo.clone(); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.8 + Math.random() * 0.4), p.getY(i) * (0.8 + Math.random() * 0.4), p.getZ(i) * (0.8 + Math.random() * 0.4)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, M.paper); mesh.castShadow = true; mesh.position.set(...ev.p); ballGroup.add(mesh);
  G.balls.push({ id: ev.id, by: ev.by, byName: ev.byName, text: ev.text, pos: new THREE.Vector3(...ev.p), vel: new THREE.Vector3(...ev.v), rest: false, mesh, hit: false, age: 0 });
}
function stepBalls(dt) {
  G.balls.forEach((b) => {
    if (b.rest) return; b.age += dt;
    const prevY = b.pos.y; b.vel.y -= 9.8 * dt; b.vel.multiplyScalar(1 - 0.15 * dt); b.pos.addScaledVector(b.vel, dt);
    const R = 0.06;
    const B = me.scene === "exam" ? HALL : HUB;
    if (b.pos.x < B.x0 + R) { b.pos.x = B.x0 + R; b.vel.x *= -0.4; } if (b.pos.x > B.x1 - R) { b.pos.x = B.x1 - R; b.vel.x *= -0.4; }
    if (b.pos.z < B.z0 + R) { b.pos.z = B.z0 + R; b.vel.z *= -0.4; } if (b.pos.z > B.z1 - R) { b.pos.z = B.z1 - R; b.vel.z *= -0.4; }
    if (b.pos.y > B.h - R) { b.pos.y = B.h - R; b.vel.y *= -0.3; }
    for (const c of colliders) {
      if (b.pos.x > c.x0 - R && b.pos.x < c.x1 + R && b.pos.z > c.z0 - R && b.pos.z < c.z1 + R && b.pos.y < c.top + R && b.pos.y > c.top - 0.6) {
        if (prevY >= c.top + R - 0.02) { b.pos.y = c.top + R; b.vel.y *= -0.3; b.vel.x *= 0.6; b.vel.z *= 0.6; }
        else { const dx = Math.min(b.pos.x - c.x0, c.x1 - b.pos.x), dz = Math.min(b.pos.z - c.z0, c.z1 - b.pos.z); if (dx < dz) b.vel.x *= -0.4; else b.vel.z *= -0.4; b.pos.addScaledVector(b.vel, dt * 2); }
      }
    }
    if (b.pos.y < R) { b.pos.y = R; b.vel.y *= -0.35; b.vel.x *= 0.7; b.vel.z *= 0.7; }
    if (b.vel.lengthSq() < 0.02 && b.age > 0.3) { b.rest = true; b.vel.set(0, 0, 0); }
    // hits: each client checks only itself; the thrower checks the NPCs
    if (!b.hit && b.age > 0.12) {
      if (b.by !== me.id && me.scene === "exam") { const ep = eyePos(); if (Math.hypot(ep.x - b.pos.x, ep.z - b.pos.z) < 0.45 && b.pos.y > 0.6 && b.pos.y < ep.y + 0.3) { b.hit = true; b.vel.multiplyScalar(-0.2); send({ t: "ev", e: "hit", target: me.id, byName: b.byName, text: b.text }); } }
      if (b.by === me.id) for (const n of G.npcs) { if (Math.hypot(n.seat.sit.x - b.pos.x, n.seat.sit.z - b.pos.z) < 0.4 && b.pos.y > 0.7 && b.pos.y < 1.6) { b.hit = true; b.vel.multiplyScalar(-0.2); n.annoy = Math.min(1.2, n.annoy + 0.6); toast(`Du ramte ${n.name}. ${n.name} kigger sur på dig.`); if (n.annoy >= 1) npcYell(n); break; } }
    }
    b.mesh.position.copy(b.pos); b.mesh.rotation.x += b.vel.z * dt * 5; b.mesh.rotation.z -= b.vel.x * dt * 5;
  });
}

// ---------------------------------------------------------------- interactions
function eyePos() { return new THREE.Vector3(me.pos.x, me.seated ? 1.15 : 1.62, me.pos.z); }
function lookDir() { return new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(me.pitch, me.yaw, 0, "YXZ")); }
function facing(x, z, max = 1.6) { const d = Math.hypot(x - me.pos.x, z - me.pos.z); if (d > max) return -1; const dir = lookDir(); const v = new THREE.Vector2(x - me.pos.x, z - me.pos.z).normalize(); const f = new THREE.Vector2(dir.x, dir.z).normalize(); return v.dot(f); }
function nearestInteract() {
  if (me.scene === "hub") {
    if (Math.hypot(me.pos.x - -0.6, me.pos.z - HUB.z0) < 2.2) return { label: me.signed ? "Du står på listen" : "[E] Skriv dig på tilmeldingslisten", act: () => { if (!me.signed) { $("sign-name").value = me.name; openModal("m-sign"); setTimeout(() => $("sign-name").focus(), 30); } } };
    if (Math.hypot(me.pos.x - -8, me.pos.z - HUB.z1) < 2.4) return { label: "[E] Vælg niveau", act: openLevels };
    if (Math.hypot(me.pos.x - HUB.x1, me.pos.z) < 2.2) return { label: G.isHost ? "[E] Start eksamen for alle" : "[E] Gå til eksamen (værten starter)", act: tryStart };
    return null;
  }
  if (me.done) return null;
  if (me.seat && !me.seated && Math.hypot(me.pos.x - me.seat.x, me.pos.z - me.seat.z) < 1.3) return { label: "[E] Sæt dig og skriv", act: sitDown };
  if (me.seated) return { label: "[E] Åbn opgaven   [Mellemrum] Rejs dig   [T] Skriv seddel", act: openPaper };
  if (Math.hypot(me.pos.x - trayPos.x, me.pos.z - trayPos.z) < 1.4) return { label: "[E] Tag papir", act: () => { me.sheets = 3; toast("Du har 3 stykker papir. Tryk T for at skrive en seddel."); } };
  for (const b of G.books) if (!b.taken && facing(b.mesh.position.x, b.mesh.position.z, 1.4) > 0.3) return { label: "[E] Saml bogen op", act: () => takeBook(b) };
  for (const b of G.balls) if (b.rest && Math.hypot(b.pos.x - me.pos.x, b.pos.z - me.pos.z) < 1.2) return { label: "[E] Saml sedlen op", act: () => { send({ t: "ev", e: "pick", id: b.id }); me.sheets++; $("read-title").textContent = `Seddel fra ${b.byName}`; $("read-text").textContent = b.text || "(tom seddel)"; openModal("m-read"); } };
  const pt = peekTarget(); if (pt) return { label: `Hold [E] for at kigge på ${pt.name}s besvarelse`, act: () => {} };
  return null;
}
function takeBook(b) {
  send({ t: "ev", e: "book", id: b.id });
  const q = G.questions[b.qi]; const hint = `Note fra bogen: svaret er ${LETTERS[b.options[0]]} eller ${LETTERS[b.options[1]]}.`;
  me.hints[b.qi] = hint; toast(`Du fandt en note til spørgsmål ${b.qi + 1}: ${LETTERS[b.options[0]]} eller ${LETTERS[b.options[1]]}`);
}
function peekTarget() {
  if (me.scene !== "exam" || me.seated || me.done) return null;
  let best = null, bf = 0.55;
  for (const n of G.npcs) { const f = facing(n.seat.x, n.seat.z, 1.6); if (f > bf) { bf = f; best = { name: n.name, kind: n.kind, answers: n.answers, npc: n }; } }
  for (const [id, p] of Object.entries(G.players)) { if (id === me.id || !p || p.sc !== "exam" || !p.seated) continue; const f = facing(p.x, p.z - 0.6, 1.6); if (f > bf) { bf = f; best = { name: p.n || "Spiller", kind: "player", answers: G.questions.map((_, i) => (p.ans ? p.ans[i] : undefined)), pid: id }; } }
  return best;
}
const peekState = { key: null, t: 0 };
function updatePeek(dt) {
  const pt = keys["e"] ? peekTarget() : null;
  if (!pt) { $("peek").hidden = true; peekState.key = null; G.npcs.forEach((n) => (n.annoy = Math.max(0, n.annoy - dt * 0.12))); return; }
  const key = pt.npc ? "n" + pt.npc.i : "p" + pt.pid;
  if (peekState.key !== key) { peekState.key = key; peekState.t = 0; }
  peekState.t += dt * (keys["shift"] ? 0.7 : 1);
  const per = 1.6, shown = Math.min(G.questions.length, Math.floor(peekState.t / per));
  $("peek").hidden = false; $("peek-name").textContent = pt.name; $("peek-kind").textContent = { nerd: "ser klog ud", normal: "ser normal ud", clown: "tegner på papiret", player: "medspiller" }[pt.kind];
  const box = $("peek-answers"); box.textContent = "";
  G.questions.forEach((_, i) => { const s = document.createElement("span"); const a = pt.answers[i]; s.textContent = `${i + 1}: ${i < shown ? (a === undefined ? "-" : LETTERS[a]) : "?"}`; box.appendChild(s); });
  $("peek-prog").style.width = (Math.min(1, peekState.t / (per * G.questions.length)) * 100) + "%";
  if (pt.npc) {
    const n = pt.npc, L = LEVELS[G.level - 1];
    n.annoy += dt * 0.09 * L.annoy * (keys["shift"] ? 0.7 : 1);
    $("peek-annoy").style.width = Math.min(100, n.annoy * 100) + "%";
    if (n.annoy >= 1) npcYell(n);
  } else $("peek-annoy").style.width = "0%";
}
function npcYell(n) { n.annoy = 0.3; send({ t: "ev", e: "yell", npc: n.i, x: me.pos.x, z: me.pos.z }); }

// ---------------------------------------------------------------- level select and start
function openLevels() {
  const box = $("levels"); box.textContent = "";
  $("levels-msg").textContent = G.isHost ? "Du er værten og vælger niveau for alle." : "Kun værten kan vælge niveau. Du kan se, hvad der er valgt.";
  LEVELS.forEach((L, i) => { const b = document.createElement("button"); b.className = "lvl" + (G.level === i + 1 ? " sel" : ""); b.disabled = !G.isHost || i + 1 > unlocked; const t = document.createElement("b"); t.textContent = `${i + 1}. ${L.name}`; const s = document.createElement("small"); s.textContent = L.desc + ` (${L.strikes} advarsler, ${Math.round(L.time / 60)} min)`; b.append(t, s); b.onclick = () => { send({ t: "ev", e: "level", level: i + 1 }); G.level = i + 1; drawLevelBoard(); openLevels(); }; box.appendChild(b); });
  if (G.isHost && unlocked < 10) { const n = document.createElement("small"); n.className = "msg"; n.textContent = "Bestå et niveau (02 eller bedre) for at låse det næste op."; box.appendChild(n); }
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
$("b-read-ok").onclick = () => closeModal("m-read");

// ---------------------------------------------------------------- detection
let noiseT = 0, seenT = 0;
function strike(reason) {
  const L = LEVELS[G.level - 1]; me.strikes++; me.sus = 0;
  toast(`${reason} Advarsel ${me.strikes}/${L.strikes}.`, true);
  if (me.strikes >= L.strikes) { me.seated = true; me.pos.copy(me.seat.sit); handIn(true); return; }
  sitDown();
}
function seenBy(x, z, yaw, fov, range) {
  const dx = me.pos.x - x, dz = me.pos.z - z, d = Math.hypot(dx, dz); if (d > range) return 0;
  const a = Math.atan2(-dx, -dz); if (Math.abs(angDiff(a, yaw)) > (fov / 2) * Math.PI / 180) return 0;
  return 1 - d / range * 0.7;
}
function thrownWhileWatched() { const L = LEVELS[G.level - 1]; if (G.phase !== "exam") return; for (const g of G.guards) if (seenBy(g.x, g.z, g.yaw, L.fov, L.range) > 0) { me.sus = Math.min(1, me.sus + 0.45); toast("Vagten så dig kaste!", true); break; } }
function updateDetection(dt) {
  if (G.phase !== "exam" || me.done) { me.sus = 0; return; }
  const L = LEVELS[G.level - 1];
  let vis = 0;
  if (!me.seated) { for (const g of G.guards) vis = Math.max(vis, seenBy(g.x, g.z, g.yaw, L.fov, L.range)); if (L.camera) vis = Math.max(vis, 0.8 * seenBy(10.5, 88.5, G.cam.yaw, 50, 12)); }
  if (vis > 0) me.sus += dt * (0.35 + vis * 0.9) * (keys["shift"] ? 0.65 : 1); else me.sus -= dt * 0.18;
  me.sus = clamp(me.sus, 0, 1);
  seenT -= dt; if (me.sus > 0.3 && vis > 0 && seenT <= 0) { seenT = 1; send({ t: "ev", e: "seen", x: me.pos.x, z: me.pos.z }); }
  if (me.sus >= 1) strike("Vagten: \"Hvad laver du? Sæt dig ned!\"");
  if (L.squeaky && !me.seated && moving && !keys["shift"]) { noiseT -= dt; if (noiseT <= 0) { noiseT = 0.9; send({ t: "ev", e: "noise", x: me.pos.x, z: me.pos.z }); } }
}

// ---------------------------------------------------------------- guards (simulated by the host, others interpolate)
function updateGuards(dt) {
  const L = LEVELS[G.level - 1];
  G.guards.forEach((g) => {
    if (G.isHost) {
      let tx, tz, speed = 1.0 * L.speed;
      if (g.mode === "patrol") { const w = g.route[g.wp]; tx = w[0]; tz = w[1]; if (Math.hypot(tx - g.x, tz - g.z) < 0.3) g.wp = (g.wp + 1) % g.route.length; }
      else { tx = g.target[0]; tz = g.target[1]; speed *= g.mode === "chase" ? 2.0 : 1.5; if (Math.hypot(tx - g.x, tz - g.z) < 0.6) { g.wait += dt; g.yaw += dt * 1.8; if (g.wait > 3) { g.mode = "patrol"; g.wait = 0; } } }
      const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
      if (d > 0.3) { const step = Math.min(d, speed * dt); let nx = g.x + dx / d * step, nz = g.z + dz / d * step; if (!hitsCollider(nx, nz, 0.3)) { g.x = nx; g.z = nz; } else { g.x += dz / d * step * 0.8; g.z -= dx / d * step * 0.8; } const want = Math.atan2(-dx, -dz); if (g.spinning <= 0) g.yaw += angDiff(want, g.yaw) * Math.min(1, dt * 5); }
      if (L.spin) { g.spinT -= dt; if (g.spinT <= 0) { g.spinning = 1.6; g.spinT = 6 + Math.random() * 6; g.yaw += Math.PI; } if (g.spinning > 0) g.spinning -= dt; }
      g.x = clamp(g.x, HALL.x0 + 0.4, HALL.x1 - 0.4); g.z = clamp(g.z, HALL.z0 + 0.4, HALL.z1 - 0.4);
    } else if (g.nx !== undefined) { g.x = lerp(g.x, g.nx, Math.min(1, dt * 8)); g.z = lerp(g.z, g.nz, Math.min(1, dt * 8)); g.yaw += angDiff(g.nyaw, g.yaw) * Math.min(1, dt * 8); }
    g.mesh.position.set(g.x, 0, g.z); g.mesh.rotation.y = g.yaw;
  });
  if (G.isHost && L.camera) G.cam.yaw = Math.PI * 0.75 + Math.sin(performance.now() / 2600) * 0.9;
  if (cameraMesh) cameraMesh.rotation.y = G.cam.yaw;
}

// ---------------------------------------------------------------- movement
function hitsCollider(x, z, r) {
  const B = me.scene === "exam" ? HALL : HUB;
  if (x < B.x0 + r || x > B.x1 - r || z < B.z0 + r || z > B.z1 - r) return true;
  for (const c of colliders) if (c.top > 0.3 && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
  return false;
}
let moving = false;
function updateMove(dt) {
  moving = false; if (anyModal || me.seated || me.done && me.scene === "exam") return;
  const f = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0), s = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
  if (!f && !s) return;
  const sp = (keys["shift"] ? 1.4 : 3.2) * dt, len = Math.hypot(f, s);
  const dx = (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s) / len * sp, dz = (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * s) / len * sp;
  if (!hitsCollider(me.pos.x + dx, me.pos.z, 0.28)) me.pos.x += dx;
  if (!hitsCollider(me.pos.x, me.pos.z + dz, 0.28)) me.pos.z += dz;
  moving = true;
}

// ---------------------------------------------------------------- results
function checkEnd(dt) {
  if (G.phase !== "exam") return;
  if (G.isHost) { G.timeLeft -= dt; }
  if (G.timeLeft <= 0 && !me.done) handIn(false);
  if (G.isHost && !G.results) {
    G.players.host = Object.assign(myState(), { at: performance.now() });
    const ps = Object.values(G.players).filter((p) => p && p.sc === "exam");
    if (G.timeLeft <= -1.5 || (ps.length && ps.every((p) => p.done))) {
      G.results = ps.map((p) => ({ n: p.n, gr: p.gr ?? "-3", cor: p.cor || 0, st: p.st || 0 }));
      showResults(G.results);
    }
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
function updateHUD() {
  const inExam = G.phase === "exam", L = LEVELS[G.level - 1];
  $("hud-level").textContent = inExam ? `Niveau ${G.level}: ${L.name}` : `Forhallen · Valgt niveau: ${G.level}. ${L.name}`;
  $("hud-time").textContent = inExam ? `Tid ${Math.floor(Math.max(0, G.timeLeft) / 60)}:${String(Math.floor(Math.max(0, G.timeLeft) % 60)).padStart(2, "0")}` : "";
  $("hud-strikes").textContent = inExam ? `Advarsler ${me.strikes}/${L.strikes}` : "";
  $("hud-sheets").textContent = inExam ? `Papir ${me.sheets}` : "";
  $("sus").hidden = !inExam; $("sus-fill").style.width = (me.sus * 100) + "%";
  const names = Object.entries(G.players).filter(([id]) => id !== me.id).map(([, p]) => (p && p.n) || "ukendt");
  $("hud-lobby").textContent = G.online ? `Lobby ${G.code}${G.isHost ? " (du er vært)" : ""} · ${names.length + 1} spiller${names.length ? "e" : ""}` : "";
  const it = anyModal ? null : nearestInteract(); $("prompt").textContent = it ? it.label : "";
}
function interact() { const it = nearestInteract(); if (it) it.act(); }

// ---------------------------------------------------------------- main loop
let last = performance.now(), clockAcc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.phase !== "menu") {
    updateMove(dt);
    if (G.phase === "exam") { updateGuards(dt); updateDetection(dt); updatePeek(dt); checkEnd(dt); G.npcs.forEach((n) => { if (n.yellT > 0) { n.yellT -= dt; if (n.yellT <= 0) n.bubble.visible = false; } n.mesh.userData.head.rotation.y = Math.sin(now / 900 + n.i) * 0.15; }); clockAcc += dt; if (clockAcc > 1) { clockAcc = 0; drawClock(G.timeLeft); } }
    stepBalls(dt); syncRemotes(dt); updateHUD();
  }
  const e = eyePos(); camera.position.copy(e); camera.rotation.set(me.pitch, me.yaw, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- menu
try { $("nick").value = localStorage.getItem("eksamenspanik.name") || ""; } catch (e) {}
function takeName() { const n = $("nick").value.trim().slice(0, 16); if (!n) { $("menu-msg").textContent = "Skriv dit navn først."; return false; } me.name = n; try { localStorage.setItem("eksamenspanik.name", n); } catch (e) {} return true; }
$("b-host").onclick = () => { if (takeName()) { if (typeof Peer === "undefined") { $("menu-msg").textContent = "Multiplayer kunne ikke indlæses. Spil alene, eller genindlæs siden."; return; } startHost(true); } };
$("b-solo").onclick = () => { if (takeName()) startHost(false); };
$("b-join").onclick = () => { if (!takeName()) return; const c = $("code").value.trim().toUpperCase(); if (c.length !== 5) { $("menu-msg").textContent = "Koden har 5 tegn."; return; } if (typeof Peer === "undefined") { $("menu-msg").textContent = "Multiplayer kunne ikke indlæses. Genindlæs siden."; return; } joinHost(c); };

// test hook, only active with #debug in the address
if (location.hash === "#debug") window.__game = { me, G, interact, nearestInteract, confirmSign, tryStart, standUp, openPaper, keys };
