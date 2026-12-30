import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// ---------------------------------------------------------------- faces drawn on a canvas, one texture per expression
const faceCache = {};
export function faceTex(expr) {
  if (faceCache[expr]) return faceCache[expr];
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
  const ink = "#1b1410";
  g.translate(128, 140); g.scale(1.4, 1.4); g.translate(-128, -140); // bigger features read better at a distance
  const eye = (x, y, rx, ry, px = 0, py = 0, pr = 9) => { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = 3; g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(x + px, y + py, pr, 0, 7); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(x + px + 3, y + py - 3, 2.5, 0, 7); g.fill(); };
  const brow = (x, y, ang, w = 30, lw = 7) => { g.save(); g.translate(x, y); g.rotate(ang); g.strokeStyle = ink; g.lineWidth = lw; g.lineCap = "round"; g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(w / 2, 0); g.stroke(); g.restore(); };
  const mouth = (y, w, curve, lw = 5) => { g.strokeStyle = ink; g.lineWidth = lw; g.lineCap = "round"; g.beginPath(); g.moveTo(128 - w / 2, y); g.quadraticCurveTo(128, y + curve, 128 + w / 2, y); g.stroke(); };
  const blush = () => { g.fillStyle = "rgba(230,90,90,.28)"; g.beginPath(); g.ellipse(78, 150, 16, 9, 0, 0, 7); g.ellipse(178, 150, 16, 9, 0, 0, 7); g.fill(); };
  const sweat = () => { g.fillStyle = "rgba(120,190,255,.9)"; g.beginPath(); g.moveTo(196, 70); g.quadraticCurveTo(212, 100, 196, 106); g.quadraticCurveTo(180, 100, 196, 70); g.fill(); };
  switch (expr) {
    case "focus": eye(96, 120, 15, 13, 0, 4); eye(160, 120, 15, 13, 0, 4); brow(96, 96, 0.12); brow(160, 96, -0.12); mouth(170, 26, 0); break;
    case "smug": eye(96, 122, 15, 10, 4, 2); eye(160, 122, 15, 10, 4, 2); brow(96, 98, -0.1); brow(160, 94, -0.25); g.strokeStyle = ink; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(108, 172); g.quadraticCurveTo(140, 182, 158, 160); g.stroke(); blush(); break;
    case "stress": eye(96, 120, 16, 15, 0, 0, 7); eye(160, 120, 16, 15, 0, 0, 7); brow(96, 94, -0.35); brow(160, 94, 0.35); g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 6; i++) g.lineTo(100 + i * 9, 172 + (i % 2 ? -5 : 5)); g.stroke(); sweat(); break;
    case "panic": eye(96, 118, 19, 19, 0, 0, 5); eye(160, 118, 19, 19, 0, 0, 5); brow(96, 88, -0.45); brow(160, 88, 0.45); g.fillStyle = ink; g.beginPath(); g.ellipse(128, 176, 14, 18, 0, 0, 7); g.fill(); sweat(); g.fillStyle = "rgba(120,190,255,.9)"; g.beginPath(); g.moveTo(60, 80); g.quadraticCurveTo(72, 104, 60, 108); g.quadraticCurveTo(48, 104, 60, 80); g.fill(); break;
    case "goofy": eye(96, 118, 16, 16, -6, 0); eye(160, 118, 16, 16, 6, 0); brow(96, 92, -0.2); brow(160, 92, 0.2); mouth(166, 56, 30); g.fillStyle = "#e0606a"; g.beginPath(); g.ellipse(138, 184, 12, 10, 0, 0, 7); g.fill(); blush(); break;
    case "bored": g.fillStyle = "#fff"; g.fillRect(80, 116, 32, 12); g.fillRect(144, 116, 32, 12); g.fillStyle = ink; g.fillRect(80, 112, 32, 5); g.fillRect(144, 112, 32, 5); g.beginPath(); g.arc(96, 124, 5, 0, 7); g.arc(160, 124, 5, 0, 7); g.fill(); mouth(172, 30, -4); break;
    case "angry": eye(96, 122, 15, 12, 0, 2); eye(160, 122, 15, 12, 0, 2); brow(96, 100, 0.45, 34, 8); brow(160, 100, -0.45, 34, 8); mouth(178, 40, -18, 6); break;
    case "teacher": {
      // Hr. Krage: pale, heavy eye bags, one raised eyebrow, eyes sliding sideways, thin wide grin under a thick moustache
      g.fillStyle = "rgba(90,70,90,.35)"; g.beginPath(); g.ellipse(94, 136, 24, 10, 0, 0, 7); g.ellipse(162, 136, 24, 10, 0, 0, 7); g.fill();
      [94, 162].forEach((x) => { g.fillStyle = "#f4efe4"; g.beginPath(); g.ellipse(x, 122, 19, 8, 0, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke(); g.fillStyle = "#3b5a2e"; g.beginPath(); g.arc(x + 9, 122, 7, 0, 7); g.fill(); g.fillStyle = ink; g.beginPath(); g.arc(x + 9, 122, 3.5, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 20, 117); g.quadraticCurveTo(x, 110, x + 20, 117); g.stroke(); });
      brow(94, 98, 0.32, 40, 11); brow(162, 90, -0.12, 40, 11);
      g.fillStyle = "#4a3426"; g.beginPath(); g.moveTo(84, 166); g.quadraticCurveTo(128, 140, 172, 166); g.quadraticCurveTo(150, 160, 128, 162); g.quadraticCurveTo(106, 160, 84, 166); g.fill();
      g.strokeStyle = ink; g.lineWidth = 3.5; g.beginPath(); g.moveTo(88, 180); g.quadraticCurveTo(128, 200, 170, 172); g.stroke();
      g.fillStyle = "#fffbe8"; g.beginPath(); g.moveTo(104, 184); g.quadraticCurveTo(128, 196, 156, 180); g.lineTo(156, 183); g.quadraticCurveTo(128, 199, 104, 187); g.fill();
      break; }
    case "teacherAngry": [96, 160].forEach((x) => { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x, 122, 16, 10, 0, 0, 7); g.fill(); g.strokeStyle = "#900"; g.lineWidth = 3; g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(x, 122, 4, 0, 7); g.fill(); }); brow(96, 100, 0.55, 36, 10); brow(160, 100, -0.55, 36, 10); g.fillStyle = "#3a2618"; g.beginPath(); g.moveTo(92, 158); g.quadraticCurveTo(128, 144, 164, 158); g.quadraticCurveTo(128, 166, 92, 158); g.fill(); g.fillStyle = ink; g.fillRect(104, 174, 48, 12); g.fillStyle = "#fff"; for (let i = 0; i < 5; i++) g.fillRect(106 + i * 9, 175, 6, 5); break;
    case "cry": g.strokeStyle = ink; g.lineWidth = 6; g.lineCap = "round"; [96, 160].forEach((x) => { g.beginPath(); g.moveTo(x - 15, 118); g.quadraticCurveTo(x, 128, x + 15, 118); g.stroke(); }); brow(96, 96, -0.4); brow(160, 96, 0.4); g.fillStyle = ink; g.beginPath(); g.ellipse(128, 178, 18, 11, 0, Math.PI, 0); g.fill(); g.fillStyle = "rgba(110,180,255,.95)"; [88, 104, 152, 168].forEach((x, i) => g.fillRect(x - 3, 126, 6, 40 + (i % 2) * 22)); [92, 164].forEach((x) => { g.beginPath(); g.arc(x, 196, 6, 0, 7); g.fill(); }); blush(); break;
    case "teacherHappy": {
      g.fillStyle = "rgba(90,70,90,.35)"; g.beginPath(); g.ellipse(94, 136, 24, 10, 0, 0, 7); g.ellipse(162, 136, 24, 10, 0, 0, 7); g.fill();
      g.strokeStyle = ink; g.lineWidth = 6; g.lineCap = "round"; [94, 162].forEach((x) => { g.beginPath(); g.moveTo(x - 16, 126); g.quadraticCurveTo(x, 108, x + 16, 126); g.stroke(); });
      brow(94, 94, 0.15, 40, 11); brow(162, 94, -0.15, 40, 11);
      g.fillStyle = "#4a3426"; g.beginPath(); g.moveTo(84, 160); g.quadraticCurveTo(128, 138, 172, 160); g.quadraticCurveTo(128, 156, 84, 160); g.fill();
      g.fillStyle = ink; g.beginPath(); g.moveTo(84, 170); g.quadraticCurveTo(128, 214, 172, 170); g.closePath(); g.fill();
      g.fillStyle = "#fffbe8"; for (let i = 0; i < 7; i++) g.fillRect(92 + i * 11, 171, 8, 9);
      blush(); break; }
    case "ko": g.strokeStyle = ink; g.lineWidth = 7; g.lineCap = "round"; [96, 160].forEach((x) => { g.beginPath(); g.moveTo(x - 12, 110); g.lineTo(x + 12, 134); g.moveTo(x + 12, 110); g.lineTo(x - 12, 134); g.stroke(); }); g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(96 + i * 8, 176 + Math.sin(i * 1.6) * 6); g.stroke(); break;
    default: eye(96, 120, 15, 13); eye(160, 120, 15, 13); brow(96, 96, 0); brow(160, 96, 0); mouth(168, 34, 8);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; faceCache[expr] = t; return t;
}

