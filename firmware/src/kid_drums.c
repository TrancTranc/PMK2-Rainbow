/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's MY DRUMS, the sound half (kid_grid.c includes this; kid_drums_ui.c draws it). The menu's SONG,
 * its first picture: a drum kit of the child's own. A friend for each of MY BEAT's four drums, and the four knobs shape it:
 *   any key      plays a drum, 1 2 3 4 and round again: that one is chosen (OCT- / OCT+ too)
 *   PRESETS      the friend who plays it (KD_SOUND)
 *   KNOB 1       SIZE: big and low, or small and high     KNOB 2  SHAPE: short, or long
 *   KNOB 3       BRIGHT: dark, or bright                  KNOB 4  CRUNCH: how crunchy
 *   REC          a surprise for the chosen drum; again, the one before is back. Held 2 s: the four it began with
 *   PLAY SELECT, the top row   MY BEAT's, so the beat goes on while its drums change
 * It is over MY BEAT (kd.open), as LOOPS is over WRITE. The kit is one more on MY BEAT's PRESETS (kd.on), so SEQ, LOOPS and
 * WRITE have it as MY BEAT's. Looking in changes nothing: the kit from before is back unless something was changed.
 * Kept over power-off in the 11 bytes after MY BEAT's (kid_grid_byte) */
#define KD_NSOUND 16u
#define KD_AT KG_BYTES
#define KD_BYTES 11u
#define KD_LEVEL 94                     /* track 4's, about as loud as the friends' kits */
#define KD_HELP "HIT ANY KEY\nTURN THE KNOBS\nREC SURPRISES YOU"
_Static_assert(KD_AT + KD_BYTES <= 24u, "MY DRUMS fits favorites.factory[11][29..31] and [12][24..31]");

/* the friends who drum: the word for it, the friend, the drum (drum_voice.c), and from its design TUNE (1/16 semitone),
 * DECAY, TONE, SNAP and LEVEL. Kept by number: new ones go in the place of old ones, never between */
static const struct { const char *word; uint8_t fr, role; int16_t tune; uint8_t decay, tone, extra, level; } KD_SOUND[KD_NSOUND] = {
    {"BOOM", KID_PIC_ELEPHANT, DVT_ROUND, 30, 100, 64, 70, 100},
    {"THUMP", KID_PIC_BEAR, DVT_PUNCH, 60, 44, 64, 60, 100},
    {"SNARE", KID_PIC_TOY_DRUM, DVT_SNARE, 0, 64, 64, 80, 100},
    {"CLAP", KID_PIC_CRAB, DV_KTYPE(1, DV_CLAP), 0, 64, 64, 64, 100},
    {"TICK", KID_PIC_LADYBUG, DVT_HATC, 0, 64, 64, 64, 120},
    {"SHAKE", KID_PIC_BEE, DV_KTYPE(3, DV_HATO), 0, 64, 64, 64, 100},
    {"CRASH", KID_PIC_MONKEY, DVT_CYM, 0, 48, 64, 64, 127},
    {"BONGO", KID_PIC_BONGO, DVT_CONGA, 0, 64, 64, 40, 100},
    {"STOMP", KID_PIC_T_REX, DV_KTYPE(5, DV_TOM), -80, 64, 64, 64, 100},
    {"TOCK", KID_PIC_OWL, DV_KTYPE(5, DV_RIM), 0, 40, 64, 64, 127},
    {"COWBELL", KID_PIC_COW, DVT_BELL, 0, 64, 64, 64, 100},
    {"ZAP", KID_PIC_ROCKET, DVT_PUNCH, 90, 40, 112, 60, 100},
    {"BOING", KID_PIC_FROG, DVT_TOM, 90, 60, 20, 127, 100},
    {"DING", KID_PIC_STAR, DVT_BELL, 110, 116, 0, 110, 100},
    {"SPLASH", KID_PIC_WHALE, DV_KTYPE(2, DV_CLAP), -60, 60, 40, 64, 127},
    {"CLANK", KID_PIC_ROBOT, DV_KTYPE(4, DV_BELL), 0, 64, 64, 64, 100},
};

typedef struct { uint8_t snd, crunch; int8_t size, len, bright; } kd_drum_t;   /* 0 .. 15, 0 .. 8, -4 .. 4 */
static const kd_drum_t KD_FIRST[KG_ROWS] = {{0, 0, 0, 0, 0}, {2, 0, 0, 0, 0}, {4, 0, 0, 0, 0}, {3, 0, 0, 0, 0}};

