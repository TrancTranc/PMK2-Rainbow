// SPDX-License-Identifier: GPL-3.0-only
// Rainbow mode (firmware/src/kid.c) in the browser build, in Node.
//   node web/emu/kid_test.mjs build/emu/felucca.wasm [OUT_DIR]
// Checks: it is on from power-up (the hello, then the friend's name in the band), a key sounds and shows its letter in the bubble,
// PRESETS changes the friend (the band), every friend sounds at about the same level, MASTER is capped, PLAY starts
// the beat, the top row's tapped effects (and that a key after the tap still sounds), the staff, the grown-ups' VOLUME and the limiter,
// the SOUND LAB, MY BEAT, MY DRUMS, MY FRIEND, 21 beats on SEQ, REC's skies, and HOME + SAVE held 3 s leaves for the full Felucca. With OUT_DIR, a screenshot of each step (.ppm).
import fs from "fs";

const wasmPath = process.argv[2] || "build/emu/felucca.wasm", outDir = process.argv[3];
const B = { FX: 0, SCL: 1, ENV: 2, LFO: 3, EDIT: 4, GLO: 5, HOME: 6, SAVE: 7, ARP: 8, SEQ: 9, PLAY: 10, REC: 11, OCTDN: 12, OCTUP: 13 };
const EN = { SELECT: 0, ALGO: 1, PRESETS: 2, K1: 3, K2: 4, K3: 5, K4: 6 };
let fails = 0;
const check = (what, ok) => { console.log(`kid: ${what.padEnd(76)} ${ok ? "ok" : "FAIL"}`); if (!ok) fails++; };

const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasmPath), {});
const raw = instance.exports, mem = raw.memory;
// ALGORITHM turns inside one of the menu's places (kid_menu.c). The tests from before there was a menu count its steps along
// one line, as the dial used to go: a step that crosses into another place goes there by HOME and the place's key
const LINE = [12, 11, 10, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9], PLACE = (m) => m === 11 || m >= 13 ? 2 : m >= 4 && m <= 9 ? 1 : 0;
const where = () => { const v = raw.web_kid_mode(); return { m: (v >> 8) & 1 ? raw.web_kid_loops() & 1 ? 14 : 13 : (raw.web_kid_drums(0) >> 21) & 1 ? 15 : v & 255, wr: (v >> 8) & 1, busy: (v >> 9) & 1, menu: (v >> 10) & 1, sel: (v >> 12) & 3, strip: (v >> 16) & 1 }; };
let heldButtons = 0;
const ORDER = [[12, 10, 0, 1, 2, 3], [4, 5, 6, 7, 8, 9], [15, 11, 14, 13]];
function goMode(m) {
  if (PLACE(where().m) !== PLACE(m)) {
    raw.web_buttons(1 << 6); render(60); raw.web_buttons(0); render(60);
    raw.web_keys(1 << [7, 9, 11][PLACE(m)]); render(60); raw.web_keys(0); render(60);
  }
  const o = ORDER[PLACE(m)];
  for (let i = 0; i < 6 && where().m !== m; i++) { raw.web_enc(1, Math.sign(o.indexOf(m) - o.indexOf(where().m))); render(40); }
}
const ex = { ...raw,
  web_buttons: (b) => { heldButtons = b; raw.web_buttons(b); },
  web_enc: (role, n) => {
    const w = where();
    if (role !== 1 || heldButtons || w.wr || w.busy || w.menu) return raw.web_enc(role, n);
    const at = LINE.indexOf(w.m), to = LINE[Math.max(0, Math.min(LINE.length - 1, at + Math.sign(n)))];
    if (PLACE(to) === PLACE(w.m) && Math.abs(ORDER[PLACE(to)].indexOf(to) - ORDER[PLACE(to)].indexOf(w.m)) === 1) return raw.web_enc(role, n);
    if (to !== w.m) goMode(to);
  } };
ex._initialize();
ex.web_nor_erase();
ex.web_boot();
ex.web_master(1023);
let peak = 0;
const render = (ms) => {
  const n = Math.round(ms * 44.1);
  for (let k = 0; k < n; k += 128) {
    const m = Math.min(128, n - k);
    ex.web_render(m);
    const l = new Float32Array(mem.buffer, ex.web_out_l(), m), r = new Float32Array(mem.buffer, ex.web_out_r(), m);
    for (let i = 0; i < m; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
  }
};
const px = (x, y) => { const v = new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240)[y * 240 + x]; return ((v & 255) << 8) | (v >> 8); };
const band = () => { const fb = new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240); return fb.slice(190 * 240, 236 * 240).join(","); };
const shot = (name) => {
  if (!outDir) return;
  const fb = new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240), b = Buffer.alloc(240 * 240 * 3);
  for (let i = 0; i < fb.length; i++) {
    const v = ((fb[i] & 255) << 8) | (fb[i] >> 8);
    b[i * 3] = (v >> 11) << 3; b[i * 3 + 1] = ((v >> 5) & 63) << 2; b[i * 3 + 2] = (v & 31) << 3;
  }
  fs.writeFileSync(`${outDir}/kid_${name}.ppm`, Buffer.concat([Buffer.from("P6 240 240 255\n"), b]));
};
const WHITE = 0xFFFF;
const NF = 104;                                                              // the friends (kid_art.h KID_N), the secret one last
const NFP = NF - 1;                                                          // (the ones PRESETS shows before the 50 stars)
const KID_Y = (step) => 54 - 3 * step;
const FXB = [B.FX, B.SCL, B.ENV, B.LFO, B.EDIT, B.GLO];

ex.web_kid_view(0);                                                          // (SAVE opens the one of LOOPS and WRITE used last, at first
                                                                             // LOOPS: the tests from before there was one want WRITE)
render(1200);
shot("hello");
const hiRed = () => { for (let y = 10; y < 100; y++) for (let x = 40; x < 120; x++) if (px(x, y) === 0xE9A8) return true; return false; };
check("on from power-up, with the hello (HI in rainbow letters: H red)", hiRed());
check("silent at rest", peak === 0);
check("1 FRIEND: SEQ is dark (it is lit where it picks a song or a lesson)", !((ex.web_lit_buttons() >> B.SEQ) & 1));

ex.web_keys(1 << 12);
render(200);
shot("key");
check(`a key sounds (peak ${peak.toFixed(3)}) and lights its LED`, peak > 0.05 && (ex.web_lit_keys() >> 12) & 1);
const F_GREEN = ((130 >> 3) << 11) | ((214 >> 2) << 5) | (56 >> 3);   // kid.c KID_NOTE_COL: F
const bandHas = (c) => { for (let y = 186; y < 240; y++) for (let x = 0; x < 240; x++) if (px(x, y) === c) return true; return false; };
check("its letter shows big in the band, in its colour (F green)", bandHas(F_GREEN));
ex.web_keys(0);
render(1200);
check("let go: the letter goes", !bandHas(F_GREEN));
check("the key ended the hello: the friend's name in the band", !hiRed() && new Set(band().split(",")).size >= 3);
const name0 = band();

ex.web_enc(EN.PRESETS, 1);
render(1700);
shot("friend2");
check("PRESETS: another friend (the band shows its name)", band() !== name0);

// the staff: a clef and five lines come in when the child plays, the notes are coloured heads, a chord is stacked, the octave
// is marked (8VA), and it goes after about 6 s of quiet
{
  const INK = ((52 >> 3) << 11) | ((26 >> 2) << 5) | (58 >> 3);               // kid.c KID_INK
  const col = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
  const C_RED = col(236, 40, 52), A_PUR = col(146, 84, 226), F_GR = col(130, 214, 56), G_TEAL = col(30, 176, 150);
  const lines = () => px(150, 24) === INK && px(150, 36) === INK && px(150, 48) === INK;
  const press = (k, ms = 120) => { ex.web_keys(1 << k); render(ms); ex.web_keys(0); render(250); };
  render(7000);
  check("no staff while nobody is playing", !lines());
  press(12);                                                                   // F4: step 3, on the second space
  shot("staff1");
  check("a key: the staff comes in (five lines)", lines() && px(14 + 6, 40) !== 0);
  check("its note is a head in the note's colour (F green) on the staff", px(56, KID_Y(3)) === F_GR);
  press(14);                                                                   // G4
  check("the next key writes the next head to its right (G teal)", px(77, KID_Y(4)) === G_TEAL && px(56, KID_Y(3)) === F_GR);
  ex.web_enc(EN.ALGO, 3); render(100);
  press(12);                                                                   // F4 with CHORD: F A C stacked
  shot("staff2");
  check("a chord is stacked (F, A and C in their colours)", px(98, KID_Y(3)) === F_GR && px(98, KID_Y(5)) === A_PUR && px(98, KID_Y(7)) === C_RED);
  ex.web_enc(EN.ALGO, -3); render(100);
  press(0);                                                                    // F3: step -4, a ledger line under the staff
  check("a low note has its ledger lines (C4 below the staff)", px(125, KID_Y(0)) === INK && px(125, KID_Y(-2)) === INK && px(125, KID_Y(-4)) === INK);
  ex.web_buttons(1 << B.OCTUP); render(60); ex.web_buttons(0); render(250);
  press(12);
  shot("staff3");
  let mark = false;
  for (let y = 7; y < 16; y++) for (let x = 31; x < 50; x++) if (px(x, y) === INK) mark = true;
  check("an octave up: 8VA is written over the staff", mark);
  ex.web_buttons(1 << B.OCTDN); render(60); ex.web_buttons(0); render(250);
  render(6500);
  check("after about 6 s of quiet the staff goes", !lines());
  press(14);
  check("and starts again from the left when playing again", lines() && px(56, KID_Y(4)) === G_TEAL && px(77, KID_Y(4)) !== G_TEAL);
  render(6500);
  // a black key alone sits on its own letter's line with a flat (Eb on the E line), in a chord where the chord spells it
  // (C D# G: C, E flat, G); G# B D# keeps its sharps
  const EB = col(255, 184, 30);                                               // KID_NOTE_COL: Eb
  const fx = (ex.web_kid_adv() - 6) >> 1;                                      // (a kana build: the flat 1 px further right)
  const chordKeys = (ks) => { ex.web_keys(ks.reduce((m, k) => m | 1 << k, 0)); render(120); ex.web_keys(0); render(250); };
  press(10);                                                                   // D#4 / Eb4
  shot("staff_flat");
  check("a black key alone: Eb on the E line, a flat beside it", px(56, KID_Y(2)) === EB && px(45 + fx, KID_Y(2) - 5) === INK && px(47 + fx, KID_Y(2) - 3) !== INK);
  chordKeys([7, 10, 14]);                                                      // C4 D#4 G4
  check("C D# G: C, E flat, G (no sharp on the D line)", px(77, KID_Y(0)) === C_RED && px(77, KID_Y(2)) === EB && px(77, KID_Y(4)) === G_TEAL && px(66 + fx, KID_Y(2) - 5) === INK && px(65, KID_Y(1) + 1) !== INK);
  chordKeys([3, 6, 10]);                                                       // G#3 B3 D#4
  check("G# B D#: D sharp on the D line, a sharp beside it", px(98, KID_Y(1)) === EB && px(87, KID_Y(1) - 3) === INK && px(98, KID_Y(2)) !== EB);
  render(6500);
}

// note values (by how long a key is held, against the beat): a tap a sixteenth (a stem, two flags), about a beat a
// quarter (a stem, a filled head), two beats a half (an open head), longer a whole (an open head, no stem)
{
  const INK = ((52 >> 3) << 11) | ((26 >> 2) << 5) | (58 >> 3);
  render(7000);
  const hold = (k, ms) => { ex.web_keys(1 << k); render(ms); ex.web_keys(0); render(250); };
  hold(12, 90);                                                                // F4 (step 3), slot 0
  hold(12, 540);                                                               // slot 1 (DANCE: a beat is 536 ms)
  hold(12, 1150);                                                              // slot 2
  hold(12, 1900);                                                              // slot 3
  shot("values");
  const y = KID_Y(3), stem = (cx) => px(cx + 4, y - 12) === INK;
  const flags = (cx) => { let n = 0; for (let yy = y - 21; yy < y - 6; yy++) if ((yy - 24) % 6 && px(cx + 6, yy) === INK) n++; return n; };
  check(`a tap: a sixteenth (a stem and two flags: ${flags(56)} flag rows)`, stem(56) && flags(56) >= 4);
  check("about a beat: a quarter (a stem, no flag, a filled head)", stem(77) && flags(77) === 0 && px(77, y) !== WHITE);
  check("about two beats: a half (a stem, an open head)", stem(98) && px(98, y) === WHITE);
  check("longer: a whole (an open head, no stem)", !stem(119) && px(119, y) === WHITE);
  ex.web_keys(1 << 14); render(700);
  const q = px(140, KID_Y(4)) !== WHITE;
  render(800);
  check("held, the note grows as it is held (a quarter, then a half)", q && px(140, KID_Y(4)) === WHITE);
  ex.web_keys(0); render(7000);
}

// every friend sounds, and about as loud as the others: loudness (the energy over a phrase, the lows filtered out as the
// ear hears them, about), not peaks: a pluck and an organ with the same peak are far apart to the ear
ex.web_kid_stars_set(50);                                                    // (every friend is open for these two loops)
const levels = [], peaks = [];
for (let f = 0; f < NF; f++) {
  let e = 0, n = 0, px = 0, py = 0;
  peak = 0;
  for (const k of [12, 14, 16]) {
    ex.web_keys(1 << k);
    for (let ms = 0; ms < 650; ms += 2.9) {
      if (ms >= 500) ex.web_keys(0);
      ex.web_render(128);
      const l = new Float32Array(mem.buffer, ex.web_out_l(), 128);
      for (let i = 0; i < 128; i++) { const y = 0.985 * (py + l[i] - px); px = l[i]; py = y; e += y * y; n++; peak = Math.max(peak, Math.abs(l[i])); }
    }
  }
  levels.push(10 * Math.log10(e / n + 1e-20));
  peaks.push(peak);
  ex.web_enc(EN.PRESETS, 1);
  render(400);
}
const lo = Math.min(...levels), hi = Math.max(...levels), pmin = Math.min(...peaks), pmax = Math.max(...peaks);
check(`all ${NF} friends sound, alike to the ear (within ${(hi - lo).toFixed(1)} dB; peaks ${pmin.toFixed(3)} .. ${pmax.toFixed(3)})`, pmin > 0.04 && hi - lo < 7);
// TALKING: ROBOT says each key's letter at the key's pitch (Plaits' speech, kid_talk.c): C says C,
// D says D (a black key: its flat's letter, as the band spells it: C# is Db and says D). Only in English, with C D E (not DO RE MI), and only ROBOT
{
  const ROBOT = 18, talk = () => ex.web_kid_talk();
  const lang = (talk() >> 8) & 1;
  ex.web_kid_friend_set(ROBOT); render(1200);
  const say = (k) => { ex.web_keys(1 << k); render(100); const t = talk(); ex.web_keys(0); render(1500); return t; };
  const c = say(7), cs = say(8), d = say(9), b = say(18), after = talk();
  if (lang)
    check(`TALKING: a translated build's ROBOT doesn't talk (${c.toString(16)})`, (c & 3) === 0);
  else {
    check(`TALKING: ROBOT says C on C (${c.toString(16)}), D on C#, Db (${cs.toString(16)}), D on D (${d.toString(16)}), B on B (${b.toString(16)}), and it ends (${after & 1})`,
          (c & 3) === 3 && (c >> 4 & 15) === 0 && (cs & 3) === 3 && (cs >> 4 & 15) === 1 && (d & 3) === 3 && (d >> 4 & 15) === 1 &&
          (b & 3) === 3 && (b >> 4 & 15) === 6 && (after & 1) === 0);
    ex.web_buttons(1 << B.HOME); render(1300); ex.web_enc(EN.K2, 1); render(200); ex.web_buttons(0); render(2600);
    const dr = say(7);
    ex.web_buttons(1 << B.HOME); render(1300); ex.web_enc(EN.K2, 1); render(200); ex.web_buttons(0); render(2600);
    ex.web_kid_friend_set(0); render(1200);
    const duck = say(7);
    check(`..not with DO RE MI (${dr.toString(16)}), nor for another friend (${duck.toString(16)})`, (dr & 3) === 0 && (duck & 3) === 0);
  }
  ex.web_kid_friend_set(0); render(2500);
}
// EXPANSION PACKS: each pack (tools/make_pack.py, build/packs) copied into a user slot is more friends after the
// built-in ones: PRESETS reaches them, each shows its picture and its name, sings, and they go when the pack is taken away
for (const pid of fs.readdirSync(new URL("../../tools/packs/", import.meta.url)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort()) {
  const packFile = new URL(`../../build/packs/${pid}.rbpk`, import.meta.url);
  if (!fs.existsSync(packFile)) check(`EXPANSION PACKS: build/packs/${pid}.rbpk (tools/make_pack.py ${pid})`, false);
  else {
    const pk = fs.readFileSync(packFile), at = ex.web_kid_pack_at(2), nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size());
    const npk = pk.readUInt32LE(8);
    nor.set(pk, at); ex.web_kid_pack_scan();
    check(`EXPANSION PACKS: the ${pid} pack adds its ${npk} friends (${ex.web_kid_nf()} in all)`, ex.web_kid_nf() === NF + npk);
    ex.web_kid_friend_set(NF - 1); render(1200);                                // (the stars are all won here: the
    ex.web_enc(EN.PRESETS, 1); render(1500);                                     //  secret friend is the last built-in one)
    const name = () => { let t = ""; for (let i = 0; i < 24; i++) { const c = ex.web_kid_name(i); if (!c) break; t += String.fromCharCode(c); } return t; };
    const first = ex.web_kid_friend(), nm = name();
    check(`..PRESETS after the last built-in friend: the pack's first, ${nm} (friend ${first})`, first === NF && nm.length > 0 && nm !== "NEW FRIEND");
    const box = () => { const fb = new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240); let n = 0; for (let y = 60; y < 186; y++) for (let x = 40; x < 200; x++) n += fb[y * 240 + x] !== fb[60 * 240 + 4] ? 1 : 0; return n; };
    check(`..and its picture is drawn (${box()} px)`, box() > 1500);
    const sung = [];
    for (let f = NF; f < NF + npk; f++) {
      ex.web_kid_friend_set(f); render(1200);
      ex.web_keys(1 << 12); let seen = 0;
      for (let t = 0; t < 300; t += 20) { render(20); seen |= ex.web_kid_singing(); }
      ex.web_keys(0); render(1300);
      if (!seen) sung.push(f);
    }
    check(`..each one sings with its mouth or its notes (${sung.join(" ") || "every one"})`, sung.length === 0);
    ex.web_kid_friend_set(NF + 1); render(400);
    nor.fill(0xff, at, at + 512); ex.web_kid_pack_scan(); render(400);
    check(`..taken away: ${ex.web_kid_nf()} friends again, and the friend is back to DUCKY (${ex.web_kid_friend()})`, ex.web_kid_nf() === NF && ex.web_kid_friend() === 0);
    ex.web_kid_friend_set(0); render(1500);
  }
}
check("MASTER all the way up stays at about half (no friend peaks over 0.3)", pmax < 0.3);

