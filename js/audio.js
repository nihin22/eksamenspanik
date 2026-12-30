// All sound is synthesised with the Web Audio API. The only sound files are the voice lines recorded in the voice studio.
import { VOICE_LINES } from "./voices.js";
let ctx = null, master, musicBus, sfxBus, noiseBuf = null;
let musicOn = true, soundOn = true;
const listener = { x: 0, z: 0, yaw: 0 };
try { musicOn = localStorage.getItem("eksamenspanik.music") !== "off"; } catch (e) {}

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.3 : 0; musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setInterval(scheduleMusic, 60);
  decodeVoices();
}
export function toggleMusic() { musicOn = !musicOn; try { localStorage.setItem("eksamenspanik.music", musicOn ? "on" : "off"); } catch (e) {} if (musicBus) musicBus.gain.setTargetAtTime(musicOn ? 0.3 : 0, ctx.currentTime, 0.2); return musicOn; }
export function setListener(x, z, yaw) { listener.x = x; listener.z = z; listener.yaw = yaw; }

// ---------------------------------------------------------------- building blocks
// where a sound at pos [x, z] sits for the listener: quieter with distance, panned left/right
function spatial(pos, maxD = 16) {
  const dx = pos[0] - listener.x, dz = pos[1] - listener.z, d = Math.hypot(dx, dz);
  const gain = Math.max(0, 1 - d / maxD) ** 1.6;
  const pan = d < 0.01 ? 0 : (dx * Math.cos(listener.yaw) - dz * Math.sin(listener.yaw)) / d;
  return { gain, pan: Math.max(-1, Math.min(1, pan * 0.8)) };
}
function out(pos, vol = 1, maxD) {
  const g = ctx.createGain(); g.gain.value = vol;
  if (pos) { const s = spatial(pos, maxD); g.gain.value *= s.gain; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = s.pan; g.connect(p); p.connect(sfxBus); return g; } }
  g.connect(sfxBus); return g;
}
const ok = () => ctx && soundOn && ctx.state === "running";
function env(g, t0, vol, attack, len) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len); }
function tone({ f = 440, f2, type = "sine", len = 0.2, vol = 0.3, attack = 0.005, delay = 0, dest, vib = 0, vibRate = 6, lp }) {
  const t0 = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + len);
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vibRate; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + len + 0.05); }
  env(g, t0, vol, attack, len);
  if (lp) { const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = lp; o.connect(fl); fl.connect(g); } else o.connect(g);
  g.connect(dest); o.start(t0); o.stop(t0 + len + 0.05);
}
function noise({ len = 0.2, vol = 0.3, type = "bandpass", f = 1000, f2, q = 1, delay = 0, attack = 0.003, dest }) {
  const t0 = ctx.currentTime + delay, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t0); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + len);
  env(g, t0, vol, attack, len); s.connect(fl); fl.connect(g); g.connect(dest);
  s.start(t0, Math.random() * 1.5); s.stop(t0 + len + 0.05);
}

