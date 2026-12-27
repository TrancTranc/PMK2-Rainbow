/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (C) 2026 the Rainbow mode contributors (CREDITS.md) */
/* Rainbow mode's LOOPS, the sound half (kid.c includes this; kid_loops_ui.c draws it). The menu's SONG, its second picture:
 * the child plays, and the song is what was played. Four loops, A B C D, of 8 beats, and the song they make in turn.
 *   REC          counts 1 2 3 4, then records once round; what is there already plays along, so each time is a layer.
 *                While a loop plays: records at once, until the same place comes round. Again: stops. Held 2 s: the loop
 *                is emptied (on the song: all of it, a new song)
 *   KNOB 1       the loop (OCT- / OCT+ too), and after D the song. Playing, the next one waits for the loop's end
 *   PLAY         the loop round and round, or the song; again: stops
 *   KNOB 4       right: the loop goes on the song's end. Left: the song's last one comes off
 *   ARP          the last take away; again: back
 *   keys         the friend plays, always. Nothing is written unless REC is on
 *   PRESETS SEQ SELECT KNOB 2   the friend, the beat, the speed, the night, as in WRITE
 * The song is WRITE's own (kid.c kw): a loop is a page of its staff, so a note can be put right there */
#define KL_ON() (kw.on && kw.loops)
#define KL_SONG 4u                      /* lp.sel: the song */
#define KL_HELP "REC RECORDS YOU\nKNOB 1 NEXT LOOP\nKNOB 4 MAKES SONG"
enum { KL_IDLE, KL_COUNT, KL_REC };

static struct {
    uint8_t sel, loop;                  /* what is chosen: a loop, or KL_SONG; the loop chosen last */
    uint8_t rec, left;                  /* KL_*; steps still to record */
    uint8_t step;                       /* the step the playhead was in */
    uint8_t at, key_s;                  /* the step and the track of the keys below */
    uint8_t tied;                       /* this step's hold is new: a key let go early in it takes it back */
    uint8_t wait;                       /* PLAY or REC pressed: the transport has not begun yet */
    uint8_t say;                        /* the word KH_LOOP shows */
    uint8_t fresh;                      /* this press of REC began a take: undo_note is from just before it */
    uint8_t undo_loop;                  /* + 1, 0: nothing to undo */
    uint8_t undo_note[16][KW_NOTES], undo_held[16];
    uint32_t keys;                      /* recorded keys that are still down */
} lp;

enum { KL_EMPTY, KL_UNDO, KL_BACK, KL_PICK, KL_FULL, KL_ADDED, KL_OFF };

static void kid_loops_say(uint32_t w)
{
    lp.say = (uint8_t)w;
    kid_hint(KH_LOOP);
}

static uint32_t kid_loops_list(uint8_t *out)    /* the song's loops, in turn */
{
    uint32_t i, n = 0;
    for (i = 0; i < ks.n; i++)
        out[n++] = ks.at[i];
    for (i = 0; i < 4u && !ks.n; i++)
        if (!kw_loop_empty(i))
            out[n++] = (uint8_t)i;
    return n;
}

static void kid_loops_source(int from_top)      /* what PLAY plays: the loop, or the song (seq.c) */
{
    uint8_t l[KL_SLOTS] = {0};
    uint32_t n = lp.sel == KL_SONG ? kid_loops_list(l) : 0u;
    if (!n) {
        l[0] = lp.loop;
        n = 1;
    }
    fm1_irq_off();
    memcpy(sl_list, l, sizeof l);
    sl_n = (uint8_t)n;
    if (from_top)
        sl_at[0] = sl_at[1] = sl_at[2] = 0xFF;
    fm1_irq_on();
}

static void kid_loops_rec_off(void)
{
    lp.rec = KL_IDLE;
    lp.keys = 0;
    song.rec = 0;
    click_mode = CLICK_OFF;
    cin_bars = 0;
}

static void kid_loops_open(void)                /* (kw_enter) */
{
    kid_loops_rec_off();
    lp.wait = 0;
    if (kw.loops)
        kid_loops_source(1);
    else
        sl_n = 0;
}

static void kid_loops_close(void)               /* (kw_leave) */
{
    kid_loops_rec_off();
    lp.wait = 0;
    sl_n = 0;
    kw.ahead = 0;
    if (seq_counting())
        transport_req = 2;
}

static void kid_loops_swap(void)                /* to WRITE, at this loop's page; or here, to the loop WRITE was at */
{
    if (kw.loops)
        kw.cur = (uint8_t)(lp.loop * KW_PAGE);
    else
        lp.sel = lp.loop = (uint8_t)(kw.cur / KW_PAGE);
}

static void kid_loops_keep(uint32_t l)          /* loop l as it is now, for ARP to bring back */
{
    memcpy(lp.undo_note, kw.note[l * 16u], sizeof lp.undo_note);
    memcpy(lp.undo_held, kw.held + l * 16u, sizeof lp.undo_held);
    lp.undo_loop = (uint8_t)(l + 1u);
}