static struct {
    kd_drum_t d[KG_ROWS], undo;         /* the four; REC: the one before the surprise */
    uint8_t undo_row;                   /* .. and which + 1, 0 none */
    uint8_t on;                         /* they are MY BEAT's kit */
    uint8_t open;                       /* its page */
    uint8_t was, touched;               /* kd.on before it opened; something changed since */
    uint8_t lent;                       /* .. the steps are not the child's: a beat to hear the four with */
} kd;

static const kd_drum_t *kid_drum(uint32_t row) { return &kd.d[row % KG_ROWS]; }
static uint32_t kid_drum_fr(uint32_t row) { return KD_SOUND[kid_drum(row)->snd].fr; }
static const char *kid_drum_say(uint32_t row) { return KD_SOUND[kid_drum(row)->snd].word; }

static int32_t kd_to(int32_t own, int32_t n)     /* own, and n quarters of the way from it to 0 or 127 */
{
    return own + (n < 0 ? own : 127 - own) * n / 4;
}

static int32_t kd_tune(const kd_drum_t *d)       /* SIZE: about 2 semitones a step, or what room the drum's pitch has */
{
    uint32_t ty = KD_SOUND[d->snd].role, own = DV_KITOF(ty) == 0u;
    int32_t at = KD_SOUND[d->snd].tune, end = own ? (d->size < 0 ? DV_DEF[ty].lo : DV_DEF[ty].hi) - DV_DEF[ty].p16 : d->size < 0 ? -192 : 192;
    return at + clamp(end - at, -136, 136) * (d->size < 0 ? -d->size : d->size) / 4;
}

static void kid_drums_put(int mine)              /* the four into track 4's lanes (eng_drum.c), or none */
{
    uint32_t r;
    for (r = 0; r < NLANE; r++)
        drum_own[r].on = 0;
    for (r = 0; r < KG_ROWS && mine && kd.on; r++) {
        const kd_drum_t *d = &kd.d[r];
        drum_own_t *o = &drum_own[kid_grid_lane(r)];
        o->role = KD_SOUND[d->snd].role;
        o->tune = (int16_t)kd_tune(d);
        o->decay = (uint8_t)kd_to(KD_SOUND[d->snd].decay, d->len);
        o->tone = (uint8_t)kd_to(KD_SOUND[d->snd].tone, d->bright);
        o->extra = KD_SOUND[d->snd].extra;
        o->level = KD_SOUND[d->snd].level;
        o->crunch = d->crunch;
        o->on = 1;
    }
}

static uint32_t kid_drums_check(void)            /* 1 .. 127 (the top bit is kd.on), so an erased setting is none */
{
    uint32_t i, c = 0x35u;
    for (i = 0; i + 1u < KD_BYTES; i++)
        c = (c * 33u + *kid_grid_byte(KD_AT + i)) & 0xFFFFu;
    return 1u + c % 127u;
}

static uint32_t kid_drums_nibble(uint32_t i) { return (*kid_grid_byte(KD_AT + i / 2u) >> (i % 2u * 4u)) & 15u; }

static void kid_drums_load(void)
{
    uint32_t r, last = *kid_grid_byte(KD_AT + KD_BYTES - 1u);
    memcpy(kd.d, KD_FIRST, sizeof kd.d);
    kd.on = 0;
    if ((last & 127u) != kid_drums_check())
        return;
    for (r = 0; r < KG_ROWS; r++) {
        kd.d[r].snd = (uint8_t)kid_drums_nibble(r * 5u);
        kd.d[r].size = (int8_t)(clamp((int32_t)kid_drums_nibble(r * 5u + 1u), 0, 8) - 4);
        kd.d[r].len = (int8_t)(clamp((int32_t)kid_drums_nibble(r * 5u + 2u), 0, 8) - 4);
        kd.d[r].bright = (int8_t)(clamp((int32_t)kid_drums_nibble(r * 5u + 3u), 0, 8) - 4);
        kd.d[r].crunch = (uint8_t)clamp((int32_t)kid_drums_nibble(r * 5u + 4u), 0, 8);
    }
    kd.on = (uint8_t)(last >> 7);
}

