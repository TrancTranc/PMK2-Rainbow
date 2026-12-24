/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's MY FRIEND, the friends a child made (kid.c includes this before its friends' lookups; kid_make.c is the
 * mode that makes them, kid_make_ui.c its screen). Six of them, and the one being made (MK_DRAFT). Each is a few numbers:
 * a body, a face, a color, a hat, a sky, another friend's sound with SOUND LAB settings of its own, and a name. They are
 * friends MK_FR0 .. (after the packs' places), pictures MK_ART .., always the same place, so an empty one is passed over.
 * Kept over power-off in bytes of the settings no engine uses: favorites.factory[2 .. 12][16 .. 23] (presets 128 and up:
 * no engine has as many) */
#define MK_N 6u
#define MK_DRAFT MK_N
#define MK_FR0 (KID_N + KP_MAX)
#define MK_ART 200u                     /* their pictures' numbers (kid_row) */
#define MK_ID0 121u                     /* .. and save IDs (WRITE), 121 .. 126: gen_kid_art.py SAVE_ID keeps off them */
#define MK_NAME 10u
#define MK_BYTES 14u
#define KID_MADE(fr) ((uint32_t)(fr) - MK_FR0 <= MK_DRAFT)
enum { MB_LOOK, MB_COLOR, MB_SKY, MB_BASE, MB_LAB, MB_LAB2, MB_NAME, MB_CHECK = 13 };   /* body | face << 4, color | hat
                                         * << 4, the sky, the save ID of the friend whose sound it is, the lab's settings
                                         * (kl_pack), the name (10 x 5 bits, A = 1), and a check byte */
_Static_assert(MB_NAME + 7 == MB_CHECK && MB_CHECK + 1 == MK_BYTES, "a name's 50 bits are 7 bytes");
_Static_assert(MK_N * MK_BYTES <= 11u * 8u, "the friends fit factory[2 .. 12][16 .. 23]");
_Static_assert(MK_FR0 + MK_DRAFT < 255u && MK_ART + MK_DRAFT < 255u, "friends and pictures are a byte");
_Static_assert(KID_MK_BODIES <= 16 && KID_MK_FACES <= 16 && KID_MK_COLORS <= 16 && KID_HAT_N < 16 && KS_COUNT <= 16, "4 bits each");

static struct {
    uint8_t d[MK_BYTES], undo[MK_BYTES];   /* the friend being made; REC: the one before */
    uint8_t src[3];                     /* KNOB 4's first sound: the one it came with (MB_BASE .. MB_LAB2) */
    uint8_t used;                       /* a bit a friend that is there */
    uint8_t slot;                       /* the friend being changed + 1, 0 a new one */
    uint8_t from;                       /* the friend to go back to */
    uint8_t changed, undo_on, rec_on;   /* d is not saved yet; REC tapped brings undo back; REC is down */
    uint8_t naming, dirty;              /* the name's page is open; SOUND LAB changed a saved friend */
    char name[MK_NAME + 2];             /* the last name asked for (kid_name) */
    uint32_t rec_ms, edit_ms;
} mk;

static uint8_t *mk_byte(uint32_t slot, uint32_t i)
{
    i += slot * MK_BYTES;
    return slot >= MK_DRAFT ? &mk.d[i - slot * MK_BYTES] : &favorites.factory[2u + i / 8u][16u + i % 8u];
}

static uint32_t mk_check(uint32_t slot)          /* never 0: an erased setting is no friend */
{
    uint32_t i, c = 0x6Du;
    for (i = 0; i < MB_CHECK; i++)
        c = (c * 33u + *mk_byte(slot, i)) & 0xFFu;
    return c ? c : 1u;
}

static void mk_look(void)                        /* which ones are there */
{
    uint32_t s, u = 0;
    for (s = 0; s < MK_N; s++)
        u |= (uint32_t)(*mk_byte(s, MB_CHECK) == mk_check(s)) << s;
    mk.used = (uint8_t)u;
}

static int mk_there(uint32_t slot) { return slot == MK_DRAFT || (slot < MK_N && ((mk.used >> slot) & 1u)); }
static uint32_t mk_body(uint32_t slot) { return (*mk_byte(slot, MB_LOOK) & 15u) % KID_MK_BODIES; }
static uint32_t mk_face(uint32_t slot) { return (uint32_t)(*mk_byte(slot, MB_LOOK) >> 4) % KID_MK_FACES; }
static uint32_t mk_color(uint32_t slot) { return (*mk_byte(slot, MB_COLOR) & 15u) % KID_MK_COLORS; }
static uint32_t mk_hat(uint32_t slot) { return (uint32_t)(*mk_byte(slot, MB_COLOR) >> 4) % (KID_HAT_N + 1u); }   /* 0 none */
static uint32_t mk_sky(uint32_t slot) { return *mk_byte(slot, MB_SKY) % KS_COUNT; }
static uint32_t mk_lab(uint32_t slot) { return *mk_byte(slot, MB_LAB) | (uint32_t)*mk_byte(slot, MB_LAB2) << 8; }

static uint32_t mk_letter(uint32_t slot, uint32_t i)     /* 1 .. 26, 0 none */
{
    uint32_t b = i * 5u, v = *mk_byte(slot, MB_NAME + b / 8u);
    if (b / 8u + 1u < 7u)
        v |= (uint32_t)*mk_byte(slot, MB_NAME + b / 8u + 1u) << 8;
    return (v >> (b % 8u)) & 31u;
}

static void mk_letter_set(uint32_t i, uint32_t l)        /* (of the one being made) */
{
    uint32_t b;
    for (b = i * 5u; b < i * 5u + 5u; b++, l >>= 1)
        mk.d[MB_NAME + b / 8u] = (uint8_t)((mk.d[MB_NAME + b / 8u] & ~(1u << (b % 8u))) | (l & 1u) << (b % 8u));
}

static uint32_t mk_name_len(uint32_t slot)
{
    uint32_t n = 0;
    while (n < MK_NAME && mk_letter(slot, n) - 1u < 26u)
        n++;
    return n;
}

static const char *mk_name(uint32_t slot)                /* (good until the next call) */
{
    uint32_t i, n = mk_name_len(slot);
    if (!n)
        return "MY FRIEND";
    for (i = 0; i < n; i++)
        mk.name[i] = (char)('A' + mk_letter(slot, i) - 1u);
    mk.name[n] = 0;
    return mk.name;
}

/* row ry of friend slot's picture into o, over its body's row (body): the face, then the hat, in the palette slots they
 * all share (gen_kid_art.py MK_SLOT) */
static void mk_row(uint32_t slot, uint32_t ry, const uint8_t *body, uint8_t *o)
{
    uint32_t b = mk_body(slot), hat = mk_hat(slot), x, v;
    const uint8_t *at = KID_MK_FACE_AT[b], *f;
    int32_t y = (int32_t)ry - (int32_t)at[1] + KID_MK_FACE_H / 2, w, h, x0;
    memcpy(o, body, KID_PW);
    if ((uint32_t)y < KID_MK_FACE_H) {
        f = &KID_MK_FACE[mk_face(slot)][(uint32_t)y * (KID_MK_FACE_W / 2u)];
        x0 = (int32_t)at[0] - KID_MK_FACE_W / 2;
        for (x = 0; x < KID_MK_FACE_W; x++) {
            v = x & 1u ? f[x >> 1] & 15u : f[x >> 1] >> 4;
            if (v && (uint32_t)(x0 + (int32_t)x) < KID_PW)
                o[x0 + (int32_t)x] = (uint8_t)v;
        }
    }
    if (!hat)
        return;
    at = KID_MK_HAT_AT[b];
    w = at[2];
    h = KID_HAT_H * w / KID_HAT_W;
    y = (int32_t)ry - ((int32_t)at[1] - h);
    if ((uint32_t)y >= (uint32_t)h)
        return;
    f = &KID_HAT_PIX[hat - 1u][(uint32_t)(y * KID_HAT_W / w) * (KID_HAT_W / 2u)];
    x0 = (int32_t)at[0] - w / 2;
    for (x = 0; x < (uint32_t)w; x++) {
        uint32_t hx = x * KID_HAT_W / (uint32_t)w;
        v = hx & 1u ? f[hx >> 1] & 15u : f[hx >> 1] >> 4;
        if (v && (uint32_t)(x0 + (int32_t)x) < KID_PW)
            o[x0 + (int32_t)x] = KID_MK_HAT_SLOT[hat - 1u][v];
    }
}