// NOTE NAMES: HOME held 1 s, then KNOB 2: DO RE MI instead of C D E (u/Competitive_Tank_150), and back; KNOB 2 alone is
// still day and night
{
  const txt = () => { let t = ""; for (let i = 0; i < 24; i++) { const c = ex.web_kid_txt(i); if (!c) break; t += String.fromCharCode(c); } return t; };
  const say = (keys) => { ex.web_keys(keys); render(200); const t = txt(); ex.web_keys(0); render(1200); return t; };
  const n0 = ex.web_kid_knobs() >> 16 & 255, first = say(1 << 9);   // (C D E to start; DO RE MI in a build that says so)
  const doremi = first !== "D";                                  // (RE, or a translation's: レ)
  ex.web_buttons(1 << B.HOME); render(1300); ex.web_enc(EN.K2, 1); render(200); const said = txt(); ex.web_buttons(0); render(2600);
  const d = say(1 << 9), ceg = say(1 << 7 | 1 << 11 | 1 << 14);
  check(`NOTE NAMES: D was ${first}; HOME held, KNOB 2: "${said}"; D is ${d}, C E G is ${ceg}, day and night unmoved`,
        first.length > 0 && said === (doremi ? "C D E" : "DO RE MI") && d === (doremi ? "D" : "RE") &&
        ceg === (doremi ? "C E G" : "DO MI SOL") && (ex.web_kid_knobs() >> 16 & 255) === n0);
  ex.web_buttons(1 << B.HOME); render(1300); ex.web_enc(EN.K2, 1); render(200); ex.web_buttons(0); render(2600);
  check(`..and again: back to ${first} (D is ${say(1 << 9)})`, say(1 << 9) === first);
}
// STAFF: HOME held 1 s, then KNOB 1 left: no staff when a key plays; right: it comes back. KNOB 1 alone still sizes
{
  const INK = ((52 >> 3) << 11) | ((26 >> 2) << 5) | (58 >> 3);
  const lines = () => px(150, 24) === INK && px(150, 36) === INK && px(150, 48) === INK;
  const key = () => { render(7000); ex.web_keys(1 << 12); render(150); const l = lines(); ex.web_keys(0); render(300); return l; };
  const grown = (d) => { ex.web_buttons(1 << B.HOME); render(1300); ex.web_enc(EN.K1, d); render(200); ex.web_buttons(0); render(2600); };
  const on0 = key();
  grown(-1); const off = key();
  grown(1); const on1 = key();
  check(`STAFF: a key shows it (${on0}); HOME held, KNOB 1 left: none (${off}); right: back (${on1})`, on0 && !off && on1);
}
// KEY: HOME held 1 s, then SELECT: the band says KEY and the key's name, and every tuned note moves with it (a capo: the
// letters stay on their keys); SELECT alone still sets the beat's speed
{
  const txt = () => { let t = ""; for (let i = 0; i < 24; i++) { const c = ex.web_kid_txt(i); if (!c) break; t += String.fromCharCode(c); } return t; };
  const sounds = () => { render(2000); ex.web_keys(1 << 7); render(150); const n = ex.web_gate_note(0); ex.web_keys(0); render(400); return n; };
  const grown = (d) => { ex.web_buttons(1 << B.HOME); render(1300); ex.web_enc(EN.SELECT, d); render(200); const t = txt(); shot(`key${d}`); ex.web_buttons(0); render(2600); return t; };
  const c0 = sounds(), up = grown(2), d = sounds(), down = grown(-2), c1 = sounds();
  check(`KEY: C sounds ${c0}; HOME held, SELECT +2: "${up}", it sounds ${d}; -2: "${down}", ${c1}`,
        c0 > 0 && d === c0 + 2 && c1 === c0 && up.length > 2 && down.length > 2 && up !== down);
  const b = grown(-1), bn = sounds(); grown(1);
  check(`..and one under C: "${b}", half an octave at most (${bn}, from ${c0})`, bn === c0 - 1);
}
// SINGING (Josh's idea): every friend shows it sings, its mouth opening, or, with no mouth to open (a rocket, a train, a
// mask, a mouth open wide already), music notes rising from its head
{
  const none = [];
  for (let f = 0; f < NF; f++) {
    ex.web_kid_friend_set(f); render(1200);
    ex.web_keys(1 << 12); let seen = 0;
    for (let t = 0; t < 300; t += 20) { render(20); seen |= ex.web_kid_singing(); }
    ex.web_keys(0); render(1300);
    const still = ex.web_kid_singing();
    if (!seen || still) none.push(f);
  }
  check(`SINGING: all ${NF} friends open their mouths or send notes up while they sing, and stop after (${none.join(" ") || "every one"})`, none.length === 0);
  ex.web_kid_friend_set(0); render(2500);
}
// THE DANCE SQUAD's own moves: Wobble jiggles after a note, Pom-Pom hops much higher, Boombox thumps (wider) on a note,
// Stretch is tall for a high key and short for a low one, the Queen Butterfly's sparkles glint by themselves
{
  const box = () => { const b = ex.web_kid_box(); return { y: b & 255, h: (b >> 8) & 255, w: (b >> 16) & 255, wig: b >>> 24 }; };
  const hopOf = (f) => {                                                      // how high it hops on a note
    ex.web_kid_friend_set(f); render(2500);
    const rest = box().y;
    let top = rest;
    ex.web_keys(1 << 12); for (let i = 0; i < 25; i++) { render(15); top = Math.min(top, box().y); }
    ex.web_keys(0); render(800);
    return rest - top;
  };
  const duck = hopOf(0), pom = hopOf(98);
  ex.web_kid_friend_set(95); render(2500);
  ex.web_keys(1 << 12); render(60); const jig = box().wig; ex.web_keys(0); render(1500); const still = box().wig;
  ex.web_kid_friend_set(97); render(2500);
  const w0 = box().w; ex.web_keys(1 << 12); render(30); const w1 = box().w; ex.web_keys(0); render(800);
  ex.web_kid_friend_set(99); render(2500);
  const h0 = box().h;
  ex.web_keys(1 << 26); render(400); const hi = box().h; ex.web_keys(0); render(800);
  ex.web_keys(1 << 0); render(400); const lo = box().h; ex.web_keys(0); render(1500); const back = box().h;
  ex.web_kid_friend_set(96); render(2500);
  const snap = () => new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240).slice(0, 182 * 240);
  const a = snap(); render(600); const b = snap();
  let glint = 0; for (let i = 0; i < a.length; i++) glint += a[i] !== b[i];
  check(`DANCE SQUAD: Pom-Pom hops ${pom} px (Ducky ${duck}); Wobble jiggles (${jig}, then ${still}); Boombox thumps (${w0} -> ${w1} wide)`,
        pom > duck * 1.5 && jig > 0 && still === 0 && w1 > w0);
  check(`..Stretch: ${hi} tall for a high key, ${lo} for a low one, ${back} let go (${h0} at rest); the Queen Butterfly glints (${glint} px)`,
        hi > h0 * 1.2 && lo < h0 * 0.8 && back === h0 && glint > 200);
  ex.web_kid_friend_set(0); render(2500);
}
// FACES: every few seconds a friend blinks (its eyes close: the screen changes there, and back); its smile opens while it
// sings and shuts when it stops; a drum friend's stays shut; the Firefly's light glows brighter and back
{
  const face = () => { const f = ex.web_kid_face(); return { blink: f & 255, mouth: (f >> 8) & 255, glow: f >> 16 }; };
  ex.web_kid_friend_set(3); render(2500);                                     // (the Axolotl: two eyes and a smile)
  let blinks = 0, was = 0, changed = 0;
  const still = new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240).slice(0, 182 * 240);
  for (let i = 0; i < 400; i++) {
    render(20);
    const b = face().blink;
    if (b && !was) {
      blinks++;
      const now = new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240);
      for (let k = 0; k < still.length; k++) changed += now[k] !== still[k];
    }
    was = b;
  }
  ex.web_keys(1 << 12); render(200); const sing = face().mouth; ex.web_keys(0); render(1200); const shut = face().mouth;
  ex.web_kid_friend_set(12); render(2500);                                    // (Scissors: a drum friend)
  ex.web_keys(1 << 12); render(200); const drum = face().mouth; ex.web_keys(0); render(800);
  ex.web_kid_friend_set(84); render(1500);                                    // (the Firefly)
  const glows = new Set(); for (let i = 0; i < 20; i++) { render(100); glows.add(face().glow); }
  check(`FACES: ${blinks} blinks in 8 s (the eyes change ${changed} px); the smile opens to sing (${sing}), shuts after (${shut}); a drum friend's stays shut (${drum})`,
        blinks >= 2 && changed > 10 && sing >= 3 && shut === 0 && drum === 0);
  check(`..the Firefly's light glows brighter and back (${glows.size} levels)`, glows.size > 5);
  ex.web_kid_friend_set(0); render(2500);
}
// LOW BATTERY: at the band's top right only when low: one bar, a red bar; none, an empty battery blinking red. Two bars
// or more, or USB power: nothing there
{
  const col = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
  const INK = col(52, 26, 58), RED = col(236, 52, 64), WHITE = 0xFFFF;
  const corner = () => { const s = new Set(); for (let x = 210; x < 238; x++) for (let y = 191; y < 198; y++) s.add(px(x, y)); return s; };   // (under the band's darker top strip: one colour when clear)
  const at = (adc) => { ex.web_batt(adc); render(400); };
  render(4000);
  at(620); const full = corner();
  at(570); const two = corner();
  at(540); const one = [px(219, 192), px(223, 192), px(216, 192)];
  at(500); const rims = new Set(); for (let i = 0; i < 6; i++) { render(250); rims.add(px(216, 192)); }
  const empty = px(219, 192);
  ex.web_usb_power(1); render(400); const usb = corner(); ex.web_usb_power(0);
  ex.web_batt(620); render(400);
  check(`LOW BATTERY: nothing at full (${full.size} colour), two bars (${two.size}) or on USB (${usb.size}); one bar: a red bar`,
        full.size === 1 && two.size === 1 && usb.size === 1 && one[0] === RED && one[1] === WHITE && one[2] === INK);
  check(`..none: an empty battery, its outline blinking red (${rims.size} colours)`, empty === WHITE && rims.has(RED) && rims.has(INK));
  // ..whatever the friend's name: a long one (ELEPHANT; LUCCIOLA in Italian) moves over or goes a size smaller
  ex.web_batt(540);
  const hidden = [];
  for (let f = 0; f < NF; f++) { ex.web_kid_friend_set(f); render(60); if (px(219, 192) !== RED) hidden.push(f); }
  ex.web_batt(620); ex.web_kid_friend_set(0); render(400);
  check(`..with every friend's name in the band (hidden by ${hidden.length ? hidden.join(", ") : "none"})`, hidden.length === 0);
}
// ALGORITHM's card: a few words on how the mode plays, in the staff's panel, until a key (or 7 s)
ex.web_enc(EN.ALGO, 1); render(300);
const card1 = ex.web_kid_card();
ex.web_keys(1 << 7); render(150); ex.web_keys(0); render(300);
const card2 = ex.web_kid_card();
ex.web_enc(EN.ALGO, -1); render(300);
const card3 = ex.web_kid_card(); render(7500);
check(`ALGORITHM: its card shows (${card1}), goes at a key (${card2}), and after 7 s (${ex.web_kid_card()})`,
      card1 === 2 && card2 === 0 && card3 === 1 && ex.web_kid_card() === 0);
// 3 FRIENDS: every friend sings the whole chord, the mono ones too (their legato is for 1 FRIEND); a drum friend, one drum
const DRUMS = new Set([12, 46, 47, 48, 49, 90, 97]), thin = [], chordLv = [];
ex.web_enc(EN.ALGO, 3); render(100);
for (let f = 0; f < NF; f++) {
  const fr = ex.web_kid_friend();
  ex.web_keys(1 << 12); render(120);
  const v = ex.web_voices(0);
  ex.web_keys(0); render(500);
  if (!DRUMS.has(fr) && v < 3) thin.push(`${fr}:${v}`);
  ex.web_enc(EN.PRESETS, 1); render(400);
}
check(`3 FRIENDS: every friend sings three notes${thin.length ? " (not: " + thin.join(" ") + ")" : ""}`, thin.length === 0);
// .. and the chord is the major chord built on the key, white or black (to find the magic ones), not the key's chord in C
for (let i = 0; i < NF + 4 && ex.web_kid_friend() !== 0; i++) { ex.web_enc(EN.PRESETS, 1); render(150); }   // (DUCKY)
const pcsOf = (k) => { ex.web_keys(1 << k); render(120); const p = [0, 1, 2, 3].map((i) => ex.web_kb_chord(k, i)).filter((n) => n).map((n) => n % 12); ex.web_keys(0); render(400); return [...new Set(p)].sort((a, b) => a - b).join(" "); };
const dMaj = pcsOf(9), csMaj = pcsOf(8), aMaj = pcsOf(16);
check(`3 FRIENDS: D plays D major (D F# A: ${dMaj}), C# plays C# major (C# F G#: ${csMaj}), A plays A major (${aMaj})`,
      dMaj === "2 6 9" && csMaj === "1 5 8" && aMaj === "1 4 9");
ex.web_enc(EN.ALGO, -3); render(100);
ex.web_kid_stars_set(0);
ex.web_keys(1 << 12); render(120);
const mono1 = ex.web_voices(0);
ex.web_keys(0); render(500);
check("1 FRIEND: one note a key (a mono friend keeps its slide)", mono1 >= 1);

ex.web_buttons(1 << B.PLAY); render(60); ex.web_buttons(0); render(1500);
check("PLAY: the beat runs", ex.web_playing() === 1);
ex.web_buttons(1 << B.PLAY); render(60); ex.web_buttons(0); render(200);
check("PLAY again stops it", ex.web_playing() === 0);

// the top row: two effects a button. A tap: the first (its button lit, the band names it); the next tap: the second
// (its button blinking, the band names it); the next: off. Every one changes the sound of a held key
const FXN = ["HICCUP", "BACKWARDS", "SLEEPY", "SQUEAKY", "GIANT", "FREEZE", "BUZZ", "CAVE", "UNDERWATER", "MAGIC", "ROBOT", "RADIO"];
const tapB = (b) => { ex.web_buttons(1 << b); render(60); ex.web_buttons(0); render(120); };
{
  const txt = () => { let t = ""; for (let i = 0; i < 24; i++) { const c = ex.web_kid_txt(i); if (!c) break; t += String.fromCharCode(c); } return t; };
  const lit = (b) => (ex.web_lit_buttons() >> b) & 1;
  const blinks = (b) => { const s = new Set(); for (let i = 0; i < 8; i++) { render(70); s.add(lit(b)); } return s.size === 2; };
  let cyc = 0;
  for (let k = 0; k < 6; k++) {
    const b = FXB[k];
    tapB(b); const w1 = txt(), l1 = lit(b) && !blinks(b);
    tapB(b); const w2 = txt(), l2 = blinks(b);
    tapB(b); render(300); const off = !lit(b);
    if (l1 && l2 && off && w1 !== w2 && w1.length && w2.length) cyc++;
    render(1500);
  }
  check(`the top row: ${cyc} of 6 buttons go first effect (lit), second (blinking, another word), off`, cyc === 6);
  // each effect, on a held key, against the key alone
  let sig = 0;
  const listen = (b, taps) => {
    ex.web_keys(1 << 12); render(300);
    for (let i = 0; i < taps; i++) tapB(b);
    sig = 0;
    const n = Math.round(600 * 44.1);
    for (let k = 0; k < n; k += 128) {
      const m = Math.min(128, n - k); ex.web_render(m);
      const l = new Float32Array(mem.buffer, ex.web_out_l(), m);
      for (let i = 0; i < m; i++) sig = (sig * 31 + Math.round(l[i] * 30000)) % 1000000007;
    }
    const r = { sig, word: txt() };
    ex.web_keys(0);
    for (let i = taps; i < 3 && taps; i++) tapB(b);                          // (round to off again)
    render(2500);
    return r;
  };
  const plain = listen(B.FX, 0), changed = [];
  for (let e = 0; e < 12; e++) {
    const r = listen(FXB[e % 6], e < 6 ? 1 : 2);
    if (r.sig !== plain.sig && r.word !== plain.word) changed.push(FXN[e]);
  }
  check(`..all 12 change the sound of a held key and name themselves (${changed.length}: ${changed.join(" ")})`, changed.length === 12);
}

// an effect changes the friend's sound only: with the beat playing and no key, what is heard is the beat as it was
// (the same moment of a twin FM-1 with no effect on: the same samples, or near enough for ROBOT's held sample)
{
  const twin = async () => {
    const e = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
    e._initialize(); e.web_nor_erase(); e.web_boot(); e.web_master(1023);
    for (let k = 0; k < 2000; k++) e.web_render(128);
    e.web_keys(1 << 7); for (let k = 0; k < 10; k++) e.web_render(128); e.web_keys(0);
    for (let k = 0; k < 400; k++) e.web_render(128);
    return e;
  };
  const grab = (e, ms) => { const out = []; for (let k = 0; k < Math.round(ms * 44.1 / 128); k++) { e.web_render(128); out.push(...new Float32Array(e.memory.buffer, e.web_out_l(), 128)); } return out; };
  const tapE = (e, b) => { e.web_buttons(1 << b); for (let k = 0; k < 20; k++) e.web_render(128); e.web_buttons(0); for (let k = 0; k < 20; k++) e.web_render(128); };
  const bad = [], key = [];
  for (let eff = 0; eff < 12; eff++) {
    const a = await twin(), b = await twin();
    for (const e of [a, b]) { e.web_buttons(1 << B.PLAY); for (let k = 0; k < 20; k++) e.web_render(128); e.web_buttons(0); }
    for (let i = 0; i < (eff < 6 ? 1 : 2); i++) tapE(b, FXB[eff % 6]);
    for (let i = 0; i < (eff < 6 ? 1 : 2); i++) { for (let k = 0; k < 40; k++) a.web_render(128); }
    const x = grab(a, 1500), y = grab(b, 1500);
    let d = 0, e2 = 0; for (let i = 0; i < x.length; i++) { d += (x[i] - y[i]) ** 2; e2 += x[i] ** 2; }
    const rel = Math.sqrt(d / (e2 || 1));
    if (!(e2 > 0) || rel > 0.02) bad.push(`${FXN[eff]} ${rel.toFixed(3)}`);
    a.web_keys(1 << 14); b.web_keys(1 << 14);                               // .. and with a key, the effect is heard
    const xk = grab(a, 600), yk = grab(b, 600);
    let dk = 0, ek = 0; for (let i = 0; i < xk.length; i++) { dk += (xk[i] - yk[i]) ** 2; ek += xk[i] ** 2; }
    if (Math.sqrt(dk / (ek || 1)) < 0.05) key.push(FXN[eff]);
  }
  check(`EFFECTS on the friend only: the beat alone sounds as without them${bad.length ? " (not: " + bad.join(", ") + ")" : ""}`, bad.length === 0);
  check(`..and a key played over the beat is changed${key.length ? " (not: " + key.join(" ") + ")" : ""}`, key.length === 0);
}

// an effect stays on until it is tapped off or the FM-1 is switched off: not after a while (SLEEPY too), nor with
// another friend, another ALGORITHM, WRITE and back
{
  const lit = (b) => (ex.web_lit_buttons() >> b) & 1;
  tapB(B.ENV); render(6000);
  const sleepy = lit(B.ENV);
  ex.web_enc(EN.PRESETS, 1); render(800);
  ex.web_enc(EN.ALGO, 1); render(800); ex.web_enc(EN.ALGO, -1); render(800);
  tapB(B.SAVE); render(800); tapB(B.SAVE); render(800);
  const kept = lit(B.ENV);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const e3 = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
  e3._initialize();
  new Uint8Array(e3.memory.buffer, e3.web_nor(), e3.web_nor_size()).set(nor);
  e3.web_boot();
  for (let k = 0; k < 2000; k++) e3.web_render(128);
  const after = (e3.web_lit_buttons() >> B.ENV) & 1;
  tapB(B.ENV); tapB(B.ENV); render(300);
  ex.web_enc(EN.PRESETS, -1); render(1500);
  check(`..an effect stays on (SLEEPY after 6 s: ${sleepy}; after a friend, ALGORITHM and WRITE: ${kept}) and is off after a power-off (${after})`,
        sleepy === 1 && kept === 1 && after === 0);
}

// a key pressed after an effect was tapped on (the effect heard silence): the note must still sound. HICCUP, BUZZ,
// BACKWARDS, SLEEPY and FREEZE keep what they last heard, which in a silence is nothing, unless each new key sets them again
{
  const heard = (e) => {
    render(1500);
    const taps = e === null ? 0 : e < 6 ? 1 : 2;
    for (let i = 0; i < taps; i++) tapB(FXB[e % 6]);
    render(400);
    peak = 0;
    ex.web_keys(1 << 14); render(700);
    const p = peak;
    ex.web_keys(0); render(300);
    for (let i = taps; i < 3 && taps; i++) tapB(FXB[e % 6]);
    render(1500);
    return p;
  };
  const plain = heard(null);
  const quiet = [];
  for (let e = 0; e < 12; e++) { const p = heard(e); if (!(p > plain * 0.4)) quiet.push(`${FXN[e]} ${p.toFixed(3)}`); }
  check(`..tapped in a silence, then a key: the note sounds with every effect (${quiet.length ? "not: " + quiet.join(", ") : "of " + plain.toFixed(3)})`, quiet.length === 0);
}

