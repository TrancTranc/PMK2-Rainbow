/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's SOUND LAB on the screen (kid.c includes this; kid_lab.c is the sound): how the friend looks with its
 * settings, in every mode, and the lab's own four cards over the picture */
#define KL_Y0 4                         /* the cards */
#define KL_H 34
#define KL_W 55
#define KL_X(i) (4 + 59 * (int32_t)(i))
#define KL_TOP 42                       /* the friend stays under them */

static struct {
    uint16_t pal[16];                   /* the friend's colours, darker or lighter */
    int16_t cx, cy, rx, ry;             /* BRIGHT's glow round the friend, rx 0 none */
    uint16_t glow;                      /* .. how strong, 0 .. 256 in its middle */
    uint8_t cards, turned;              /* the cards show (2: MY FRIEND's, 3: MY DRUMS'); the one whose knob was just turned, + 1 */
    int8_t val[4];                      /* MY DRUMS' settings (kid_drums_cards) */
} klf;

static const uint16_t *kid_lab_pal(const uint16_t *pal, int32_t bright)
{
    uint32_t i;
    if (!bright)
        return pal;
    for (i = 0; i < 16u; i++) {
        uint32_t c = pal[i], g = (c >> 5) & 63u, dark = (c >> 11) + (c & 31u) + g / 2u < 24u;   /* (outlines stay) */
        klf.pal[i] = bright < 0 ? kid_mix(pal[i], RGB(22, 14, 58), (uint32_t)-bright * 36u) :
                     dark ? pal[i] : kid_mix(pal[i], RGB(255, 250, 206), (uint32_t)bright * 18u);
    }
    return klf.pal;
}

static void kid_lab_size(int32_t *s, int32_t *h)   /* SHAPE: a short sound squat, a long one tall */
{
    int32_t top = KID_CARDS() ? (int32_t)KID_GROUND - KL_TOP : (int32_t)KID_GROUND - 4;
    *h = *h * (100 + kl.shape * 9) / 100;
    *s = *s * (100 - kl.shape * 5) / 100;
    if (*h > top)
        *h = top;
}

static void kid_lab_frame(uint32_t now)            /* the glow and SPARKLE's stars, once the friend is placed (kf.in[0]) */
{
    const kid_inst_t *in = &kf.in[0];
    uint32_t k;
    klf.rx = 0;
    if (kl.bright > 0) {                           /* (a little wider while the friend sings) */
        int32_t r = 6 + kl.bright * 6 + (kid.sang ? 6 : 0);
        klf.cx = (int16_t)(in->x + in->w / 2);
        klf.cy = (int16_t)(in->y + in->h / 2);
        klf.rx = (int16_t)(in->w / 2 + r);
        klf.ry = (int16_t)(in->h / 2 + r);
        klf.glow = (uint16_t)(110 + kl.bright * 36);
    }
    if (kl.made && kid.echo)
        for (k = 0; k < (kid.echo + 2u) / 3u && kf.nt_n < NELEM(kf.nt_x); k++) {   /* each one a new place every 0.6 s */
            uint32_t t = now / 200u + k, q = kid_hash(t / 3u, k * 7u + 5u);
            int32_t x = in->x + in->w / 2 - 8 + ((q & 1u) ? 1 : -1) * (in->w / 4 + 10 + (int32_t)((q >> 1) % 24u));
            int32_t y = in->y - 8 + (int32_t)((q >> 8) % (uint32_t)(in->h * 3 / 4 + 1));
            kf.nt_x[kf.nt_n] = (int16_t)clamp(x, 2, 222);
            kf.nt_y[kf.nt_n] = (int16_t)clamp(y, KL_Y0 + KL_H + 4, 160);
            kf.nt_k[kf.nt_n] = KN_STAR;
            kf.nt_c[kf.nt_n++] = t % 3u == 1u ? KID_WHITE : RGB(255, 226, 90);
        }
}