// ---------------------------------------------------------------- tweed for the teacher
function tweedTex() { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.fillStyle = "#4f5238"; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 1400; i++) { g.fillStyle = Math.random() < 0.5 ? "rgba(40,25,15,.35)" : "rgba(170,140,100,.25)"; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 1); } g.strokeStyle = "rgba(120,30,30,.35)"; for (let x = 0; x < 128; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(128, x); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t; }
let TWEED = null;

// merge every mesh under a group into one mesh per material (fewer draw calls), skipping the given meshes
function mergeUnder(group, skip = []) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), byMat = new Map(), dead = [];
  group.traverse((m) => { if (!m.isMesh || skip.includes(m)) return; const geo = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); if (!byMat.has(m.material)) byMat.set(m.material, []); byMat.get(m.material).push(geo); dead.push(m); });
  dead.forEach((m) => m.parent.remove(m));
  byMat.forEach((geos, material) => { const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], material); mesh.castShadow = true; group.add(mesh); });
}
const LENS = new THREE.MeshStandardMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.22, roughness: 0.05 });
const mat = (color, rough = 0.75) => new THREE.MeshStandardMaterial({ color, roughness: rough });
function limb(len, rad, material) { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len, 4, 8), material); m.position.y = -len / 2 - rad * 0.5; m.castShadow = true; g.add(m); return g; }

