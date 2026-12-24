/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's MY FRIEND, the mode (kid.c includes this; kid_make_rec.c keeps the friends, kid_make_ui.c draws it).
 * ALGORITHM one step left of the SOUND LAB: the child makes a friend, which plays as it is made.
 *   PRESETS      its body; SELECT its face
 *   KNOB 1 .. 4  its color, its hat, its sky, its sound: the one it came with, then every sound the child made in the
 *                SOUND LAB, then a few friends' own
 *   REC          a surprise (all but the sound); again, the friend as it was
 *   SAVE         its name, a letter a key (A on the first; the last takes one back); SAVE again keeps it, on PRESETS
 *   REC held 2 s a new one to make; on a friend that is kept, it goes away (REC and SAVE bring it back)
 * Opened on a friend the child made, it changes that one. Left without SAVE, it waits there until the FM-1 is switched
 * off. A kept friend's SOUND LAB settings are its own, and are kept too */
#define MK_SAVE_MS 4000u                /* the SOUND LAB's changes, written this long after the last (while stopped) */

static void mk_fresh(uint32_t fr)               /* a new one, with friend fr's sound as it is now */
{
    uint32_t s, n = 0, m = kid_lab_mem(fr);
    for (s = 0; s < MK_N; s++)
        n += (mk.used >> s) & 1u;
    memset(mk.d, 0, sizeof mk.d);
    mk.d[MB_LOOK] = (uint8_t)(n % KID_MK_BODIES | (n % KID_MK_FACES) << 4);   /* (each new one another to begin with) */
    mk.d[MB_COLOR] = (uint8_t)(n * 5u % KID_MK_COLORS | 2u << 4);            /* (a crown) */
    mk.d[MB_BASE] = KID_MADE(fr) ? *mk_byte(fr - MK_FR0, MB_BASE) : (uint8_t)kid_save_id(fr);
    mk.d[MB_LAB] = (uint8_t)m;
    mk.d[MB_LAB2] = (uint8_t)(m >> 8);
    mk.slot = 0;
}

static void mk_show(void)                       /* the friend being made, as it is now: its picture, sound and sky */
{
    memset(krow.key, 0, sizeof krow.key);
    kid_friend(MK_FR0 + MK_DRAFT);
}

static void mk_edit(void)
{
    mk.changed = 1;
    mk.undo_on = 0;
    kid.help_ms = 0;
}

static void kid_make_enter(void)                /* (kid_mode_set) */
{
    mk_look();
    mk.from = kid.fr;
    if (KID_MADE(kid.fr) && mk_there(kid.fr - MK_FR0)) {      /* one of the child's: change it */
        uint32_t i;
        mk.slot = (uint8_t)(kid.fr - MK_FR0 + 1u);
        for (i = 0; i < MK_BYTES; i++)
            mk.d[i] = *mk_byte(mk.slot - 1u, i);
        mk.changed = mk.undo_on = 0;
    } else if (!mk.changed) {
        mk_fresh(kid.fr);
        mk.undo_on = 0;
    }
    memcpy(mk.src, &mk.d[MB_BASE], sizeof mk.src);
    kid.st_n = 0;
    mk_show();
}

static void kid_make_leave(void)
{
    mk.rec_on = 0;
    memset(krow.key, 0, sizeof krow.key);
    kid_friend(mk.from);
}