// night (KNOB 2) still darkens all of it, the beat too: its own filter on the master now (fx.c dark_block)
{
  const hiOf = (ms) => { let e = 0, px = 0; const n = Math.round(ms * 44.1 / 128); for (let k = 0; k < n; k++) { ex.web_render(128); const l = new Float32Array(mem.buffer, ex.web_out_l(), 128); for (let i = 0; i < 128; i++) { e += (l[i] - px) ** 2; px = l[i]; } } return e; };
  tapB(B.PLAY); render(1000);
  const day = hiOf(2000);
  ex.web_enc(EN.K2, 8); render(1500);
  const night = hiOf(2000);
  ex.web_enc(EN.K2, -8); render(1500);
  tapB(B.PLAY); render(800);
  check(`NIGHT darkens the beat too (its highs ${(night / day).toFixed(2)} of the day's)`, night < day * 0.6);
}

// the grown-ups' VOLUME: HOME held 1 s opens it (VOLUME and its dots in the band), OCT- / OCT+ step it (eight steps),
// MASTER can go no higher, and the limiter's ceiling goes down with it
{
  const lvl = () => ex.web_master_q12();
  const capOf = { 1: 362, 2: 512, 3: 724, 4: 1024, 5: 1448, 6: 2048, 7: 2896, 8: 4080 };   // (the pot's top: 4080)
  const holdHome = () => { ex.web_buttons(1 << B.HOME); render(1300); };
  const step = (b) => { ex.web_buttons((1 << B.HOME) | (1 << b)); render(80); ex.web_buttons(1 << B.HOME); render(150); };
  render(2500);
  check("VOLUME 6 to begin with: MASTER all up gives 2048", lvl() === 2048);
  ex.web_buttons(1 << B.HOME); render(300);
  ex.web_buttons((1 << B.HOME) | (1 << B.OCTDN)); render(80); ex.web_buttons(0); render(300);
  check("..and let go it is the menu; HOME again closes it", where().menu === 1);
  ex.web_buttons(1 << B.HOME); render(60); ex.web_buttons(0); render(300);
  check("HOME held a short while: OCT- is still the size, the volume stays", lvl() === 2048);
  render(3500);
  const name = band();
  holdHome();
  check("HOME held 1 s: the band shows VOLUME", band() !== name);
  shot("volume");
  step(B.OCTDN);
  check("..OCT-: one step down (1448)", lvl() === 1448);
  step(B.OCTUP);
  step(B.OCTUP);
  check("..OCT+ twice: two up (2896)", lvl() === 2896);
  for (let i = 0; i < 9; i++) step(B.OCTUP);
  check("..the top step is the full MASTER (4080 at the pot's top), and no more", lvl() === 4080);
  for (let i = 0; i < 12; i++) step(B.OCTDN);
  check("..the bottom step is 362, and no less", lvl() === 362);
  ex.web_buttons(0);
  render(2600);
  check("HOME let go after VOLUME: no surprise friend, the name stays", band() === name);
  // the limiter: a chord over the beat at every step stays under its ceiling, and is not squashed by it
  ex.web_enc(EN.ALGO, 3); render(100);
  ex.web_buttons(1 << B.PLAY); render(60); ex.web_buttons(0); render(300);
  const peaks = [];
  for (let L = 1; L <= 8; L++) {
    render(2200);
    const cap = lvl(), lim = ex.web_lim_t();
    check(`VOLUME ${L}: MASTER ${cap}, the limiter's ceiling ${(lim / 65536).toFixed(3)}`, cap === capOf[L] && lim <= 18000 && lim >= 400);
    peak = 0;
    for (const ks of [[12, 14, 16], [5, 7, 9], [20, 22, 24]]) { ex.web_keys(ks.reduce((a, x) => a | (1 << x), 0)); render(500); ex.web_keys(0); render(200); }
    peaks.push(peak);
    if (lim < 18000)    // (at the full Felucca's ceiling its own limiter works as it always has: a fast attack, not instant)
      check(`VOLUME ${L}: a chord over the beat peaks at ${peak.toFixed(3)}, under the ceiling`, peak <= lim / 65536 * 1.08);
    ex.web_buttons(1 << B.HOME); render(1300);
    step(B.OCTUP);
    ex.web_buttons(0); render(2200);
  }
  check(`the levels rise with the steps (${peaks.map((p) => p.toFixed(2)).join(" ")})`, peaks.every((p, i) => !i || p >= peaks[i - 1] * 0.85));   // (the lowest steps sit at the limiter's ceiling: a few % either way with the timing)
  // an effect that raised the level (here the gain after MASTER, 8 times) is held to the ceiling, at the quietest step and the middle
  for (const L of [1, 4]) {
    ex.web_buttons(1 << B.HOME); render(1300);
    for (let i = 0; i < 8; i++) step(B.OCTDN);
    for (let i = 1; i < L; i++) step(B.OCTUP);
    ex.web_buttons(0); render(2200);
    const lim = ex.web_lim_t() / 65536;
    ex.web_boost_q12(8 * 4096); render(300);
    peak = 0;
    for (const ks of [[12, 14, 16], [5, 7, 9], [20, 22, 24]]) { ex.web_keys(ks.reduce((a, x) => a | (1 << x), 0)); render(500); ex.web_keys(0); render(200); }
    const hot = peak;
    ex.web_boost_q12(4096); render(300);
    check(`VOLUME ${L}, the level 8 times too high: the limiter holds it to ${hot.toFixed(3)} (ceiling ${lim.toFixed(3)})`, hot <= lim * 1.15);
  }
  ex.web_buttons(1 << B.PLAY); render(60); ex.web_buttons(0); render(300);
  ex.web_enc(EN.ALGO, -3); render(100);
  // back to 6, and kept over a power-off
  ex.web_buttons(1 << B.HOME); render(1300);
  for (let i = 0; i < 8; i++) step(B.OCTUP);
  for (let i = 0; i < 2; i++) step(B.OCTDN);
  ex.web_buttons(0); render(2200);
  check("VOLUME back to 6 (2048)", lvl() === 2048);
  ex.web_buttons(1 << B.HOME); render(1300);
  step(B.OCTDN); step(B.OCTDN);
  ex.web_buttons(0); render(2200);
  check("VOLUME 4 (1024)", lvl() === 1024);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const inst2 = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance, e2 = inst2.exports;
  e2._initialize();
  new Uint8Array(e2.memory.buffer, e2.web_nor(), e2.web_nor_size()).set(nor);
  e2.web_boot();
  e2.web_master(1023);
  for (let k = 0; k < 400; k++) e2.web_render(128);
  check("kept over a power-off: the next start has the same VOLUME (1024)", e2.web_master_q12() === 1024);
}

// the grown-ups' LOOK-ALIKES (u/ReallyLongLake): HOME held 1 s and PRESETS left shows original stand-ins for the friends drawn
// after TV and film characters (their own picture and name, the same sound), kept over a power-off with the VOLUME untouched;
// PRESETS right brings the look-alikes back. Every friend stays on PRESETS either way
{
  const f0 = ex.web_kid_friend(), go = (e, f) => { for (let i = 0; i < NF && e.web_kid_friend() !== f; i++) { e.web_enc(EN.PRESETS, 1); for (let k = 0; k < 10; k++) e.web_render(128); } for (let k = 0; k < 600; k++) e.web_render(128); };
  const fb = (e) => new Uint16Array(e.memory.buffer, e.web_screen(), 240 * 240).slice(190 * 240, 236 * 240).join(",");
  const tour = (e) => { const seen = new Set(); for (let i = 0; i < NFP + 4; i++) { e.web_enc(EN.PRESETS, 1); for (let k = 0; k < 40; k++) e.web_render(128); seen.add(e.web_kid_friend()); } return seen; };
  go(ex, 14);                                                                  // WEB HERO
  const name = band();
  ex.web_buttons(1 << B.HOME); render(1300);
  ex.web_enc(EN.PRESETS, -1); render(200);
  shot("lookalikes");
  const word = band();
  ex.web_buttons(0); render(2600);
  shot("standin");
  check("HOME held, PRESETS left: the band says so, then WEB HERO shows its stand-in's name", word !== name && band() !== name && band() !== word && ex.web_kid_friend() === 14);
  check(`..every friend is still on PRESETS (${NFP}, the secret one not yet)`, tour(ex).size === NFP);
  go(ex, 14);
  peak = 0; ex.web_keys(1 << 12); render(300); ex.web_keys(0); render(400);
  check(`..and the stand-in sings (the same sound, peak ${peak.toFixed(3)})`, peak > 0.02);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const e3 = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
  e3._initialize();
  new Uint8Array(e3.memory.buffer, e3.web_nor(), e3.web_nor_size()).set(nor);
  e3.web_boot(); e3.web_master(1023);
  for (let k = 0; k < 400; k++) e3.web_render(128);
  e3.web_keys(1); for (let k = 0; k < 40; k++) e3.web_render(128); e3.web_keys(0);
  for (let k = 0; k < 600; k++) e3.web_render(128);
  go(e3, 14);
  for (let k = 0; k < 1000; k++) e3.web_render(128);
  render(2900);
  check("kept over a power-off (the stand-in's name), and the VOLUME with it (1024)", fb(e3) === band() && e3.web_master_q12() === 1024);
  go(ex, 0);
  const duck = band();
  ex.web_buttons(1 << B.HOME); render(1300);
  ex.web_enc(EN.PRESETS, 1); render(200);
  ex.web_buttons(0); render(2600);
  check("a friend that is no look-alike is the same either way (DUCKY)", band() === duck);
  go(ex, 14);
  check("HOME held, PRESETS right: WEB HERO is back", band() === name);
  go(ex, f0);
  render(1500);
}

