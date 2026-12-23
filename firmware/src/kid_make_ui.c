/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's MY FRIEND on the screen (kid.c includes this; kid_make.c is the mode): its four cards, where the SOUND LAB
 * has its own (kid_lab_ui.c), and the page where it gets its name */
static uint32_t mk_sum(void)                       /* the friend being made, as one number */
{
    uint32_t i, h = 0;
    for (i = 0; i < MB_CHECK; i++)
        h = h * 33u + mk.d[i];
    return h;
}

static uint32_t kid_make_cards(uint32_t now)
{
    klf.cards = 2;
    klf.turned = (uint8_t)(kid.hint >= KH_COLOR && kid.hint < KH_COLOR + 4u && now - kid.hint_ms < 1500u ? kid.hint - KH_COLOR + 1u : 0u);
    return 0x3A000000u ^ mk_sum() ^ (uint32_t)klf.turned << 24;
}

static int32_t kid_make_card_px(int32_t i, int32_t cx, int32_t cy)   /* card i's picture at (cx, cy) in it, -1 none */
{
    static const uint8_t CLOUD[10] = {0x00, 0x18, 0x3C, 0x7E, 0xFF, 0xFF, 0x7E, 0x00, 0x00, 0x00};
    if (i == 0) {                                  /* the color, on a brush's blob */
        const uint16_t *p = KID_MK_PAL[0][mk_color(MK_DRAFT)];
        int32_t dx = cx - 27, dy = cy - 17, d = dx * dx + dy * dy * 3;
        return d > 440 ? -1 : d > 350 ? KID_INK : dy > 0 && d > 210 ? p[3] : p[2];
    }
    if (i == 1) {                                  /* the hat, one and a half times its size */
        uint32_t h = mk_hat(MK_DRAFT), v;
        int32_t hx = (cx - 11) * 2 / 3, hy = (cy - 5) * 2 / 3;
        if (!h)
            return cy >= 16 && cy < 19 && cx >= 18 && cx < 37 ? RGB(120, 134, 176) : -1;
        if (cx < 11 || cy < 5 || hx >= KID_HAT_W || hy >= KID_HAT_H)
            return -1;
        v = KID_HAT_PIX[h - 1u][(uint32_t)(hy * KID_HAT_W + hx) >> 1];
        v = hx & 1 ? v & 15u : v >> 4;
        return v ? (v == 1u ? RGB(140, 150, 190) : (int32_t)KID_HAT_PAL[h - 1u][v]) : -1;
    }
    if (i == 2) {                                  /* the sky: a cloud and the sun */
        int32_t dx = cx - 37, dy = cy - 12;
        if (cx >= 11 && cx < 35 && cy >= 7 && cy < 37 && ((CLOUD[(cy - 7) / 3] >> (7 - (cx - 11) / 3)) & 1))
            return KID_WHITE;
        return dx * dx + dy * dy <= 40 ? RGB(255, 220, 50) : RGB(96, 176, 240);
    }
    if (mk_lab(MK_DRAFT) && kw_in_box(cx, cy, 41, 5, 50, 14, 4))   /* the friend whose sound it is; a dot: the child's own */
        return RGB(255, 226, 90);
    return kw_sprite(mk_base(MK_DRAFT), cx - 13, cy - 3, 28);
}

/* ---- the name: a letter a key, the keys drawn with their letters */
#define MKN_Y0 138                      /* the keys */
#define MKN_H 74

static uint32_t kid_make_name_sig(uint32_t now)
{
    return mk_sum() * 31u + (fm1_in.notes & 0x7FFFFFFu) * 7u + ((now / 400u) & 1u) + (now - kid.hop_ms < 160u ? 3u : 0u);
}

static uint16_t kid_make_name_px(int32_t x, int32_t y)
{
    static const kid_txt_t T[2] = {{"MY NAME", 168 - 7 * KID_ADV, 34, 2}, {"SAVE KEEPS IT", 121 - 13 * KID_ADV, 220, 2}};
    const uint16_t BG = RGB(206, 238, 255);
    uint32_t n = mk_name_len(MK_DRAFT), k;
    int32_t i, c, x0;
    if (y >= MKN_Y0) {
        if (y >= MKN_Y0 + MKN_H)
            return kid_ink_at(&T[1], x, y) ? KID_INK : BG;
        i = -1;                                                   /* the key at (x, y): a black one is on top */
        for (k = 0; k < 27u && y < MKN_Y0 + 42; k++)
            if (key_black(k) && x >= (x0 = (int32_t)key_place(k - 1u) * 15 + 8) && x < x0 + 14)
                i = (int32_t)k;
        if (i >= 0) {
            c = (fm1_in.notes >> i) & 1u ? RGB(255, 222, 120) : KID_INK;
            x0 = (int32_t)key_place((uint32_t)i - 1u) * 15 + 8;
            return kid_char_ink((char)('A' + i), x0 + 2, MKN_Y0 + 20, 2, x, y) ? c == KID_INK ? KID_WHITE : KID_INK : (uint16_t)c;
        }
        if (x % 15 == 14 || y < MKN_Y0 + 2 || y >= MKN_Y0 + MKN_H - 2)
            return KID_INK;
        for (k = 0, i = 0; k < 27u; k++)
            if (!key_black(k) && (int32_t)key_place(k) == x / 15)
                i = (int32_t)k;
        x0 = x / 15 * 15;
        if (i == 26) {                                            /* the last one takes a letter back: an arrow */
            int32_t ax = x - x0 - 1, ay = y - (MKN_Y0 + 57);
            ay = ay < 0 ? -ay : ay;
            return (ax >= 1 && ax < 7 && ay <= ax) || (ax >= 7 && ax < 12 && ay <= 1) ? RGB(214, 40, 60) :
                   (fm1_in.notes >> 26) & 1u ? RGB(255, 222, 120) : KID_WHITE;
        }
        return kid_char_ink((char)('A' + i), x0 + 2, MKN_Y0 + 50, 2, x, y) ? KID_INK :
               (fm1_in.notes >> i) & 1u ? RGB(255, 222, 120) : KID_WHITE;
    }
    if (y >= 94) {                                                /* the name, ten places, 23 px apart */
        i = (x - 5) / 23;
        x0 = 5 + i * 23 + 4;
        if (x < 5 || i >= (int32_t)MK_NAME)
            return BG;
        if ((uint32_t)i < n && kid_char_ink((char)('A' + mk_letter(MK_DRAFT, (uint32_t)i) - 1u), x0, 98, 3, x, y))
            return KID_RAINBOW[i % 7];
        if ((uint32_t)i < n && (kid_char_ink((char)('A' + mk_letter(MK_DRAFT, (uint32_t)i) - 1u), x0, 98, 3, x - 2, y - 2) ||
                                kid_char_ink((char)('A' + mk_letter(MK_DRAFT, (uint32_t)i) - 1u), x0, 98, 3, x + 1, y + 1)))
            return KID_INK;
        if (y >= 124 && y < 127 && (x - 5) % 23 >= 2 && (x - 5) % 23 < 21)
            return (uint32_t)i == n && ((kf.t / 400u) & 1u) == 0u ? KID_RAINBOW[0] : RGB(120, 150, 190);
        return BG;
    }
    if (kid_ink_at(&T[0], x, y))
        return KID_INK;
    c = kw_sprite(MK_FR0 + MK_DRAFT, x - 8, y - (kf.t - kid.hop_ms < 160u ? 0 : 5), 84);
    return c >= 0 ? (uint16_t)c : BG;
}
