// Voice studio: record a line, disguise the voice, listen, and send it into the game (assets/voices on GitHub).
// Only the disguised version is ever saved; the raw recording stays in memory on this page.
import { VOICE_LINES } from "./voices.js";

const $ = (id) => document.getElementById(id);
const OUT_RATE = 24000, MAX_SEC = 8;
const EFFECTS = [["none", "Ingen"], ["hal", "Stor hal (rumklang)"], ["radio", "Walkie-talkie"], ["robot", "Robot"], ["ekko", "Ekko"], ["spoegelse", "Spøgelse"]];
let ctx = null, manifest = { lines: {} }, playing = null;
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

// ---------------------------------------------------------------- sending to GitHub
// Saved recordings wait in this browser until "Send til spillet" puts them all into the game's code in one commit.
// Vercel and GitHub Pages then publish the game again by themselves.
const REPO = "nihin22/eksamenspanik", BRANCH = "main", API = "https://api.github.com/repos/" + REPO;
let token = "";
try { token = localStorage.getItem("eksamenspanik.ghtoken") || ""; } catch (e) {}
let pending = {}; // id -> { blob, pitch, fx } for a new recording, or { remove: true }
function idb(mode, key, value) {
  return new Promise((res) => {
    try {
      const r = indexedDB.open("eksamenspanik-studio", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("k");
      r.onsuccess = () => { const t = r.result.transaction("k", mode === "put" ? "readwrite" : "readonly").objectStore("k"); const q = mode === "put" ? t.put(value, key) : t.get(key); q.onsuccess = () => res(q.result); q.onerror = () => res(null); };
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}
const keepPending = () => { idb("put", "pending", pending); refreshAll(); };
async function gh(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, cache: "no-store", headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", ...(opts.body ? { "Content-Type": "application/json" } : {}) } });
  if (!r.ok) { const e = new Error((await r.json().catch(() => ({}))).message || r.statusText); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
function ghError(e) {
  if (e.status === 401) return "GitHub kender ikke nøglen. Den er måske udløbet. Lav en ny, og forbind igen.";
  if (e.status === 403 || e.status === 404) return "Nøglen må ikke ændre eksamenspanik. Tjek, at den har adgang til eksamenspanik, og at Contents står til Read and write.";
  if (e.status === 409 || e.status === 422) return "Spillet blev ændret samtidig. Tryk Send til spillet igen.";
  if (!e.status) return "Der er ingen forbindelse til GitHub. Tjek internettet, og prøv igen.";
  return "GitHub sagde nej: " + e.message;
}
const base64 = (blob) => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result.split(",")[1]); f.onerror = rej; f.readAsDataURL(blob); });
async function readManifest() {
  manifest = { lines: {} };
  try {
    if (token) { const f = await gh(`/contents/assets/voices/voices.json?ref=${BRANCH}`); manifest = JSON.parse(atob(f.content.replace(/\s/g, ""))); }
    else { const r = await fetch("./assets/voices/voices.json", { cache: "no-cache" }); if (r.ok) manifest = await r.json(); }
  } catch (e) {}
  manifest.lines ||= {};
  refreshAll();
}
async function sendAll() {
  const ids = Object.keys(pending); if (!ids.length) return;
  if (!token) { msg("Forbind først studiet med GitHub. Det står øverst på siden."); $("gh-token").focus(); scrollTo({ top: 0, behavior: "smooth" }); return; }
  const b = $("b-send"); b.disabled = true; b.textContent = "Sender...";
  try {
    const head = (await gh(`/git/ref/heads/${BRANCH}`)).object.sha, base = (await gh(`/git/commits/${head}`)).tree.sha;
    let man = { lines: {} };
    try { const f = await gh(`/contents/assets/voices/voices.json?ref=${head}`); man = JSON.parse(atob(f.content.replace(/\s/g, ""))); } catch (e) { if (e.status !== 404) throw e; }
    man.lines ||= {};
    const tree = [];
    for (const id of ids) {
      const p = pending[id], path = `assets/voices/${id}.wav`;
      if (p.remove) { if (man.lines[id]) { delete man.lines[id]; tree.push({ path, mode: "100644", type: "blob", sha: null }); } continue; }
      const blob = await gh("/git/blobs", { method: "POST", body: JSON.stringify({ content: await base64(p.blob), encoding: "base64" }) });
      tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
      man.lines[id] = { v: Date.now(), pitch: p.pitch, fx: p.fx };
    }
    tree.push({ path: "assets/voices/voices.json", mode: "100644", type: "blob", content: JSON.stringify(man, null, 2) + "\n" });
    const t = await gh("/git/trees", { method: "POST", body: JSON.stringify({ base_tree: base, tree }) });
    const c = await gh("/git/commits", { method: "POST", body: JSON.stringify({ message: "Voice studio: update " + ids.join(", "), tree: t.sha, parents: [head] }) });
    await gh(`/git/refs/heads/${BRANCH}`, { method: "PATCH", body: JSON.stringify({ sha: c.sha }) });
    manifest = man; pending = {}; keepPending();
    msg(`Sendt! ${ids.length === 1 ? "Replikken" : `De ${ids.length} ændringer`} er med i spillet om cirka et minut, når det er blevet opdateret.`);
  } catch (e) { msg(ghError(e)); }
  b.textContent = "Send til spillet"; refreshAll();
}
async function connect() {
  const v = $("gh-token").value.trim(); if (!v) return;
  const old = token; token = v; $("b-gh").disabled = true;
  try { await gh(""); try { localStorage.setItem("eksamenspanik.ghtoken", token); } catch (e) {} $("gh-token").value = ""; msg("Studiet er forbundet med GitHub."); showGh(); await readManifest(); }
  catch (e) { token = old; msg(ghError(e)); }
  $("b-gh").disabled = false;
}
function showGh() { $("gh-setup").hidden = !!token; $("gh-ok").hidden = !token; }
function refreshAll() {
  cards.forEach((c) => c.refresh());
  const n = Object.keys(pending).length;
  $("send-count").textContent = n ? `${n} ${n === 1 ? "ændring" : "ændringer"} klar til at blive sendt` : "Ingen nye optagelser endnu";
  $("b-send").disabled = !n;
}

// ---------------------------------------------------------------- one card per line, grouped by who says it
let lastGroup = "";
const cards = VOICE_LINES.map((L) => {
  if (L.group !== lastGroup) {
    lastGroup = L.group;
    const h = document.createElement("h2"); h.className = "vgroup"; h.textContent = L.group; $("lines").append(h);
    if (L.group === "Eleverne") { const p = document.createElement("p"); p.className = "msg"; p.textContent = "Hver elev får sin egen lidt lysere eller dybere udgave af optagelsen, så de ikke lyder helt ens."; $("lines").append(p); }
  }
  const st = { raw: null, out: null, pitch: settings[L.id]?.pitch ?? settings.last?.pitch ?? -4, fx: settings[L.id]?.fx ?? settings.last?.fx ?? "none", rec: null };
  const el = document.createElement("section"); el.className = "vline";
  el.innerHTML = `<h3></h3><p class="when"></p><p class="say"></p>
    <div class="vrow"><button class="rec">Optag</button><button class="play" disabled>Afspil</button><button class="save primary" disabled>Gem</button><span class="val stat"></span></div>
    <canvas></canvas>
    <div class="vrow"><label>Stemme</label><input type="range" min="-12" max="12" step="1"><span class="val pv"></span></div>
    <div class="vrow"><label>Effekt</label><select></select></div>
    <div class="vrow"><button class="game" hidden></button><button class="del" hidden></button></div>`;
  const q = (s) => el.querySelector(s);
  q("h3").textContent = L.who; const badge = document.createElement("span"); badge.className = "badge"; q("h3").append(badge);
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
  q(".save").onclick = () => {
    if (!st.out) return;
    pending[L.id] = { blob: wav(st.out, OUT_RATE), pitch: st.pitch, fx: st.fx }; keepPending();
    msg("Gemt. Tryk Send til spillet nederst, når du har indtalt det, du vil have med.");
  };
  q(".game").onclick = async () => {
    try {
      let data;
      if (pending[L.id]?.blob) data = await pending[L.id].blob.arrayBuffer();
      else if (token) { const f = await gh(`/contents/assets/voices/${L.id}.wav?ref=${BRANCH}`); data = Uint8Array.from(atob(f.content.replace(/\s/g, "")), (ch) => ch.charCodeAt(0)).buffer; }
      else data = await (await fetch(`./assets/voices/${L.id}.wav?v=${manifest.lines[L.id]?.v}`)).arrayBuffer();
      const b = await audio().decodeAudioData(data); play(b.getChannelData(0), b.sampleRate);
    } catch (e) { msg("Optagelsen kunne ikke afspilles."); }
  };
  q(".del").onclick = () => {
    if (pending[L.id]) { delete pending[L.id]; keepPending(); return; }
    if (!confirm(`Fjern optagelsen "${L.when.toLowerCase()}" fra spillet?`)) return;
    pending[L.id] = { remove: true }; keepPending(); msg("Tryk Send til spillet nederst for at fjerne den.");
  };
  const card = {
    L, st, el, refresh() {
      const p = pending[L.id], has = !!manifest.lines[L.id];
      badge.textContent = p?.remove ? "Bliver fjernet" : p ? "Klar til at sende" : has ? "Indtalt" : L.tts ? "Computerstemme" : "Ingen stemme endnu";
      badge.classList.toggle("on", !!p || has);
      q(".game").hidden = !(p?.blob || has); q(".game").textContent = p?.blob ? "Hør den gemte" : "Hør den, der er i spillet nu";
      q(".del").hidden = !(p || has); q(".del").textContent = p ? "Fortryd" : "Fjern fra spillet";
    },
  };
  $("lines").append(el);
  return card;
});

$("b-send").onclick = sendAll;
$("b-gh").onclick = connect;
$("gh-token").onkeydown = (e) => { if (e.key === "Enter") connect(); };
$("b-gh-forget").onclick = () => { if (!confirm("Glem GitHub-nøglen i denne browser?")) return; token = ""; try { localStorage.removeItem("eksamenspanik.ghtoken"); } catch (e) {} showGh(); readManifest(); };
if (!navigator.mediaDevices?.getUserMedia) msg("Mikrofonen virker kun, når siden er åbnet fra nettet (https) eller fra din egen computer (localhost).");
showGh();
(async () => { pending = (await idb("get", "pending")) || {}; await readManifest(); })();
window.__studio = { cards, processLine, wav, sendAll, readManifest, get manifest() { return manifest; }, get pending() { return pending; } };