// keys held together: their letters in their colors and the chord's name (u/nutty_cartoon); ALGORITHM's modes:
// STRUM (u/veecheech: black keys pick a chord, white keys strum it), GUESS (an ear game, gentle) and FOLLOW (songs to learn,
// the next key lit) (u/nutty_cartoon)
{
  const col = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
  const C_RED = col(236, 40, 52), E_YEL = col(255, 218, 36), G_TEAL = col(30, 176, 150), B_PINK = col(242, 86, 176), D_OR = col(255, 140, 26);
  ex.web_kid_friend_set(0); render(1500);                                       // (a friend that plays notes: HOME's surprise
                                                                                 //  friend earlier is anyone, a drum one too)
  const tapb = (b) => { ex.web_buttons(1 << b); render(60); ex.web_buttons(0); render(250); };
  const algo = (d) => { ex.web_enc(EN.ALGO, d); render(200); };
  render(7000);
  ex.web_keys((1 << 7) | (1 << 11) | (1 << 14)); render(300);
  shot("chord");
  check("C, E and G together: their letters in their colors (C red, E yellow, G teal)", bandHas(C_RED) && bandHas(E_YEL) && bandHas(G_TEAL));
  const named = band();
  ex.web_keys(0); render(1200);
  ex.web_keys((1 << 9) | (1 << 12) | (1 << 16)); render(300);     // D F A: D minor
  check("another chord, another name (D F A)", band() !== named && bandHas(D_OR));
  ex.web_keys(0); render(1500);
  // spelled from the root: C D# G is C Eb G, C MINOR; Eb G Bb is Eb MAJOR, not D# MAJOR; a black key alone is Db Eb F# Ab Bb
  const txt = (f) => { let s = ""; for (let i = 0, c; (c = f(i)); i++) s += String.fromCharCode(c); return s; };
  const spelled = (keys) => { ex.web_keys(keys.reduce((m, k) => m | (1 << k), 0)); render(300); const s = `${txt(ex.web_kid_txt)} / ${txt(ex.web_kid_txt2)}`; ex.web_keys(0); render(1500); return s; };
  const cMin = spelled([7, 10, 14]), ebMaj = spelled([10, 14, 17]), gsMin = spelled([3, 6, 10]);
  // (a translated build has its own words and note names, so there only the flats and sharps are checked)
  const notes = (s) => s.split(" / ")[0].split(" ");
  if (!ex.web_kid_translated()) {
    check(`C D# G is spelled C Eb G (${cMin})`, cMin === "C Eb G / C MINOR");
    check(`Eb G Bb is Eb MAJOR (${ebMaj}); G# B D# keeps its sharps (${gsMin})`, ebMaj === "Eb G Bb / Eb MAJOR" && gsMin === "G# B D# / G# MINOR");
  } else {
    check(`C D# G is spelled with a flat (${cMin})`, /^[^b#]+ [^ #]+b [^b#]+$/.test(cMin.split(" / ")[0]));
    check(`Eb G Bb starts on a flat (${ebMaj}); G# B D# keeps its sharps (${gsMin})`, notes(ebMaj)[0].endsWith("b") && !ebMaj.includes("#") && notes(gsMin).filter((n) => n.endsWith("#")).length === 2);
  }
  ex.web_keys(1 << 10); render(200);
  check(`a black key alone: Eb (${txt(ex.web_kid_txt)})`, ex.web_kid_translated() ? txt(ex.web_kid_txt).endsWith("b") : txt(ex.web_kid_txt) === "Eb");
  ex.web_keys(0); render(1500);
  while (ex.web_kid_friend() === 12) { ex.web_enc(EN.PRESETS, 1); render(400); }   // (not SCISSORS: its keys are drums)
  render(1500);
  algo(1); algo(1);
  check("ALGORITHM two steps: STRUM", band() !== named);
  render(1600);
  peak = 0;
  ex.web_keys(1 << 15); render(250); ex.web_keys(0); render(100);              // G#: the G chord
  shot("strum");
  check("STRUM: a black key picks its chord (G: G teal, B pink, D orange in the band)", bandHas(G_TEAL) && bandHas(B_PINK) && bandHas(D_OR));
  peak = 0;
  for (const k of [0, 2, 3, 5, 7, 9, 10, 12]) { ex.web_keys(1 << k); render(220); ex.web_keys(0); render(10); }
  check(`STRUM: the white keys strum it (peak ${peak.toFixed(3)})`, peak > 0.02);
  render(1500);
  algo(1);                                                                    // ACCORDION
  render(1600);
  const iconBand = band();
  check("ACCORDION: its picture in the band with the friend's name", iconBand !== named);
  ex.web_keys(1 << 8); render(300);                                           // C#: the C chord, held
  shot("accordion");
  check("ACCORDION: a black key plays its chord (C E G in the band)", bandHas(C_RED) && bandHas(E_YEL) && bandHas(G_TEAL));
  ex.web_keys(0); render(1200);
  {
    const PINK = col(242, 86, 176), ORNG = col(255, 140, 26), GRN = col(130, 214, 56), PURP = col(146, 84, 226);
    ex.web_keys(1 << 20); render(300);                                        // C#5: the second row, a jazz ninth
    shot("accordion9");
    check(`ACCORDION, the next row up: a ninth (C E B D, ${ex.web_voices(0)} voices, friend ${ex.web_kid_friend()})`,
          bandHas(C_RED) && bandHas(E_YEL) && bandHas(PINK) && !bandHas(G_TEAL) && ex.web_voices(0) >= 3);
    ex.web_keys(0); render(1200);
    ex.web_keys(1 << 25); render(300);                                        // F#5: fourths on F
    shot("accordion11");
    check("ACCORDION, the top key: fourths on F (F B E, and A where the engine has the voices)", bandHas(GRN) && bandHas(PINK) && bandHas(E_YEL));
    ex.web_keys(0); render(1200);
    // ARP in ACCORDION: once, SPARKLE TUNE (the chord steady on track 3, the tune arpeggiated); twice, SPARKLE ALL; three times, off
    const arp = () => { ex.web_buttons(1 << B.ARP); render(80); ex.web_buttons(0); render(150); };
    const words = band();
    arp();
    const tuneWord = band();
    ex.web_keys((1 << 8) | (1 << 19) | (1 << 23)); render(150);            // C#4 (C) with C5 and E5
    let steady = true;
    for (let i = 0; i < 6; i++) { render(60); if (ex.web_voices(2) < 3) steady = false; }
    check(`ARP in ACCORDION: SPARKLE TUNE, the chord holds (${ex.web_voices(2)} voices on its own track) under the tune`, steady && tuneWord !== words);
    ex.web_keys(0); render(800);
    arp();
    const allWord = band();
    ex.web_keys(1 << 8); render(400);
    check("..twice: SPARKLE ALL, the chord sparkles too (on the friend's track)", ex.web_voices(2) <= 1 && allWord !== tuneWord);   // (track 3:
                                                  // the sub octave under it, one voice, not the chord)
    ex.web_keys(0); render(800);
    arp();
    ex.web_keys(1 << 8); render(300);
    check("..three times: off, the chord plain again", ex.web_voices(0) >= 3 && ex.web_voices(2) <= 1);
    ex.web_keys(0); render(1200);
  }
  ex.web_keys(1 << 14); render(300);                                          // G: its own note
  check("ACCORDION: a white key plays its own note (G teal, no chord)", bandHas(G_TEAL) && !bandHas(C_RED));
  ex.web_keys(0); render(1500);
  ex.web_kid_friend_set(59); render(1200);       // (a friend that sings: HOME's surprise friend above is anyone, and
  algo(1);                                        //  the bass, drum and noise friends cheer with no notes, on purpose)
  render(400);
  peak = 0;
  let litWhile = 0;                                // (nothing gives the note away: no key lights while it sings, or after)
  for (let i = 0; i < 60; i++) { render(20); litWhile |= ex.web_lit_keys() & 0x7FFFFFF; }
  shot("guess");
  check(`GUESS: a friend sings a note by itself (peak ${peak.toFixed(3)}) and the band asks`, peak > 0.02);
  check(`..no key lights while it sings or after (${litWhile.toString(2)}), so the keys don't give the answer away`, litWhile === 0);   // (which friend
                                                  // this is depends on how many there are; a vowel peaks low)
  const t = ex.web_kid_guess();
  const wrong = t === 7 ? 14 : 7;
  ex.web_keys(1 << wrong); render(150); ex.web_keys(0); render(200);
  check("a wrong key: TRY AGAIN in the band (no sound of its own)", bandHas(col(236, 120, 40)));
  render(2500);
  ex.web_keys(1 << t); render(150); ex.web_keys(0); render(200);
  check("the right key: YES! and confetti", bandHas(col(56, 170, 80)));
  const cheering = ex.web_voices(0);
  check(`..and a cheer: the friend plays a few notes (voices ${cheering})`, cheering >= 1 && ex.web_kid_cheer() !== 0);
  render(1100);
  check("..that is over by itself (no note held on)", ex.web_kid_cheer() === 0);
  render(1500);
  algo(1);
  render(400);
  {                                                // (the songs as the build has them: TWINKLE first in English)
    const sk = (song, i) => ex.web_kid_song_key(song, i), k0 = sk(0, 0);
    let i = 0;
    while (sk(0, i) === k0) i++;
    const k1 = sk(0, i), wrong = [0, 1, 2, 3].find((k) => k !== k1);
    check(`FOLLOW: the first note's key lights (key ${k0})`, ((ex.web_lit_keys() >> k0) & 1) === 1);
    /* u/jrej: SEQ lit, as it picks the song; the song's picture at the band's left, for a child who can't read yet */
    const seqLit = () => ((ex.web_lit_buttons() >> B.SEQ) & 1) === 1;
    const slot = () => { let h = 0; for (let y = 189; y < 237; y += 2) for (let x = 6; x < 54; x += 2) h = (h * 31 + px(x, y)) >>> 0; return h; };
    const inks = () => { const c = new Set(); for (let y = 189; y < 237; y += 2) for (let x = 6; x < 54; x += 2) c.add(px(x, y)); return c.size; };
    check("FOLLOW: SEQ is lit", seqLit());
    for (let j = 0; j < i; j++) { ex.web_keys(1 << k0); render(150); ex.web_keys(0); render(250); }
    check(`pressed ${i} time(s): the next note (key ${k1}) lights`, ((ex.web_lit_keys() >> k1) & 1) === 1 && !((ex.web_lit_keys() >> k0) & 1));
    ex.web_keys(1 << wrong); render(150); ex.web_keys(0); render(300);
    check("a wrong key: nothing moves on", ((ex.web_lit_keys() >> k1) & 1) === 1);
    tapb(B.SEQ); render(200);
    check(`SEQ: the next song (it starts on key ${sk(1, 0)})`, ((ex.web_lit_keys() >> sk(1, 0)) & 1) === 1);
    shot("follow_song");
    const pic1 = slot();                                                       // (the song's name: the same band each time,
    render(2000);                                                              //  so the slot differs only by the picture)
    check(`..and its picture at the band's left, there while it plays too (${inks()} colours)`, inks() >= 4);
    tapb(B.SEQ); render(200);
    check("..the next song: another picture", slot() !== pic1 && inks() >= 4);
    /* u/comsK, u/Competitive_Tank_150: every version has all the songs, its own first, then the others with a flag */
    const n = ex.web_kid_nsongs();
    let f = 0;
    while (f < n && !ex.web_kid_song_flag(f)) f++;
    const flagBox = () => { const ink = col(52, 26, 58); for (let x = 38; x < 56; x++) if (px(x, 226) !== ink || px(x, 237) !== ink) return false;
                            for (let y = 226; y < 238; y++) if (px(38, y) !== ink || px(55, y) !== ink) return false; return true; };
    check(`all the songs: ${n}, the first ${f} this version's own`, n >= 100 && f >= 7 && f < n);
    check("..its own songs: no flag", !flagBox());
    for (let j = 2; j < f; j++) tapb(B.SEQ);
    render(2000);
    shot("follow_flag");
    check(`..a song from another version (song ${f + 1}): its flag at the picture's corner, there while it plays`, flagBox() &&
          ((ex.web_lit_keys() >> sk(f, 0)) & 1) === 1);
    for (let j = f; j < n; j++) tapb(B.SEQ);
    render(200);
    check("..after the last song, the first again", ((ex.web_lit_keys() >> k0) & 1) === 1);
    /* u/recore_87: FAVORITES. HOME held 1 s: SEQ goes through every song, REC puts a heart on it (shown only then);
     * without HOME, SEQ goes through the hearted ones, and the hearts are kept over a power-off */
    const hstep = (b) => { ex.web_buttons((1 << B.HOME) | (1 << b)); render(80); ex.web_buttons(1 << B.HOME); render(150); };
    const heart = () => px(5, 193) === col(236, 52, 96) && px(2, 192) === col(52, 26, 58);
    ex.web_buttons(1 << B.HOME); render(1300);
    hstep(B.SEQ); hstep(B.SEQ);
    const noHeart = !heart();
    hstep(B.REC);
    check(`FAVORITES: HOME held, SEQ twice goes to song ${ex.web_kid_fsong()} (every song), REC puts a heart on it`,
          ex.web_kid_fsong() === 2 && noHeart && heart() && ex.web_kid_faved(2) === 1);
    for (let j = 0; j < 3; j++) hstep(B.SEQ);
    hstep(B.REC);
    ex.web_buttons(0); render(2200);
    const went = [];
    for (let j = 0; j < 3; j++) { tapb(B.SEQ); render(100); went.push(ex.web_kid_fsong()); }
    check(`..let go, SEQ goes through only the hearted songs (${went.join(", ")}), no heart shown`,
          went.join() === "2,5,2" && !heart());
    const norF = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
    const fi = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
    fi._initialize();
    new Uint8Array(fi.memory.buffer, fi.web_nor(), fi.web_nor_size()).set(norF);
    fi.web_boot();
    for (let k = 0; k < 200; k++) fi.web_render(128);
    check("..kept over a power-off", fi.web_kid_faved(2) === 1 && fi.web_kid_faved(5) === 1 && fi.web_kid_faved(3) === 0);
    ex.web_buttons(1 << B.HOME); render(1300); hstep(B.REC); ex.web_buttons(0); render(2200);   // (the hearts off again:
    tapb(B.SEQ); render(100);                                                                 //  2's, then 5's)
    ex.web_buttons(1 << B.HOME); render(1300); hstep(B.REC); ex.web_buttons(0); render(2200);
    tapb(B.SEQ); render(100);
    check(`..both off: SEQ goes through every song again (song ${ex.web_kid_fsong()})`,
          !ex.web_kid_faved(2) && !ex.web_kid_faved(5) && ex.web_kid_fsong() === 6);
  }
  // CHORDS (u/Yablan): a lesson's chord lights up with its name; exactly its keys say YES and light the next; four make
  // the loop; SEQ the next lesson; PLAY the LOFI beat, a bar a chord
  algo(1);
  render(1800);
  const mask = (...ks) => ks.reduce((a, k) => a | (1 << k), 0), litIs = (m) => (ex.web_lit_keys() & 0x7FFFFFF) === m;
  const C = mask(7, 11, 14), F = mask(7, 12, 16), G = mask(6, 9, 14);
  shot("chords");
  check("CHORDS: FIRST CHORDS, C lights (C E G), its letters in the band", litIs(C) && bandHas(C_RED) && bandHas(G_TEAL));
  ex.web_keys(F); render(300); ex.web_keys(0); render(300);
  check("..another chord: nothing moves on", litIs(C));
  ex.web_keys(C); render(200);
  check("..exactly its keys: YES!", bandHas(col(56, 170, 80)));
  ex.web_keys(0); render(800);
  check("..and the next chord (F: C F A) lights", litIs(F));
  for (const m of [F, G, C]) { ex.web_keys(m); render(200); ex.web_keys(0); render(800); }
  check("..all four: round again to C", litIs(C));
  for (let i = 0; i < 3; i++) tapb(B.SEQ);
  render(1800);
  const FMAJ7 = mask(0, 4, 7, 11), EMIN7 = mask(2, 6, 9, 11);
  shot("chords_lofi");
  check("SEQ three times: LOFI, Fmaj7 lights (F A C E)", litIs(FMAJ7));
  tapb(B.PLAY); render(1200);
  check("PLAY: the LOFI beat, Fmaj7 for the first bar", ex.web_playing() === 1 && (litIs(FMAJ7) || litIs(0)));
  render(3000);
  check("..the next bar: Em7 (G B D E)", litIs(EMIN7) || litIs(0));
  let seen = false;
  for (let i = 0; i < 40 && !seen; i++) { render(100); seen = litIs(EMIN7); }
  ex.web_keys(EMIN7); render(200);
  check("..played in its bar: YES!", seen && bandHas(col(56, 170, 80)));
  ex.web_keys(0);
  {   // every friend sounds the whole chord, a one-note lead or bass too (@eyeball226 on YouTube: "a chord minigame where
      // it doesn't actually sound the chords"); a three-voice friend (PHYS, GRAIN) plays a four-note chord's lower three
    const fr0 = ex.web_kid_friend(), short = [];
    for (let f = 0; f < NF; f++) {
      ex.web_kid_friend_set(f); render(300);
      if (ex.web_kid_drum()) continue;                                         // (a drum friend: its keys are drums)
      ex.web_keys(FMAJ7); render(150); const n = ex.web_gate_count(0); ex.web_keys(0); render(250);
      if (n < 3) short.push(`${f}:${n}`);
    }
    ex.web_kid_friend_set(fr0); render(300);
    check(`..with the LOFI beat, every friend sounds the chord (short: ${short.join(" ") || "none"})`, short.length === 0);
  }
  tapb(B.PLAY); render(400);
  // COPY ME: the friend plays a pattern of two notes, the child plays it back, each round the friend adds a note, a wrong
  // key plays it again, PLAY too, and eight notes is a star and a fresh start
  algo(1);
  const cs = () => ex.web_kid_copy_state(), cl = () => ex.web_kid_copy_len();
  const until = (st, max = 12000) => { let t = 0; while (cs() !== st && t < max) { render(20); t += 20; } return cs() === st; };
  const press = (k) => { ex.web_keys(1 << k); render(120); ex.web_keys(0); render(120); };
  const pat = () => [...Array(cl()).keys()].map((i) => ex.web_kid_copy_key(i));
  shot("copy");
  check("COPY ME: a new game, the friend plays two notes (LISTEN in the band, then YOUR TURN)", until(1, 4000) && until(2) && cl() === 2);
  const p1 = pat();
  const nope = [7, 9, 11, 14, 16].find((k) => k !== p1[0]);
  press(nope); render(300);
  check("..a wrong key: TRY AGAIN, then the same pattern again", bandHas(col(236, 120, 40)) && until(1, 3000) && until(2) && pat().join() === p1.join());
  for (const k of p1) press(k);
  check("..the whole pattern: YES! and confetti", bandHas(col(56, 170, 80)));
  check("..and the next round is one note longer, the same start", until(1, 4000) && until(2) && cl() === 3 && pat().slice(0, 2).join() === p1.join());
  tapb(B.PLAY); render(300);
  check("PLAY: the friend plays the pattern again", cs() <= 1 && until(2) && cl() === 3);
  for (let r = 0; r < 8 && cl() < 8; r++) { until(2); for (const k of pat()) press(k); until(1, 4000); }
  until(2);
  check("..eight notes is as long as it gets", cl() === 8);
  for (const k of pat()) press(k);
  render(300);
  check("..played back: STAR! and a fresh start from two notes", until(2, 9000) && cl() === 2);
  // ECHO BEAT and HIGH OR LOW (Rainbow Wave's games, Josh's pick): the friend plays a rhythm on G, lit, and writes it on
  // the staff; the child taps it back at their own speed on any key. Two notes, then OCT+ for higher, OCT- for lower;
  // nothing lights the answer before the first miss
  const starsBefore = ex.web_kid_stars();                                     // (their wins: stars, from none, so no
  ex.web_kid_stars_set(0);                                                    //  NEW HAT on the way; put back after)
  algo(1);
  const es = () => ex.web_kid_echo() & 15, ink = col(52, 26, 58), orange = col(255, 140, 30);
  const euntil = (st, max = 8000) => { let t = 0; while (es() !== st && t < max) { render(10); t += 10; } return es() === st; };
  let gLit = 0, headOrange = 0;
  euntil(1, 6000);
  for (let t = 0; t < 2000 && es() === 1; t += 10) { render(10); gLit |= ex.web_lit_keys(); headOrange |= px(60, 42) === orange; }
  shot("echo");
  check(`ECHO BEAT: the friend plays the rhythm on G, its key lit (${gLit.toString(2)}), the note sounding orange on the staff`,
        gLit === (1 << 14) && headOrange && es() === 2);
  check("..then YOUR TURN, the rhythm written: its notes on G, a quarter apart", px(60, 42) === ink && px(116, 42) === ink && px(63, 30) === ink);
  const tap = (k, gap) => { ex.web_keys(1 << k); render(60); ex.web_keys(0); render(gap - 60); };
  tap(7, 400); tap(19, 400); tap(11, 400);                                    // (the first rhythm, "22": a slower child)
  check("..tapped back at the child's own speed, on any keys: YES!", bandHas(col(56, 170, 80)));
  euntil(2, 9000);
  const r2 = (ex.web_kid_echo() >> 4) & 15;
  tap(7, 150); tap(7, 900); tap(7, 150); tap(7, 150); tap(7, 300);
  check(`..a rhythm off its spacing: TRY AGAIN (rhythm ${r2})`, bandHas(col(236, 120, 40)));
  algo(1);
  const hl = () => ex.web_kid_hilo(), hs = () => hl() & 15;
  const huntil = (st, max = 8000) => { let t = 0; while (hs() !== st && t < max) { render(10); t += 10; } return hs() === st; };
  let litFirst = 0;
  huntil(1, 4000);
  for (let t = 0; t < 2500 && hs() !== 2; t += 10) { render(10); litFirst |= ex.web_lit_keys() & 0x7FFFFFF; }
  let octBlink = 0;
  for (let t = 0; t < 700; t += 20) { render(20); octBlink |= ex.web_lit_buttons() & ((1 << B.OCTUP) | (1 << B.OCTDN)); }
  shot("hilo");
  check(`HIGH OR LOW: two notes, no key lit while they play (${litFirst}), then OCT+ and OCT- blink`,
        hs() === 2 && litFirst === 0 && octBlink === ((1 << B.OCTUP) | (1 << B.OCTDN)));
  const up = (hl() >> 4) & 1;
  tapb(up ? B.OCTUP : B.OCTDN); render(100);
  check(`..the right way (${up ? "OCT+, higher" : "OCT-, lower"}): YES!`, bandHas(col(56, 170, 80)));
  huntil(2, 9000);
  const pair = hl() & 0xFFFF10, up2 = (hl() >> 4) & 1;
  tapb(up2 ? B.OCTDN : B.OCTUP); render(100);
  check("..the wrong way: TRY AGAIN", bandHas(col(236, 120, 40)));
  let litAfter = 0;
  huntil(1, 4000);
  for (let t = 0; t < 2500 && hs() !== 2; t += 10) { render(10); litAfter |= ex.web_lit_keys() & 0x7FFFFFF; }
  const lo = (hl() >> 8) & 255, hi = (hl() >> 16) & 255;
  check(`..then the same two again, and now their keys light as they play (${lo}, ${hi})`,
        (hl() & 0xFFFF10) === pair && litAfter === ((1 << lo) | (1 << hi)));
  ex.web_kid_stars_set(starsBefore);
  algo(-1); algo(-1); algo(-1); algo(-1); algo(-1); algo(-1); algo(-1); algo(-1); algo(-1); render(1500);
}

// WRITE (SAVE): the child's own song. A key writes a note (a friend in a ball of the note's color) and the column moves on, the
// same key again takes it out, HOME wipes the column, PLAY plays it back, it is kept over a power-off, REC held 2 s
// starts a new one, and SAVE goes back to playing
{
  const col = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
  const C_RED = col(236, 40, 52), G_TEAL = col(30, 176, 150), A_PUR = col(146, 84, 226);
  const ball = (c, step) => px(46 + c * 23 + 10, 128 - 6 * step + 9);         // a pixel inside the ball, under the friend
  const tapb = (b, ms = 60) => { ex.web_buttons(1 << b); render(ms); ex.web_buttons(0); render(250); };
  const key = (k, ms = 150) => { ex.web_keys(1 << k); render(ms); ex.web_keys(0); render(200); };
  render(7000);
  const name = band();
  tapb(B.SAVE); render(300);
  shot("write0");
  check("SAVE: WRITE, a big staff and its word (SAVE lit)", band() !== name && ((ex.web_lit_buttons() >> B.SAVE) & 1) === 1);
  for (let i = 0; i < 3; i++) { tapb(B.REC, 2300); }                           // (a new song, whatever was there)
  key(7); key(7); key(14); key(16);                                           // C C G A
  shot("write1");
  check("keys write their notes, a column each (C red, C red, G teal, A purple)",
        ball(0, 0) === C_RED && ball(1, 0) === C_RED && ball(2, 4) === G_TEAL && ball(3, 5) === A_PUR);
  tapb(B.OCTDN);                                                              // back to column 3 (the A)
  check("WRITE: moving back lights the key for the selected column", ex.web_lit_keys() === (1 << 16));
  key(16);
  check("the same key again takes its note out", ball(3, 5) !== A_PUR);
  check("WRITE: removing the note turns its LED off", ex.web_lit_keys() === 0);
  key(14);                                                                    // a G there instead, then column 4
  tapb(B.OCTDN); tapb(B.REC);                                                // REC wipes column 3
  check("REC tapped wipes the column", ball(3, 4) !== G_TEAL && ball(2, 4) === G_TEAL);
  ex.web_keys((1 << 7) | (1 << 11)); render(150); ex.web_keys(0); render(250);   // C and E together: one column
  check("two keys together: a chord in one column", ball(3, 0) === C_RED && ball(3, 2) !== ball(3, 1));
  tapb(B.OCTDN);
  check("WRITE: both keys light in a column with a chord", ex.web_lit_keys() === ((1 << 7) | (1 << 11)));
  peak = 0;
  tapb(B.PLAY); render(2200);
  shot("write2");
  check(`PLAY: the song plays (peak ${peak.toFixed(3)})`, ex.web_playing() === 1 && peak > 0.03);   // (silence is ~0; a
                                                  // song 0.05 or so: the friend's own level and phase move it a little)
  const playbackKeys = [1 << 7, 1 << 7, 1 << 14, (1 << 7) | (1 << 11)];
  const litColumns = new Set();
  let playbackMatches = true, wraps = 0, previousColumn = ex.web_kid_wat();
  for (let i = 0; i < 600 && wraps < 2; i++) {
    render(30);                                             // allow the 15 ms UI frame to refresh the LEDs
    const column = ex.web_kid_wat();
    if (column === previousColumn) {
      litColumns.add(column);
      playbackMatches &&= ex.web_lit_keys() === playbackKeys[column];
    }
    if (column < previousColumn) wraps++;
    previousColumn = column;
  }
  check("WRITE: playback lights each column's notes and chords through two loops",
        playbackMatches && litColumns.size === 4 && wraps === 2);
  tapb(B.PLAY); render(500);
  check("WRITE: stopping restores the cursor's chord LEDs", ex.web_lit_keys() === ((1 << 7) | (1 << 11)));
  tapb(B.OCTUP);
  check("WRITE: moving forward to an empty column turns the LEDs off", ex.web_lit_keys() === 0);
  for (let i = 0; i < 18; i++) tapb(B.SEQ);                                   // (a late beat: it needs 5 bits to be kept)
  const wb = ex.web_kid_wbeat();
  render(5000);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const e2 = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
  e2._initialize();
  new Uint8Array(e2.memory.buffer, e2.web_nor(), e2.web_nor_size()).set(nor);
  e2.web_boot(); e2.web_master(1023); e2.web_kid_view?.(0);
  const r2 = (ms) => { for (let k = 0; k < Math.round(ms * 44.1); k += 128) e2.web_render(128); };
  r2(1500); e2.web_keys(1 << 20); r2(100); e2.web_keys(0); r2(1500); e2.web_buttons(1 << B.SAVE); r2(60); e2.web_buttons(0); r2(600);
  const p2 = (x, y) => { const v = new Uint16Array(e2.memory.buffer, e2.web_screen(), 240 * 240)[y * 240 + x]; return ((v & 255) << 8) | (v >> 8); };
  check("kept over a power-off: the next start's WRITE has the song", p2(46 + 10, 128 + 9) === C_RED && p2(46 + 2 * 23 + 10, 128 - 24 + 9) === G_TEAL);
  check(`..and its beat (${wb}, as written)`, wb >= 16 && e2.web_kid_wbeat() === wb);
  tapb(B.REC, 2300);
  check("REC held 2 s: a new, empty song", ball(0, 0) !== C_RED && ball(2, 4) !== G_TEAL);
  // loop and layer: PLAY on an empty song is a loop of two bars; a key is written where the beat is, to be heard the next
  // time round; PRESETS another friend for another layer; HOME wipes the column that is playing
  tapb(B.PLAY); render(700);
  check("WRITE, PLAY on an empty song: a loop of two bars (8 columns) to play into", ex.web_playing() === 1 && ex.web_kid_wlen() === 8);
  key(7); render(200);
  ex.web_enc(EN.PRESETS, 1); render(300);
  key(14); render(300);
  const notes = () => { const o = []; for (let c = 0; c < 32; c++) for (let j = 0; j < 2; j++) { const v = ex.web_kid_wnote(c, j); if (v) o.push(v); } return o; };
  const wr = notes();
  check(`..two keys played in are written (${wr.length} notes: C, then G with the next friend as another layer)`,
        wr.length === 2 && (wr[0] & 31) === 8 && (wr[1] & 31) === 15 && (wr[0] >> 5) !== (wr[1] >> 5));
  tapb(B.PLAY); render(300);
  peak = 0; tapb(B.PLAY); render(5200);
  check(`..and heard the next time round, with no key pressed (peak ${peak.toFixed(3)})`, peak > 0.02);
  const col1 = [...Array(32).keys()].find((c) => ex.web_kid_wnote(c, 0) || ex.web_kid_wnote(c, 1));
  for (let i = 0; i < 600 && ex.web_kid_wat() !== col1; i++) render(10);
  tapb(B.REC); render(100);
  check("..REC while it plays wipes the column that is playing (one of the two notes is left)", notes().length === 1);
  tapb(B.PLAY); render(300);
  tapb(B.REC, 2300);
  check("..a new song: empty again, a loop of one bar", notes().length === 0 && ex.web_kid_wlen() === 4);
  while (ex.web_kid_friend() !== 12) { ex.web_enc(EN.PRESETS, 1); render(150); }   // SCISSORS, a drum friend
  render(300);
  key(7);                                                                     // its kick (GM 36), as the keys play it
  let drum = -1;
  for (let s = 0; s < 3; s++) if (ex.web_step(s, 0) >> 8) drum = ex.web_step(s, 0);
  check(`a drum friend's note is the drum its key plays (a kick hit, not a pitch: ${drum.toString(16)})`, drum > 0 && ((drum >> 8) & 1) === 1);
  tapb(B.REC, 2300);
  tapb(B.SAVE); render(1800);
  check("SAVE again: back to playing (the friend's name, SAVE dark)", !((ex.web_lit_buttons() >> B.SAVE) & 1) && band() !== "");
  key(12); render(300);
  check("and the keys play as before", peak > 0.05);
}

// A tempo-only edit must survive the save timer, SAVE, and a power cycle.
{
  const boot = async (nor) => {
    const e = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
    e._initialize();
    if (nor) new Uint8Array(e.memory.buffer, e.web_nor(), e.web_nor_size()).set(nor);
    else e.web_nor_erase();
    e.web_boot(); e.web_kid_view(0);
    const tick = (ms) => { for (let k = 0; k < Math.round(ms * 44.1); k += 128) e.web_render(128); };
    const tap = (b) => { e.web_buttons(1 << b); tick(60); e.web_buttons(0); tick(120); };
    const flash = () => new Uint8Array(e.memory.buffer, e.web_nor(), e.web_nor_size()).slice();
    const beatMs = () => {
      tap(B.PLAY);
      let last = e.web_kid_wat(), first = 0, elapsed = 0;
      for (let i = 0; i < 250; i++) {
        tick(10);
        const at = e.web_kid_wat();
        if (at === last) continue;
        last = at;
        if (first) { elapsed = e.web_now_ms() - first; break; }
        first = e.web_now_ms();
      }
      tap(B.PLAY);
      return elapsed;
    };
    tick(6500);
    tap(B.SAVE);
    return { e, tick, tap, flash, beatMs };
  };
  const a = await boot();
  a.e.web_keys(1 << 7); a.tick(100); a.e.web_keys(0); a.tick(5000);
  const original = a.beatMs();
  a.e.web_enc(EN.SELECT, 24); a.tick(5000);                                 // 180 BPM, autosaved while still in WRITE
  const fast = a.beatMs();
  check(`WRITE's tempo-only edit speeds up playback (${original} to ${fast} ms)`, fast > 310 && fast < 355 && original > fast + 40);
  const b = await boot(a.flash());
  const restoredFast = b.beatMs();
  check(`..autosave restores the same note and fast tempo (${restoredFast} ms)`, b.e.web_kid_wnote(0, 0) === 8 && Math.abs(restoredFast - fast) < 20);
  a.e.web_enc(EN.SELECT, -24); a.tick(60);                                   // 60 BPM, then SAVE before the timer
  a.tap(B.SAVE);
  const c = await boot(a.flash());
  const restoredSlow = c.beatMs();
  check(`..SAVE restores the same note and slow tempo (${restoredSlow} ms)`, c.e.web_kid_wnote(0, 0) === 8 && Math.abs(restoredSlow - 1000) < 20);
  a.tap(B.SAVE);
  const reentered = a.beatMs();
  check(`..going straight back into WRITE keeps its slow tempo (${reentered} ms)`, Math.abs(reentered - 1000) < 20);
}

// SEQ: ten beats, each named in the band; the friend's bass line plays with them
{
  const seen = new Set();
  for (let i = 0; i < 11; i++) { ex.web_buttons(1 << B.SEQ); render(60); ex.web_buttons(0); render(200); seen.add(band()); }
  check(`SEQ steps through eleven beats (${seen.size} different names)`, seen.size === 11);
}

// BREAK: Felucca's own drum loop (SLICE's BREAK, its 16 slices in order, one a step) as a beat; and back to a kit after it
{
  const tapb = (b) => { ex.web_buttons(1 << b); render(60); ex.web_buttons(0); render(250); };
  for (let i = 0; i < 25 && ex.web_kid_beat() !== 20; i++) tapb(B.SEQ);
  check("SEQ: the BREAK beat (the last of 21)", ex.web_kid_beat() === 20);
  peak = 0; tapb(B.PLAY); render(4000);
  check(`..PLAY: the break plays (peak ${peak.toFixed(3)})`, ex.web_playing() === 1 && peak > 0.05);
  tapb(B.PLAY); render(1500);
  tapb(B.SEQ); render(300);
  check("..the next beat is the first again, and its kit plays", ex.web_kid_beat() === 0);
  peak = 0; tapb(B.PLAY); render(3000);
  check(`..(peak ${peak.toFixed(3)})`, ex.web_playing() === 1 && peak > 0.05);
  tapb(B.PLAY); render(1500);
}

// REC: the next sky
{
  render(1700);
  const sky0 = new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240).slice(0, 240 * 180).join(",");
  ex.web_buttons(1 << B.REC); render(60); ex.web_buttons(0); render(2000);
  const sky1 = new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240).slice(0, 240 * 180).join(",");
  check("REC: another sky", sky0 !== sky1);
}