// ---------------------------------------------------------------- sound effects (pos is [x, z] or empty for "in your head")
export const sfx = {
  step(soft, pos) { if (!ok()) return; const d = out(pos, soft ? 0.35 : 0.7); noise({ len: 0.08, vol: 0.25, type: "lowpass", f: soft ? 260 : 420, dest: d }); },
  heavyStep(pos) { if (!ok()) return; const d = out(pos, 1, 12); noise({ len: 0.07, vol: 0.4, type: "bandpass", f: 900, q: 2, dest: d }); tone({ f: 110, f2: 70, len: 0.08, vol: 0.25, dest: d }); },
  squeak(pos) { if (!ok()) return; tone({ f: 1700 + Math.random() * 500, f2: 2600, type: "triangle", len: 0.1, vol: 0.08, dest: out(pos) }); },
  crumple(pos) { if (!ok()) return; const d = out(pos); for (let i = 0; i < 9; i++) noise({ len: 0.04 + Math.random() * 0.05, vol: 0.18, type: "highpass", f: 1800 + Math.random() * 2500, delay: i * 0.045 + Math.random() * 0.03, dest: d }); },
  whoosh(pos) { if (!ok()) return; noise({ len: 0.3, vol: 0.3, type: "bandpass", f: 400, f2: 1800, q: 1.5, attack: 0.06, dest: out(pos) }); },
  thud(pos, heavy) { if (!ok()) return; const d = out(pos, heavy ? 1 : 0.6); tone({ f: heavy ? 140 : 220, f2: 50, len: 0.16, vol: 0.5, dest: d }); noise({ len: 0.1, vol: 0.3, type: "lowpass", f: 700, dest: d }); },
  pick(pos) { if (!ok()) return; tone({ f: 700, f2: 1150, len: 0.08, vol: 0.12, dest: out(pos) }); },
  bonk(pos) { if (!ok()) return; const d = out(pos, 1, 24); tone({ f: 520, f2: 120, type: "square", len: 0.25, vol: 0.25, lp: 1800, dest: d }); tone({ f: 90, f2: 40, len: 0.3, vol: 0.5, dest: d }); for (let i = 0; i < 6; i++) tone({ f: 2400 + (i % 3) * 400, f2: 3200, len: 0.09, vol: 0.06, delay: 0.35 + i * 0.13, dest: d }); },
  whistle() { if (!ok()) return; const d = out(); tone({ f: 2700, type: "sine", len: 0.7, vol: 0.18, vib: 120, vibRate: 28, attack: 0.02, dest: d }); tone({ f: 110, type: "sawtooth", len: 0.5, vol: 0.12, lp: 600, delay: 0.7, dest: d }); },
  spotted() { if (!ok()) return; const d = out(); [220, 233, 330].forEach((f, i) => tone({ f, type: "sawtooth", len: 0.6, vol: 0.09, lp: 1200, attack: 0.01, delay: i * 0.02, dest: d })); },
  heartbeat(level) { if (!ok()) return; const d = out(undefined, 0.4 + level * 0.6); tone({ f: 62, f2: 45, len: 0.14, vol: 0.6, dest: d }); tone({ f: 58, f2: 42, len: 0.12, vol: 0.45, delay: 0.17, dest: d }); },
  chair(pos) { if (!ok()) return; noise({ len: 0.32, vol: 0.18, type: "bandpass", f: 340, f2: 200, q: 4, attack: 0.03, dest: out(pos) }); },
  vend() { if (!ok()) return; const d = out(); tone({ f: 600, len: 0.08, vol: 0.12, type: "square", lp: 2000, dest: d }); for (let i = 0; i < 4; i++) noise({ len: 0.05, vol: 0.2, type: "bandpass", f: 1500, q: 3, delay: 0.25 + i * 0.07, dest: d }); tone({ f: 160, f2: 60, len: 0.18, vol: 0.5, delay: 0.6, dest: d }); },
  jingle(pos) { if (!ok()) return; const d = out(pos, 1, 20); [523, 659, 784, 1047].forEach((f, i) => tone({ f, type: "triangle", len: 0.22, vol: 0.14, delay: i * 0.09, dest: d })); },
  scribble(pos) { if (!ok()) return; const d = out(pos, 0.5, 9); for (let i = 0; i < 4; i++) noise({ len: 0.07, vol: 0.12, type: "bandpass", f: 3500 + Math.random() * 1500, q: 3, delay: i * 0.1, dest: d }); },
  cough(pos) { if (!ok()) return; const d = out(pos, 0.7, 20); [0, 0.22].forEach((t) => { noise({ len: 0.16, vol: 0.35, type: "bandpass", f: 500, q: 1.2, delay: t, attack: 0.01, dest: d }); tone({ f: 170, f2: 120, type: "sawtooth", len: 0.12, vol: 0.08, lp: 800, delay: t, dest: d }); }); },
  // a crying student: short gasping sobs, then a wobbly wail
  sob(pos) {
    if (!ok()) return; const d = out(pos, 1, 9), f = 330 + Math.random() * 80;
    for (let i = 0; i < 3; i++) { tone({ f: f * 1.1, f2: f * 0.85, type: "sawtooth", len: 0.16, vol: 0.09, lp: 1100, attack: 0.02, delay: i * 0.22, dest: d }); noise({ len: 0.12, vol: 0.07, type: "bandpass", f: 1600, q: 1, delay: i * 0.22 + 0.13, dest: d }); }
    tone({ f: f * 1.25, f2: f * 0.7, type: "sawtooth", len: 0.9, vol: 0.1, lp: 1000, vib: 14, vibRate: 7, attack: 0.08, delay: 0.75, dest: d });
  },
  yellBeep(pos) { if (!ok()) return; tone({ f: 880, f2: 1320, type: "square", len: 0.18, vol: 0.08, lp: 2500, dest: out(pos, 1, 30) }); },
};

