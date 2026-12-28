/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's MY BEAT, the sound half (kid.c includes this; kid_grid_ui.c draws it). The menu's SONG, its second
 * picture: a beat of the child's own, four drums by 16 steps.
 *   white keys   the 16 steps, left to right: a drum there, or not (the lit keys are the chosen drum's)
 *   black keys   the first four: choose a drum, and hear it (OCT- / OCT+ too)
 *   PLAY SELECT  start and stop, slower and faster, as everywhere
 *   PRESETS      the kit: the next drum friend's (SCISSORS, BEAT BOT, TOY DRUM ..), or MY DRUMS (kid_drums.c)
 *   KNOB 1       big, low drums or small, high ones; KNOB 2 night, as everywhere; KNOB 3 echo; KNOB 4 swing
 *   REC          wipes the chosen drum's steps; again, they are back. Held 2 s: a new, empty beat
 *   top row      the effects, on the drums
 * It is KID_BEATS' last one (KB_MINE): once there is something in it SEQ has it after BREAK, before DANCE, and in LOOPS and WRITE first, after NO BEAT, and it stays on
 * when the friend changes. Kept over power-off in 13 bytes of the settings no engine uses (kid_grid_byte) */
#define KG_ROWS 4u
#define KG_STEPS 16u
#define KG_BYTES 13u
#define KG_SAVE_MS 4000u                /* saved this long after the last change (while stopped), and on leaving */
#define KG_ON() (kid.mode == KM_GRID && !kw.on)

static struct {
    uint16_t hit[KG_ROWS];              /* a drum's steps, bit 0 the first */
    uint16_t undo;                      /* REC: the steps it wiped */
    uint8_t undo_row;                   /* .. and their drum + 1, 0 nothing to bring back */
    uint8_t row, kit;                   /* the drum chosen; the friend whose kit it is */
    int8_t tune;                        /* KNOB 1, -4 .. 4 */
    uint8_t echo, swing, bpm;           /* KNOB 3 and 4, 0 .. 8 */
    uint8_t edited;                     /* the child's (not the four kicks it starts with) */
    uint8_t dirty, back, clear_on;      /* to be saved; on when WRITE opened; REC is down */
    uint8_t tap;                        /* a drum struck by a key: its note, 0 none */
    uint32_t edit_ms, tap_ms, clear_ms;
} kg;

static void kid_beat_load(void);
#define KG_FIRST 0x1111u                 /* the beat it starts with: a kick on every beat */
static uint8_t *kid_grid_byte(uint32_t i);
static uint32_t kid_grid_lane(uint32_t row);
static void kid_grid_changed(void);
static int kid_grid_made(void);
static void kid_grid_strike(uint32_t row);
static void kid_grid_choose(uint32_t row);
static void kid_grid_hush(void);
static void kid_grid_save(void);
#include "kid_drums.c"                  /* MY DRUMS: the kit the child makes */
#define KD_ON() (KG_ON() && kd.open)

static uint8_t *kid_grid_byte(uint32_t i)       /* (DRUM and NOISE have a preset or a few: these are never favorites) */
{
    return &favorites.factory[10u + i / 8u][24u + i % 8u];
}

static uint32_t kid_grid_check(void)            /* of the bytes before the last: never 0, so an erased setting is none */
{
    uint32_t i, c = 0x5Bu;
    for (i = 0; i + 1u < KG_BYTES; i++)
        c = (c * 33u + *kid_grid_byte(i)) & 0xFFu;
    return c ? c : 1u;
}

static int kid_grid_made(void)                  /* there is a beat of the child's to play */
{
    return kg.edited && (kg.hit[0] | kg.hit[1] | kg.hit[2] | kg.hit[3]);
}

static uint32_t kid_grid_kit(uint32_t fr, int32_t d)   /* the drum friend after (d > 0) or before fr */
{
    uint32_t i, n = kid_nf();
    for (i = 0; i < n; i++) {
        fr = (fr + (d > 0 ? 1u : n - 1u)) % n;
        if (kid_snd(fr)->eng == ENGI_DRUM)
            break;
    }
    return fr;
}

static void kid_grid_load(void)
{
    uint32_t i;
    kg.kit = (uint8_t)kid_grid_kit(kid_nf() - 1u, 1);
    kg.bpm = 100;
    kid_drums_load();
    kg.hit[0] = KG_FIRST;                       /* (nothing kept) */
    if (*kid_grid_byte(KG_BYTES - 1u) != kid_grid_check())
        return;
    for (i = 0; i < KG_ROWS; i++)
        kg.hit[i] = (uint16_t)(*kid_grid_byte(i * 2u) | (uint32_t)*kid_grid_byte(i * 2u + 1u) << 8);
    i = kid_of_save_id(*kid_grid_byte(8));
    if (i < kid_nf() && kid_snd(i)->eng == ENGI_DRUM)   /* (a pack's that is gone: the first kit) */
        kg.kit = (uint8_t)i;
    kg.tune = (int8_t)clamp((int32_t)(*kid_grid_byte(9) & 15u) - 4, -4, 4);
    kg.echo = (uint8_t)clamp(*kid_grid_byte(9) >> 4, 0, 8);
    kg.swing = (uint8_t)clamp(*kid_grid_byte(10), 0, 8);
    kg.bpm = (uint8_t)clamp(*kid_grid_byte(11), 60, 180);
    kg.edited = 1;
}

static void kid_grid_save(void)
{
    uint32_t i;
    if (!kg.dirty)
        return;
    kg.dirty = 0;
    for (i = 0; i < KG_ROWS; i++) {
        *kid_grid_byte(i * 2u) = (uint8_t)kg.hit[i];
        *kid_grid_byte(i * 2u + 1u) = (uint8_t)(kg.hit[i] >> 8);
    }
    *kid_grid_byte(8) = (uint8_t)kid_save_id(kg.kit);
    *kid_grid_byte(9) = (uint8_t)((uint32_t)(kg.tune + 4) | (uint32_t)kg.echo << 4);
    *kid_grid_byte(10) = kg.swing;
    *kid_grid_byte(11) = kg.bpm;
    *kid_grid_byte(KG_BYTES - 1u) = (uint8_t)kid_grid_check();
    kid_drums_save();
    settings_save();                            /* (written now, or once the transport stops) */
}

static void kid_grid_changed(void)
{
    kg.edited = 1;
    kg.dirty = 1;
    kg.edit_ms = fm1_ms;
}

static uint32_t kid_grid_lane(uint32_t row)     /* a drum's lane in the kit: kick, snare, hi-hat, and the kit's own fourth: */
{                                               /* a clap, BONGO's conga, MONKEY's and TRAIN's cymbal */
    static const uint8_t LANE[KG_ROWS] = {0, 1, 3, 2};
    uint32_t swaps = drum_swaps(&trk[3]);
    return row < 3u || kd.on ? LANE[row % KG_ROWS] : swaps & 1u ? 5u : swaps & 4u ? 7u : LANE[3];
}

/* track 4's kit and its knobs: MY BEAT's (mine), or every other beat's, the plain one */
static void kid_grid_sound(track_t *t, int mine)
{
    static const int16_t KIT[8] = DRUM_KIT_E;
    const kid_sound_t *s = kid_snd(kg.kit);
    int own = mine && kd.on;                    /* (MY DRUMS) */
    kid_drums_put(mine);
    t->p[P_E0] = (int16_t)(mine && !own && s->kit ? s->kit - 1 : KIT[0]);
    t->p[P_E1] = (int16_t)(KIT[1] + (mine ? kg.tune * 11 : 0));   /* (a little over 2 semitones a step) */
    t->p[P_DIST] = mine && !own ? s->dist : 0;
    t->p[P_DLY] = (int16_t)(mine ? kg.echo * 12 : 0);
    if (mine) {
        t->p[P_LEVEL] = (int16_t)(own ? KD_LEVEL : s->level - 12);
                                                                /* (under a friend, as the other beats) */
        song.g[G_SWING] = (int16_t)(kg.swing * 8);
    }
}

static void kid_grid_steps(track_t *t)          /* its steps into track 4, cleared before */
{
    uint32_t r, i;
    for (r = 0; r < KG_ROWS; r++)
        for (i = 0; i < KG_STEPS; i++)
            if ((kg.hit[r] >> i) & 1u)
                grid_hit(t, i, kid_grid_lane(r), 1);
}

static void kid_grid_hush(void)
{
    if (!kg.tap)
        return;
    fm1_irq_off();
    trk_note_off(&trk[3], kg.tap);
    fm1_irq_on();
    kg.tap = 0;
}

static void kid_grid_strike(uint32_t row)       /* the drum, now */
{
    kid_grid_hush();
    kg.tap = DRUM_LANE_NOTE[kid_grid_lane(row)];
    kg.tap_ms = fm1_ms;
    fm1_irq_off();
    trk_note_on(&trk[3], kg.tap, 100);
    fm1_irq_on();
}

static void kid_grid_choose(uint32_t row)
{
    kg.row = (uint8_t)(row % KG_ROWS);
    kid.hint = KH_NONE;                         /* (its name in the band, over a knob's word) */
    kid_grid_strike(kg.row);
}

static void kid_grid_keys(uint32_t notes)       /* the keys pressed just now */
{
    uint32_t k, p, b;
    if (kd.open) {
        kid_drums_keys(notes);
        return;
    }
    for (k = 0; k < 27u; k++) {
        if (!((notes >> k) & 1u))
            continue;
        p = key_place(k);
        if (key_black(k)) {
            if (p < KG_ROWS)
                kid_grid_choose(p);
            continue;
        }
        b = 1u << (p % KG_STEPS);
        kg.hit[kg.row] ^= (uint16_t)b;
        grid_hit(&trk[3], p % KG_STEPS, kid_grid_lane(kg.row), (kg.hit[kg.row] & b) != 0u);
        if ((kg.hit[kg.row] & b) && !song.playing)   /* (playing: heard when the beat comes to it) */
            kid_grid_strike(kg.row);
        kg.undo_row = 0;
        kid.hint = KH_NONE;
        kid_grid_changed();
    }
}

static void kid_grid_home(void)                 /* REC: the drum's steps wiped, and back */
{
    if (kd.open) {
        kid_drums_home();
        return;
    }
    if (kg.undo_row == kg.row + 1u) {
        kg.hit[kg.row] = kg.undo;
        kg.undo_row = 0;
    } else if (kg.hit[kg.row]) {
        kg.undo = kg.hit[kg.row];
        kg.undo_row = (uint8_t)(kg.row + 1u);
        kg.hit[kg.row] = 0;
    } else {
        return;
    }
    kid_grid_changed();
    kid_beat_load();
}

static void kid_grid_knob(uint32_t k, int32_t d)   /* 0 big and small, 2 echo, 3 swing (1: night, kid_input) */
{
    if (kd.open) {
        kid_drums_knob(k, d);
        return;
    }
    if (k == 0u)
        kg.tune = (int8_t)clamp(kg.tune + d, -4, 4);
    else if (k == 2u)
        kg.echo = (uint8_t)clamp(kg.echo + d, 0, 8);
    else
        kg.swing = (uint8_t)clamp(kg.swing + d, 0, 8);
    kg.dirty = 1;
    kg.edit_ms = fm1_ms;
    kid_grid_sound(&trk[3], 1);
    if (k == 0u)
        kid.full = 1;                           /* (the drums' faces grow and shrink) */
    kid_hint(k == 0u ? KH_SIZE : k == 2u ? KH_ECHO : KH_SWING);
}

static void kid_grid_kit_turn(int32_t d)        /* PRESETS: the drum friends' kits, then MY DRUMS */
{
    uint32_t to = kid_grid_kit(kd.on ? d > 0 ? kid_nf() - 1u : 0u : kg.kit, d);
    if (kd.open) {
        kid_drums_turn(d);
        return;
    }
    kd.on = !kd.on && (d > 0 ? to <= kg.kit : to >= kg.kit);
    if (!kd.on)
        kg.kit = (uint8_t)to;
    kid.full = 1;                               /* (the drums' faces) */
    kg.dirty = 1;
    kg.edit_ms = fm1_ms;
    kid_beat_load();                            /* (the fourth drum may be another lane) */
    if (!song.playing)
        kid_grid_strike(kg.row);
    kid_hint(KH_KIT);
}

static void kid_grid_poll(uint32_t held)        /* every pass, in every mode */
{
    uint32_t rec = (held >> panel.btn[B_REC]) & 1u;
    if (kg.tap && fm1_ms - kg.tap_ms > 60u)
        kid_grid_hush();
    if (kg.clear_on && !rec && KG_ON())
        kid_grid_home();                        /* REC tapped */
    if (!rec || !KG_ON())
        kg.clear_on = 0;
    if (kg.clear_on && fm1_ms - kg.clear_ms > 2000u) {   /* REC held 2 s: a new beat */
        kg.clear_on = 0;
        if (kd.open) {
            kid_drums_new();
            return;
        }
        kg.hit[0] = kg.hit[1] = kg.hit[2] = kg.hit[3] = 0;
        kg.undo_row = 0;
        kg.row = 0;
        kid_grid_changed();
        kid_beat_load();
        kid_hint(KH_NEWBEAT);
    }
    if (kg.dirty && !(kd.open && !kd.touched) && !song.playing && fm1_ms - kg.edit_ms > KG_SAVE_MS)
        kid_grid_save();
}

static void kid_grid_enter(void)                /* (kid_mode_set) */
{
    kid.beat = KB_MINE;
    kid_beat_load();
    kid.key = -1;
    kid.chord_ms = 0;
    kid.st_n = 0;                               /* (no staff over it) */
    kid.full = 1;
}

static void kid_grid_leave(void)                /* the beat stays on, to play over; an empty one: the friend's own */
{
    kid_drums_close();
    kid_grid_hush();
    kid_grid_save();
    if (kid.beat == KB_MINE && !kid_grid_made()) {
        kid.beat = kid_snd(kid.fr)->beat;
        kid_beat_load();
    }
    kid.full = 1;
}