static void kid_loops_undo(void)                /* ARP: the loop as it was before the last take, or as it was after */
{
    uint32_t l = lp.loop, i, j, was;
    if (lp.undo_loop != l + 1u || lp.rec)
        return;
    was = 0;
    for (i = 0; i < 16u; i++) {
        uint8_t v;
        for (j = 0; j < KW_NOTES; j++) {
            v = kw.note[l * 16u + i][j];
            was += v != 0u;
            was -= lp.undo_note[i][j] != 0u;
            kw.note[l * 16u + i][j] = lp.undo_note[i][j];
            lp.undo_note[i][j] = v;
        }
        v = kw.held[l * 16u + i];
        kw.held[l * 16u + i] = lp.undo_held[i];
        lp.undo_held[i] = v;
    }
    kw.ahead = 0;
    kw_changed();
    kid_loops_say((int32_t)was > 0 ? KL_UNDO : KL_BACK);
}

static void kid_loops_pick(int32_t d)           /* KNOB 1, OCT- / OCT+ */
{
    uint32_t to = (uint32_t)clamp((int32_t)lp.sel + d, 0, (int32_t)KL_SONG);
    kid.help_ms = 0;
    if (to == lp.sel || lp.rec)                 /* (a loop being recorded stays the one) */
        return;
    lp.sel = (uint8_t)to;
    if (to < KL_SONG)
        lp.loop = (uint8_t)to;
    kid.hint = KH_NONE;
    kid_loops_source(1);
}

static void kid_loops_song(int32_t d)           /* KNOB 4: the loop onto the song's end, or the last one off */
{
    uint8_t l[KL_SLOTS];
    uint32_t n = kid_loops_list(l);
    kid.help_ms = 0;
    if (d > 0 && kw_loop_empty(lp.loop)) {
        kid_loops_say(KL_EMPTY);
        return;
    }
    if (d > 0 && n == KL_SLOTS) {
        kid_loops_say(KL_FULL);
        return;
    }
    if (d < 0 && n < 2u)                        /* (one is left: the song is never nothing) */
        return;
    memcpy(ks.at, l, n);
    if (d > 0)
        ks.at[n++] = lp.loop;
    else
        n--;
    ks.n = (uint8_t)n;
    kw_mark_dirty();
    kid_loops_source(0);
    kid_loops_say(d > 0 ? KL_ADDED : KL_OFF);
}

static void kid_loops_play(void)
{
    kid.help_ms = 0;
    if (song.playing || seq_counting() || lp.wait) {
        kid_loops_rec_off();
        lp.wait = 0;
        transport_req = 2;
        return;
    }
    kid_loops_source(1);
    lp.wait = 1;
    transport_req = 1;
    kid.play_ms = fm1_ms;
}

static void kid_loops_rec(void)
{
    kid.help_ms = 0;
    lp.fresh = 0;
    if (lp.rec) {                               /* again: that's enough */
        if (lp.rec == KL_COUNT)
            transport_req = 2;
        lp.wait = 0;
        kid_loops_rec_off();
        return;
    }
    if (lp.sel == KL_SONG) {                    /* (the song records nothing: a loop does) */
        kid_loops_say(KL_PICK);
        return;
    }
    kid.hint = KH_NONE;
    kid_loops_keep(lp.loop);
    lp.fresh = 1;
    lp.left = 16;
    lp.keys = 0;
    song.rec = 8;                               /* (the metronome's: track 4's own keys are never played here, seq.c) */
    click_mode = kw.beat ? CLICK_OFF : CLICK_REC;   /* (no beat: a click to play to) */
    if (song.playing && trk[0].seq_idx / 16u == lp.loop) {
        lp.rec = KL_REC;
        lp.step = (uint8_t)trk[0].seq_idx;
        return;
    }
    if (song.playing) {                         /* (another loop plays still: this one when it ends, as a count-in) */
        lp.rec = KL_COUNT;
        return;
    }
    kid_loops_source(1);
    cin_bars = 1;
    lp.rec = KL_COUNT;
    lp.wait = 1;
    transport_req = 1;
    kid.play_ms = fm1_ms;
}

static void kid_loops_wipe(void)                /* REC held 2 s */
{
    uint32_t c;
    if (seq_counting() || lp.wait || (song.playing && lp.sel == KL_SONG))
        transport_req = 2;                      /* (a loop that plays goes on, empty) */
    lp.wait = 0;
    kid_loops_rec_off();
    kw.ahead = 0;
    if (lp.sel == KL_SONG) {
        lp.undo_loop = 0;
        lp.sel = lp.loop = 0;
        kw_clear();
        kid_loops_source(1);
        kid_hint(KH_NEWSONG);
        kid.party_ms = fm1_ms | 1u;
        return;
    }
    if (!lp.fresh)
        kid_loops_keep(lp.loop);
    for (c = lp.loop * 16u; c < (lp.loop + 1u) * 16u; c++)
        kw_wipe(c);
    kw_changed();
    kid_loops_say(KL_EMPTY);
}

