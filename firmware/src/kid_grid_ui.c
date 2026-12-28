/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's MY BEAT on the screen (kid.c includes this; kid_grid.c is the sound): four drums with faces, each with a
 * row of 16 dots, the beats' numbers over them, and the playing step's column. A drum opens its mouth and hops when it
 * plays. Only what changed is drawn: a column, a face, a row */
#define KG_X0 36                        /* the first step's left edge; a step 12 px, 3 px more between the beats */
#define KG_X(i) (KG_X0 + 12 * (int32_t)(i) + 3 * ((int32_t)(i) / 4))
#define KG_Y(r) (42 + 40 * (int32_t)(r))   /* a row's middle */
#define KG_SING_MS 130u

static struct {                         /* this frame (kid_grid_draw), and what the screen shows until the next */
    uint16_t hit[KG_ROWS];
    int8_t col;                         /* the playing step, -1 none */
    uint8_t row, sing, card;            /* the drum chosen; the ones playing (a bit a drum); ALGORITHM's card is up */
    uint32_t col_ms;
} kgf = {.col = -1};

static const uint16_t KG_COL[KG_ROWS] = {RGB(242, 140, 40), RGB(255, 143, 177), RGB(111, 211, 255), RGB(124, 224, 163)};

static int32_t kid_grid_face(uint32_t r, int32_t x, int32_t y)   /* the drum's face at (x, y), -1 none */
{
    if (kd.on)                                                    /* (MY DRUMS: its friend, hopping) */
        return kw_sprite(kid_drum_fr(r), x - 2, y - KG_Y(r) + ((kgf.sing >> r) & 1u ? 18 : 14), 30);
    int32_t up = (kgf.sing >> r) & 1u ? 4 : 0, dx = x - 17, dy = y - KG_Y(r) + up, rad = 12 - kg.tune / 2;
    int32_t d = dx * dx + dy * dy, ex = dx < 0 ? dx + 5 : dx - 5;
    if (d > (rad + 2) * (rad + 2))
        return -1;
    if (d > rad * rad)
        return r == kgf.row ? KID_WHITE : KID_INK;
    if (ex * ex + (dy + 3) * (dy + 3) <= 5)
        return KID_INK;
    if (up ? dx * dx + (dy - 5) * (dy - 5) <= 10 : dy >= 3 && dx * dx + dy * dy <= 42 && dx * dx + dy * dy >= 25)
        return KID_INK;
    return KG_COL[r];
}

#include "kid_drums_ui.c"

static uint16_t kid_grid_px(int32_t x, int32_t y)
{
    int32_t r = (y - 22) / 40, i, m, dx, dy, d, c, on, play;
    uint16_t bg = RGB(30, 46, 90);
    if (kd.open)
        return kid_drums_px(x, y);
    if (kf.card && kid_staff_in(x, y, 0, 6))
        return kid_staff_px(x, y);
    if (y >= 22 && x < KG_X0 - 1 && (c = kid_grid_face((uint32_t)r, x, y)) >= 0)
        return (uint16_t)c;
    if (y >= 22 && r == kgf.row && y >= KG_Y(r) - 17 && y <= KG_Y(r) + 17)   /* the chosen drum's row */
        bg = RGB(58, 78, 134);
    bg = kid_mix(bg, RGB(8, 8, 26), kid.night * 20u);
    if (x < KG_X0 || (m = (x - KG_X0) % 51) >= 48)
        return bg;
    i = (x - KG_X0) / 51 * 4 + m / 12;                            /* the step */
    m %= 12;
    play = i == kgf.col;
    if (play)
        bg = kid_mix(bg, KID_WHITE, 60u);
    if (y < 22)                                                   /* the beats' numbers: 1 2 3 4 */
        return i % 4 == 0 && kid_char_ink((char)('1' + i / 4), KG_X(i) + 1, 5, 2, x, y) ? play ? RGB(255, 226, 90) :
               RGB(201, 211, 230) : bg;
    on = (kgf.hit[r] >> i) & 1;
    dx = 2 * m - 11;                                              /* (half pixels from the middle) */
    dy = 2 * (y - KG_Y(r));
    d = dx * dx + dy * dy;
    if (d > (on ? play ? 146 : 122 : 30))
        return bg;
    return on ? play ? kid_mix(KG_COL[r], KID_WHITE, 120u) : KG_COL[r] : RGB(120, 134, 176);
}

static void kid_grid_draw(uint32_t now, uint32_t band)
{
    int32_t col = song.playing ? (int32_t)(trk[3].seq_idx % KG_STEPS) : -1, was = kgf.col, row = kgf.row;
    uint32_t r, i, sing = 0, diff = 0;
    kid_staff_setup(now);                                         /* (ALGORITHM's card, over the first rows) */
    if (kf.card != kgf.card)
        kid.full = 1;
    kgf.card = kf.card;
    if (col != was)
        kgf.col_ms = now;
    for (r = 0; r < KG_ROWS; r++) {
        if (col >= 0 && ((kg.hit[r] >> col) & 1u) && now - kgf.col_ms < KG_SING_MS)
            sing |= 1u << r;
        if (r == kg.row && kg.tap_ms && now - kg.tap_ms < KG_SING_MS)
            sing |= 1u << r;
        diff |= (uint32_t)(kg.hit[r] ^ kgf.hit[r]);
        kgf.hit[r] = kg.hit[r];
    }
    if (col != was)
        diff |= (col >= 0 ? 1u << col : 0u) | (was >= 0 ? 1u << was : 0u);
    was = kgf.sing;
    kgf.col = (int8_t)col;
    kgf.row = kg.row;
    kgf.sing = (uint8_t)sing;
    if (kd.open) {
        kid_drums_draw(now, band);
        return;
    }
    if (kid.full) {
        kid.full = 0;
        kid_paint(0, 0, 240, 240);
        kid.band_sig = band;
        return;
    }
    for (r = 0; r < KG_ROWS; r++)
        if (row != kg.row && (r == (uint32_t)row || r == kg.row))
            kid_paint(0, KG_Y(r) - 20, 240, KG_Y(r) + 20);
        else if (((sing ^ (uint32_t)was) >> r) & 1u)
            kid_paint(0, KG_Y(r) - 20, KG_X0 - 1, KG_Y(r) + 20);
    for (i = 0; i < KG_STEPS; i++)
        if ((diff >> i) & 1u)
            kid_paint(KG_X(i), 0, KG_X(i) + 12, KID_BAND_Y);
    if (band != kid.band_sig) {
        kid_paint(0, KID_BAND_Y, 240, 240);
        kid.band_sig = band;
    }
}