/* KNOB 4's sounds. i 0: the one it came with; then the child's own from the SOUND LAB; then these friends'. 0: no more */
static int mk_sound_at(uint32_t i, uint8_t *o)
{
    static const uint8_t PLAIN[] = {KID_PIC_PIANO_PAL, KID_PIC_DUCKY, KID_PIC_AXOLOTL, KID_PIC_UNICORN, KID_PIC_KITTY,
                                    KID_PIC_FLUTE_BIRD, KID_PIC_SAX_CAT, KID_PIC_GHOST, KID_PIC_STAR, KID_PIC_ROBOT,
                                    KID_PIC_RAINBOW, KID_PIC_ELEPHANT, KID_PIC_BEAR, KID_PIC_SCIENTIST, KID_PIC_DRAGON_DUCK,
                                    KID_PIC_NOODLE};
    uint32_t f;
    if (i-- == 0u) {
        memcpy(o, mk.src, 3);
        return 1;
    }
    o[1] = o[2] = 0;
    for (f = 0; f < kid_nf(); f++)
        if (kl.mem[f] && i-- == 0u) {
            o[0] = (uint8_t)kid_save_id(f);
            o[1] = (uint8_t)kl.mem[f];
            o[2] = (uint8_t)(kl.mem[f] >> 8);
            return 1;
        }
    if (i >= sizeof PLAIN)
        return 0;
    o[0] = (uint8_t)kid_save_id(PLAIN[i]);
    return 1;
}

static void mk_sound_step(int32_t d)
{
    uint8_t o[3];
    uint32_t n = 0, at = 0, i;
    while (mk_sound_at(n, o)) {
        if (n && !memcmp(o, &mk.d[MB_BASE], 3) && !at)
            at = n;
        n++;
    }
    if (!memcmp(mk.src, &mk.d[MB_BASE], 3))
        at = 0;
    for (i = 0; i < n; i++) {                   /* (the one it came with is there once) */
        at = (at + (d > 0 ? 1u : n - 1u)) % n;
        mk_sound_at(at, o);
        if (!at || memcmp(o, mk.src, 3))
            break;
    }
    memcpy(&mk.d[MB_BASE], o, 3);
}

/* a control turned: k 0 .. 3 the knobs (color, hat, sky, sound), 4 PRESETS (the body), 5 SELECT (the face); each goes round */
static void kid_make_turn(uint32_t k, int32_t d)
{
    static const uint8_t N[6] = {KID_MK_COLORS, 0, KS_COUNT, 0, KID_MK_BODIES, KID_MK_FACES};
    uint32_t v, n = N[k], up = d > 0;
    d = d > 0 ? 1 : -1;
    mk_edit();
    if (k == 3u) {
        mk_sound_step(d);
    } else if (k == 2u) {
        v = mk_sky(MK_DRAFT);
        do
            v = (v + (up ? 1u : n - 1u)) % n;
        while (KID_SCENE_LOCKED(v));
        mk.d[MB_SKY] = (uint8_t)v;
    } else {
        uint8_t *b = &mk.d[k < 2u ? MB_COLOR : MB_LOOK];
        n = k == 1u ? KID_HATS_OPEN + 1u : n;
        v = k == 0u ? mk_color(MK_DRAFT) : k == 1u ? mk_hat(MK_DRAFT) : k == 4u ? mk_body(MK_DRAFT) : mk_face(MK_DRAFT);
        v = (v % n + (up ? 1u : n - 1u)) % n;
        *b = (uint8_t)(k == 0u || k == 4u ? (*b & 0xF0u) | v : (*b & 15u) | v << 4);
    }
    if (k == 3u) {
        mk_show();
    } else {                                    /* (only its looks: a held note plays on) */
        memset(krow.key, 0, sizeof krow.key);
        kid.scene = (uint8_t)mk_sky(MK_DRAFT);
        kid.full = 1;
        kid.hop_ms = fm1_ms;
    }
    kid_hint(KH_COLOR + k);
}

static void kid_make_home(void)                 /* REC: a surprise, and back */
{
    uint32_t i;
    kid.help_ms = 0;
    mk.changed = 1;
    if (mk.undo_on) {
        memcpy(mk.d, mk.undo, sizeof mk.d);
        mk.undo_on = 0;
    } else {
        memcpy(mk.undo, mk.d, sizeof mk.d);
        mk.undo_on = 1;
        mk.d[MB_LOOK] = (uint8_t)(rng() % KID_MK_BODIES | (rng() % KID_MK_FACES) << 4);
        mk.d[MB_COLOR] = (uint8_t)(rng() % KID_MK_COLORS | (rng() % (KID_HATS_OPEN + 1u)) << 4);
        do
            i = rng() % KS_COUNT;
        while (KID_SCENE_LOCKED(i));
        mk.d[MB_SKY] = (uint8_t)i;
        kid.party_ms = fm1_ms | 1u;
    }
    mk_show();
}

