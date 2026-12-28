/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's menu (kid.c includes this; kid_menu_ui.c draws it). HOME opens it: three places and a surprise.
 *   PLAY      MY FRIEND, SOUND LAB, 1 FRIEND, 3 FRIENDS, STRUM, ACCORDION
 *   GAMES     GUESS, FOLLOW, CHORDS, COPY ME, ECHO BEAT, HIGH OR LOW
 *   SONG      MY DRUMS, MY BEAT, LOOPS, WRITE
 *   SURPRISE  a surprise friend
 * The keys C D E F pick one (any octave, the middle ones lit); or ALGORITHM, PRESETS or SELECT turns to one, and HOME or
 * PLAY goes there. It opens on the place the child is in, so HOME twice changes nothing. A place opens where it was left,
 * and ALGORITHM stays inside it (kn_turn): its pictures show in a strip at the top for a moment */
#define KM_WRITE KM_COUNT               /* WRITE and LOOPS are not kid.mode's: they are over one (kw.on, KL_ON) */
#define KM_LOOPS (KM_COUNT + 2)         /* (their pictures' places too: gen_kid_art.py ICONS) */
#define KM_DRUMS (KM_COUNT + 3)         /* nor MY DRUMS: it is over MY BEAT (kd.open) */
#define KN_STRIP_MS 1800u
#define KN_KEYS (1u << 7 | 1u << 9 | 1u << 11 | 1u << 12)      /* C4 D4 E4 F4 */
enum { KN_PLAY, KN_GAMES, KN_SONG, KN_SURPRISE, KN_COUNT };

static const uint8_t KN_LIST[3][6] = {{KM_MAKE, KM_LAB, KM_ONE, KM_CHOIR, KM_STRUM, KM_ACCORD},
                                      {KM_GUESS, KM_FOLLOW, KM_CHORDS, KM_COPY, KM_ECHO, KM_HILO},
                                      {KM_DRUMS, KM_GRID, KM_LOOPS, KM_WRITE}};
static const uint8_t KN_LEN[3] = {6, 6, 4};

static struct {
    uint8_t on, sel;                    /* open; the one chosen (KN_*) */
    uint8_t place[3];                   /* where each was left */
    uint8_t drawn;                      /* the strip is on the screen: nothing is drawn over it (kid_paint) */
    uint32_t strip_ms;                  /* the strip since (fm1_ms | 1), 0 none */
} kn = {.place = {KM_ONE, KM_GUESS, KM_GRID}};

static uint32_t kn_now(void) { return KL_ON() ? KM_LOOPS : kw.on ? KM_WRITE : KD_ON() ? KM_DRUMS : kid.mode; }

static uint32_t kn_sec(uint32_t m)
{
    return m == KM_GRID || m >= KM_COUNT ? KN_SONG : m >= KM_GUESS && m <= KM_HILO ? KN_GAMES : KN_PLAY;
}

static void kn_strip(int on)
{
    kn.strip_ms = on ? fm1_ms | 1u : 0u;
    kn.drawn = 0;
    kid.full = 1;
}

static void kn_to(uint32_t m)                   /* to mode m, MY DRUMS, LOOPS or WRITE */
{
    uint32_t sg = m == KM_WRITE || m == KM_LOOPS;
    if (m == kn_now())
        return;
    if (kw.on) {
        if (sg)
            kid_loops_swap();                   /* (LOOPS and WRITE: the same loop on both) */
        kw_leave();
    }
    kid_drums_close();
    if (kid.mode != (m >= KM_COUNT ? (uint32_t)KM_GRID : m))
        kid_mode_set(m >= KM_COUNT ? (uint32_t)KM_GRID : m);
    if (m == KM_DRUMS)
        kid_drums_open();
    if (sg) {
        kw.loops = m == KM_LOOPS;
        kw_enter();
    }
    kid_hint(KH_CHORD);
    kid.help_ms = m == KM_WRITE ? 0u : fm1_ms | 1u;     /* .. and how it plays, on a card */
    kn_strip(1);
}

static void kn_turn(int32_t d)                  /* ALGORITHM: a step, inside the place */
{
    uint32_t m = kn_now(), s = kn_sec(m);
    int32_t i = 0;
    while (KN_LIST[s][i] != m)
        i++;
    kn_to(KN_LIST[s][clamp(i + (d > 0 ? 1 : -1), 0, KN_LEN[s] - 1)]);
    kn_strip(1);                                /* (at an end too: it shows there is no more) */
}