// speech through the browser's own voices (Danish if one is installed)
let daVoice;
function pickVoice() { const v = speechSynthesis.getVoices(); daVoice = v.find((x) => /^da/i.test(x.lang)) || null; }
if (typeof speechSynthesis !== "undefined") { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
export function say(text, { pitch = 1, rate = 1, vol = 0.9 } = {}) {
  if (!soundOn || typeof speechSynthesis === "undefined") return;
  try { const u = new SpeechSynthesisUtterance(text); u.lang = "da-DK"; if (daVoice) u.voice = daVoice; u.pitch = pitch; u.rate = rate; u.volume = vol; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
}

// recorded voice lines (assets/voices) replace the browser's speech when they exist
const voiceRaw = {}, voiceBuf = {};
let voiceNow = null;
fetch("./assets/voices/voices.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).then((m) => {
  for (const [id, v] of Object.entries(m.lines || {})) fetch(`./assets/voices/${id}.wav?v=${v.v || v}`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => { if (b) { voiceRaw[id] = b; decodeVoices(); } }).catch(() => {});
}).catch(() => {});
function decodeVoices() { if (!ctx) return; for (const id of Object.keys(voiceRaw)) { const b = voiceRaw[id]; delete voiceRaw[id]; ctx.decodeAudioData(b).then((x) => { voiceBuf[id] = x; }).catch(() => {}); } }
export const hasLine = (id) => !!voiceBuf[id];
// play line `id` from VOICE_LINES; pos [x, z] places it in the room, rate makes it a bit higher/faster or deeper/slower,
// text replaces the spoken fallback
export function line(id, { pos, text, rate = 1 } = {}) {
  const b = voiceBuf[id];
  if (b) {
    if (!ok()) return;
    try { voiceNow?.stop(); } catch (e) {}
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.connect(out(pos, 1.5, 30)); s.start(); voiceNow = s;
    return;
  }
  const L = VOICE_LINES.find((x) => x.id === id);
  if (L && L.tts) say(text || L.text, L.tts);
}

// ---------------------------------------------------------------- background music, written as a small step sequencer
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
const music = { mode: "off", tension: 0, next: 0, step: 0 };
export function setMusic(mode) { if (music.mode !== mode) { music.mode = mode; music.step = 0; if (ctx) music.next = ctx.currentTime + 0.1; } }
export function setTension(v) { music.tension += (v - music.tension) * 0.05; }
const HUB = { bpm: 92, chords: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]], roots: [38, 43, 36, 45], scale: [72, 74, 76, 79, 81, 84] };
const EXAM = { chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], roots: [45, 41, 38, 40] };
function scheduleMusic() {
  if (!ctx || music.mode === "off" || ctx.state !== "running") return;
  if (music.next < ctx.currentTime) music.next = ctx.currentTime + 0.05;
  while (music.next < ctx.currentTime + 0.25) { playStep(music.step, music.next - ctx.currentTime); const bpm = music.mode === "hub" ? HUB.bpm : 100 + music.tension * 50; music.next += 60 / bpm / 2; music.step++; }
}
function playStep(s, delay) {
  const bar = Math.floor(s / 8) % 4, beat = s % 8, d = musicBus;
  if (music.mode === "hub") {
    if (beat === 0) HUB.chords[bar].forEach((m) => tone({ f: midi(m), type: "triangle", len: 2.4, vol: 0.035, attack: 0.15, delay, dest: d }));
    if (beat === 0 || beat === 4) tone({ f: midi(HUB.roots[bar]), type: "triangle", len: 0.5, vol: 0.16, delay, dest: d });
    if (beat === 6) tone({ f: midi(HUB.roots[bar] + 7), type: "triangle", len: 0.25, vol: 0.1, delay, dest: d });
    if (beat % 2 === 1) noise({ len: 0.04, vol: 0.025, type: "highpass", f: 7000, delay, dest: d });
    if (Math.random() < 0.42) tone({ f: midi(HUB.scale[Math.floor(Math.random() * HUB.scale.length)]), type: "square", len: 0.22, vol: 0.03, lp: 1600, delay, dest: d });
  } else {
    const T = music.tension, root = EXAM.roots[bar];
    if (beat === 0) EXAM.chords[bar].forEach((m) => tone({ f: midi(m - 12), type: "sawtooth", len: 2.6, vol: 0.02 + T * 0.015, lp: 500 + T * 900, attack: 0.3, delay, dest: d }));
    tone({ f: midi(root + [0, 12, 7, 12][beat % 4]), type: "triangle", len: 0.14, vol: 0.09, delay, dest: d });
    if (beat % 2 === 0) noise({ len: 0.025, vol: 0.06, type: "highpass", f: beat % 4 === 0 ? 3000 : 5000, delay, dest: d }); // the clock ticking
    if (T > 0.35 && beat % 2 === 1) tone({ f: midi(root + 24 + (beat % 4 === 1 ? 3 : 7)), type: "sawtooth", len: 0.12, vol: 0.02 + T * 0.03, lp: 2200, delay, dest: d });
    if (T > 0.7 && beat % 4 === 0) tone({ f: 55, f2: 40, len: 0.18, vol: 0.25, delay, dest: d });
  }
}