// ---------------------------------------------------------------- a person: student, player or the teacher
// opts: shirt, pants, skin, hair, hairStyle, glasses, tall, thin, teacher, expr
export function person(o = {}) {
  const tall = o.tall || 1, thin = o.thin || 1;
  const root = new THREE.Group();
  const skinM = mat(o.skin ?? 0xf1c9a5, 0.6);
  const shirtM = o.teacher ? new THREE.MeshStandardMaterial({ map: (TWEED = TWEED || tweedTex()), roughness: 0.95 }) : mat(o.shirt ?? 0x3a6ea5);
  const pantsM = mat(o.pants ?? 0x2d3440);
  const hip = new THREE.Group(); hip.position.y = 0.92 * tall; root.add(hip);
  // legs
  const legL = limb(0.38 * tall, 0.075, pantsM), legR = limb(0.38 * tall, 0.075, pantsM);
  legL.position.set(-0.09, 0, 0); legR.position.set(0.09, 0, 0); hip.add(legL, legR);
  [legL, legR].forEach((l) => { const shin = limb(0.36 * tall, 0.068, pantsM); shin.position.y = -0.46 * tall; l.add(shin); const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.24), mat(o.teacher ? 0x1a120c : 0x2a2a2a, 0.5)); shoe.position.set(0, -0.44 * tall, -0.05); shin.add(shoe); l.userData.shin = shin; });
  // torso
  const torso = new THREE.Group(); hip.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.19 * thin, 0.36 * tall, 6, 12), shirtM); chest.position.y = 0.3 * tall; chest.scale.z = 0.72; chest.castShadow = true; torso.add(chest);
  if (o.teacher) {
    const shirtFront = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.3), mat(0xe8dfc6)); shirtFront.position.set(0, 0.42 * tall, -0.138); shirtFront.rotation.y = Math.PI; torso.add(shirtFront);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.01), mat(0x7a1f1f)); tie.position.set(0, 0.4 * tall, -0.142); torso.add(tie);
  } else {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 16), shirtM); collar.rotation.x = Math.PI / 2; collar.position.y = 0.55 * tall; torso.add(collar);
  }
  // arms
  const arm = (side) => { const sh = new THREE.Group(); sh.position.set(side * 0.24 * thin, 0.5 * tall, 0); torso.add(sh); const upper = limb(0.24 * tall, 0.06, shirtM); sh.add(upper); const elbow = new THREE.Group(); elbow.position.y = -0.31 * tall; upper.add(elbow); const fore = limb(0.22 * tall, 0.052, shirtM); elbow.add(fore); const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinM); hand.position.y = -0.3 * tall; fore.add(hand); return { sh, upper, elbow, fore, hand }; };
  const armL = arm(-1), armR = arm(1);
  // head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), skinM); neck.position.y = 0.62 * tall; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 0.8 * tall; torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 18), skinM); skull.scale.set(1, 1.12, 1.02); skull.castShadow = true; head.add(skull);
  [-1, 1].forEach((s) => { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), skinM); ear.scale.set(0.6, 1, 0.8); ear.position.set(s * 0.158, 0, 0.01); head.add(ear); });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(o.teacher ? 0.034 : 0.024, 10, 8), skinM); nose.scale.set(1, o.teacher ? 1.5 : 1, 1.2); nose.position.set(0, -0.015, -0.168); head.add(nose);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.1625, 24, 16, Math.PI, Math.PI, Math.PI * 0.18, Math.PI * 0.62), new THREE.MeshStandardMaterial({ map: faceTex(o.expr || "neutral"), transparent: true, roughness: 0.7, depthWrite: false }));
  face.scale.set(1, 1.12, 1.02); head.add(face);
  // hair
  const hairM = mat(o.hair ?? 0x2b1d12, 0.9);
  const style = o.teacher ? "bald" : o.hairStyle || "short";
  const cap = (theta = 0.5) => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.168, 20, 14, 0, Math.PI * 2, 0, Math.PI * theta), hairM); h.scale.set(1, 1.12, 1.04); h.rotation.x = 0.28; h.castShadow = true; head.add(h); return h; };
  if (style === "short") cap(0.45);
  if (style === "long") { cap(0.5); const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.18, 4, 10), hairM); back.position.set(0, -0.1, 0.07); back.scale.z = 0.6; head.add(back); }
  if (style === "bun") { cap(0.45); const bun = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), hairM); bun.position.set(0, 0.16, 0.1); head.add(bun); }
  if (style === "spiky") { cap(0.38); for (let i = 0; i < 9; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 6), hairM); const a = (i / 9) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.08, 0.17, Math.sin(a) * 0.08); sp.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); head.add(sp); } }
  if (style === "curly") for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), hairM); const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.1 : 0.13; b.position.set(Math.cos(a) * r, 0.12 + (i % 3) * 0.02, Math.sin(a) * r + 0.02); head.add(b); }
  if (style === "bald") { [-1, 1].forEach((s) => { const side = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat(0x8c8070, 0.95)); side.scale.set(0.5, 0.9, 1.3); side.position.set(s * 0.15, 0.02, 0.05); head.add(side); }); const comb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.02), mat(0x8c8070)); comb.position.set(0, 0.185, -0.02); comb.rotation.z = 0.15; head.add(comb); }
  if (o.glasses || o.teacher) {
    const gm = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.3 });
    const w = o.teacher ? 0.078 : 0.055, h = o.teacher ? 0.056 : 0.045, t = o.teacher ? 0.018 : 0.009;
    [-1, 1].forEach((s) => { const fr = new THREE.Group(); [[0, h / 2, w, t], [0, -h / 2, w, t]].forEach(([x, y, ww, hh]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, t), gm); b.position.set(x, y, 0); fr.add(b); }); [[-w / 2, 0], [w / 2, 0]].forEach(([x]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(t, h, t), gm); b.position.set(x, 0, 0); fr.add(b); }); const lens = new THREE.Mesh(new THREE.PlaneGeometry(w, h), LENS); lens.rotation.y = Math.PI; fr.add(lens); fr.position.set(s * 0.058, 0.02, -0.17); head.add(fr); });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, t, t), gm); bridge.position.set(0, 0.03, -0.172); head.add(bridge);
  }
  if (o.teacher) { head.position.z = -0.05; head.rotation.x = 0.12; }
  mergeUnder(head, [face]);
  root.userData = { hip, torso, head, face, legL, legR, armL, armR, tall, expr: o.expr || "neutral", walkT: Math.random() * 6, teacher: !!o.teacher };
  pose(root, "stand");
  return root;
}

