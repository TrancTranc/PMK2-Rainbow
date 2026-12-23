/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's SOUND LAB, the sound half (kid.c includes this; kid_lab_ui.c draws it). ALGORITHM one step left of
 * 1 FRIEND: the keys play as ever and the four knobs shape the friend's sound, the friend changing with it:
 *   KNOB 1  BRIGHT   the engine's own brightness (KL_TONE): the friend goes dark, or glows
 *   KNOB 2  SHAPE    the envelope, from a short pluck to a long, slow note: the friend squashes, or stretches
 *   KNOB 3  SPARKLE  the echo (kid.echo, the same knob as outside the lab), with twinkling stars
 *   KNOB 4  WOBBLE   the wiggle (kid.wiggle, the same knob too), the tone wobbling as well as the pitch
 *   HOME    BEFORE: the friend's own sound, to compare; again, AFTER: the child's
 * Every friend keeps its four settings until the FM-1 is switched off (kl.mem), in every one of ALGORITHM's modes.
 * WRITE's songs play the friends' own sounds. */
#define KL_N (KID_N + KP_MAX)
#define KL_NEUTRAL 0x5400u              /* kl_pack of no change at all */

static struct {
    uint16_t mem[KL_N];                 /* each friend's settings (kl_pack), 0: its own sound */
    uint16_t before;                    /* HOME: the child's settings while the friend's own sound plays, 0 none */
    int8_t bright, shape;               /* the friend's now, -4 .. 4 (SPARKLE and WOBBLE: kid.echo, kid.wiggle) */
    uint8_t made;                       /* .. it has settings of its own */
    uint8_t echo0, wiggle0;             /* KNOB 3 and 4 as turned outside the lab: every other friend's */
    int16_t atk, dec, sus, rel, flt, dist, e[8];   /* the friend's own sound, before the lab (kid_lab_own) */
} kl;

/* per engine (engines.c ENGINES[]): the E value that is its brightness (as CC74's, midi_control.c), and how dark and
 * how bright it may go. VOICE: BUZZ; WHEEL: the top drawbars. fx.c's fx_tone does the rest, alike for every engine */
static const struct { uint8_t e; int8_t lo, hi; } KL_TONE[] = {
    {4, 48, 112}, {4, 0, 127}, {2, 24, 116}, {7, 40, 127}, {4, 50, 127}, {4, 20, 110}, {5, 48, 112}, {3, -6, 6},   /*
                                                  * ANALOG - PHASE LOFI SAMPLE VOICE TRIO WHEEL */
    {7, 40, 127}, {2, 34, 112}, {2, 16, 112}, {2, 48, 112}, {2, -28, 28}, {7, 40, 127}};   /* GRAIN PHYS DRUM NOISE
                                                  * FM6 SLICE */

static uint32_t kl_pack(void)
{
    return (uint32_t)(kl.bright + 5) << 12 | (uint32_t)(kl.shape + 4) << 8 | (uint32_t)kid.echo << 4 | kid.wiggle;
}

static void kl_unpack(uint32_t m)
{
    kl.bright = (int8_t)((int32_t)(m >> 12) - 5);
    kl.shape = (int8_t)((int32_t)((m >> 8) & 15u) - 4);
    kid.echo = (uint8_t)((m >> 4) & 15u);
    kid.wiggle = (uint8_t)(m & 15u);
}

static void kid_lab_keep(void)          /* a knob turned: these are the friend's settings now */
{
    uint32_t m = kl_pack();
    kl.before = 0;
    kl.mem[kid.fr % KL_N] = (uint16_t)(m == KL_NEUTRAL ? 0u : m);
    kl.made = m != KL_NEUTRAL;
}

static void kid_lab_hand(void)          /* KNOB 3 or 4 outside the lab: the friend's own setting, if it has any, else everyone's */
{
    if (kl.made) {
        kid_lab_keep();
    } else {
        kl.echo0 = kid.echo;
        kl.wiggle0 = kid.wiggle;
    }
}

static void kid_lab_load(void)          /* friend kid.fr came: its settings, before its sound (kid_friend) */
{
    uint32_t m = kl.mem[kid.fr % KL_N];
    kl.before = 0;
    kl.made = m != 0u;
    if (m) {
        kl_unpack(m);
        return;
    }
    kl.bright = kl.shape = 0;
    kid.echo = kid.mode == KM_LAB ? 0u : kl.echo0;
    kid.wiggle = kid.mode == KM_LAB ? 0u : kl.wiggle0;
}