/* the keys pressed just now, into the step nearest to them */
static void kid_loops_write(uint32_t notes, uint32_t step, uint32_t early)
{
    uint32_t k;
    if (lp.key_s != kw.stamp || step != lp.at)
        lp.keys = 0;                            /* (a new step: the keys before are held no further) */
    lp.key_s = kw.stamp;
    lp.at = (uint8_t)step;
    for (k = 0; k < 27u; k++)
        if ((notes >> k) & 1u) {
            uint32_t j = kw_put(step, kw.stamp, k);
            if (early)
                kw_early(step, j);
            lp.keys |= 1u << k;
        }
    kw_changed();
}

static void kid_loops_poll(uint32_t notes, uint32_t held)       /* every pass while LOOPS is on */
{
    uint32_t idx, pos, len, base = lp.loop * 16u, down, late;
    if (kw.clear_on && !((held >> panel.btn[B_REC]) & 1u))
        kw.clear_on = 0;
    if (kw.clear_on && (fm1_ms | 1u) - kw.clear_ms > 2000u) {
        kw.clear_on = 0;
        kid_loops_wipe();
    }
    if (notes)
        kid.help_ms = 0;
    fm1_irq_off();
    idx = trk[0].seq_idx;
    pos = trk[0].seq_pos;
    fm1_irq_on();
    len = div_samples(1);
    if (song.playing || seq_counting())
        lp.wait = 0;
    kw_ahead_poll();
    if (kw.dirty && !song.playing && !seq_counting() && fm1_ms - kw.edit_ms > KW_SAVE_MS)
        kw_save();
    if (lp.rec == KL_COUNT) {
        if (song.playing && idx / 16u == lp.loop) {              /* off we go */
            lp.rec = KL_REC;
            lp.step = (uint8_t)idx;
            cin_bars = 0;
        } else {
            /* a key a little before the first step is its own */
            if (notes && (song.playing ? (idx & 15u) == 15u && pos > len / 2u : cin_left == 1u && cin_pos > len))
                kid_loops_write(notes, base, 1);
            lp.keys &= fm1_in.notes;
            return;
        }
    }
    if (lp.rec != KL_REC)
        return;
    if (!song.playing) {                                         /* (stopped some other way) */
        kid_loops_rec_off();
        return;
    }
    late = pos > len / 2u;
    down = lp.keys & fm1_in.notes;
    if (idx != lp.step) {                                        /* the next step: the keys still down go on into it */
        uint32_t s = lp.key_s, bit = 1u << s;
        lp.step = (uint8_t)idx;
        lp.tied = 0;
        if (down && (idx & 15u) && !kw_own(idx, s)) {
            lp.tied = !(kw.held[idx] & bit);
            kw.held[idx] |= (uint8_t)bit;
            kw_changed();
        } else if (idx != lp.at) {                               /* (at lp.at: a key played a little early, its step now) */
            lp.keys = 0;
        }
        if (!--lp.left || idx / 16u != lp.loop) {                /* all the way round */
            kid_loops_rec_off();
            return;
        }
    }
    if (lp.keys && !(lp.keys & fm1_in.notes)) {                  /* all let go: early in a step, it isn't held into it */
        if (lp.tied && !late && lp.step == idx) {
            kw.held[idx] &= (uint8_t)~(1u << lp.key_s);
            kw_changed();
        }
        lp.keys = 0;
        lp.tied = 0;
    }
    if (notes)
        kid_loops_write(notes, late ? base + ((idx + 1u) & 15u) : idx, late);
}

static uint32_t kid_loops_lit(void)             /* the keys that play: a note's own key, for as long as it is held */
{
    uint32_t c = trk[0].seq_idx % KW_STEPS, mask, s, j, b;
    if (!song.playing)
        return 0;
    mask = kw_step_keys(c);
    for (s = 0; s < 3u; s++) {
        for (b = c; (b & 15u) && ((kw.held[b] >> s) & 1u) && !kw_own(b, s); b--)
            ;
        for (j = 0; b != c && j < KW_NOTES; j++)
            if (kw.note[b][j] && (kw.note[b][j] >> 5) == s)
                mask |= 1u << ((kw.note[b][j] & 31u) - 1u);
    }
    return mask;
}

static int kid_loops_led(uint32_t rec)          /* ARP: there is a take to undo; REC: it records, blinking in the count-in */
{
    if (!KL_ON())
        return 0;
    return rec ? lp.rec == KL_REC || (lp.rec == KL_COUNT && ((fm1_ms / 150u) & 1u)) : !lp.rec && lp.undo_loop == lp.loop + 1u;
}

static const char *kid_loops_word(int hint)     /* the band's */
{
    static const char *const W[] = {"EMPTY", "UNDO", "BACK", "PICK A LOOP", "SONG IS FULL", "IN THE SONG", "TAKEN OFF"};
    static const char *const L[4] = {"LOOP A", "LOOP B", "LOOP C", "LOOP D"};
    if (hint && kid.hint == KH_LOOP)
        return W[lp.say % NELEM(W)];
    if (hint && kid.hint == KH_CHORD)
        return "LOOPS";
    return lp.rec == KL_COUNT ? "GET READY" : lp.rec ? "RECORDING" : lp.sel == KL_SONG ? "MY SONG" : L[lp.loop & 3u];
}