// the grown-ups' NAME: HOME held 1 s, then ALGORITHM opens it; PRESETS picks a letter, ALGORITHM the next, SAVE keeps it
// (and the hello says it, after a power-off too), HOME leaves it as it was
{
  const CREAM = (31 << 11) | (61 << 5) | 28, f0 = ex.web_kid_friend();
  const hello = async (nor) => {                                              // a fresh FM-1's hello, 1.5 s in
    const e = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
    e._initialize();
    if (nor) new Uint8Array(e.memory.buffer, e.web_nor(), e.web_nor_size()).set(nor); else e.web_nor_erase();
    e.web_boot(); e.web_master(1023);
    for (let k = 0; k < 517; k++) e.web_render(128);
    return new Uint16Array(e.memory.buffer, e.web_screen(), 240 * 240).slice(0, 240 * 150).join(",");
  };
  ex.web_buttons(1 << B.HOME); render(1300);
  ex.web_enc(EN.ALGO, 1); render(200);
  ex.web_buttons(0); render(300);
  shot("name");
  check("NAME: HOME held 1 s, then ALGORITHM, opens it", px(5, 5) === CREAM);
  ex.web_enc(EN.PRESETS, 1); render(60); ex.web_enc(EN.ALGO, 1); render(60); ex.web_enc(EN.PRESETS, 2); render(60);   // "AB"
  ex.web_keys(1 << 12); render(200); ex.web_keys(0); render(100);
  check("..PRESETS writes letters there, not friends", ex.web_kid_friend() === f0 && px(5, 5) === CREAM);
  ex.web_buttons(1 << B.SAVE); render(60); ex.web_buttons(0); render(1500);
  shot("name_hello");
  check("..SAVE keeps it: the hello again", px(5, 5) !== CREAM);
  render(3000);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  check("..and after a power-off the hello greets the name", (await hello(nor)) !== (await hello(null)));
  ex.web_buttons(1 << B.HOME); render(1300); ex.web_enc(EN.ALGO, 1); render(200); ex.web_buttons(0); render(300);
  ex.web_enc(EN.PRESETS, 1); render(60);
  ex.web_buttons(1 << B.HOME); render(60); ex.web_buttons(0); render(1500);
  const nor2 = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  check("..HOME leaves it as it was", px(5, 5) !== CREAM && (await hello(nor2)) === (await hello(nor)));
}

// the HAT: HOME held 1 s, then KNOB 4 puts a hat on the friend (round: none, ten hats), kept over a power-off; KNOB 4 alone is
// still WIGGLE. The first hat is the PARTY cone, red and yellow with a pink band: found by the cone's pink (255, 62, 150)
{
  const HP = (236 >> 3) << 11 | (64 >> 2) << 5 | (150 >> 3);                 // hpink (236, 64, 150) as RGB565
  const pink = (e) => { const fb = new Uint16Array(e.memory.buffer, e.web_screen(), 240 * 240); let n = 0; for (let y = 0; y < 190; y++) for (let x = 0; x < 240; x++) { const v = fb[y * 240 + x]; if ((((v & 255) << 8) | (v >> 8)) === HP) n++; } return n; };
  for (let i = 0; i < 200 && ex.web_kid_friend() !== 40; i++) { ex.web_enc(EN.PRESETS, 1); render(60); }   // (T-REX: no pink of its own)
  const f0 = ex.web_kid_friend();
  render(2500);
  const bare = pink(ex);
  ex.web_buttons(1 << B.HOME); render(1300);
  ex.web_enc(EN.K4, 1); render(200);
  const name = band();
  ex.web_buttons(0); render(2600);
  check(`HAT: HOME held 1 s, KNOB 4: the first hat is on the friend (${bare} -> ${pink(ex)} hat pixels, no surprise friend)`, pink(ex) > bare + 4 && ex.web_kid_friend() === f0);
  render(3000);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const powered = async (norIn) => {                                         // a fresh FM-1 (with the settings kept, or none) at its first friend
    const e4 = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
    e4._initialize();
    if (norIn) new Uint8Array(e4.memory.buffer, e4.web_nor(), e4.web_nor_size()).set(norIn); else e4.web_nor_erase();
    e4.web_boot(); e4.web_master(1023);
    for (let k = 0; k < 400; k++) e4.web_render(128);
    e4.web_keys(1); for (let k = 0; k < 40; k++) e4.web_render(128); e4.web_keys(0);
    for (let k = 0; k < 600; k++) e4.web_render(128);
    return pink(e4);
  };
  check("..kept over a power-off", (await powered(nor)) > (await powered(null)) + 4);
  ex.web_buttons(1 << B.HOME); render(1300);
  for (let i = 0; i < 10; i++) { ex.web_enc(EN.K4, 1); render(80); }
  ex.web_buttons(0); render(2600);
  check("..ten more steps: every hat, then none again", pink(ex) <= bare + 1);
  const kn = () => ex.web_kid_knobs(), w0 = (kn() >> 8) & 255, e0 = kn() & 255;
  ex.web_enc(EN.K4, 2); render(300);
  const w1 = (kn() >> 8) & 255;
  check(`KNOB 4 alone is still WIGGLE (no hat; wiggle ${w0} -> ${w1})`, band() !== name && pink(ex) <= bare + 1 && w1 === Math.min(8, w0 + 2));
  ex.web_enc(EN.K4, -2); render(300);
  ex.web_enc(EN.K3, 2); render(300);
  const e1 = kn() & 255;
  check(`KNOB 3 alone is ECHO (echo ${e0} -> ${e1})`, e1 === Math.min(8, e0 + 2));
  ex.web_enc(EN.K3, -2); render(300);
  check("..and back", (kn() & 255) === e0 && ((kn() >> 8) & 255) === w0);
}

// STARS: each game won is a star (kept a few seconds after the last, so over a power-off); 10 give the STAR hat, 50 the
// secret friend; HOME held 1 s, then KNOB 3, shows how far the next one is
{
  const win = () => { ex.web_kid_win(); render(300); };
  const hatStep = (n) => { ex.web_buttons(1 << B.HOME); render(1300); for (let i = 0; i < n; i++) { ex.web_enc(EN.K4, 1); render(80); } ex.web_buttons(0); render(300); };
  const tour = () => { const seen = new Set(); for (let i = 0; i < NF + 4; i++) { ex.web_enc(EN.PRESETS, 1); render(120); seen.add(ex.web_kid_friend()); } return seen; };
  const f0 = ex.web_kid_friend();
  ex.web_kid_stars_set(8); hatStep(11);                                       // (a full round of the hats: the STAR one is not there)
  check("STARS: before 10, the STAR hat is not on KNOB 4's round (it ends on none)", ex.web_kid_hat() === 0);
  render(2200);
  let seen = tour();
  check(`..and before 50 the secret friend is not on PRESETS (${seen.size} friends)`, seen.size === NFP && !seen.has(NF - 1));
  const rec = () => { ex.web_buttons(1 << B.REC); render(60); ex.web_buttons(0); render(250); };
  const skies = () => { const seen = new Set(); for (let i = 0; i < 17; i++) { rec(); seen.add(ex.web_kid_scene()); } return seen; };
  let sk = skies();
  check(`..nor is the secret sky (the aurora) on REC's round before 25 stars (${sk.size} skies)`, sk.size === 14 && !sk.has(14));
  const was = band();
  win(); win();
  check("two wins: 10 stars", ex.web_kid_stars() === 10);
  check("..the STAR hat is on (a new hat!)", ex.web_kid_hat() === 11 && band() !== was);
  shot("star_hat");
  render(2500);
  ex.web_buttons(1 << B.HOME); render(1300); ex.web_enc(EN.K3, 1); render(200);
  const meter = band();
  ex.web_buttons(0); render(2200);
  check("HOME held 1 s, KNOB 3: STARS shows in the band (then the friend's name again)", meter !== band());
  shot("stars");
  ex.web_kid_stars_set(24); render(2200);
  win();
  check("one more win: 25 stars, and the aurora is the sky (a new sky!)", ex.web_kid_stars() === 25 && ex.web_kid_scene() === 14);
  shot("star_sky");
  render(2500);
  sk = skies();
  check(`..now it is on REC's round (${sk.size} skies)`, sk.size === 15);
  ex.web_kid_stars_set(49); render(2200);
  win();
  check("one more win: 50 stars, and the secret friend is there", ex.web_kid_stars() === 50 && ex.web_kid_friend() === NF - 1);
  shot("star_friend");
  render(2500);
  seen = tour();
  check(`..now it is on PRESETS (${seen.size} friends)`, seen.size === NF);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  render(1500);                                                               // (a tenth star and the secrets are written at once)
  const nor2 = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const e5 = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
  e5._initialize();
  new Uint8Array(e5.memory.buffer, e5.web_nor(), e5.web_nor_size()).set(nor2);
  e5.web_boot();
  for (let k = 0; k < 400; k++) e5.web_render(128);
  check(`..kept over a power-off (${e5.web_kid_stars()} stars)`, e5.web_kid_stars() === 50);
  win(); win(); win();                                                        // 53: not a tenth, so written after half a minute of quiet
  render(31500);
  const nor3 = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const e6 = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
  e6._initialize();
  new Uint8Array(e6.memory.buffer, e6.web_nor(), e6.web_nor_size()).set(nor3);
  e6.web_boot();
  for (let k = 0; k < 400; k++) e6.web_render(128);
  check(`..and the ones after it, written after half a minute of quiet (${e6.web_kid_stars()} stars)`, e6.web_kid_stars() === 53);
  ex.web_kid_stars_set(0); hatStep(11);                                       // (back as the other tests left it: no hat, no stars)
  while (ex.web_kid_friend() !== f0) { ex.web_enc(EN.PRESETS, 1); render(120); }
  render(1500);
}

// RELEASE (RELEASES.md): HOME held 1 s shows this release first, its number over its friend's name beside the friend's
// picture, then VOLUME; OCT- straight away goes to VOLUME at once
{
  const rel = /^## (\d+(?:\.\d+)?) · (.+?) · /m.exec(fs.readFileSync(new URL("../../RELEASES.md", import.meta.url), "utf8"));
  const txt = () => { let t = ""; for (let i = 0; i < 24; i++) { const c = ex.web_kid_txt(i); if (!c) break; t += String.fromCharCode(c); } return t; };
  const inks = () => { const c = new Set(); for (let y = 189; y < 237; y += 2) for (let x = 6; x < 54; x += 2) c.add(px(x, y)); return c.size; };
  render(2600);
  const plain = inks();
  ex.web_buttons(1 << B.HOME); render(1300);
  const shown = txt(), pic = inks();
  shot("release");
  render(1600);
  const after = txt();
  ex.web_buttons(0); render(2600);
  ex.web_buttons(1 << B.HOME); render(1300);
  ex.web_buttons((1 << B.HOME) | (1 << B.OCTDN)); render(80); ex.web_buttons(1 << B.HOME); render(150);
  const stepped = txt();
  ex.web_buttons((1 << B.HOME) | (1 << B.OCTUP)); render(80); ex.web_buttons(0); render(2600);
  check(`RELEASE: HOME held 1 s: "${shown}" (RELEASES.md: ${rel[1]} · ${rel[2]}) and its friend (${plain} -> ${pic} colours), then "${after}"`,
        shown === rel[1] && pic > plain + 3 && after !== shown);
  check(`..OCT- while it shows: VOLUME at once ("${stepped}")`, stepped !== shown && stepped === after);
}

