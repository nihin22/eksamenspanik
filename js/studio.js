// Voice studio: record a line, disguise the voice, listen, and save it into assets/voices.
// Only the disguised version is ever saved; the raw recording stays in memory on this page.
import { VOICE_LINES } from "./voices.js";

const $ = (id) => document.getElementById(id);
const OUT_RATE = 24000, MAX_SEC = 8;
const EFFECTS = [["none", "Ingen"], ["hal", "Stor hal (rumklang)"], ["radio", "Walkie-talkie"], ["robot", "Robot"], ["ekko", "Ekko"], ["spoegelse", "Spøgelse"]];
let ctx = null, dir = null, manifest = { lines: {} }, playing = null;
const audio = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
const msg = (t) => { $("studio-msg").textContent = t; };
let settings = {};
try { settings = JSON.parse(localStorage.getItem("eksamenspanik.studio") || "{}"); } catch (e) {}
const saveSettings = () => { try { localStorage.setItem("eksamenspanik.studio", JSON.stringify(settings)); } catch (e) {} };

// ---------------------------------------------------------------- sound processing
function mono(buf) {
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / buf.numberOfChannels; }
  return out;
}
// cut the silence before and after the words, keep a little air
function trim(d, sr, th = 0.02) {
  let a = 0, b = d.length - 1;
  while (a < d.length && Math.abs(d[a]) < th) a++;
  while (b > a && Math.abs(d[b]) < th) b--;
  if (a >= b) return d;
  const pad = Math.round(sr * 0.06);
  return d.slice(Math.max(0, a - pad), Math.min(d.length, b + pad));
}
function normalize(d, peak = 0.9) { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); if (m > 0.001) for (let i = 0; i < d.length; i++) d[i] *= peak / m; return d; }
// granular pitch shift: short overlapping slices are each played faster or slower but laid at their original time,
// so the voice gets higher or deeper while the words keep their speed
function pitchShift(d, sr, semis) {
  if (!semis) return d;
  const r = 2 ** (semis / 12), G = Math.round(sr * 0.05), H = G >> 1, out = new Float32Array(d.length), w = new Float32Array(G);
  for (let k = 0; k < G; k++) w[k] = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / G);
  for (let t = -H; t < d.length; t += H) {
    const start = t + G / 2 - (r * G) / 2;
    for (let k = 0; k < G; k++) {
      const o = t + k; if (o < 0 || o >= out.length) continue;
      const p = start + k * r, i = Math.floor(p); if (i < 0 || i + 1 >= d.length) continue;
      const f = p - i; out[o] += w[k] * (d[i] * (1 - f) + d[i + 1] * f);
    }
  }
  return out;
}
function hallImpulse(oc, sec) {
  const n = Math.round(oc.sampleRate * sec), b = oc.createBuffer(1, n, oc.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  return b;
}
async function applyEffect(d, sr, fx) {
  const tail = { hal: 1.6, ekko: 1.5, spoegelse: 1.8 }[fx] || 0.05;
  const oc = new OfflineAudioContext(1, Math.ceil((d.length / sr + tail) * OUT_RATE), OUT_RATE);
  const buf = oc.createBuffer(1, d.length, sr); buf.copyToChannel(d, 0);
  const src = oc.createBufferSource(); src.buffer = buf;
  const gain = (v, to = oc.destination) => { const g = oc.createGain(); g.gain.value = v; g.connect(to); return g; };
  if (fx === "robot") {
    const ring = gain(0), o = oc.createOscillator(); o.frequency.value = 52; o.connect(ring.gain); o.start();
    src.connect(ring); src.connect(gain(0.2));
  } else if (fx === "radio") {
    const hp = oc.createBiquadFilter(), lp = oc.createBiquadFilter(), sh = oc.createWaveShaper(), curve = new Float32Array(1024);
    hp.type = "highpass"; hp.frequency.value = 550; lp.type = "lowpass"; lp.frequency.value = 2800;
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 3); }
    sh.curve = curve; src.connect(hp); hp.connect(lp); lp.connect(sh); sh.connect(gain(0.8));
    const nb = oc.createBuffer(1, oc.length, OUT_RATE), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const ns = oc.createBufferSource(); ns.buffer = nb; ns.connect(gain(0.025)); ns.start();
  } else if (fx === "hal") {
    const cv = oc.createConvolver(); cv.buffer = hallImpulse(oc, 1.6); src.connect(gain(0.85)); src.connect(cv); cv.connect(gain(0.5));
  } else if (fx === "ekko") {
    const dl = oc.createDelay(1), fb = gain(0.45, dl); dl.delayTime.value = 0.26; dl.connect(fb); src.connect(dl); dl.connect(gain(0.5)); src.connect(gain(1));
  } else if (fx === "spoegelse") {
    const dl = oc.createDelay(0.1), lfo = oc.createOscillator(), depth = oc.createGain(), cv = oc.createConvolver();
    dl.delayTime.value = 0.012; lfo.frequency.value = 5.5; depth.gain.value = 0.004; lfo.connect(depth); depth.connect(dl.delayTime); lfo.start();
    cv.buffer = hallImpulse(oc, 1.8); src.connect(dl); dl.connect(gain(0.7)); dl.connect(cv); cv.connect(gain(0.6));
  } else src.connect(oc.destination);
  src.start();
  const r = await oc.startRendering();
  return normalize(trim(r.getChannelData(0).slice(), OUT_RATE, 0.004));
}
async function processLine(st) {
  const sr = st.raw.sampleRate, d = normalize(trim(mono(st.raw), sr));
  return applyEffect(pitchShift(d, sr, st.pitch), sr, st.fx);
}
function wav(d, sr) {
  const b = new ArrayBuffer(44 + d.length * 2), v = new DataView(b), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + d.length * 2, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  return new Blob([b], { type: "audio/wav" });
}
function play(d, sr) {
  const c = audio(); if (c.state === "suspended") c.resume();
  try { playing?.stop(); } catch (e) {}
  const b = c.createBuffer(1, d.length, sr); b.copyToChannel(d, 0);
  const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(); playing = s;
}
function drawWave(cv, d) {
  const w = (cv.width = cv.clientWidth * devicePixelRatio), h = (cv.height = 54 * devicePixelRatio), g = cv.getContext("2d");
  g.clearRect(0, 0, w, h); g.fillStyle = "#c0392b";
  if (!d) return;
  const step = d.length / w;
  for (let x = 0; x < w; x++) { let m = 0; for (let i = Math.floor(x * step); i < (x + 1) * step && i < d.length; i++) m = Math.max(m, Math.abs(d[i])); g.fillRect(x, h / 2 - (m * h) / 2, 1, Math.max(1, m * h)); }
}

