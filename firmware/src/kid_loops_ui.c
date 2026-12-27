/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's LOOPS on the screen (kid.c includes this; kid_loops.c is the sound): a card a loop, with its notes as bars
 * in their keys' colors and the friends that play them, and the song under them, a block a loop. Only what changed is
 * drawn: a card, the song, the playing step's line */
#define KLU_W 112                       /* a card */
#define KLU_H 65
#define KLU_X(i) (5 + 118 * ((int32_t)(i) & 1))
#define KLU_Y(i) (3 + 69 * ((int32_t)(i) >> 1))
#define KLU_NX 8                        /* its notes: 6 px a step, 1 px a key */
#define KLU_SY 141                      /* the song */
#define KLU_SX 62                       /* .. its blocks, 21 px each */

static struct {                         /* this frame (kid_loops_draw), and what the screen shows until the next */
    uint32_t on[KW_STEPS];              /* a step's sounding keys */
    uint32_t sig[4], song_sig;
    uint8_t list[KL_SLOTS], n;
    int8_t play, slot;                  /* the loop that plays, and the song's place, -1 none */
    uint8_t count, card, fr[4];         /* the count-in's 1 .. 4; ALGORITHM's card is up; a card's friends (a bit a track) */
    int16_t line;                       /* the playing line's x in its card, -1 none */
} lpf = {.line = -1};

static const uint16_t KLU_COL[4] = {RGB(124, 224, 163), RGB(255, 143, 177), RGB(111, 211, 255), RGB(255, 204, 92)};

static uint16_t kid_loops_card(uint32_t i, int32_t x, int32_t y)  /* (x, y) inside card i */
{
    int32_t empty = !lpf.fr[i], mine = lp.sel == i, rec = lp.rec && lp.loop == i, play = lpf.play == (int32_t)i, c, k, s, n;
    uint16_t bg = kid_mix(RGB(40, 54, 104), RGB(8, 8, 26), kid.night * 20u);
    int32_t edge = !kw_in_box(x, y, 3, 3, KLU_W - 4, KLU_H - 4, 6);
    if (edge) {
        if (rec)
            return RGB(240, 60, 70);
        if (play && !mine)
            return RGB(60, 200, 110);
        if (empty && ((x + y) / 5) % 2)                           /* (dashes: nothing in it yet) */
            return kid_mix(RGB(30, 46, 90), RGB(8, 8, 26), kid.night * 20u);
        return mine ? KID_WHITE : empty ? RGB(96, 110, 160) : bg;
    }
    if (rec && lpf.count && kid_char_ink((char)('0' + lpf.count), 50, 17, 5, x, y))
        return KID_WHITE;
    if (kid_char_ink((char)('A' + i), 9, 6, 3, x, y))
        return KLU_COL[i];
    if (rec && (x - 38) * (x - 38) + (y - 16) * (y - 16) <= 50)   /* recording: a red dot; playing: a green arrow */
        return RGB(240, 60, 70);
    if (play && !rec && x >= 32 && x < 46 && (y - 16) * 7 <= (46 - x) * 4 && (16 - y) * 7 <= (46 - x) * 4)
        return RGB(80, 220, 130);
    for (s = 0, n = 0; s < 3; s++)                                /* its friends */
        if ((lpf.fr[i] >> s) & 1u) {
            if ((c = kw_sprite(kw.band[s], x - (KLU_W - 27 - 20 * n), y - 6, 20)) >= 0)
                return (uint16_t)c;
            n++;
        }
    if (empty && !rec) {
        kid_txt_t t = {"EMPTY", 28, 36, 2};
        return !play && kid_ink_at(&t, x, y) ? RGB(150, 162, 204) : play && x - lpf.line < 2 && x >= lpf.line && y >= 29 ? KID_WHITE : bg;
    }
    if (y < 29 || y > KLU_H - 6 || x < KLU_NX || x >= KLU_NX + 96)
        return bg;
    if (play && x >= lpf.line && x < lpf.line + 2)
        return KID_WHITE;
    c = (int32_t)i * 16 + (x - KLU_NX) / 6;
    for (k = KLU_H - 7 - y, n = 0; n < 4 && k >= 0; n++, k--)  /* a bar 4 px high; a gap before a note that starts here */
        if (k < 27 && ((lpf.on[c] >> k) & 1u) && ((x - KLU_NX) % 6 || !((kw_step_keys((uint32_t)c) >> k) & 1u)))
            return KID_NOTE_COL[(53 + k) % 12];
    return (x - KLU_NX) % 24 == 0 ? kid_mix(bg, KID_WHITE, 24u) : bg;   /* (a faint line a beat pair) */
}