// the SOUND LAB (kid_lab.c): ALGORITHM a step left of 1 FRIEND; KNOB 1 to 4 are BRIGHT, SHAPE, SPARKLE and WOBBLE, the
// friend changes with its sound, keeps its settings, and HOME plays its own sound (BEFORE) and the child's (AFTER)
{
  const lab = () => { const v = ex.web_kid_lab(); return { bright: (v & 15) - 4, shape: ((v >> 4) & 15) - 4, sparkle: (v >> 8) & 15, wobble: (v >> 12) & 15, on: (v >> 16) & 1, before: (v >> 17) & 1, glow: v >>> 20 }; };
  const set = () => { const l = lab(); return [l.bright, l.shape, l.sparkle, l.wobble].join(); };
  const box = () => { const v = ex.web_kid_box(); return { h: (v >> 8) & 255, w: (v >> 16) & 255, wig: v >>> 24 }; };
  const turn = (r, d) => { ex.web_enc(r, d); render(150); };
  const tap = (b) => { ex.web_buttons(1 << b); render(80); ex.web_buttons(0); render(150); };
  const params = () => Array.from({ length: 128 }, (_, i) => ex.web_kid_param(i)).join();
  const play = (ms = 400, after = 900) => {                                      // a key: its peak, brightness (Hz) and length (ms)
    const x = [];
    const take = (t) => { for (let k = 0; k < Math.round(t * 44.1); k += 128) { ex.web_render(128); x.push(...new Float32Array(mem.buffer, ex.web_out_l(), 128)); } };
    render(1500); ex.web_keys(1 << 12); take(ms); ex.web_keys(0); take(after);
    let d = 0, e = 0, pk = 0, last = 0;
    for (let i = 1; i < x.length; i++) { d += (x[i] - x[i - 1]) ** 2; e += x[i] ** 2; pk = Math.max(pk, Math.abs(x[i])); }
    x.forEach((v, i) => { if (Math.abs(v) > pk * 0.1) last = i; });
    return { hz: Math.round(Math.sqrt(d / e) * 44100 / 2 / Math.PI), pk, ms: Math.round(last / 44.1) };
  };
  for (let i = 0; i < 12; i++) turn(EN.ALGO, -1);
  for (let i = 0; i < 3; i++) turn(EN.ALGO, 1);                                 // 1 FRIEND
  ex.web_kid_friend_set(0); render(300);
  turn(EN.K3, -8); turn(EN.K4, -8); turn(EN.K1, 0);
  ex.web_kid_friend_set(50); render(300);                                       // ELEPHANT: a sound that holds
  check("SOUND LAB: not on in 1 FRIEND", !lab().on && set() === "0,0,0,0");
  const own = params(), plain = play(), b0 = box();
  turn(EN.ALGO, -1);
  shot("lab");
  check("SOUND LAB: ALGORITHM a step left, its card", lab().on && ex.web_kid_card() !== 0);
  check("..opening it changes nothing in the sound", params() === own);
  turn(EN.K1, 4);
  check(`BRIGHT: the friend glows, the card makes way (glow ${lab().glow} px)`, lab().bright === 4 && lab().glow > 0 && ex.web_kid_card() === 0);
  const bright = play();
  shot("lab_bright");
  turn(EN.K1, -8);
  const dark = play();
  check(`..and the sound is brighter, or darker (${dark.hz} < ${plain.hz} < ${bright.hz} Hz), no glow`, dark.hz < plain.hz && plain.hz < bright.hz && !lab().glow);
  turn(EN.K1, 4); turn(EN.K2, 4); render(400);
  const bl = box(), long = play();
  turn(EN.K2, -8); render(400);
  const bs = box(), short = play();
  shot("lab_short");
  check(`SHAPE: long is tall, short is squat (${bl.w}x${bl.h}, ${bs.w}x${bs.h}, was ${b0.w}x${b0.h})`, bl.h > b0.h + 15 && bl.w < b0.w && bs.h < b0.h - 15 && bs.w > b0.w);
  check(`..and so is the sound (${short.ms} < ${plain.ms} < ${long.ms} ms)`, short.ms < plain.ms - 80 && long.ms > plain.ms + 100);
  turn(EN.K2, 4);
  check("..back in the middle: the friend's own sound again", params() === own && set() === "0,0,0,0");
  turn(EN.K4, 8); render(200);
  check("WOBBLE: the friend wiggles", lab().wobble === 8 && box().wig > 0);
  turn(EN.K4, -5); turn(EN.K3, 6); turn(EN.K1, 2); turn(EN.K2, -1);
  shot("lab_all");
  const mine = set(), hers = params();
  check(`four settings (${mine})`, mine === "2,-1,6,3" && hers !== own);
  tap(B.REC);
  check("REC: BEFORE, the friend's own sound", lab().before && params() === own && ex.web_kid_friend() === 50);
  tap(B.REC);
  check("REC again: AFTER, the child's", !lab().before && set() === mine && params() === hers && ex.web_kid_friend() === 50);
  turn(EN.PRESETS, 1);
  check("the next friend has its own sound", set() === "0,0,0,0" && ex.web_kid_friend() === 51);
  turn(EN.PRESETS, -1);
  check("back: the friend kept its settings", set() === mine && params() === hers);
  turn(EN.ALGO, 1);
  check("in 1 FRIEND too", !lab().on && set() === mine && params() === hers);
  turn(EN.K3, -2);
  check("KNOB 3 there turns the friend's own SPARKLE", lab().sparkle === 4);
  turn(EN.K3, 2);
  turn(EN.PRESETS, 1);
  check("another friend there: no settings, no echo", set() === "0,0,0,0");
  turn(EN.PRESETS, -1);
  tap(B.SAVE);
  const w1 = params();
  tap(B.SAVE);
  turn(EN.ALGO, -1); tap(B.REC); tap(B.SAVE);                                  // (the same with BEFORE on)
  const w0 = params();
  tap(B.SAVE); tap(B.REC); turn(EN.ALGO, 1);
  check("WRITE: the friends' own sounds, whatever the lab did", w1 === w0);
  check("..and out of WRITE: the child's again", set() === mine && params() === hers);
  // every friend: BRIGHT and SHAPE change its sound, and with everything up it is no louder than the ceiling lets a plain one be
  turn(EN.ALGO, -1);
  const still = [], top = [];                                                   // (top: its engine's brightness is up already, so
                                                                                //  fx.c's fx_tone alone brightens it: by ear)
  let loud = 0;
  for (let f = 0; f < NFP; f++) {
    ex.web_kid_friend_set(f); ex.web_enc(EN.K1, 0); render(20);
    const p0 = params();
    ex.web_enc(EN.K1, 4); render(20);
    const p1 = params();
    ex.web_enc(EN.K2, 4); render(20);
    if (p0 === p1 && f !== 50) top.push(f);
    if (p1 === params()) still.push(f);
    ex.web_enc(EN.K3, 8); ex.web_enc(EN.K4, 8); render(20);
    if (f % 6 === 0) { peak = 0; ex.web_keys((1 << 7) | (1 << 11) | (1 << 14)); render(350); ex.web_keys(0); render(60); loud = Math.max(loud, peak); }
  }
  for (const f of top) {
    ex.web_kid_friend_set(f); render(20);
    for (const k of [EN.K1, EN.K2]) ex.web_enc(k, -4);
    for (const k of [EN.K3, EN.K4]) ex.web_enc(k, -8);
    const a = play(200, 100).hz;
    ex.web_enc(EN.K1, 4);
    const b = play(200, 100).hz;
    if (b < a * 1.03) still.push(`${f} (${a}, ${b} Hz)`);
  }
  check(`BRIGHT and SHAPE turn every friend's sound (${still.length ? "not " + still.join() : "all " + NFP})`, still.length === 0);
  const master = 0.5;                                                           // (VOLUME 6 or less: MASTER at half at most)
  check(`..everything up, a chord: held by the limiter (peak ${loud.toFixed(2)})`, loud < master);
  ex.web_buttons(1 << B.HOME); render(1300);
  const kept = set();
  ex.web_enc(EN.K1, 1); render(100); ex.web_buttons(0); render(300);
  check("HOME held 1 s, then KNOB 1: still the grown-ups' STAFF", set() === kept);
  for (let f = 0; f < NFP; f++) { ex.web_kid_friend_set(f); render(15); ex.web_enc(EN.K1, -lab().bright); ex.web_enc(EN.K2, -lab().shape); for (const r of [EN.K3, EN.K4]) ex.web_enc(r, -8); render(20); }
  ex.web_kid_friend_set(50); render(50);
  turn(EN.K1, -lab().bright); turn(EN.K2, -lab().shape); turn(EN.K3, -8); turn(EN.K4, -8);
  turn(EN.ALGO, 1);
  ex.web_kid_friend_set(0); render(300);
  check("all back: DUCKY as it came", set() === "0,0,0,0" && !lab().on);
}

// MY BEAT (kid_grid.c): ALGORITHM two steps left of 1 FRIEND: the white keys are the 16 steps of the chosen drum, the first four
// black keys choose it; PRESETS the kit, KNOB 1, 3 and 4 big and small, echo and swing; HOME wipes the drum and brings it
// back, REC held 2 s a new one; it stays on outside, SEQ and WRITE have it, and it is kept over power-off
{
  const st = (e = ex) => { const v = e.web_kid_grid_set(); return { row: v & 15, tune: ((v >> 4) & 15) - 4, echo: (v >> 8) & 15, swing: (v >> 12) & 15, bpm: (v >> 16) & 255, on: (v >> 24) & 1 }; };
  const hits = (e = ex) => [0, 1, 2, 3].map((r) => e.web_kid_grid(r).toString(16)).join();
  const turn = (r, d) => { ex.web_enc(r, d); render(150); };
  const tap = (b, ms = 80) => { ex.web_buttons(1 << b); render(ms); ex.web_buttons(0); render(120); };
  const key = (k) => { ex.web_keys(1 << k); render(60); ex.web_keys(0); render(60); };
  const WHITE_KEY = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 19, 21, 23, 24, 26], BLACK_KEY = [1, 3, 5, 8, 10, 13, 15, 17, 20, 22, 25];
  const step = (i) => key(WHITE_KEY[i]), drum = (r) => key(BLACK_KEY[r]);
  const loud = (ms) => { const p = peak; peak = 0; render(ms); const v = peak; peak = p; return v; };
  const lit = () => ex.web_lit_keys() >>> 0, word = () => { let s = ""; for (let i = 0, c; (c = ex.web_kid_txt(i)); i++) s += String.fromCharCode(c); return s; };
  const en = !ex.web_kid_translated();
  if (ex.web_playing()) tap(B.PLAY);
  turn(EN.ALGO, -1); turn(EN.ALGO, -1);
  shot("grid_card");
  check("MY BEAT: ALGORITHM two steps left, its card", st().on && ex.web_kid_card() !== 0);
  check("..a kick on every beat to begin with", hits() === "1111,0,0,0");
  render(1500);
  peak = 0; ex.web_keys(1 << WHITE_KEY[2]); render(200); ex.web_keys(0); render(100);
  check(`a white key: a kick on step 3, heard (${peak.toFixed(2)}), the card gone`, hits() === "1115,0,0,0" && peak > 0.03 && !ex.web_kid_card());
  check("..its key lit, with the steps and the drum's key", lit() === [0, 2, 4, 8, 12].reduce((m, i) => m | 1 << WHITE_KEY[i], 1 << BLACK_KEY[0]));
  render(600);
  peak = 0; step(2); render(200);
  check("the same key: out again, with no sound", hits() === "1111,0,0,0" && peak < 0.01);
  peak = 0; drum(1); render(100);
  check(`a black key: the snare, heard (${peak.toFixed(2)})`, st().row === 1 && peak > 0.03);
  render(1500);
  check(`..its word in the band ("${word()}")`, !en || word() === "SNARE");
  step(4); step(12);
  drum(2); for (const i of [0, 2, 4, 6, 8, 10, 12, 14]) step(i);
  drum(3); step(12); step(15);
  check(`four drums (${hits()})`, hits() === "1111,1010,5555,9000");
  drum(5);
  check("the other black keys do nothing", st().row === 3 && hits() === "1111,1010,5555,9000");
  shot("grid");
  tap(B.OCTUP);
  check("OCT+: the drum above", st().row === 2);
  tap(B.OCTDN); tap(B.OCTDN);
  check("OCT-: the one under, round to the first", st().row === 0);
  const track = () => Array.from({ length: 16 }, (_, i) => ex.web_step(3, i) >> 8);
  const want = (lanes, hs) => Array.from({ length: 16 }, (_, i) => hs.reduce((m, h, r) => m | ((h >> i) & 1) << lanes[r], 0)).join();
  check("the sequencer has exactly those hits", track().join() === want([0, 1, 3, 2], [0x1111, 0x1010, 0x5555, 0x9000]));

  // it plays: the steps where they were put, in time (100 BPM: a step 150 ms)
  tap(B.PLAY);
  const on = ex.web_playing(), seen = new Map(); let last = -1;
  for (let i = 0; i < 1200; i++) { render(4); const a = ex.web_seq_at(); if (a !== last) { seen.set(a, (seen.get(a) || 0) + 1); last = a; } }
  check(`PLAY: 16 steps, two bars in 4.8 s (${[...seen.values()].join("")})`, on && seen.size === 16 && [...seen.values()].every((n) => n >= 2 && n <= 3));
  render(130); shot("grid_play");
  let inv = 0;
  for (let i = 0; i < 200; i++) { render(5); const a = ex.web_seq_at(), w = (lit() >>> WHITE_KEY[a]) & 1; inv += w !== ((ex.web_kid_grid(0) >> a) & 1); }
  check(`..the playing step's key the other way round (${inv} of 200 looks)`, inv > 150);
  // what the screen shows while it plays and changes is what a whole new picture would show
  const pic = () => new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240).slice();
  step(5); drum(1); step(7); turn(EN.SELECT, 1); render(1900);
  tap(B.PLAY); render(1500);
  const a = pic(); turn(EN.K2, 1); turn(EN.K2, -1); render(1700);
  const b = pic(); let off = 0; for (let i = 0; i < a.length; i++) off += a[i] !== b[i];
  check(`the screen, drawn piece by piece, is the same drawn whole (${off} px off)`, off === 0);
  check("SELECT: its own tempo", st().bpm === 105);
  drum(0); step(5); drum(1); step(7); turn(EN.SELECT, -1);
  check("..all as it was", hits() === "1111,1010,5555,9000" && st().bpm === 100);

  // the knobs and the effects are the drums'
  const beat = () => { render(900); ex.web_buttons(1 << B.PLAY); render(20); ex.web_buttons(0); const x = []; for (let k = 0; k < 44100 * 2; k += 128) { ex.web_render(128); x.push(...new Float32Array(mem.buffer, ex.web_out_l(), 128)); } ex.web_buttons(1 << B.PLAY); render(40); ex.web_buttons(0); render(900); let e = 0, d = 0, pk = 0; x.forEach((v, i) => { e += v * v; pk = Math.max(pk, Math.abs(v)); if (i) d += (v - x[i - 1]) ** 2; }); return { rms: Math.sqrt(e / x.length), hz: Math.sqrt(d / e) * 44100 / 2 / Math.PI, pk }; };
  const plain = beat();
  turn(EN.K1, -4); check(`KNOB 1 left: big ("${word()}")`, st().tune === -4 && (!en || word() === "BIG")); shot("grid_big");
  const big = beat();
  turn(EN.K1, 8); const small = beat(); shot("grid_small");
  check(`..lower, or higher (${Math.round(big.hz)} < ${Math.round(plain.hz)} < ${Math.round(small.hz)} Hz)`, big.hz < plain.hz && plain.hz < small.hz);
  turn(EN.K1, -4);
  turn(EN.K4, 8); check(`KNOB 4: swing ("${word()}")`, st().swing === 8 && (!en || word() === "SWING"));
  tap(B.PLAY); const when = []; last = ex.web_seq_at();
  for (let i = 0; i < 2600; i++) { render(1); const s = ex.web_seq_at(); if (s !== last) { when.push([s, i]); last = s; } }
  tap(B.PLAY);
  const len = when.slice(1).map(([, t], i) => [when[i][0] & 1, t - when[i][1]]), even = len.filter(([o]) => !o).map(([, t]) => t), odd = len.filter(([o]) => o).map(([, t]) => t);
  check(`..long and short steps (${even[1]}, ${odd[1]} ms)`, even[1] > odd[1] + 40);
  turn(EN.K4, -8);
  turn(EN.K3, 8); const echo = beat(); turn(EN.K3, -8);
  check(`KNOB 3: echo (rms ${plain.rms.toFixed(4)} to ${echo.rms.toFixed(4)})`, echo.rms > plain.rms * 1.03);
  tap(B.EDIT); const giant = beat(); tap(B.EDIT); tap(B.EDIT);
  check(`the top row, on the drums (GIANT ${Math.round(giant.hz)} Hz)`, giant.hz < plain.hz * 0.95);

  tap(B.PLAY); tap(B.FX); render(1200); const hic = loud(300); tap(B.PLAY); render(1500);
  check(`..HICCUP repeats them, and stops with the beat (${hic.toFixed(2)})`, hic > 0.02 && loud(500) < 0.005);
  tap(B.FX); tap(B.FX); render(300);

  // every kit: a drum friend's, all four drums heard, about as loud as the other beats
  const kits = [], quiet = [], pks = [], k0 = ex.web_kid_grid_kit();
  do {
    const f = ex.web_kid_grid_kit(); kits.push(f);
    for (let r = 0; r < 4; r++) { render(700); peak = 0; drum(r); render(150); if (peak < 0.02 * ex.web_master_q12() / 2048) quiet.push(`${f}:${r}`); }
    pks.push(beat().rms); shot(`grid_kit${kits.length}`);
    turn(EN.PRESETS, 1);
  } while (ex.web_kid_grid_kit() !== k0 && kits.length < 20);
  check(`PRESETS: ${kits.length} kits, MY DRUMS the last, every drum heard${quiet.length ? " but " + quiet.join() : ""}`, kits.length === 8 && new Set(kits).size === 7 && !quiet.length);
  check(`..about as loud as each other (${pks.map((v) => v.toFixed(3)).join(" ")})`, Math.max(...pks) < Math.min(...pks) * 2.6);
  check("..the steps stay", hits() === "1111,1010,5555,9000");

  // HOME, REC
  drum(2); tap(B.REC);
  check("REC tapped: the drum's steps wiped", hits() === "1111,1010,0,9000" && track().join() === want([0, 1, 3, 2], [0x1111, 0x1010, 0, 0x9000]));
  tap(B.REC);
  check("REC again: they are back", hits() === "1111,1010,5555,9000");
  const fr = ex.web_kid_friend();
  turn(EN.PRESETS, 1); turn(EN.K1, 2); render(4500);                             // (BEAT BOT; and saved, stopped)

  // outside: it plays under the friend, on every friend, until SEQ
  turn(EN.ALGO, 1); turn(EN.ALGO, 1);
  check("1 FRIEND: PLAY has it still", !st().on && ex.web_kid_beat() === 21 && ex.web_kid_friend() === fr);
  tap(B.PLAY); peak = 0; render(600); const alone = peak; ex.web_keys(1 << 12); render(200);
  check(`..and a key plays the friend over it (peak ${alone.toFixed(2)})`, ex.web_playing() && alone > 0.02 && ex.web_voices(0) > 0);
  ex.web_keys(0); render(100); turn(EN.PRESETS, 1);
  check("another friend: it stays on", ex.web_kid_beat() === 21);
  turn(EN.PRESETS, -1); tap(B.PLAY);
  const mineE = [0, 1].map((i) => ex.web_step(3, i));
  tap(B.SEQ); check("SEQ: DANCE, the first", ex.web_kid_beat() === 0 && hits() === "1111,1010,5555,9000");
  for (let i = 0; i < 21; i++) tap(B.SEQ);
  check("..and round to it, after BREAK", ex.web_kid_beat() === 21 && [0, 1].every((i) => ex.web_step(3, i) === mineE[i]));
  tap(B.SAVE); let n = 0; while (ex.web_kid_wbeat() !== 22 && n++ < 30) tap(B.SEQ);
  check("WRITE has it too", ex.web_kid_wbeat() === 22 && ex.web_step(3, 0) >> 8 === 9);
  n = 0; while (ex.web_kid_wbeat() !== 0 && n++ < 30) tap(B.SEQ);
  tap(B.SAVE); check("..and out of WRITE it is on again", ex.web_kid_beat() === 21);

  // off and on again
  render(4500);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const { instance: i2 } = await WebAssembly.instantiate(fs.readFileSync(wasmPath), {}), e2 = i2.exports;
  e2._initialize(); new Uint8Array(e2.memory.buffer, e2.web_nor(), e2.web_nor_size()).set(nor); e2.web_boot();
  for (let i = 0; i < 700; i++) e2.web_render(128);
  check(`off and on: kept (${hits(e2)}, kit ${e2.web_kid_grid_kit()}, big and small ${st(e2).tune})`, hits(e2) === hits() && e2.web_kid_grid_kit() === ex.web_kid_grid_kit() && st(e2).tune === 2 && st(e2).bpm === 100);

  turn(EN.ALGO, -1); turn(EN.ALGO, -1);
  ex.web_buttons(1 << B.REC); render(2300); ex.web_buttons(0); render(100);
  check(`REC held 2 s: a new beat ("${word()}")`, hits() === "0,0,0,0" && (!en || word() === "NEW BEAT") && track().every((v) => v === 0));
  shot("grid_new");
  turn(EN.K1, -2); turn(EN.PRESETS, -1); turn(EN.ALGO, 1); turn(EN.ALGO, 1);
  check("an empty one: outside, the friend's own beat", ex.web_kid_beat() !== 21);
  for (let i = 0, was = 0; i < 22; i++) { tap(B.SEQ); if (ex.web_kid_beat() === 21) was++; if (i === 21) check("..and SEQ passes it by", was === 0); }
  ex.web_kid_friend_set(1); render(50); ex.web_kid_friend_set(0); render(300);
}