/* a game waits while the menu is open, its note off; then it asks again */
static void kn_game_again(uint32_t in)
{
    kid_cheer_stop();
    if (kid.mode == KM_GUESS) {
        if (kid.g_state == KG_SING)
            kid_sing(kid.g_note, 0);
        kid.g_again = kid.g_state != KG_IDLE || kid.g_again;
        kid.g_state = KG_IDLE;
        kid.g_ms = fm1_ms + in;
    } else if (kid.mode == KM_COPY) {
        kid_copy_again(fm1_ms, in);
    } else if (kid.mode == KM_ECHO) {
        kid_echo_again(fm1_ms, in);
    } else if (kid.mode == KM_HILO) {
        kid_hilo_again(fm1_ms, in, 0);
    }
    kid.c_held = fm1_in.notes;
}

static void kid_menu_open(void)
{
    kn_game_again(0);
    kid_grid_hush();
    kw.clear_on = kg.clear_on = mk.rec_on = 0;
    kn.place[kn_sec(kid.mode)] = kid.mode;
    if (kw.on || kd.open)
        kn.place[KN_SONG] = (uint8_t)kn_now();
    kn.on = 1;
    kn.sel = (uint8_t)kn_sec(kn_now());
    kid.help_ms = 0;
    kid.key = -1;
    kn_strip(0);
}

static void kid_surprise(void)                  /* a surprise friend, or (MY FRIEND) a surprise for the one being made */
{
    if (kn_sec(kn_now()) == KN_SONG)            /* (no friend to see there) */
        kn_to(kn.place[KN_PLAY]);
    if (kid.mode == KM_MAKE) {
        kid_make_home();
        return;
    }
    kid_friend(((KID_MADE(kid.fr) ? 0u : kid.fr) + 1u + rng() % (kid_nf() - 1u)) % kid_nf());
    kid.party_ms = fm1_ms | 1u;
    kn_game_again(900u);
    kid_cheer(0);
}

static void kn_pick(uint32_t i)
{
    uint32_t here = kn_sec(kn_now());
    kn.on = 0;
    kid.full = 1;
    if (i == KN_SURPRISE)
        kid_surprise();
    else if (i == here)
        kn_game_again(500u);
    else
        kn_to(kn.place[i]);
}

static void kid_menu_input(uint32_t pressed, uint32_t notes)      /* its own controls; everything else waits */
{
    int32_t s = panel_enc(EN_ALGO), p = panel_enc(EN_PRESET), q = panel_enc(EN_SELECT);
    uint32_t id, k;
    (void)panel_enc(EN_K1);
    (void)panel_enc(EN_K2);
    (void)panel_enc(EN_K3);
    (void)panel_enc(EN_K4);
    song.grid = 2;                              /* (the keys pick, none sounds: seq.c) */
    kid_fx_poll(fm1_ms);
    s = s ? s : p ? p : q;
    if (pressed | notes | (uint32_t)s)
        kid.act_ms = fm1_ms;
    if (s) {
        uint32_t to = (uint32_t)clamp((int32_t)kn.sel + (s > 0 ? 1 : -1), 0, KN_COUNT - 1);
        kid.full = to != kn.sel;
        kn.sel = (uint8_t)to;
    }
    for (id = 0; id < FM1_NBTN; id++) {
        uint32_t b = (pressed >> id) & 1u ? panel_btn_of(id) : NB;
        if (b == B_HOME) {                      /* (held on, it is the grown-ups' as ever; let go, not the menu again) */
            kid.home_down = 0;
            kid.vol_hold = 1;
            kid.vol_ms = fm1_ms | 1u;
        }
        if (b == B_HOME || b == B_PLAY) {
            kn_pick(kn.sel);
            return;
        }
    }
    for (k = 0; k < 27u; k++) {
        uint32_t pc = (53u + k) % 12u;
        if (((notes >> k) & 1u) && (pc == 0u || pc == 2u || pc == 4u || pc == 5u)) {
            kn_pick(pc == 5u ? KN_SURPRISE : pc / 2u);
            return;
        }
    }
}