static void mk_put(uint32_t slot)               /* the one being made into its place, and to flash */
{
    uint32_t i;
    for (i = 0; i < MB_CHECK; i++)
        *mk_byte(slot, i) = mk.d[i];
    *mk_byte(slot, MB_CHECK) = (uint8_t)mk_check(slot);
    mk_look();
    settings_save();                            /* (written now, or once the transport stops) */
}

static void kid_make_flush(void)                /* what the SOUND LAB changed */
{
    if (mk.dirty) {
        mk.dirty = 0;
        settings_save();
    }
}

static void kid_make_poll(uint32_t held)        /* every pass, in every mode */
{
    mk_look();                                  /* (a grown-up's backup may have brought others) */
    if (mk.rec_on && !((held >> panel.btn[B_REC]) & 1u) && kid.mode == KM_MAKE && !kw.on)
        kid_make_home();                        /* REC tapped */
    if (!((held >> panel.btn[B_REC]) & 1u) || kid.mode != KM_MAKE)
        mk.rec_on = 0;
    if (mk.rec_on && fm1_ms - mk.rec_ms > 2000u) {   /* REC held 2 s: a new one; a kept one goes */
        uint32_t s = mk.slot;
        mk.rec_on = 0;
        memcpy(mk.undo, mk.d, sizeof mk.d);
        if (s) {
            *mk_byte(s - 1u, MB_CHECK) = 0;
            mk_look();
            settings_save();
            mk.from = 0;
        }
        mk_fresh(mk.from);
        memcpy(mk.src, &mk.d[MB_BASE], sizeof mk.src);
        mk.changed = 0;
        mk.undo_on = 1;
        kid.help_ms = 0;
        mk_show();
        kid_hint(s ? KH_BYE : KH_NEWONE);
    }
    if (mk.dirty && !song.playing && fm1_ms - mk.edit_ms > MK_SAVE_MS)
        kid_make_flush();
}

/* SAVE: a place for it, then its name */
static void kid_make_save(void)
{
    if (!mk.slot && mk.used == (1u << MK_N) - 1u) {
        kid.help_ms = 0;
        kid_hint(KH_NOROOM);
        return;
    }
    mk.rec_on = 0;
    mk.naming = 1;
    kid.name_on = 1;
    kid.help_ms = 0;
    kid.name_sig = 0;
    kid.full = 1;
}

static void kid_make_name_input(uint32_t pressed, uint32_t notes)
{
    uint32_t k, n = mk_name_len(MK_DRAFT), id, e;
    for (e = 0; e < NE; e++)                    /* (the dials do nothing here) */
        (void)panel_enc(e);
    for (k = 0; k < 27u; k++) {
        if (!((notes >> k) & 1u))
            continue;
        kid.hop_ms = fm1_ms;
        mk.changed = 1;
        if (k < 26u && n < MK_NAME)
            mk_letter_set(n++, k + 1u);
        else if (k == 26u && n)
            mk_letter_set(--n, 0);
    }
    for (id = 0; id < FM1_NBTN; id++) {
        uint32_t b = (pressed >> id) & 1u ? panel_btn_of(id) : NB, s;
        if (b != B_SAVE && b != B_HOME)
            continue;
        kid.name_on = mk.naming = 0;
        kid.full = 1;
        if (b == B_HOME)                        /* HOME: back to making it */
            return;
        for (s = 0; s + 1u < MK_N && mk_there(s); s++)
            ;
        s = mk.slot ? mk.slot - 1u : s;
        mk_put(s);
        mk.changed = mk.undo_on = 0;
        mk.from = (uint8_t)(MK_FR0 + s);
        kid_mode_set(KM_ONE);                   /* there it is (kid_make_leave) */
        kid.party_ms = fm1_ms | 1u;
        kid_cheer(1);
        return;
    }
}