// ---------------------------------------------------------------- saving into the game's folder
const canPick = typeof window.showDirectoryPicker === "function";
function idb(mode, value) {
  return new Promise((res) => {
    try {
      const r = indexedDB.open("eksamenspanik-studio", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("k");
      r.onsuccess = () => { const t = r.result.transaction("k", mode === "put" ? "readwrite" : "readonly").objectStore("k"); const q = mode === "put" ? t.put(value, "dir") : t.get("dir"); q.onsuccess = () => res(q.result); q.onerror = () => res(null); };
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}
// the person may pick the game folder, its assets folder or the voices folder itself
async function voicesDir(h) {
  if (h.name === "voices") return h;
  try { if (h.name === "assets") return await h.getDirectoryHandle("voices", { create: true }); } catch (e) {}
  try { const a = await h.getDirectoryHandle("assets"); await h.getFileHandle("index.html"); return await a.getDirectoryHandle("voices", { create: true }); } catch (e) {}
  return null;
}
async function readManifest() {
  manifest = { lines: {} };
  try { const f = await (await dir.getFileHandle("voices.json")).getFile(); manifest = JSON.parse(await f.text()); }
  catch (e) { try { const r = await fetch("./assets/voices/voices.json", { cache: "no-cache" }); if (r.ok) manifest = await r.json(); } catch (e2) {} }
  manifest.lines ||= {};
  cards.forEach((c) => c.refresh());
}
async function writeFile(name, data) { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); }
async function writeManifest() { await writeFile("voices.json", JSON.stringify(manifest, null, 2) + "\n"); }
async function setDir(h) { dir = h; $("folder").textContent = "Gem-mappe: eksamenspanik / assets / voices"; $("b-folder").textContent = "Skift mappe"; await readManifest(); }
async function pickFolder() {
  if (!canPick) { msg("Din browser kan ikke gemme direkte i en mappe. Brug Chrome eller Edge. Indtil da bliver filerne hentet ned i Overførsler i stedet."); return false; }
  try {
    const h = await window.showDirectoryPicker({ id: "eksamenspanik", mode: "readwrite" });
    const v = await voicesDir(h);
    if (!v) { msg(`Mappen "${h.name}" er ikke spillets mappe. Vælg mappen eksamenspanik (den med index.html i).`); return false; }
    await idb("put", v); await setDir(v); msg("Mappen er valgt. Nu gemmes optagelserne direkte i spillet."); return true;
  } catch (e) { if (e.name !== "AbortError") msg("Mappen kunne ikke åbnes: " + e.message); return false; }
}
// a folder chosen on an earlier visit only needs the browser's permission again
async function ensureDir() {
  if (dir) { try { if ((await dir.queryPermission({ mode: "readwrite" })) === "granted" || (await dir.requestPermission({ mode: "readwrite" })) === "granted") return true; } catch (e) {} }
  return pickFolder();
}
function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

// ---------------------------------------------------------------- one card per line
const cards = VOICE_LINES.map((L) => {
  const st = { raw: null, out: null, pitch: settings[L.id]?.pitch ?? settings.last?.pitch ?? -4, fx: settings[L.id]?.fx ?? settings.last?.fx ?? "none", rec: null, busy: false };
  const el = document.createElement("section"); el.className = "vline";
  el.innerHTML = `<h2></h2><p class="when"></p><p class="say"></p>
    <div class="vrow"><button class="rec">Optag</button><button class="play" disabled>Afspil</button><button class="save primary" disabled>Gem i spillet</button><span class="val stat"></span></div>
    <canvas></canvas>
    <div class="vrow"><label>Stemme</label><input type="range" min="-12" max="12" step="1"><span class="val pv"></span></div>
    <div class="vrow"><label>Effekt</label><select></select></div>
    <div class="vrow"><button class="game" hidden>Hør den, der er i spillet nu</button><button class="del" hidden>Fjern fra spillet</button></div>`;
  const q = (s) => el.querySelector(s);
  q("h2").textContent = L.who; const badge = document.createElement("span"); badge.className = "badge"; q("h2").append(badge);
  q(".when").textContent = L.when; q(".say").textContent = "Forslag: “" + L.text + "”";
  const sel = q("select"); EFFECTS.forEach(([v, t]) => sel.add(new Option(t, v))); sel.value = st.fx;
  const range = q("input"); range.value = st.pitch;
  const pv = () => { q(".pv").textContent = st.pitch === 0 ? "Din egen tonehøjde" : st.pitch < 0 ? `${-st.pitch} trin dybere` : `${st.pitch} trin lysere`; };
  pv(); drawWave(q("canvas"), null);
  const stat = (t) => { q(".stat").textContent = t; };
  const remember = () => { settings[L.id] = { pitch: st.pitch, fx: st.fx }; settings.last = settings[L.id]; saveSettings(); };
  let redo = 0;
  async function rebuild(andPlay) {
    if (!st.raw) return;
    const n = ++redo; stat("Laver stemmen om...");
    const out = await processLine(st); if (n !== redo) return;
    st.out = out; drawWave(q("canvas"), out); stat(`${(out.length / OUT_RATE).toFixed(1)} sek.`);
    q(".play").disabled = q(".save").disabled = false;
    if (andPlay) play(out, OUT_RATE);
  }
  let t = 0;
  range.oninput = () => { st.pitch = +range.value; pv(); remember(); clearTimeout(t); t = setTimeout(() => rebuild(true), 350); };
  sel.onchange = () => { st.fx = sel.value; remember(); rebuild(true); };
  q(".play").onclick = () => st.out && play(st.out, OUT_RATE);
  q(".rec").onclick = async () => {
    const b = q(".rec");
    if (st.rec) { st.rec.stop(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { msg("Spillet fik ikke lov til at bruge mikrofonen. Tillad mikrofonen i browserens adresselinje, og prøv igen."); return; }
    audio();
    const chunks = [], rec = new MediaRecorder(stream); st.rec = rec;
    const t0 = performance.now(), timer = setInterval(() => { const s = (performance.now() - t0) / 1000; stat(`Optager... ${s.toFixed(1)} sek.`); if (s > MAX_SEC) rec.stop(); }, 100);
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearInterval(timer); stream.getTracks().forEach((x) => x.stop()); st.rec = null; b.textContent = "Optag igen"; b.classList.remove("on");
      try { st.raw = await audio().decodeAudioData(await new Blob(chunks).arrayBuffer()); await rebuild(true); }
      catch (e) { stat(""); msg("Optagelsen kunne ikke læses. Prøv igen."); }
    };
    rec.start(); b.textContent = "Stop"; b.classList.add("on"); msg("");
  };
  q(".save").onclick = async () => {
    if (!st.out) return;
    const blob = wav(st.out, OUT_RATE);
    if (!canPick) { download(blob, `${L.id}.wav`); manifest.lines[L.id] = { v: Date.now(), pitch: st.pitch, fx: st.fx }; download(new Blob([JSON.stringify(manifest, null, 2) + "\n"]), "voices.json"); msg(`${L.id}.wav og voices.json ligger nu i Overførsler. De skal flyttes til mappen eksamenspanik/assets/voices.`); return; }
    if (!(await ensureDir())) return;
    try {
      await writeFile(`${L.id}.wav`, blob);
      await readManifest(); manifest.lines[L.id] = { v: Date.now(), pitch: st.pitch, fx: st.fx }; await writeManifest();
      card.refresh(); msg(`"${L.who}: ${L.when.toLowerCase()}" er gemt i spillet.`);
    } catch (e) { msg("Kunne ikke gemme: " + e.message); }
  };
  q(".game").onclick = async () => {
    try {
      let data;
      if (dir) data = await (await (await dir.getFileHandle(`${L.id}.wav`)).getFile()).arrayBuffer();
      else data = await (await fetch(`./assets/voices/${L.id}.wav?v=${manifest.lines[L.id]?.v}`)).arrayBuffer();
      const b = await audio().decodeAudioData(data); play(b.getChannelData(0), b.sampleRate);
    } catch (e) { msg("Den gemte optagelse kunne ikke afspilles."); }
  };
  q(".del").onclick = async () => {
    if (!confirm(`Fjern optagelsen "${L.when.toLowerCase()}" fra spillet?`)) return;
    if (!(await ensureDir())) return;
    try { await readManifest(); delete manifest.lines[L.id]; await writeManifest(); try { await dir.removeEntry(`${L.id}.wav`); } catch (e) {} card.refresh(); msg("Optagelsen er fjernet fra spillet."); }
    catch (e) { msg("Kunne ikke fjerne den: " + e.message); }
  };
  const card = { L, st, el, refresh() { const has = !!manifest.lines[L.id]; badge.textContent = has ? "Indtalt" : L.tts ? "Computerstemme" : "Ingen stemme endnu"; badge.classList.toggle("on", has); q(".game").hidden = !has; q(".del").hidden = !has || !canPick; } };
  $("lines").append(el);
  return card;
});

$("b-folder").onclick = pickFolder;
if (!canPick) { $("b-folder").hidden = true; $("folder").textContent = "Din browser kan ikke gemme direkte i spillets mappe. Brug Chrome eller Edge, så går det af sig selv."; }
if (!navigator.mediaDevices?.getUserMedia) msg("Mikrofonen virker kun, når siden er åbnet fra nettet (https) eller fra din egen computer (localhost).");
(async () => { const h = canPick ? await idb("get") : null; if (h) { dir = h; $("folder").textContent = "Gem-mappe: eksamenspanik / assets / voices (bliver bekræftet, når du gemmer)"; $("b-folder").textContent = "Skift mappe"; } await readManifest(); })();
window.__studio = { cards, processLine, wav, setDir, readManifest, get manifest() { return manifest; } };
