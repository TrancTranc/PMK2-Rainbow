/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's MY DRUMS on the screen (kid.c includes this; kid_drums.c is the sound): the SOUND LAB's four cards, the
 * chosen drum's friend big on a drum, and all four under it. The friend is as its drum is: big or small, tall or flat, dark or
 * bright, and in blocks when it is crunchy. Only what changed is drawn: the cards, the big one, one of the four */
#define KD_CX 120                       /* the big one: its middle, where it stands, its place */
#define KD_FLOOR 143
#define KD_TOP 42
#define KD_ROW_Y 149                    /* the four: 58 px each */
#define KD_CELL(r) (4 + 58 * (int32_t)(r))

static struct {
    uint32_t cards, big, cell[KG_ROWS]; /* what the screen shows */
    int16_t w, h, block;                /* the big friend's size; its blocks' */
    uint16_t pal[16];
} kdf;

static void kid_drums_setup(void)       /* the big friend, for kid_drums_px */
{
    const kd_drum_t *d = kid_drum(kg.row);
    int32_t s = 72 - d->size * 7, up = (kgf.sing >> kg.row) & 1u ? 8 : 0;
    kdf.w = (int16_t)(s * (100 - d->len * 6) / 100 + up);
    kdf.h = (int16_t)(s * (100 + d->len * 8) / 100 - up);        /* (squashed as it is hit) */
    if (kdf.h > KD_FLOOR - KD_TOP - 2)
        kdf.h = KD_FLOOR - KD_TOP - 2;
    kdf.block = (int16_t)(1 + (d->crunch + 1) / 2);
    memcpy(kdf.pal, kid_lab_pal(kid_pal(kid_art(kid_drum_fr(kg.row))), d->bright), sizeof kdf.pal);
}

static uint32_t kid_drums_cards(uint32_t now)    /* the four cards: kid_lab_px draws them, from these */
{
    const kd_drum_t *d = kid_drum(kg.row);
    uint32_t h = kid.hint;
    klf.cards = 3;
    klf.turned = (uint8_t)(now - kid.hint_ms >= 1500u ? 0u : h == KH_SIZE ? 1u : h == KH_SHAPE ? 2u : h == KH_BRIGHT ? 3u :
                           h == KH_CRUNCH ? 4u : 0u);
    klf.val[0] = d->size;
    klf.val[1] = d->len;
    klf.val[2] = d->bright;
    klf.val[3] = (int8_t)d->crunch;
    return (uint32_t)(d->size + 4) | (uint32_t)(d->len + 4) << 4 | (uint32_t)(d->bright + 4) << 8 | (uint32_t)d->crunch << 12 |
           (uint32_t)klf.turned << 16;
}

static uint16_t kid_drums_px(int32_t x, int32_t y)
{
    uint16_t bg = kid_mix(RGB(30, 46, 90), RGB(8, 8, 26), kid.night * 20u), col = KG_COL[kg.row];
    int32_t c, r, dx, dy;
    if (kf.card && kid_staff_in(x, y, 0, 6))
        return kid_staff_px(x, y);
    if (y < KD_TOP)
        return !kf.card && (c = kid_lab_px(x, y)) >= 0 ? (uint16_t)c : bg;
    if (y >= KD_ROW_Y) {                                          /* the four */
        r = (x - KD_CELL(0)) / 58;
        if (x < KD_CELL(0) || r >= (int32_t)KG_ROWS || !kw_in_box(x, y, KD_CELL(r) + 1, KD_ROW_Y, KD_CELL(r) + 56, 181, 6))
            return bg;
        if (r == kg.row && !kw_in_box(x, y, KD_CELL(r) + 3, KD_ROW_Y + 2, KD_CELL(r) + 54, 179, 4))
            return KID_WHITE;
        c = kw_sprite(kid_drum_fr((uint32_t)r), x - KD_CELL(r) - 14, y - KD_ROW_Y - ((kgf.sing >> r) & 1u ? 0 : 3), 30);
        return c >= 0 ? (uint16_t)c : (kgf.sing >> r) & 1u ? KG_COL[r] : kid_mix(KG_COL[r], RGB(20, 24, 60), 110u);
    }
    dx = x - (KD_CX - kdf.w / 2);
    dy = y - (KD_FLOOR - kdf.h);
    if (dx >= 0 && dy >= 0 && dx < kdf.w && dy < kdf.h) {
        dx = dx / kdf.block * kdf.block + kdf.block / 2;
        dy = dy / kdf.block * kdf.block + kdf.block / 2;
        dx = clamp(dx * KID_PW / kdf.w, 0, KID_PW - 1);
        dy = clamp(dy * KID_PW / kdf.h, 0, KID_PW - 1);
        if ((c = kid_row(kid_art(kid_drum_fr(kg.row)), (uint32_t)dy)[dx]) != 0)
            return kdf.pal[c];
    }
    dx = x - KD_CX;                                               /* a drum's skin to stand on, and its light */
    dy = (y - (KD_FLOOR - 4)) * 6;
    if (dx * dx + dy * dy < 62 * 62)
        return dx * dx + dy * dy < 56 * 56 ? (kgf.sing >> kg.row) & 1u ? KID_WHITE : RGB(238, 232, 214) : col;
    dy = y - 92;
    r = dx * dx + dy * dy;
    return r < 50 * 50 ? kid_mix(bg, col, (kgf.sing >> kg.row) & 1u ? 150u : 70u) : r < 62 * 62 && (kgf.sing >> kg.row) & 1u ? kid_mix(bg, col, 60u) : bg;
}

static void kid_drums_draw(uint32_t now, uint32_t band)          /* (kid_grid_draw has set kgf.sing) */
{
    uint32_t cards = kid_drums_cards(now), r, big, cell[KG_ROWS];
    big = (cards & 0xFFFFu) | (uint32_t)kid_drum(kg.row)->snd << 16 | (uint32_t)kg.row << 20 | (uint32_t)((kgf.sing >> kg.row) & 1u) << 22;
    for (r = 0; r < KG_ROWS; r++)
        cell[r] = 1u | (uint32_t)kid_drum(r)->snd << 1 | (uint32_t)(r == kg.row) << 5 | (uint32_t)((kgf.sing >> r) & 1u) << 6;
    kid_drums_setup();
    if (kid.full) {
        kid.full = 0;
        kid_paint(0, 0, 240, 240);
        kid.band_sig = band;
    } else {
        if (cards != kdf.cards)
            kid_paint(0, 0, 240, KD_TOP);
        if (big != kdf.big)
            kid_paint(50, KD_TOP, 190, KD_ROW_Y);
        for (r = 0; r < KG_ROWS; r++)
            if (cell[r] != kdf.cell[r])
                kid_paint(KD_CELL(r), KD_ROW_Y, KD_CELL(r) + 58, KID_BAND_Y);
        if (band != kid.band_sig) {
            kid_paint(0, KID_BAND_Y, 240, 240);
            kid.band_sig = band;
        }
    }
    kdf.cards = cards;
    kdf.big = big;
    memcpy(kdf.cell, cell, sizeof cell);
}