// MY DRUMS (kid_drums.c): SONG's first picture, left of MY BEAT: a friend for each of the four drums (PRESETS), KNOB 1 to 4 its size,
// shape, brightness and crunch, REC a surprise and back; it is one more kit in MY BEAT, LOOPS and WRITE have it, and it is kept
{
  const dr = (r, e = ex) => { const v = e.web_kid_drums(r); return { snd: v & 15, size: ((v >> 4) & 15) - 4, len: ((v >> 8) & 15) - 4, bright: ((v >> 12) & 15) - 4, crunch: (v >> 16) & 15, on: (v >> 20) & 1, open: (v >> 21) & 1 }; };
  const all = (e = ex) => [0, 1, 2, 3].map((r) => { const d = dr(r, e); return [d.snd, d.size, d.len, d.bright, d.crunch].join(" "); }).join();
  const hits = (e = ex) => [0, 1, 2, 3].map((r) => e.web_kid_grid(r).toString(16)).join(), row = () => ex.web_kid_grid_set() & 15;
  const turn = (r, d) => { raw.web_enc(r, d); render(150); };
  const tap = (b, ms = 80) => { ex.web_buttons(1 << b); render(ms); ex.web_buttons(0); render(120); };
  const key = (k) => { ex.web_keys(1 << k); render(60); ex.web_keys(0); render(60); };
  const word = () => { let s = ""; for (let i = 0, c; (c = ex.web_kid_txt(i)); i++) s += String.fromCharCode(c); return s; };
  const pic = () => new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240).slice();
  const hit = (k = [0, 2, 4, 6][row()]) => { // the chosen drum alone: how loud, how high, how long
    render(1200); const x = []; ex.web_keys(1 << k);
    for (let n = 0; n < 44100; n += 128) { if (n > 2600) ex.web_keys(0); ex.web_render(128); x.push(...new Float32Array(mem.buffer, ex.web_out_l(), 128)); }
    let e = 0, d = 0, top = 0, end = 0; x.forEach((v, i) => { e += v * v; if (i) d += (v - x[i - 1]) ** 2; });
    for (let i = 0; i + 882 < x.length; i += 882) { let s = 0; for (let j = i; j < i + 882; j++) s += x[j] ** 2; s = Math.sqrt(s / 882); top = Math.max(top, s); if (s > top * 0.1 && s > 0.001) end = i / 44.1; }
    return { top, hz: Math.sqrt(d / e) * 22050 / Math.PI, end };
  };
  const en = !ex.web_kid_translated(), FIRST = "0 0 0 0 0,2 0 0 0 0,4 0 0 0 0,3 0 0 0 0";
  goMode(11); const beat0 = hits(), kit0 = ex.web_kid_grid_kit();
  turn(EN.ALGO, -1); shot("drums_card");
  check("MY DRUMS: ALGORITHM one step left of MY BEAT, its card", dr(0).open && ex.web_kid_card() !== 0 && all() === FIRST);
  turn(EN.ALGO, 1);
  check("only a look: MY BEAT's kit and steps as they were", !dr(0).open && !dr(0).on && hits() === beat0 && ex.web_kid_grid_kit() === kit0);
  turn(EN.ALGO, -1); render(1900);
  peak = 0; key(0);
  check(`a key: the first drum, heard (${peak.toFixed(2)}), the card gone, its word ("${word()}")`, row() === 0 && peak > 0.02 && !ex.web_kid_card() && (!en || word() === "BOOM"));
  shot("drums");
  key(2); const r1 = row(); key(4); const r2 = row(); key(6); const r3 = row(); key(7);
  check("the next white keys: the others, and round again", r1 === 1 && r2 === 2 && r3 === 3 && row() === 0);
  key(3); check("a black key: a drum too", row() === 1);
  tap(B.OCTDN); check("OCT-: the next one", row() === 2); tap(B.OCTUP); tap(B.OCTUP);
  check("..its keys are lit (" + ex.web_lit_keys().toString(16) + ")", row() === 0 && [0, 7, 14, 21].every((k) => (ex.web_lit_keys() >> k) & 1) && !((ex.web_lit_keys() >> 2) & 1));

  // sixteen friends: every one heard, about as loud, and no two alike; every knob does something to every one
  const res = [], words = new Set(), dull = [];
  for (let i = 0; i < 16; i++) {
    const at = hit(), n = dr(0).snd; res.push(at); render(1700); words.add(word());
    const two = (r, f) => { turn(r, -4); const a = hit(); turn(r, 8); const b = hit(); turn(r, -4); if (!f(a, b)) dull.push(`${n}:${r - EN.K1 + 1}`); };
    two(EN.K1, (a, b) => b.hz > a.hz * 1.15 || n === 2);                      // (the SNARE: mostly noise, its shell alone moves)
    two(EN.K2, (a, b) => b.end > a.end * 1.2);
    two(EN.K3, (a, b) => Math.abs(b.hz / a.hz - 1) > 0.02 || Math.abs(b.top / a.top - 1) > 0.1);
    turn(EN.K4, 8); const c = hit(); turn(EN.K4, -8); if (Math.abs(c.hz / at.hz - 1) < 0.05) dull.push(`${n}:4`);
    turn(EN.PRESETS, 1);
  }
  check(`PRESETS: 16 friends and round, a word each (${[...words].join(" ")})`, dr(0).snd === 0 && words.size === 16);
  check(`..every one heard (rms ${Math.min(...res.map((r) => r.top)).toFixed(3)} to ${Math.max(...res.map((r) => r.top)).toFixed(3)})`, Math.min(...res.map((r) => r.top)) > 0.012 * ex.web_master_q12() / 2048 && Math.max(...res.map((r) => r.top)) < Math.min(...res.map((r) => r.top)) * 5);
  check(`..and every knob heard on each${dull.length ? " but " + dull.join() : ""}`, !dull.length);
  check("..all four drums as they were", all() === FIRST);

  // the knobs on one drum leave the others alone; the screen drawn in pieces is the same drawn whole
  turn(EN.K1, -9); turn(EN.K2, 2); const w2 = word(); turn(EN.K3, -1); turn(EN.K4, 3);
  check(`KNOB 1 to 4 on the first (${all()})`, all() === "0 -4 2 -1 3,2 0 0 0 0,4 0 0 0 0,3 0 0 0 0" && (!en || (w2 === "LONG" && word() === "CRUNCH")));
  key(2); turn(EN.PRESETS, -1); turn(EN.K1, 3); key(6); turn(EN.PRESETS, 7); turn(EN.K4, 8);
  shot("drums_mine");
  tap(B.PLAY); render(900); shot("drums_play"); tap(B.PLAY); render(1900);
  const a = pic(); tap(B.HOME); tap(B.HOME); render(2000);
  const b = pic(); let off = 0; for (let i = 0; i < a.length; i++) off += a[i] !== b[i];
  check(`the screen, drawn piece by piece, is the same drawn whole (${off} px off)`, off === 0 && dr(0).open);

  const mine = all();
  tap(B.REC); const sur = all();
  check("REC: a surprise for the chosen drum only", sur !== mine && sur.split(",").slice(0, 3).join() === mine.split(",").slice(0, 3).join());
  tap(B.REC); check("REC again: the one before is back", all() === mine);

  // MY BEAT has it as a kit, and PRESETS leaves it and comes back
  turn(EN.ALGO, 1);
  check("MY BEAT: with these drums, the beat there", dr(0).on && !dr(0).open && all() === mine);
  render(1900); shot("drums_grid"); key(1); render(1700);
  check(`..their words ("${word()}")`, !en || word() === "BOOM");
  turn(EN.PRESETS, 1); const off1 = dr(0).on, kf = ex.web_kid_grid_kit(); turn(EN.PRESETS, -1);
  check("PRESETS: the first kit after it, and back to it", !off1 && dr(0).on && kf === 12 && all() === mine);
  const same = () => { goMode(11); render(300); tap(B.PLAY); const x = []; for (let k = 0; k < 44100; k += 128) { ex.web_render(128); x.push(...new Float32Array(mem.buffer, ex.web_out_l(), 128)); } tap(B.PLAY); render(1500); let e = 0, d = 0; x.forEach((v, i) => { e += v * v; if (i) d += (v - x[i - 1]) ** 2; }); return Math.sqrt(d / e) * 22050 / Math.PI; };
  const step0 = hits(); if (hits() === "0,0,0,0") key(0);
  const hm = same(); turn(EN.PRESETS, 1); const hs = same(); turn(EN.PRESETS, -1);
  check(`..and it plays them, not the kit's (${Math.round(hm)} and ${Math.round(hs)} Hz)`, Math.abs(hm / hs - 1) > 0.1);
  goMode(0); check("1 FRIEND: MY BEAT plays on, with them", ex.web_kid_beat() === 21 && dr(0).on);
  goMode(14); let n = 0; while (ex.web_kid_wbeat() !== 0 && n++ < 30) tap(B.SEQ);
  tap(B.SEQ); check("LOOPS: SEQ from NO BEAT has MY BEAT first, with them", ex.web_kid_wbeat() === 22 && dr(0).on);
  const order = []; for (let i = 0; i < 22; i++) { tap(B.SEQ); order.push(ex.web_kid_wbeat()); }
  check(`..then the 21 others, and NO BEAT (${order.join(" ")})`, order.join() === [...Array(21).keys()].map((i) => i + 1).concat(0).join());
  n = 0; while (ex.web_kid_wbeat() !== 0 && n++ < 30) tap(B.SEQ);

  goMode(15); render(4500);
  const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  const { instance: i2 } = await WebAssembly.instantiate(fs.readFileSync(wasmPath), {}), e2 = i2.exports;
  e2._initialize(); new Uint8Array(e2.memory.buffer, e2.web_nor(), e2.web_nor_size()).set(nor); e2.web_boot();
  for (let i = 0; i < 700; i++) e2.web_render(128);
  check(`off and on: the drums kept (${all(e2)}), and that they are the kit`, all(e2) === mine && dr(0, e2).on === 1 && hits(e2) === hits());
  const g0 = hits(); ex.web_buttons(1 << B.REC); render(2300); ex.web_buttons(0); render(100);
  check(`REC held 2 s: the first four again, the steps stay ("${word()}")`, all() === FIRST && hits() === g0 && (!en || word() === "NEW DRUMS"));
  // back to how the tests after this expect it
  goMode(11); turn(EN.PRESETS, 1); while (ex.web_kid_grid_kit() !== kit0) turn(EN.PRESETS, 1);
  ex.web_buttons(1 << B.REC); render(2300); ex.web_buttons(0); render(100);
  goMode(14); n = 0; while (ex.web_kid_wbeat() !== 0 && n++ < 30) tap(B.SEQ);
  tap(B.SEQ); check("LOOPS with no beat made: SEQ goes from NO BEAT to DANCE", ex.web_kid_wbeat() === 1);
  n = 0; while (ex.web_kid_wbeat() !== 0 && n++ < 30) tap(B.SEQ);
  check("..and from BREAK to NO BEAT", n === 21);
  goMode(0); ex.web_kid_friend_set(1); render(50); ex.web_kid_friend_set(0); render(300);
}

// MY FRIEND (kid_make.c): ALGORITHM three steps left of 1 FRIEND: PRESETS the body, SELECT the face, KNOB 1 to 4 the color, the
// hat, the sky and the sound; HOME a surprise and back, SAVE its name (a letter a key) and it is on PRESETS, one step
// left of DUCKY; the SOUND LAB's settings are its own, WRITE has them too, and all of it is kept over power-off
{
  const MADE = 120, st = (e = ex) => { const v = e.web_kid_make(); return { used: v & 63, slot: (v >> 8) & 7, changed: (v >> 16) & 1, naming: (v >> 17) & 1, on: (v >> 18) & 1 }; };
  const rec = (s = 6, e = ex) => { const b = (i) => e.web_kid_make_byte(s, i); return { body: b(0) & 15, face: b(0) >> 4, color: b(1) & 15, hat: b(1) >> 4, sky: b(2), base: b(3), lab: b(4) | b(5) << 8 }; };
  const all = (s = 6, e = ex) => Array.from({ length: 13 }, (_, i) => e.web_kid_make_byte(s, i)).join();
  const turn = (r, d) => { for (let i = 0; i < Math.abs(d); i++) { ex.web_enc(r, Math.sign(d)); render(60); } render(100); };
  const tap = (b, ms = 80) => { ex.web_buttons(1 << b); render(ms); ex.web_buttons(0); render(150); };
  const key = (k) => { ex.web_keys(1 << k); render(60); ex.web_keys(0); render(60); };
  const type = (w) => { for (const c of w) key(c.charCodeAt(0) - 65); };
  const word = () => { let s = ""; for (let i = 0, c; (c = ex.web_kid_txt(i)); i++) s += String.fromCharCode(c); return s; };
  const name = (e = ex) => { let s = ""; for (let i = 0, c; (c = e.web_kid_name(i)); i++) s += String.fromCharCode(c); return s; };
  const pic = () => new Uint16Array(mem.buffer, ex.web_screen(), 240 * 240).slice();
  const lab = () => { const v = ex.web_kid_lab(); return [(v & 15) - 4, ((v >> 4) & 15) - 4, (v >> 8) & 15, (v >> 12) & 15].join(); };
  const params = () => Array.from({ length: 128 }, (_, i) => ex.web_kid_param(i)).join();
  const gate = (v, i) => i !== 32;                                              // (P_SGATE: the last song's steps, no sound of a key)
  const en = !ex.web_kid_translated(), hat0 = ex.web_kid_hat();
  const again = async () => {
    const nor = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
    const e = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
    e._initialize(); new Uint8Array(e.memory.buffer, e.web_nor(), e.web_nor_size()).set(nor); e.web_boot();
    for (let i = 0; i < 500; i++) e.web_render(128);
    return e;
  };
  if (ex.web_playing()) tap(B.PLAY);
  ex.web_kid_friend_set(50); render(200);                                       // ELEPHANT, brighter and shorter in the SOUND LAB
  turn(EN.ALGO, -1); turn(EN.K1, 2); turn(EN.K2, -1); turn(EN.K3, 3);
  const mine = lab();
  turn(EN.ALGO, 1); ex.web_kid_friend_set(0); render(200);
  check("MY FRIEND: none to begin with", st().used === 0 && !st().on);
  turn(EN.PRESETS, -1);
  check("..one step left of DUCKY: the last friend, as before", ex.web_kid_friend() < NF); turn(EN.PRESETS, 1);
  const ducky = params();
  turn(EN.ALGO, -3);
  shot("make_card");
  check("MY FRIEND: ALGORITHM three steps left, its card", st().on && ex.web_kid_card() !== 0 && ex.web_kid_friend() === MADE + 6);
  turn(EN.ALGO, -1); check("..and that is the end of the dial", st().on);
  render(1500);
  const r0 = rec(), own = params();
  check("..with DUCKY's sound", own === ducky && r0.lab === 0);
  const seen = {}, steps = [["body", EN.PRESETS, 12], ["face", EN.SELECT, 12], ["color", EN.K1, 12], ["hat", EN.K2, 11], ["sky", EN.K3, 14]];
  const p0 = pic();
  for (const [what, r, n] of steps) {
    const a = rec(), vals = new Set(); let words = new Set(), fine = true;
    for (let i = 0; i < n; i++) { turn(r, 1); vals.add(rec()[what]); words.add(word()); fine &&= word().length > 0; if (i === 4) shot(`make_${what}`); }
    seen[what] = [...words];
    check(`${what}: ${vals.size}, a word each, and round again (${seen[what].slice(0, 3).join(", ")} ..)`, vals.size === n && words.size === n && fine && JSON.stringify(rec()) === JSON.stringify(a) && !ex.web_kid_card());
    turn(r, -1); check(`..left goes back`, rec()[what] !== a[what]); turn(r, 1);
  }
  check("..the sound as it was", params() === own);
  turn(EN.PRESETS, 2); turn(EN.SELECT, 5); turn(EN.K1, 3); turn(EN.K3, 2);      // a bunny
  check("its picture changes", pic().some((v, i) => v !== p0[i]));
  // its sound: the first after DUCKY's own is the child's ELEPHANT
  turn(EN.K4, 1);
  check(`KNOB 4: the child's own sound first ("${word()}")`, rec().base !== 0 && rec().lab !== 0 && lab() === mine && (!en || word() === "MY ELEPHANT"));
  const labbed = params(); shot("make_sound");
  const snd = new Set([rec().base + ":" + rec().lab]); let quiet = 0;
  for (let i = 0; i < 25; i++) { turn(EN.K4, 1); const s = rec().base + ":" + rec().lab; if (snd.has(s)) break; snd.add(s); peak = 0; ex.web_keys(1 << 12); render(400); ex.web_keys(0); render(100); if (peak < 0.015) quiet++; }
  check(`..${snd.size} sounds, each heard, and round again`, snd.size === 17 && !quiet && params() === labbed);
  // HOME: a surprise, and back
  const before = all();
  tap(B.REC); const sur = all(); shot("make_surprise");
  check("REC: a surprise, with the same sound", sur !== before && lab() === mine);
  tap(B.REC); check("REC again: as it was", all() === before);
  // leaving without SAVE: the friend from before, and it waits
  turn(EN.ALGO, 3);
  check("left without SAVE: the friend from before is back", ex.web_kid_friend() === 0 && !st().on && lab() === "0,0,0,0");
  turn(EN.PRESETS, 1); turn(EN.ALGO, -3);
  check("..and it waits there", all() === before && st().changed);
  // SAVE, a name
  tap(B.SAVE);
  check("SAVE: its name", st().naming && st().used === 0); shot("make_name0");
  peak = 0; ex.web_keys(1 << 9); render(150); check(`..a key is a letter, and still sounds (${peak.toFixed(2)})`, peak > 0.02); ex.web_keys(0); render(60);
  type("OZY"); key(26); type("Y"); turn(EN.PRESETS, 1); turn(EN.ALGO, 1); shot("make_name");
  tap(B.HOME); check("HOME: back to making it, nothing kept", !st().naming && st().on && st().used === 0 && all().split(",").slice(0, 6).join() === before.split(",").slice(0, 6).join());
  tap(B.SAVE); type("ABCDEFGHIJ"); for (let i = 0; i < 12; i++) key(26); type("JOZY");
  tap(B.SAVE); render(300); shot("make_saved");
  check(`SAVE: kept, in 1 FRIEND, by name ("${name()}")`, st().used === 1 && !st().on && ex.web_kid_friend() === MADE && name() === "JOZY" && lab() === mine && params() === labbed);
  render(2500); ex.web_keys((1 << 7) | (1 << 14)); render(300); shot("make_plays"); ex.web_keys(0); render(200);
  turn(EN.PRESETS, 1); check("PRESETS: DUCKY is one step right", ex.web_kid_friend() === 0);
  turn(EN.PRESETS, -1); check("..and it is one step left of DUCKY", ex.web_kid_friend() === MADE);
  // tuned further in the SOUND LAB; the ELEPHANT keeps its own
  turn(EN.ALGO, -1); check("SOUND LAB: with the settings it came with", lab() === mine);
  turn(EN.K1, 2); turn(EN.K4, 4); const tuned = lab(), tp = params(); shot("make_lab");
  tap(B.REC); check("..REC there: BEFORE, its base's own sound", lab() === "0,0,0,0"); tap(B.REC);
  ex.web_kid_friend_set(50); render(150); check("..the ELEPHANT keeps its own", lab() === mine);
  turn(EN.ALGO, 1); ex.web_kid_friend_set(MADE); render(150);
  check(`..and so does the child's (${tuned})`, lab() === tuned && params() === tp && tuned !== mine);
  render(4500);
  const e2 = await again();
  e2.web_kid_friend_set(MADE); for (let i = 0; i < 100; i++) e2.web_render(128);
  check("off and on: kept, its looks, its name and its sound", st(e2).used === 1 && all(0, e2) === all(0) && name(e2) === "JOZY" && e2.web_kid_friend() === MADE && Array.from({ length: 128 }, (_, i) => e2.web_kid_param(i)).filter(gate).join() === tp.split(",").filter(gate).join());
  // WRITE: in the band, sounding as the child made it
  tap(B.SAVE); render(200); turn(EN.PRESETS, 1); turn(EN.PRESETS, -1); key(12); key(14);   // (in the band, though another song has a full one)
  let t = -1; for (let i = 0; i < 3; i++) if (ex.web_kid_trk_tone(i)) t = i;
  check(`WRITE: in the band as the child made it (track ${t + 1}, BRIGHT ${t < 0 ? 0 : ex.web_kid_trk_tone(t)})`, t >= 0 && ex.web_kid_trk_tone(t) === 4);
  render(300); shot("make_write");
  tap(B.SAVE); render(200);
  // from here MY FRIEND changes it
  turn(EN.ALGO, -3);
  check("MY FRIEND on it: that one is changed", st().slot === 1 && !st().changed && all() === all(0));
  turn(EN.K1, 1); tap(B.SAVE); tap(B.SAVE); render(200);
  check("..and kept in its place, with its name", st().used === 1 && name() === "JOZY" && ex.web_kid_friend() === MADE);
  // REC held: it goes, and REC and SAVE bring it back
  turn(EN.ALGO, -3); const jozy = all();
  tap(B.REC); tap(B.REC); check("REC tapped, and again: as it was", st().used === 1 && all() === jozy);
  ex.web_buttons(1 << B.REC); render(2300); ex.web_buttons(0); render(100);
  check(`REC held 2 s: gone ("${word()}")`, st().used === 0 && all() !== jozy && (!en || word() === "BYE BYE"));
  tap(B.REC); check("..REC: there again", all() === jozy); tap(B.SAVE); tap(B.SAVE); render(200);
  check("..and SAVE keeps it", st().used === 1 && name() === "JOZY");
  // six of them, no more
  const made = [];
  for (let i = 1; i < 6; i++) { ex.web_kid_friend_set(i); render(60); turn(EN.ALGO, -3); turn(EN.PRESETS, i); tap(B.SAVE); if (i > 1) type("NO" + "ABCDEF"[i]); tap(B.SAVE); render(100); made.push(name()); }
  check(`six friends (${made.join(", ")})`, st().used === 63 && made[0] === (en ? "MY FRIEND" : made[0]) && made[4] === "NOF");
  turn(EN.PRESETS, 1); turn(EN.PRESETS, -6); check("..all on PRESETS", ex.web_kid_friend() === MADE);
  ex.web_kid_friend_set(3); render(60); turn(EN.ALGO, -3); turn(EN.K1, 1); tap(B.SAVE);
  check(`a seventh: no room ("${word()}")`, !st().naming && st().used === 63 && (!en || word() === "NO ROOM"));
  ex.web_buttons(1 << B.REC); render(2300); ex.web_buttons(0); render(100);
  check(`REC held on a new one: another ("${word()}")`, st().used === 63 && !st().changed && (!en || word() === "NEW FRIEND"));
  turn(EN.ALGO, 3); render(4500);
  const e3 = await again(); check("off and on: all six", st(e3).used === 63);
  for (let i = 0; i < 6; i++) { ex.web_kid_friend_set(MADE + i); render(60); turn(EN.ALGO, -3); ex.web_buttons(1 << B.REC); render(2300); ex.web_buttons(0); render(100); turn(EN.ALGO, 3); }
  check("all gone: DUCKY", st().used === 0 && ex.web_kid_friend() === 0);
  ex.web_kid_friend_set(MADE); render(60); check("..an empty place is DUCKY too", ex.web_kid_friend() === 0);
  ex.web_kid_friend_set(50); render(60); turn(EN.ALGO, -1); turn(EN.K1, -2); turn(EN.K2, 1); turn(EN.K3, -3); turn(EN.ALGO, 1);
  ex.web_kid_friend_set(0); render(4500);
  check("..and the hat is still everyone's own", ex.web_kid_hat() === hat0);
}