static uint16_t kid_loops_px(int32_t x, int32_t y)
{
    uint16_t bg = kid_mix(RGB(30, 46, 90), RGB(8, 8, 26), kid.night * 20u), in = kid_mix(RGB(40, 54, 104), RGB(8, 8, 26), kid.night * 20u);
    kid_txt_t t = {"SONG", 11, 155, 2};
    int32_t i, b, up;
    if (kf.card && kid_staff_in(x, y, 0, 6))
        return kid_staff_px(x, y);
    if (y < KLU_SY - 1) {
        i = (x >= 120) + 2 * (y >= KLU_Y(2) - 2);
        x -= KLU_X(i);
        y -= KLU_Y(i);
        return kw_in_box(x, y, 0, 0, KLU_W - 1, KLU_H - 1, 8) ? kid_loops_card((uint32_t)i, x, y) : bg;
    }
    if (!kw_in_box(x, y, 5, KLU_SY, 234, 181, 8))
        return bg;
    if (!kw_in_box(x, y, 8, KLU_SY + 3, 231, 178, 6))
        return lp.sel == KL_SONG ? KID_WHITE : in;
    if (kid_ink_at(&t, x, y))
        return KID_WHITE;
    i = (x - KLU_SX) / 21;
    if (x < KLU_SX || i >= (int32_t)KL_SLOTS)
        return in;
    b = (x - KLU_SX) % 21;
    up = i == lpf.slot ? 4 : 0;                                   /* (the one that plays hops up) */
    if (i < lpf.n && kw_in_box(b, y, 0, KLU_SY + 8 - up, 18, 173 - up, 4)) {
        if (up && !kw_in_box(b, y, 2, KLU_SY + 10 - up, 16, 171 - up, 3))
            return KID_WHITE;
        return kid_char_ink((char)('A' + lpf.list[i]), 5, 154 - up, 2, b, y) ? KID_INK : KLU_COL[lpf.list[i] & 3u];
    }
    if (i == lpf.n && ((b >= 4 && b < 15 && y >= 159 && y < 162) || (b >= 8 && b < 11 && y >= 155 && y < 166)))
        return RGB(150, 162, 204);                                /* + : room for one more */
    if (i > lpf.n && (b - 9) * (b - 9) + (y - 160) * (y - 160) <= 5)
        return RGB(96, 110, 160);
    return in;
}

static void kid_loops_draw(uint32_t now, uint32_t band)
{
    uint32_t c, i, j, s, sig, idx = trk[0].seq_idx % KW_STEPS, full;
    int32_t was = lpf.play, line = lpf.line, count = 0, beat;
    kid_staff_setup(now);                                         /* (ALGORITHM's card, over the first loops) */
    if (kf.card != lpf.card)
        kid.full = 1;
    lpf.card = kf.card;
    lpf.play = (int8_t)(song.playing ? (int32_t)idx / 16 : -1);
    lpf.line = (int16_t)(song.playing ? KLU_NX + (int32_t)(idx % 16u) * 6 + 2 : -1);
    lpf.n = (uint8_t)kid_loops_list(lpf.list);
    lpf.slot = (int8_t)(song.playing && lp.sel == KL_SONG && sl_at[0] < lpf.n && lpf.list[sl_at[0]] == lpf.play ? sl_at[0] : -1);
    if (lp.rec == KL_COUNT) {                                     /* 1 2 3 4: the count-in's, or the loop's that ends */
        beat = seq_counting() ? cin_total - cin_left : song.playing ? (int32_t)(idx % 8u) / 2 : 0;
        count = 1 + (beat & 3);
    }
    lpf.count = (uint8_t)count;
    for (i = 0; i < 4u; i++) {
        uint32_t held[3] = {0, 0, 0};
        lpf.fr[i] = 0;
        sig = 0x9E3779B9u ^ (lp.sel == i) ^ (uint32_t)(lpf.play == (int32_t)i) << 1 ^ (lp.loop == i ? (uint32_t)lp.rec << 2 | (uint32_t)count << 4 : 0u) ^
              (uint32_t)kid.night << 8;
        for (c = i * 16u; c < (i + 1u) * 16u; c++) {
            lpf.on[c] = 0;
            for (s = 0; s < 3u; s++) {
                uint32_t m = 0;
                for (j = 0; j < KW_NOTES; j++)
                    if (kw.note[c][j] && (kw.note[c][j] >> 5) == s)
                        m |= 1u << ((kw.note[c][j] & 31u) - 1u);
                held[s] = m ? m : (kw.held[c] >> s) & 1u ? held[s] : 0u;
                lpf.on[c] |= held[s];
                if (m)
                    lpf.fr[i] |= (uint8_t)(1u << s);
            }
            sig = (sig * 31u + lpf.on[c]) * 31u + kw_step_keys(c);
        }
        for (s = 0; s < 3u; s++)
            sig = sig * 31u + ((lpf.fr[i] >> s) & 1u ? kw.band[s] + 1u : 0u);
        full = sig != lpf.sig[i];
        lpf.sig[i] = sig;
        if (kid.full)
            continue;
        if (full)
            kid_paint(KLU_X(i), KLU_Y(i), KLU_X(i) + KLU_W, KLU_Y(i) + KLU_H);
        else if (lpf.play == (int32_t)i && was == lpf.play && line != lpf.line) {
            kid_paint(KLU_X(i) + line, KLU_Y(i) + 29, KLU_X(i) + line + 2, KLU_Y(i) + KLU_H - 4);
            kid_paint(KLU_X(i) + lpf.line, KLU_Y(i) + 29, KLU_X(i) + lpf.line + 2, KLU_Y(i) + KLU_H - 4);
        }
    }
    for (sig = lpf.n * 7u + (lp.sel == KL_SONG) + (uint32_t)(lpf.slot + 1) * 1009u, i = 0; i < lpf.n; i++)
        sig = sig * 31u + lpf.list[i];
    if (kid.full) {
        kid.full = 0;
        lpf.song_sig = sig;
        kid_paint(0, 0, 240, 240);
        kid.band_sig = band;
        return;
    }
    if (sig != lpf.song_sig)
        kid_paint(0, KLU_SY, 240, KID_BAND_Y);
    lpf.song_sig = sig;
    if (band != kid.band_sig) {
        kid_paint(0, KID_BAND_Y, 240, 240);
        kid.band_sig = band;
    }
}
