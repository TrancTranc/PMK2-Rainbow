/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's menu on the screen (kid.c includes this; kid_menu.c is the menu): its page, and the strip of pictures
 * ALGORITHM turns through */
#define KN_BG RGB(24, 20, 52)
#define KN_ICON_WRITE KM_WRITE          /* gen_kid_art.py ICONS, after the modes' own */
#define KN_ICON_GIFT (KM_WRITE + 1)
#define KN_STRIP_H 76
#define KN_CELL 38
static const uint16_t KN_COL[KN_COUNT] = {RGB(70, 150, 235), RGB(150, 95, 225), RGB(235, 110, 60), RGB(60, 48, 110)};
static const char *const KN_NAME[KN_COUNT] = {"PLAY", "GAMES", "SONG", "SURPRISE"};

static int32_t kn_icon(uint32_t i, int32_t x, int32_t y, int32_t sz)   /* picture i at sz x sz, (x, y) inside; -1 clear */
{
    uint32_t b;
    if (x < 0 || y < 0 || x >= sz || y >= sz)
        return -1;
    b = kid_row(KID_ICON_ART + i, (uint32_t)(y * KID_PW / sz))[x * KID_PW / sz];
    return b ? (int32_t)KID_ICON_PAL[i][b] : -1;
}

static int32_t kn_word(const char *s, int32_t cx, int32_t y0, int32_t sc, int32_t x, int32_t y)   /* outlined; -1 clear */
{
    kid_txt_t t = {s, (int16_t)(cx - ((int32_t)str_len(s) * KID_ADV - 1) * sc / 2), (int16_t)y0, (int16_t)sc};
    int c = y >= y0 - 1 && y <= y0 + 7 * sc ? kid_text_at(&t, x, y, 1) : 0;
    return c == 1 ? KID_WHITE : c ? KID_INK : -1;
}

static int32_t kn_key(uint32_t i, int32_t cx, int32_t y0, int32_t x, int32_t y)   /* the key that picks i: its letter */
{
    static const char *const L[2][KN_COUNT] = {{"C", "D", "E", "F"}, {"DO", "RE", "MI", "FA"}};
    static const uint8_t PC[KN_COUNT] = {0, 2, 4, 5};
    return kn_word(L[KID_DOREMI ? 1 : 0][i], cx, y0, 2, x, y) == KID_WHITE ? (int32_t)KID_NOTE_COL[PC[i]] : -1;
}

static uint16_t kid_menu_px(int32_t x, int32_t y)
{
    int32_t c, i, x0;
    if (y >= 192) {                                               /* SURPRISE, along the bottom */
        if (!kw_in_box(x, y, 6, 194, 233, 235, 8))
            return KN_BG;
        if (!kw_in_box(x, y, 9, 197, 230, 232, 6))
            return kn.sel == KN_SURPRISE ? KID_WHITE : KN_BG;
        if ((c = kn_icon(KN_ICON_GIFT, x - 14, y - 199, 32)) >= 0 || (c = kn_word(KN_NAME[KN_SURPRISE], 122, 208, 2, x, y)) >= 0 ||
            (c = kn_key(KN_SURPRISE, 210, 208, x, y)) >= 0)
            return (uint16_t)c;
        return KN_COL[KN_SURPRISE];
    }
    if (y < 40)
        return (c = kn_word("WHERE TO", 120, 11, 3, x, y)) >= 0 ? (uint16_t)c : KN_BG;
    i = (x - 6) / 78;
    x0 = 6 + i * 78;
    if (x < 6 || i > 2 || x >= x0 + 72)
        return KN_BG;
    if (y >= 164)
        return (c = kn_key((uint32_t)i, x0 + 36, 168, x, y)) >= 0 ? (uint16_t)c : KN_BG;
    if (!kw_in_box(x, y, x0, 42, x0 + 71, 160, 8))
        return KN_BG;
    if (!kw_in_box(x, y, x0 + 3, 45, x0 + 68, 157, 6))
        return kn.sel == (uint32_t)i ? KID_WHITE : KN_BG;
    if ((c = kn_word(KN_NAME[i], x0 + 36, 136, 2, x, y)) >= 0)
        return (uint16_t)c;
    c = i == 0 ? kw_sprite(kid.fr, x - x0 - 6, y - 62, 60) :      /* (PLAY: the child's own friend) */
        kn_icon(i == 1 ? (uint32_t)KM_GUESS : (uint32_t)KN_ICON_WRITE, x - x0 - 6, y - 62, 60);
    return c >= 0 ? (uint16_t)c : KN_COL[i];
}

static uint16_t kid_strip_px(int32_t x, int32_t y)                /* the place's pictures, the one it is on lit */
{
    uint32_t m = kn_now(), s = kn_sec(m);
    int32_t n = KN_LEN[s], x0 = 120 - n * KN_CELL / 2, i = (x - x0) / KN_CELL, c;
    if (y >= KN_STRIP_H - 3)
        return KN_COL[s];
    if (y >= 46)
        return (c = kn_word(KN_NAME[s], 120, 53, 2, x, y)) >= 0 ? (uint16_t)c : KN_BG;
    if (x < x0 || i >= n)
        return KN_BG;
    x -= x0 + i * KN_CELL;
    if ((c = kn_icon(KN_LIST[s][i], x - 3, y - 7, 32)) >= 0)
        return (uint16_t)c;
    if (KN_LIST[s][i] == m && kw_in_box(x, y, 0, 4, KN_CELL - 1, 42, 6))
        return kw_in_box(x, y, 2, 6, KN_CELL - 3, 40, 4) ? KN_COL[s] : KID_WHITE;
    return KN_BG;
}