// a game changes nothing outside it: OCT-, OCT+ and KNOB 1 in the games leave the octave as it was (Tyler's report), and
// CHORDS' LOFI beat gives way to the one before it
{
  const tap = (b) => { ex.web_buttons(1 << b); render(60); ex.web_buttons(0); render(150); };
  const turn = (r, n) => { for (let i = 0; i < Math.abs(n); i++) { ex.web_enc(r, Math.sign(n)); render(60); } };
  const oct = () => ex.web_kid_oct();
  ex.web_kid_friend_set(1); render(100);
  for (let i = 0; i < 4 && oct(); i++) tap(oct() < 0 ? B.OCTUP : B.OCTDN);   // (from the middle)
  turn(EN.ALGO, 3);                                                          // (ACCORDION, the last before the games)
  const names = ["GUESS", "FOLLOW", "CHORDS", "COPY ME", "ECHO BEAT", "HIGH OR LOW"], bad = [];
  for (const start of [0, 1]) {
    if (start) tap(B.OCTUP);
    const was = oct();
    for (let g = 0; g < 6; g++) {
      turn(EN.ALGO, 1 + g); render(1200);
      for (const f of [() => { tap(B.OCTDN); tap(B.OCTDN); tap(B.OCTDN); }, () => turn(EN.K1, -4), () => turn(EN.K1, 3)]) {
        f();
        if (oct() !== start * 16) bad.push(`${names[g]} in it ${oct()}`);
      }
      turn(EN.ALGO, -1 - g);
      if (oct() !== was || was !== start * 17) bad.push(`${names[g]} after ${oct()}`);
    }
  }
  check(`the games leave the octave as it was, and play at their own (${bad.join(", ") || "all six"})`, !bad.length);
  tap(B.OCTDN);
  check("..and out of them OCT- still works", oct() === 0);
  ex.web_kid_friend_set(33); render(60);
  tap(B.SEQ); tap(B.SEQ);
  const beat = ex.web_kid_beat();
  turn(EN.ALGO, 3); tap(B.PLAY); render(400);
  const lofi = ex.web_kid_beat();
  tap(B.PLAY); render(200); turn(EN.ALGO, -3);
  check(`CHORDS plays LOFI, and the beat before it is back after (${beat}, ${lofi}, ${ex.web_kid_beat()})`,
        lofi === 11 && beat !== 11 && ex.web_kid_beat() === beat);
  turn(EN.ALGO, -3); ex.web_kid_friend_set(0); render(100);
}

// the menu: HOME opens it, silent keys; C D E F or a dial and HOME pick; each place is where it was left; ALGORITHM stays
// inside a place; SURPRISE is a surprise friend; a game starts with the beat stopped
{
  const tap = (b) => { ex.web_buttons(1 << b); render(60); ex.web_buttons(0); render(100); };
  const algo = (n) => { for (let i = 0; i < Math.abs(n); i++) { raw.web_enc(EN.ALGO, Math.sign(n)); render(40); } };
  const key = (k) => { ex.web_keys(1 << k); render(100); ex.web_keys(0); render(100); };
  goMode(0); ex.web_kid_friend_set(0); render(2500); tap(B.OCTUP); tap(B.OCTDN);
  const same = () => where().m === 0 && !where().menu;
  tap(B.HOME); shot("menu");
  check("HOME: the menu, on the place the child is in", where().menu === 1 && where().sel === 0);
  let lit = 0; for (let t = 0; t < 700; t += 50) { render(50); lit |= ex.web_lit_keys(); }
  check("..its four keys lit (C D E F)", (lit & 0x7FFFFFF) === ((1 << 7) | (1 << 9) | (1 << 11) | (1 << 12)));
  render(1500); peak = 0; key(8); key(14); key(26);
  check(`..another key does nothing, and none sounds (peak ${peak.toFixed(4)})`, where().menu === 1 && peak < 0.002);
  const f0 = ex.web_kid_friend(), sky = ex.web_kid_scene();
  tap(B.HOME); check("HOME again: back, nothing changed", same() && ex.web_kid_friend() === f0 && ex.web_kid_scene() === sky);
  const ends = [];
  algo(-9); ends.push(where().m); algo(9); ends.push(where().m); shot("strip_play");
  tap(B.HOME); key(9); ends.push(where().m); algo(-9); ends.push(where().m); algo(9); ends.push(where().m); shot("strip_games");
  tap(B.HOME); key(11); ends.push(where().m); algo(9); ends.push(where().m); shot("strip_song"); algo(-9); ends.push(where().m); algo(3);
  check(`ALGORITHM stays inside a place (${ends.join(" ")})`, ends.join() === "12,3,4,4,9,11,13,15");
  tap(B.HOME); check("the menu from WRITE: on SONG", where().sel === 2);
  key(7); const p = where().m; tap(B.HOME); key(21); const g = where().m; tap(B.HOME); key(23); const w = where().m;
  check(`each place is where it was left, by the C D E an octave up too (${p}, ${g}, ${w})`, p === 3 && g === 9 && w === 13);
  tap(B.HOME); raw.web_enc(EN.ALGO, -1); render(60); raw.web_enc(EN.PRESETS, -1); render(60); tap(B.PLAY);
  check("a dial and PLAY go there too", where().m === 3 && !where().menu);
  algo(-1); render(2200); check("the strip goes after a moment", !where().strip);
  tap(B.HOME); raw.web_enc(EN.ALGO, 1); render(60); raw.web_enc(EN.ALGO, 1); render(60); raw.web_enc(EN.ALGO, 1); render(60); tap(B.HOME);
  const f1 = ex.web_kid_friend(); tap(B.HOME); key(12);
  check(`SURPRISE, turned to or by F: another friend, in the same place (${f0}, ${f1}, ${ex.web_kid_friend()})`,
        f1 !== f0 && ex.web_kid_friend() !== f1 && where().m === 2);
  tap(B.HOME); key(11); if (where().m !== 13) algo(1); tap(B.HOME); key(12);
  check("..from WRITE: a friend in PLAY", where().m === 2 && !where().menu);
  tap(B.PLAY); render(300); const on = ex.web_playing(); tap(B.HOME); key(9); render(300);
  check("into a game: the beat stops", on === 1 && ex.web_playing() === 0);
  algo(-9); algo(2); tap(B.PLAY); render(300); const lofi = ex.web_playing(); algo(1); render(300);
  check("..and from CHORDS' beat to COPY ME, where PLAY could not stop it", lofi === 1 && ex.web_playing() === 0 && where().m === 7);
  goMode(9); for (let t = 0; t < 9000 && (ex.web_kid_hilo() & 15) !== 2; t += 20) render(20);
  const pair = ex.web_kid_hilo() & 0xFFFF10; tap(B.HOME); render(3000); tap(B.HOME); render(100);
  const after = ex.web_kid_hilo();
  check("the menu over a game: the same question again after it", (after & 0xFFFF10) === pair && (after & 15) !== 2);
  tap(B.HOME); ex.web_buttons(1 << B.HOME); render(1400); const vol = where().menu; ex.web_buttons(0); render(2600);
  check("HOME held from the menu: the grown-ups' VOLUME, not the menu again", !vol && !where().menu);
  goMode(0); ex.web_kid_friend_set(0); render(200);
}

// LOOPS (SONG's second picture, and SAVE): four loops of 16 steps, recorded as they are played, and the song they make. The keys'
// times are counted in samples from the loop's first step, so a step is exact
{
  goMode(14); render(2500);
  const st = () => { const v = ex.web_kid_loops(); return { on: v & 1, sel: (v >> 4) & 15, loop: (v >> 8) & 15, rec: (v >> 12) & 15, count: (v >> 16) & 1, at: v >>> 20 }; };
  const tap = (b, ms = 60) => { ex.web_buttons(1 << b); render(ms); ex.web_buttons(0); render(100); };
  const turn = (e, n) => { for (let i = 0; i < Math.abs(n); i++) { ex.web_enc(e, Math.sign(n)); render(40); } };
  const until = (f, ms = 12000) => { let n = 0; for (; !f() && n < ms * 44.1; n += 128) ex.web_render(128); return n / 44.1; };
  // a loop's steps: "7" a note of key 7 by the band's first friend, "1:7" by its second, "+" a chord, "-" the first friend's note held on
  const loop = (l) => [...Array(16).keys()].map((c) => {
    const n = [0, 1, 2].map((j) => ex.web_kid_step(l * 16 + c, j)).filter((x) => x).map((x) => (x >> 5 ? `${x >> 5}:` : "") + ((x & 31) - 1)), h = ex.web_kid_step(l * 16 + c, 3);
    return n.concat([0, 1, 2].filter((i) => (h >> i) & 1).map((i) => (i ? `${i}:` : "") + "-")).join("+") || "."; }).join(" ");
  const song = () => [...Array(8).keys()].map((i) => " ABCD"[ex.web_kid_song_at(i)]).join("").trim();
  const words = () => { let w = ""; for (let i = 0, c; (c = ex.web_kid_txt(i)); i++) w += String.fromCharCode(c); return w; };
  tap(B.REC, 60); tap(B.PLAY); turn(EN.K1, 9); check("LOOPS: KNOB 1 goes past D to the song", st().on === 1 && st().sel === 4);
  tap(B.REC, 2300); check("..REC held there: a new song, all four empty", [0, 1, 2, 3].every((l) => /^[ .]+$/.test(loop(l))) && song() === "" && st().sel === 0);
  render(1700); shot("loops_empty");
  turn(EN.SELECT, -30); turn(EN.SELECT, 8);                                    // 100 BPM: a step 300 ms, 13230 samples
  ex.web_enc(EN.PRESETS, 1); render(30);                                       // (a turn away and back: DUCKY in the band's first place,
  while (ex.web_kid_friend() !== 0) ex.web_enc(EN.PRESETS, -1), render(30);    // whoever was there and whoever played last)
  const S = 13230;
  // play notes [step, key, steps held] from the first step on, off samples early (-) or late
  const play = (tune, off = 0) => {
    const ev = []; let t = 0, m = 0;
    for (const [a, k, l] of tune) ev.push([a * S + off, 1 << k, 1], [(a + l) * S + off - 2000, 1 << k, 0]);
    ev.sort((a, b) => a[0] - b[0]);
    for (const [at, k, on] of ev) { for (; t < at; t += 128) ex.web_render(128); m = on ? m | k : m & ~k; ex.web_keys(m); }
    until(() => st().rec === 0); render(20);
  };
  render(2000); peak = 0; ex.web_keys(1 << 7); render(300); ex.web_keys(0); render(600);
  check(`..a key plays the friend, and writes nothing (peak ${peak.toFixed(3)})`, peak > 0.02 && loop(0) === Array(16).fill(".").join(" "));
  tap(B.REC); render(900); const c1 = st(); shot("loops_count");
  const lead = until(() => ex.web_playing()) + 1060;
  check(`..REC counts in, a bar (${Math.round(lead)} ms at 100)`, c1.count === 1 && c1.rec === 1 && Math.abs(lead - 2400) < 60);
  play([[0, 7, 1], [1, 7, 1], [2, 14, 1], [3, 14, 1], [4, 16, 1], [5, 16, 1], [6, 14, 2], [8, 12, 1], [9, 12, 1], [10, 11, 1], [11, 11, 1], [12, 9, 1], [13, 9, 1], [14, 7, 2]]);
  const TW = "7 7 14 14 16 16 14 - 12 12 11 11 9 9 7 -";
  check(`..Twinkle played in is written as it was played (${loop(0)})`, loop(0) === TW);
  check("..once round and it stops recording, and plays on", st().rec === 0 && ex.web_playing() === 1 && song() === "A");
  render(500); peak = 0; render(2000); check(`..and is heard, with no key pressed (peak ${peak.toFixed(3)})`, peak > 0.02);
  ex.web_keys(1 << 26); render(100); ex.web_keys(0); render(200); check("..a key over it is not written", loop(0) === TW);
  // a layer by another friend, played 100 ms early
  turn(EN.PRESETS, 1); until(() => st().at === 15); until(() => st().at === 0); tap(B.REC, 20); until(() => st().at === 3); ex.web_render(128);
  for (let n = 0; n < S - 4410; n += 128) ex.web_render(128);
  ex.web_keys(1 << 0); render(60); const once = ex.web_step(1, 4);
  for (let n = 2646; n < 3 * S; n += 128) ex.web_render(128); ex.web_keys(0); shot("loops_layer");
  until(() => st().rec === 0);
  const LY = "7 7 14 14 16+1:0 16+1:- 14+1:- - 12 12 11 11 9 9 7 -";
  check(`..REC while it plays: a layer, on the nearest step (${loop(0)})`, loop(0) === LY);
  check("..and an early key isn't played twice: the sequencer has it once its step has begun", ex.web_step(1, 4) !== once);
  tap(B.ARP); const un = loop(0), w1 = words(); tap(B.ARP);
  check(`..ARP takes the last take away, and brings it back (${w1}, ${words()})`, un === TW && loop(0) === LY && w1 === "UNDO");
  tap(B.PLAY); render(200); turn(EN.K1, 1);
  // B, 100 ms late, then C, whose first chord comes 100 ms before the count-in ends
  tap(B.REC); until(() => ex.web_playing()); play([[0, 0, 4], [4, 5, 4], [8, 3, 4], [12, 2, 4]], 4410);
  check(`..loop B, all of it a little late: on the steps (${loop(1)})`, loop(1) === "1:0 1:- 1:- 1:- 1:5 1:- 1:- 1:- 1:3 1:- 1:- 1:- 1:2 1:- 1:- 1:-");
  tap(B.PLAY); render(200); tap(B.OCTUP); tap(B.REC, 60); render(2400 - 160 - 100);
  const early = ex.web_playing(); ex.web_keys((1 << 7) | (1 << 11) | (1 << 14)); render(600); ex.web_keys(0); until(() => st().rec === 0);
  check(`..a chord of three a moment before the first beat is on it (${loop(2)})`, early === 0 && loop(2).startsWith("1:7+1:11+1:14 1:- . ."));
  check("..three loops, and the song has them in turn", song() === "ABC");
  tap(B.PLAY); render(200); tap(B.OCTDN); tap(B.OCTDN); turn(EN.K4, 1); const s1 = song(), w2 = words(); turn(EN.K4, 3); const s2 = song(); turn(EN.K4, -3); shot("loops_song");
  check(`..KNOB 4 puts the loop on the song's end and takes the last off (${s1}, ${s2}, ${song()})`, s1 === "ABCA" && s2 === "ABCAAAA" && song() === "ABCA" && w2 === "IN THE SONG");
  turn(EN.K1, 3); turn(EN.K4, 1); check("..an empty loop doesn't go in", song() === "ABCA" && words() === "EMPTY");
  turn(EN.K1, 1); tap(B.PLAY); render(300); shot("loops_play");
  const order = [], bars = [];
  for (let i = 0, was = -1; i < 11; i++) { bars.push(until(() => { const a = st().at, n = a !== was && (a & 15) === 0; was = a; return n; })); order.push("ABCD"[st().at >> 4]); }
  check(`..PLAY on the song: its loops in turn, round and round, a loop after another in time (${order.join("")})`,
        "ABCAABCAABCA".includes(order.join("")) && bars.slice(1).every((b) => Math.abs(b - 4800) < 12));
  tap(B.REC, 60); check("..REC on the song: PICK A LOOP", words() === "PICK A LOOP" && st().rec === 0);
  until(() => st().at === 5); turn(EN.K1, -4); const same = st().at >> 4; until(() => (st().at & 15) === 0);
  check("..KNOB 1 while it plays: the loop chosen, when this one ends", st().sel === 0 && st().at >> 4 === 0 && same === 0);
  tap(B.PLAY); render(5000);
  // the same song on WRITE's staff, and kept over a power-off
  const all = [0, 1, 2, 3].map(loop).join("|"), kept = new Uint8Array(mem.buffer, ex.web_nor(), ex.web_nor_size()).slice();
  goMode(13); render(2300); shot("loops_write");
  check("..the same notes on WRITE's staff", ex.web_kid_wnote(0, 0) === 8 && ex.web_kid_wnote(1, 0) === 15 && ex.web_kid_wat() === 0);
  goMode(14); render(300);
  const e3 = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {})).instance.exports;
  e3._initialize(); new Uint8Array(e3.memory.buffer, e3.web_nor(), e3.web_nor_size()).set(kept); e3.web_boot();
  const r3 = (ms) => { for (let k = 0; k < ms * 44.1; k += 128) e3.web_render(128); };
  r3(6000); e3.web_buttons(1 << B.SAVE); r3(60); e3.web_buttons(0); r3(300);
  let off = 0; for (let c = 0; c < 64; c++) for (let j = 0; j < 4; j++) off += e3.web_kid_step(c, j) !== ex.web_kid_step(c, j);
  check(`..kept over a power-off, notes, holds and song (${off} differences)`, (e3.web_kid_loops() & 1) === 1 && off === 0 && [0, 1, 2, 0, -1].every((l, i) => e3.web_kid_song_at(i) === l + 1));
  tap(B.REC, 2300); const gone = /^[ .]+$/.test(loop(0)); tap(B.ARP);
  check("..REC held on a loop empties it, and ARP brings it back", gone && all === [0, 1, 2, 3].map(loop).join("|"));
  // a song as releases before LOOPS kept it: version 4, a column a beat, two notes each; a beat is two steps now
  const bits = []; const put = (v, n) => { for (let i = 0; i < n; i++) bits.push((v >> i) & 1); };
  put(4, 4); put(1, 8); put(2, 8); put(0, 8); put(8, 5); put(3, 5);
  for (let c = 0; c < 32; c++) put(c === 0 ? 8 * 28 : c === 1 ? 1 * 784 + 8 * 28 + 12 : c === 9 ? 15 * 28 : 0, 13);
  while (bits.length < 58 * 8) bits.push(0);
  for (let i = 0; i < 58; i++) ex.web_kid_song_bytes(i, bits.slice(i * 8, i * 8 + 8).reduce((a, b, k) => a | (b << k), 0));
  ex.web_kid_song_bytes(9999, 0);
  check(`..an older release's song: its pages are the loops, a beat a note (${loop(0)}; ${loop(1)})`,
        loop(0) === "7 - 7+1:11 -+1:- . . . . . . . . . . . ." && loop(1) === ". . 14 - . . . . . . . . . . . ." && song() === "AB" && ex.web_kid_wbeat() === 3);
  turn(EN.K1, 9); tap(B.REC, 2300); ex.web_kid_view(0); goMode(0); ex.web_kid_friend_set(0); render(2500);
}

for (const r of [EN.K1, EN.K2, EN.K3, EN.K4, EN.ALGO, EN.SELECT]) { ex.web_enc(r, 3); render(200); }
for (const b of [B.FX, B.SCL, B.ENV, B.LFO, B.EDIT, B.GLO, B.ARP, B.SEQ, B.REC, B.HOME]) { ex.web_buttons(1 << b); render(60); ex.web_buttons(0); render(300); }
shot("knobs");
check("every knob and button turned and pressed: still running", ex.web_now_ms() > 0);

ex.web_buttons((1 << B.HOME) | (1 << B.SAVE));
render(3300);
ex.web_buttons(0);
render(400);
shot("exit");
check("HOME + SAVE held 3 s: the full Felucca (HOME's LED lit)", (ex.web_lit_buttons() >> B.HOME) & 1);

console.log(fails ? `kid: ${fails} FAILED` : "kid: all ok");
process.exit(fails ? 1 : 0);