export function setFace(p, expr) { const u = p.userData; if (u.expr === expr) return; u.expr = expr; u.face.material.map = faceTex(expr); u.face.material.needsUpdate = true; }

// pose: "stand", "sit" (writing at a desk), "walk" (animated with t), "crouch", "ko".
// The body faces -z, so a positive x rotation swings a hanging arm or leg forward.
export function pose(p, kind, t = 0) {
  const u = p.userData, T = u.tall, shinL = u.legL.userData.shin, shinR = u.legR.userData.shin;
  u.hip.rotation.set(0, 0, 0); u.torso.rotation.set(0, 0, 0);
  u.legL.rotation.set(0, 0, 0); u.legR.rotation.set(0, 0, 0); shinL.rotation.set(0, 0, 0); shinR.rotation.set(0, 0, 0);
  if (kind === "sit") {
    u.hip.position.y = 0.47 * T;
    u.legL.rotation.x = u.legR.rotation.x = Math.PI / 2; shinL.rotation.x = shinR.rotation.x = -Math.PI / 2;
    u.legL.rotation.z = -0.06; u.legR.rotation.z = 0.06;
    u.torso.rotation.x = -0.12;
    const w = Math.sin(t * 6) * 0.08;
    u.armR.sh.rotation.set(0.95 + w, 0, 0.12); u.armR.elbow.rotation.set(0.75, 0, 0);
    u.armL.sh.rotation.set(0.9, 0, -0.18); u.armL.elbow.rotation.set(0.8, 0, 0);
    return;
  }
  if (kind === "crouch") {
    u.hip.position.y = 0.52 * T;
    u.legL.rotation.x = u.legR.rotation.x = 1.25; shinL.rotation.x = shinR.rotation.x = -1.95;
    u.legL.rotation.z = -0.12; u.legR.rotation.z = 0.12;
    u.torso.rotation.x = -0.45;
    const s = Math.sin(t * 5) * 0.15;
    u.armL.sh.rotation.set(0.7 + s, 0, -0.15); u.armR.sh.rotation.set(0.7 - s, 0, 0.15);
    u.armL.elbow.rotation.set(0.6, 0, 0); u.armR.elbow.rotation.set(0.6, 0, 0);
    return;
  }
  if (kind === "ko") {
    u.hip.position.y = 0.17 * T;
    u.legL.rotation.set(1.45, 0, -0.25); u.legR.rotation.set(1.45, 0, 0.3); shinL.rotation.x = shinR.rotation.x = -0.15;
    u.torso.rotation.set(0.75, 0, 0.3);
    u.armL.sh.rotation.set(0.2, 0, -1.1); u.armR.sh.rotation.set(0.2, 0, 1.1);
    u.armL.elbow.rotation.set(0.3, 0, 0); u.armR.elbow.rotation.set(0.3, 0, 0);
    return;
  }
  u.hip.position.y = 0.92 * T;
  if (kind === "walk") {
    const s = Math.sin(t * 7);
    u.legL.rotation.x = s * 0.5; u.legR.rotation.x = -s * 0.5;
    shinL.rotation.x = -Math.max(0, -s) * 0.7; shinR.rotation.x = -Math.max(0, s) * 0.7;
    u.armL.sh.rotation.set(-s * 0.4, 0, -0.08); u.armR.sh.rotation.set(s * 0.4, 0, 0.08);
    u.armL.elbow.rotation.set(0.25, 0, 0); u.armR.elbow.rotation.set(0.25, 0, 0);
    u.hip.position.y += Math.abs(Math.cos(t * 7)) * 0.025;
  } else {
    u.armL.sh.rotation.set(0.05, 0, -0.08); u.armR.sh.rotation.set(0.05, 0, 0.08);
    u.armL.elbow.rotation.set(0.15, 0, 0); u.armR.elbow.rotation.set(0.15, 0, 0);
  }
  // the teacher carries his clipboard in front of his chest
  if (u.teacher) { u.armL.sh.rotation.set(0.75, 0, 0.25); u.armL.elbow.rotation.set(1.35, 0, 0); }
}