static void kid_drums_save(void)                 /* (kid_grid_save writes it) */
{
    uint32_t r, i;
    for (r = 0; r < KG_ROWS; r++) {
        uint8_t v[5] = {kd.d[r].snd, (uint8_t)(kd.d[r].size + 4), (uint8_t)(kd.d[r].len + 4), (uint8_t)(kd.d[r].bright + 4),
                        kd.d[r].crunch};
        for (i = 0; i < 5u; i++) {
            uint32_t n = r * 5u + i, s = n % 2u * 4u;
            uint8_t *b = kid_grid_byte(KD_AT + n / 2u);
            *b = (uint8_t)((*b & ~(15u << s)) | (uint32_t)v[i] << s);
        }
    }
    *kid_grid_byte(KD_AT + KD_BYTES - 1u) = (uint8_t)(kid_drums_check() | (uint32_t)kd.on << 7);
}

static void kid_drums_changed(void)              /* the chosen drum: heard, now or when the beat comes to it */
{
    kd.touched = 1;
    kid_grid_changed();
    kid_drums_put(1);
    if (!song.playing)
        kid_grid_strike(kg.row);
}

static void kid_drums_keys(uint32_t notes)
{
    uint32_t k;
    for (k = 0; k < 27u; k++)
        if ((notes >> k) & 1u)
            kid_grid_choose(key_place(k));
}

static void kid_drums_knob(uint32_t k, int32_t d)
{
    static const uint8_t HINT[4] = {KH_SIZE, KH_SHAPE, KH_BRIGHT, KH_CRUNCH};
    kd_drum_t *m = &kd.d[kg.row];
    if (k == 0u)
        m->size = (int8_t)clamp(m->size + d, -4, 4);
    else if (k == 1u)
        m->len = (int8_t)clamp(m->len + d, -4, 4);
    else if (k == 2u)
        m->bright = (int8_t)clamp(m->bright + d, -4, 4);
    else
        m->crunch = (uint8_t)clamp(m->crunch + d, 0, 8);
    kd.undo_row = 0;
    kid.help_ms = 0;
    kid_drums_changed();
    kid_hint(HINT[k & 3u]);
}

static void kid_drums_turn(int32_t d)            /* PRESETS: another friend, with the knobs where they are */
{
    kd.d[kg.row].snd = (uint8_t)((kd.d[kg.row].snd + (d > 0 ? 1u : KD_NSOUND - 1u)) % KD_NSOUND);
    kd.undo_row = 0;
    kid.hint = KH_NONE;                          /* (its word in the band) */
    kid_drums_changed();
}

static void kid_drums_home(void)                 /* REC: a surprise, and back */
{
    kd_drum_t *m = &kd.d[kg.row];
    if (kd.undo_row == kg.row + 1u) {
        *m = kd.undo;
        kd.undo_row = 0;
    } else {
        kd.undo = *m;
        kd.undo_row = (uint8_t)(kg.row + 1u);
        m->snd = (uint8_t)((m->snd + 1u + rng() % (KD_NSOUND - 1u)) % KD_NSOUND);
        m->size = (int8_t)(rng() % 9u) - 4;
        m->len = (int8_t)(rng() % 9u) - 4;
        m->bright = (int8_t)(rng() % 9u) - 4;
        m->crunch = (uint8_t)(rng() % 3u ? 0u : 2u + rng() % 5u);
    }
    kid.hint = KH_NONE;
    kid.help_ms = 0;
    kid_drums_changed();
}

static void kid_drums_new(void)                  /* REC held 2 s */
{
    memcpy(kd.d, KD_FIRST, sizeof kd.d);
    kd.undo_row = 0;
    kid.help_ms = 0;
    kid_drums_changed();
    kid_hint(KH_NEWBEAT);
}

static void kid_drums_open(void)                 /* (kn_to, in MY BEAT) */
{
    static const uint16_t FIRST[KG_ROWS] = {0x0501, 0x1010, 0x5555, 0x4000};
    kid_grid_hush();
    kd.open = 1;
    kd.was = kd.on;
    kd.on = 1;
    kd.touched = kd.undo_row = 0;
    kd.lent = !kid_grid_made();
    if (kd.lent)                                 /* (no beat of the child's: one with all four drums in it) */
        memcpy(kg.hit, FIRST, sizeof kg.hit);
    kid_beat_load();
    kid.full = 1;
}

static void kid_drums_close(void)
{
    if (!kd.open)
        return;
    kid_grid_hush();
    kd.open = 0;
    kg.clear_on = 0;
    if (!kd.touched) {
        kd.on = kd.was;
        if (kd.lent) {
            memset(kg.hit, 0, sizeof kg.hit);
            kg.hit[0] = kg.edited ? 0u : KG_FIRST;
        }
        if (kid.beat == KB_MINE)
            kid_beat_load();
    }
    kid_grid_save();
    kid.full = 1;
}