static void kid_lab_own(const track_t *t)   /* the friend's own sound, just loaded: what the lab starts from */
{
    uint32_t i;
    kl.atk = t->p[P_ATK];
    kl.dec = t->p[P_DEC];
    kl.sus = t->p[P_SUS];
    kl.rel = t->p[P_REL];
    kl.flt = t->p[P_LD_FLT];
    kl.dist = t->p[P_DIST];
    for (i = 0; i < 8u; i++)
        kl.e[i] = t->p[P_E0 + i];
}

static int32_t kl_to(int32_t own, int32_t end, int32_t n)   /* n quarters of the way from own to end */
{
    return own + (end - own) * n / 4;
}

/* the lab's BRIGHT, SHAPE and WOBBLE into the friend's track (kid_knobs) */
static void kid_lab_to(track_t *t)
{
    uint32_t eng = kid_snd(kid.fr)->eng % NELEM(KL_TONE), k = KL_TONE[eng].e;
    int32_t b = kl.bright, s = kl.shape, own = kl.e[k], lo = KL_TONE[eng].lo, hi = KL_TONE[eng].hi, i;
    lo = own < lo ? own : lo;
    hi = own > hi ? own : hi;
    t->p[P_E0 + k] = (int16_t)(b < 0 ? kl_to(own, lo, -b) : kl_to(own, hi, b));
    if (s < 0) {                        /* SHAPE short: at once, falling away by itself */
        t->p[P_ATK] = (int16_t)kl_to(kl.atk, 0, -s);
        i = eng == 4u || eng == 8u || kl.atk > 30 || (eng == 9u && kl.e[6]) ? 90 : 72;   /* (a sound slow to start, SAMPLE's and
                                                  * GRAIN's, a bowed one: a longer pluck, or nothing of it is heard) */
        t->p[P_DEC] = (int16_t)kl_to(kl.dec, kl.dec < i ? kl.dec : i, -s);
        t->p[P_SUS] = (int16_t)kl_to(kl.sus, 0, -s);
        t->p[P_REL] = (int16_t)kl_to(kl.rel, kl.rel < 42 ? kl.rel : 42, -s);
    } else {                            /* long: coming in slowly, going out slowly */
        t->p[P_ATK] = (int16_t)kl_to(kl.atk, kl.atk > 72 ? kl.atk : 72, s);
        t->p[P_DEC] = (int16_t)kl_to(kl.dec, kl.dec > 110 ? kl.dec : 110, s);
        t->p[P_SUS] = (int16_t)kl_to(kl.sus, kl.sus > 110 ? kl.sus : 110, s);
        t->p[P_REL] = (int16_t)kl_to(kl.rel, kl.rel > 104 ? kl.rel : 104, s);
    }
    if (eng == 9u || eng == 10u)        /* PHYS, DRUM: how long the body rings */
        t->p[P_E3] = (int16_t)(s < 0 ? kl_to(kl.e[3], kl.e[3] / 4, -s) : kl_to(kl.e[3], 118 > kl.e[3] ? 118 : kl.e[3], s));
    fx_tone = kl.bright;
    fx_tone_trk = 1u;                   /* (ACCORDION with its chords apart: kid_knobs) */
    fm6_shape[t - trk] = (int8_t)(eng == ENGI_FM6 ? s : 0);
    t->p[P_LD_FLT] = (int16_t)clamp(kl.flt + (kl.made ? kid.wiggle * 5 : 0), -64, 63);
}

/* a knob in the lab: k 0 BRIGHT, 1 SHAPE, 2 SPARKLE, 3 WOBBLE */
static void kid_lab_turn(uint32_t k, int32_t d)
{
    if (k == 0u)
        kl.bright = (int8_t)clamp(kl.bright + d, -4, 4);
    else if (k == 1u)
        kl.shape = (int8_t)clamp(kl.shape + d, -4, 4);
    else if (k == 2u)
        kid.echo = (uint8_t)clamp(kid.echo + d, 0, 8);
    else
        kid.wiggle = (uint8_t)clamp(kid.wiggle + d, 0, 8);
    kid_lab_keep();
    kid.help_ms = 0;                    /* (ALGORITHM's card makes way for the four settings) */
    kid_knobs();
    kid_hint(KH_BRIGHT + k);
}

/* HOME in the lab: BEFORE, the friend's own sound, and AFTER, the child's again. 0: nothing to compare */
static int kid_lab_home(void)
{
    uint32_t m = kl.before;
    if (m) {
        kl_unpack(m);
        kl.before = 0;
        kl.made = 1;
    } else if (kl.made) {
        m = kl_pack();
        kl_unpack(KL_NEUTRAL);
        kl.before = (uint16_t)m;
        kl.made = 0;
    } else {
        return 0;
    }
    kid_knobs();
    kid_hint(kl.before ? KH_BEFORE : KH_AFTER);
    return 1;
}