static uint16_t kid_lab_glow(uint16_t c, int32_t x, int32_t y)   /* the glow over the sky's colour c at (x, y) */
{
    int32_t dx = x - klf.cx, dy = y - klf.cy, d;
    if (dx <= -klf.rx || dx >= klf.rx || dy <= -klf.ry || dy >= klf.ry)
        return c;
    dx = dx * 256 / klf.rx;
    dy = dy * 256 / klf.ry;
    d = (dx * dx + dy * dy) >> 8;
    return d >= 256 ? c : kid_mix(c, RGB(255, 236, 120), (uint32_t)(256 - d) * klf.glow >> 8);
}

/* the cards: whether they show, and what they show (a change repaints the staff's panel, kid_staff_setup) */
static uint32_t kid_lab_cards(uint32_t now)
{
    klf.cards = 1;
    klf.turned = (uint8_t)(kid.hint >= KH_BRIGHT && kid.hint <= KH_WOBBLE && now - kid.hint_ms < 1500u ?
                           kid.hint - KH_BRIGHT + 1u : 0u);
    return 0x1AB00000u ^ kl_pack() ^ (uint32_t)klf.turned << 16 ^ (kl.before ? 1u << 19 : 0u);
}

static int32_t kid_make_card_px(int32_t i, int32_t cx, int32_t cy);   /* (kid_make_ui.c) */

static int32_t kid_lab_px(int32_t x, int32_t y)    /* a card at (x, y), -1 none */
{
    static const uint8_t ICON[6][8] = {            /* a sun, a stretch, a star, a wave, a small one in a big, teeth: 8 x 8, twice the size */
        {0x18, 0x5A, 0x3C, 0xFF, 0xFF, 0x3C, 0x5A, 0x18}, {0x18, 0x3C, 0x7E, 0x18, 0x18, 0x7E, 0x3C, 0x18},
        {0x18, 0x18, 0xFF, 0x7E, 0x3C, 0x7E, 0x66, 0x42}, {0x00, 0x60, 0xF0, 0x99, 0x0F, 0x06, 0x00, 0x00},
        {0xFF, 0x81, 0x81, 0x81, 0xF1, 0xF1, 0xF1, 0xFF}, {0x00, 0x88, 0xCC, 0xEE, 0xFF, 0xFF, 0x00, 0x00}};
    static const uint8_t DRUMS[4] = {4, 1, 0, 5}, HUE[4] = {3, 1, 0, 2};   /* (MY DRUMS') */
    static const uint16_t COL[4] = {RGB(255, 214, 64), RGB(124, 224, 163), RGB(111, 211, 255), RGB(255, 143, 177)};
    int32_t i = (x - 4) / 59, cx, cy, v, mid, drums = klf.cards == 3u;
    uint16_t col;
    if (x < 4 || y < KL_Y0 || y >= KL_Y0 + KL_H || i > 3)
        return -1;
    cx = x - KL_X(i);
    col = COL[drums ? HUE[i] : i];
    cy = y - KL_Y0;
    if (cx >= KL_W || !kw_in_box(cx, cy, 0, 0, KL_W - 1, KL_H - 1, 6))
        return -1;
    if (!kw_in_box(cx, cy, 2, 2, KL_W - 3, KL_H - 3, 4))
        return klf.turned == i + 1 ? KID_WHITE : KID_INK;
    if (klf.cards == 2u) {                         /* (MY FRIEND's) */
        v = kid_make_card_px(i, cx, cy);
        return v >= 0 ? v : RGB(28, 28, 58);
    }
    if (cx >= 20 && cx < 36 && cy >= 4 && cy < 20 && ((ICON[drums ? DRUMS[i] : i][(cy - 4) / 2] >> (7 - (cx - 20) / 2)) & 1))
        return col;
    if (cy >= 23 && cy < 29 && cx >= 7 && cx < 48) {   /* the setting: BRIGHT and SHAPE from the middle, the others from 0 */
        v = drums ? klf.val[i] * 5 : i == 0 ? kl.bright * 5 : i == 1 ? kl.shape * 5 : (i == 2 ? kid.echo : kid.wiggle) * 5;
        mid = i < (drums ? 3 : 2) ? 27 : 7;
        if (mid == 27 && cx == mid)
            return KID_WHITE;
        return (v >= 0 ? cx >= mid && cx <= mid + v && v : cx <= mid && cx >= mid + v) ? col : RGB(70, 76, 110);
    }
    return RGB(28, 28, 58);
}
