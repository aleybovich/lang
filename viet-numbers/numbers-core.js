/**
 * Numbers trainer — pure logic (no DOM, speech, fetch or storage).
 * Vietnamese readings, test generation, distractors, no-repeat rules, requeue, Build a number batches.
 * Milestones come from the server (data/courses/<slug>/numbers.json).
 * Exposes: window.NumbersCore = { toWords, shortWords, say, formatNumber, inPool, buildWords, checkBuild, optionWords, randomUpTo, SKIP_TESTS, PRACTICE_TESTS, BUILD_TESTS, MANY_TILES, create }
 */
(function () {
    'use strict';

    /* ---------- Vietnamese number words (northern forms) ---------- */
    const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
    const UNITS = ['', 'nghìn', 'triệu', 'tỉ'];

    function under100(n) {
        if (n < 10) return DIGITS[n];
        const t = Math.floor(n / 10), u = n % 10;
        if (t === 1) return 'mười' + (u ? ' ' + (u === 5 ? 'lăm' : DIGITS[u]) : '');
        const unit = u === 1 ? 'mốt' : u === 4 ? 'tư' : u === 5 ? 'lăm' : DIGITS[u];
        return DIGITS[t] + ' mươi' + (u ? ' ' + unit : '');
    }

    // One three-digit group. `padded` = a bigger group stands before it. After a bigger group an empty hundreds
    // place is still said (không trăm), and 1–9 take linh: 1,005 một nghìn không trăm linh năm.
    function group3(n, padded) {
        const h = Math.floor(n / 100), r = n % 100, parts = [];
        if (h) parts.push(DIGITS[h] + ' trăm');
        else if (padded && r) parts.push('không trăm');
        if (r) parts.push((h || padded) && r < 10 ? 'linh ' + DIGITS[r] : under100(r));
        return parts.join(' ');
    }

    function toWords(n) {
        if (n === 0) return DIGITS[0];
        const groups = [];
        for (let x = n; x > 0; x = Math.floor(x / 1000)) groups.push(x % 1000);
        const out = [];
        for (let i = groups.length - 1; i >= 0; i--) {
            if (!groups[i]) continue;
            out.push(group3(groups[i], i < groups.length - 1));
            if (UNITS[i]) out.push(UNITS[i]);
        }
        return out.join(' ');
    }

    // Digits grouped by threes with no-break spaces, so a number never wraps: 1 000 000.
    const formatNumber = n => n.toLocaleString('en-US').replace(/,/g, '\u00a0');

    /* ---------- Spoken shortcuts ---------- */
    // Each shortcut milestone unlocks one level; a level also allows every level before it.
    // (numbers.go validates a milestone's "short" against the same four names.)
    const SHORT_LEVELS = ['tens', 'hundreds', 'thousands', 'millions'];
    const SHORT_UNITS = { hundreds: [100, 'trăm'], thousands: [1000, 'nghìn'], millions: [1e6, 'triệu'] };
    const shortTail = d => d === 1 ? 'mốt' : d === 4 ? 'tư' : DIGITS[d];
    // The everyday short reading of n, or null if n has none at this level (or there is no level):
    //   21–99 not ending in 0: drop mươi (hai mốt, ba lăm, chín chín)
    //   one digit of a unit + one digit of the next unit down: drop the rest and a lone một
    //   (120 trăm hai, 230 hai trăm ba, 1,100 nghìn mốt, 2,400 hai nghìn tư), with 5 as rưỡi (150 trăm rưỡi)
    function shortWords(n, level) {
        const upTo = SHORT_LEVELS.indexOf(level);
        if (upTo < 0) return null;
        if (n >= 21 && n <= 99 && n % 10) return DIGITS[Math.floor(n / 10)] + ' ' + (n % 10 === 5 ? 'lăm' : shortTail(n % 10));
        for (const lv of SHORT_LEVELS.slice(1, upTo + 1)) {
            const [unit, word] = SHORT_UNITS[lv], a = Math.floor(n / unit), b = (n % unit) / (unit / 10);
            if (a >= 1 && a <= 9 && Number.isInteger(b) && b >= 1 && b <= 9)
                return (a === 1 ? '' : DIGITS[a] + ' ') + word + ' ' + (b === 5 ? 'rưỡi' : shortTail(b));
        }
        return null;
    }
    // What a test says for n: the short reading in a shortcut milestone (when n has one), else the full reading.
    const say = (n, style) => shortWords(n, style) || toWords(n);
    // Word options in a shortcut test are all short readings, so the format never gives the answer away,
    // and the full reading of the same number is never offered (it would also be right).
    const shortOptions = step => step.type !== 'w2d' && step.type !== 'l2d' && !!shortWords(step.n, step.style);
    const optionWords = (step, x) => shortOptions(step) ? shortWords(x, step.style) : toWords(x);

    /* ---------- Pools (declarative; twin of numbers.go Contains) ---------- */
    function remOk(p, x) {
        if (!p.mod) return true;
        const r = x % p.mod;
        if (p.remIn && !p.remIn.includes(r)) return false;
        if (p.remNotIn && p.remNotIn.includes(r)) return false;
        if (p.remMin != null && r < p.remMin) return false;
        if (p.remMax != null && r > p.remMax) return false;
        return true;
    }
    const inPool = (p, x) => x >= p.min && x <= p.max && (x - p.min) % p.step === 0 && remOk(p, x);

    /* ---------- Helpers ---------- */
    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const pick = arr => arr[rnd(0, arr.length - 1)];
    const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

    // A random number up to `max`: the length is picked first, so small and big numbers come up equally often.
    function randomUpTo(max) {
        const len = rnd(1, String(max).length), lo = len === 1 ? 0 : 10 ** (len - 1);
        return rnd(lo, Math.min(max, 10 ** len - 1));
    }

    const SKIP_TESTS = 5;
    const PRACTICE_TESTS = 10;
    const BUILD_TESTS = 10;
    // A Build a number exercise deals at least this many tiles, so the answer can't be read off the bank.
    const MANY_TILES = 12;
    const CHECKS_PER_GROUP = 5;
    const HEAR = ['l2d', 'l2w', 'l2k'];

    // The same word with a different tone mark. A build test never offers a spare tile whose other form is
    // already there, so mười/mươi and một/mốt only ever show in the form the number needs.
    // (năm and lăm are different words, so they may appear together.)
    const VARIANT = { 'một': 'mốt', 'mốt': 'một', 'mười': 'mươi', 'mươi': 'mười' };
    // Digits said as a different word inside a number (năm → lăm, bốn → tư; not tone twins). A build test deals
    // the other word of each one in the answer, once it has been met, so picking the right one is part of the test.
    const CHANGED = { 'năm': 'lăm', 'lăm': 'năm', 'bốn': 'tư', 'tư': 'bốn' };
    // Words a build test deals out. With a shortcut, the tiles cover both forms and either is accepted,
    // unless that would put both tone forms of a word in the bank (110 một trăm mười / trăm mốt):
    // then only the short form is dealt.
    function buildWords(full, short) {
        const words = full.split(' ');
        if (!short) return { words, either: false };
        const shortList = short.split(' ');
        for (const w of shortList) {
            const need = shortList.filter(x => x === w).length - words.filter(x => x === w).length;
            for (let i = 0; i < need; i++) words.push(w);
        }
        if (words.some(w => words.includes(VARIANT[w]))) return { words: shortList, either: false };
        return { words, either: true };
    }
    // Answers a build test accepts: every reading of n, whatever the step's style — the full one, the short one
    // (at any level) and the short one keeping its lone một (trăm hai or một trăm hai). The form on screen comes first.
    function buildForms(n, style) {
        const full = toWords(n), short = shortWords(n, SHORT_LEVELS[SHORT_LEVELS.length - 1]);
        if (!short) return [full];
        const keepMot = DIGITS.includes(short.split(' ')[0]) ? null : 'một ' + short;
        return (shortWords(n, style) ? [short, keepMot, full] : [full, short, keepMot]).filter(Boolean);
    }
    // Grades a build answer against the accepted forms. `target` is the form the placed words are marked against:
    // the one built, else the closest by position (ties go to the form on screen). The "you built the full form"
    // note is only for the exact full form when the short one is on screen.
    function checkBuild(built, n, style) {
        const said = built.join(' '), forms = buildForms(n, style).map(f => f.split(' '));
        const hits = f => f.filter((w, i) => built[i] === w).length;
        const target = forms.reduce((best, f) => f.join(' ') === said || (best.join(' ') !== said && hits(f) > hits(best)) ? f : best);
        return { ok: said === target.join(' '), target, builtFull: !!shortWords(n, style) && said === toWords(n) };
    }
    // Wrong unit words for build tests: offered once the learner has met the wrong word (see learnedAt).
    const TILE_MIXUPS = { 'trăm': 'nghìn', 'nghìn': 'trăm', 'triệu': 'nghìn', 'tỉ': 'triệu' };

    /**
     * @param {Array} milestones - the API's milestones, in unlock order
     * @param {string[]} crossedIds - ids the user has crossed; unknown ids are ignored
     */
    function create(milestones, crossedIds) {
        const MILESTONES = milestones;
        const ids = MILESTONES.map(m => m.id);
        const S = {
            mi: 0, mode: 'learn', queue: [], idx: 0,
            presented: new Set(),
            crossed: new Set((crossedIds || []).map(id => ids.indexOf(id)).filter(i => i >= 0)),
            used: new Map(), lastType: null,
            tests: 0, mistakes: 0, batches: 0, exhausted: false,
            // Build a number: number|type pairs asked this session, special cases answered right this round, rounds done.
            asked: new Set(), specialDone: new Set(), specialRound: 0,
        };
        let listening = false;
        let buildTypes = ['hear', 'see']; // Build a number exercise types (see only without speech)
        let runStart = { tests: 0, mistakes: 0 };

        /* ---------- Pools and distractors ---------- */
        function draw(g) {
            if (!g.pool) return pick(g.cards);
            const p = g.pool;
            for (;;) {
                const x = p.min + p.step * rnd(0, Math.floor((p.max - p.min) / p.step));
                if (remOk(p, x)) return x;
            }
        }
        function has(g, x) {
            return g.cards.includes(x) || (!!g.pool && inPool(g.pool, x));
        }
        const currentGroups = (mi, gi) => MILESTONES[mi].groups.slice(0, gi + 1);
        const earlierGroups = mi => MILESTONES.slice(0, mi).flatMap(m => m.groups);
        // The reading level a milestone's tests use (null outside shortcut milestones).
        const styleOf = mi => MILESTONES[mi].short || null;

        // A number may appear as a wrong option only if the learner has already met it (or its pattern).
        function allowed(x, mi, gi) {
            if (x < 10) return S.presented.has(x);
            return currentGroups(mi, gi).some(g => has(g, x)) || earlierGroups(mi).some(g => has(g, x));
        }

        // Near misses: swapped digits, a digit off by one, wrong size, teen/tens and linh mix-ups.
        function mutations(n) {
            const s = String(n), out = [];
            for (let i = 0; i < s.length - 1; i++) { const a = s.split(''); [a[i], a[i + 1]] = [a[i + 1], a[i]]; out.push(+a.join('')); }
            for (let i = 0; i < s.length; i++) {
                for (const d of [+s[i] + 1, +s[i] - 1, rnd(1, 9)]) {
                    if (d < 0 || d > 9) continue;
                    const a = s.split(''); a[i] = d; out.push(+a.join(''));
                }
            }
            out.push(n * 10);
            if (n % 10 === 0) out.push(n / 10);
            if (n >= 13 && n <= 19) out.push((n % 10) * 10);
            if (n >= 30 && n <= 90 && n % 10 === 0) out.push(10 + n / 10);
            if (n >= 100 && n % 100 > 0 && n % 100 < 10) out.push(n + 10, Math.floor(n / 100) * 100 + (n % 100) * 10);
            return shuffle(out);
        }

        function distractors(n, mi, gi, k = 3, keep = null) {
            const out = [];
            const tryAdd = x => { if (out.length < k && x !== n && !out.includes(x) && allowed(x, mi, gi) && (!keep || keep(x))) out.push(x); };
            mutations(n).forEach(tryAdd);
            const near = currentGroups(mi, gi), far = earlierGroups(mi);
            for (let i = 0; i < 40 && out.length < k; i++) tryAdd(draw(pick(near)));
            for (let i = 0; i < 40 && out.length < k && far.length; i++) tryAdd(draw(pick(far)));
            return out;
        }

        /* ---------- Building a milestone's step queue ---------- */
        function noRepeat(list, next) {
            for (let i = 0; i < 10; i++) { const x = next(); if (x !== list[list.length - 1]) return x; }
            return next();
        }
        function groupTargets(g, k) {
            // Memorised numbers (no pool) are tested as shown. A pattern group is tested on other numbers that
            // follow the same pattern, falling back to its own cards only when the pool is too small.
            const t = g.pool ? [] : shuffle(g.cards).slice(0, k);
            for (let i = 0; g.pool && t.length < k && i < 80; i++) {
                const x = draw(g);
                if (!g.cards.includes(x) && !t.includes(x)) t.push(x);
            }
            const times = x => t.filter(y => y === x).length;
            while (t.length < k) {
                // least-repeated number that is not the one just asked
                const cands = g.pool ? Array.from({ length: 12 }, () => draw(g)) : g.cards;
                const ok = shuffle(cands.filter(x => x !== t[t.length - 1])).sort((a, b) => times(a) - times(b));
                t.push(ok.length ? ok[0] : cands[0]);
            }
            return t;
        }
        function reviewTargets(mi, gi, k) {
            const t = [], cur = currentGroups(mi, gi), old = earlierGroups(mi);
            const fromOld = old.length ? (k >= 5 ? 2 : 1) : 0;
            for (let i = 0; i < k - fromOld; i++) t.push(noRepeat(t, () => draw(pick(cur))));
            for (let i = 0; i < fromOld; i++) t.push(noRepeat(t, () => draw(pick(old))));
            return shuffle(t);
        }
        function buildQueue(mi) {
            const groups = MILESTONES[mi].groups, q = [], style = styleOf(mi);
            groups.forEach((g, gi) => {
                g.cards.forEach((n, ci) => q.push({ kind: 'present', n, gi, ci, style, of: g.cards.length, note: g.notes && g.notes[n], wordCard: g.rules && g.rules[n] }));
                groupTargets(g, CHECKS_PER_GROUP).forEach(n => q.push({ kind: 'test', n, gi, style, phase: 'check' }));
                if (gi > 0) {
                    const last = gi === groups.length - 1;
                    reviewTargets(mi, gi, last ? 5 : 3).forEach(n => q.push({ kind: 'test', n, gi, style, phase: 'review' }));
                }
            });
            return q;
        }

        // Skip test: a few generated questions across the whole milestone, no cards, no second chances.
        function skipTargets(mi) {
            const groups = MILESTONES[mi].groups, t = [];
            for (let i = 0; t.length < SKIP_TESTS && i < 60; i++) {
                const x = draw(groups[i % groups.length]);
                if (!t.includes(x)) t.push(x);
            }
            while (t.length < SKIP_TESTS) t.push(noRepeat(t, () => draw(pick(groups))));
            return t;
        }

        // Practice: generated tests across every crossed milestone. No cards; misses come back; nothing is crossed.
        const practiceGroups = () => MILESTONES.flatMap((m, i) => S.crossed.has(i) ? m.groups : []);
        // A number from a crossed milestone, with the reading level of the milestone it was drawn from.
        function crossedTarget() {
            const mi = pick([...S.crossed]);
            return { n: draw(pick(MILESTONES[mi].groups)), style: styleOf(mi) };
        }
        function practiceTargets() {
            const t = [], target = crossedTarget;
            for (let i = 0; t.length < PRACTICE_TESTS && i < 200; i++) { const x = target(); if (!t.some(y => y.n === x.n)) t.push(x); }
            while (t.length < PRACTICE_TESTS) t.push(target());
            return t;
        }

        /* ---------- Test types and no-repeat ---------- */
        function allTypes(n, style) {
            const types = ['d2w', 'w2d'];
            // Listening: pick the digits, type them on a keypad (l2k), or pick the words. Practice drops picking
            // the words: answering what you hear is better practice than matching it to a reading.
            if (listening) types.push('l2d', 'l2k');
            if (listening && S.mode !== 'practice') types.push('l2w');
            if (say(n, style).split(' ').length >= 2) types.push('build');
            if (shortWords(n, style)) types.push('f2s');
            return types;
        }
        const usedTypes = n => S.used.get(n) || new Set();
        const openTypes = (n, style) => allTypes(n, style).filter(t => !usedTypes(n).has(t));
        function chooseType(step) {
            const used = usedTypes(step.n), open = openTypes(step.n, step.style);
            const heard = HEAR.some(t => used.has(t));
            const fresh = open.filter(t => !(heard && HEAR.includes(t)));
            const tiers = [fresh.filter(t => t !== S.lastType), fresh, open, allTypes(step.n, step.style).filter(t => t !== step.avoid)];
            return pick(tiers.find(t => t.length));
        }

        // One run never shows the same exercise (a number in a given test type) twice. A number that has used up
        // its test types is swapped for another from the same scope; if there is none, the test is dropped.
        // Only a retry after a miss may repeat, and then never in the type that was missed.
        // A number in scope that still has an unused test type, or null. Small pools are checked exhaustively.
        function groupNumbers(g) {
            if (!g.pool) return g.cards;
            const p = g.pool, size = Math.floor((p.max - p.min) / p.step) + 1;
            if (size > 2000) return null;
            const all = Array.from({ length: size }, (_, i) => p.min + i * p.step);
            return [...new Set([...g.cards, ...all.filter(x => remOk(p, x))])];
        }
        function openIn(scope, style) {
            for (let i = 0; i < 40; i++) { const x = draw(pick(scope)); if (openTypes(x, style).length) return x; }
            const lists = scope.map(groupNumbers);
            if (lists.includes(null)) return draw(pick(scope));
            const open = lists.flat().filter(x => openTypes(x, style).length);
            return open.length ? pick(open) : null;
        }
        function settle(step) {
            if (step.pending) { // Build a number: picked now, so the special-case mix follows the answers so far
                const x = nextBuildStep([S.queue[S.idx - 1], S.queue[S.idx + 1]].map(s => s && s.n));
                S.exhausted = !x;
                if (!x) return false;
                delete step.pending;
                Object.assign(step, x);
            }
            if (step.type) return true;
            if (!openTypes(step.n, step.style).length && step.phase !== 'retry') {
                const groups = MILESTONES[S.mi].groups;
                const scope = step.phase === 'practice' ? practiceGroups() : step.phase === 'check' ? [groups[step.gi]] : groups.slice(0, step.gi + 1);
                const swap = openIn(scope, step.style);
                if (swap === null) return false;
                step.n = swap;
            }
            step.type = chooseType(step);
            S.used.set(step.n, usedTypes(step.n).add(step.type));
            S.lastType = step.type; // the mock set this in renderTest; the settled step renders next
            return true;
        }

        // A missed number comes back a few tests later, in a different test type (Build a number: the same
        // exercise), and always before any new cards.
        function requeue(step) {
            let j = S.idx + 1, gap = 0;
            while (j < S.queue.length && S.queue[j].kind === 'test' && gap < 3) { j++; gap++; }
            S.queue.splice(j, 0, step.type === 'hear' || step.type === 'see' ? { ...step, phase: 'retry' }
                : { kind: 'test', n: step.n, gi: step.gi, style: step.style, phase: 'retry', avoid: step.type });
        }

        /* ---------- Build tiles ---------- */
        // Index of the first milestone whose card readings contain the word (Infinity if none).
        const learned = new Map();
        function learnedAt(word) {
            if (!learned.has(word)) {
                const i = MILESTONES.findIndex(m => m.groups.some(g => g.cards.some(c => toWords(c).split(' ').includes(word))));
                learned.set(word, i < 0 ? Infinity : i);
            }
            return learned.get(word);
        }
        // Every word of the full and short readings met in the crossed milestones.
        function knownWords() {
            const words = new Set();
            for (const mi of S.crossed) for (const g of MILESTONES[mi].groups) {
                const nums = [...g.cards, ...Array.from({ length: 20 }, () => draw(g))];
                for (const x of nums) (say(x, styleOf(mi)) + ' ' + toWords(x)).split(' ').forEach(w => words.add(w));
            }
            return [...words];
        }
        function buildTiles(n, style, many) {
            const wordList = buildWords(toWords(n), shortWords(n, style)).words;
            const twins = [...new Set(wordList.map(w => CHANGED[w]))].filter(w => w && !wordList.includes(w) && learnedAt(w) <= S.mi);
            const extras = [];
            for (const w of new Set(wordList)) {
                const mix = TILE_MIXUPS[w];
                if (mix && learnedAt(mix) <= S.mi && !wordList.includes(mix) && !extras.includes(mix)) extras.push(mix);
            }
            const clashes = w => [...wordList, ...twins, ...extras].some(x => x === w || VARIANT[x] === w);
            // Spares are digit words already met. (The mock mapped every presented card, so cards ≥ 10 gave blank tiles.)
            const spare = shuffle([...S.presented].filter(d => d < 10).map(d => DIGITS[d]));
            while (extras.length < 2 && spare.length) { const w = spare.pop(); if (!clashes(w)) extras.push(w); }
            const tiles = shuffle([...wordList, ...twins, ...shuffle(extras).slice(0, 2)]);
            if (!many) return tiles;
            // Build a number: top up with known words to MANY_TILES (or 6 spares for a long answer), or to every known word if
            // that is fewer. Still never both tone forms of a word unless the answer needs both.
            const want = Math.max(MANY_TILES, wordList.length + 6);
            for (const w of shuffle(knownWords())) {
                if (tiles.length < want && !clashes(w) && !tiles.includes(VARIANT[w])) tiles.push(w);
            }
            return shuffle(tiles);
        }

        /* ---------- Runs ---------- */
        function beginRun() {
            runStart = { tests: S.tests, mistakes: S.mistakes };
        }
        // Returns true when the run is over (learn/skip: the milestone is crossed).
        function enterStep() {
            while (S.idx < S.queue.length && S.queue[S.idx].kind === 'test' && !settle(S.queue[S.idx])) S.queue.splice(S.idx, 1);
            if (S.idx >= S.queue.length) {
                if (S.mode === 'learn' || S.mode === 'skip') S.crossed.add(S.mi);
                else if (S.mode === 'practice') S.exhausted = openIn(practiceGroups()) === null;
                // Build a number: the batch that asks the last number + type pair is the last one.
                else if (S.mode === 'buildnum') S.exhausted = S.exhausted || S.asked.size >= (levelMax() + 1) * buildTypes.length;
                return true;
            }
            const step = S.queue[S.idx];
            if (step.kind === 'present') S.presented.add(step.n);
            return false;
        }
        function startMilestone(mi) {
            S.mi = mi;
            S.mode = 'learn';
            S.queue = buildQueue(mi);
            S.idx = 0;
            S.tests = 0;
            S.mistakes = 0;
            S.lastType = null;
            S.presented = new Set(earlierGroups(mi).flatMap(g => g.cards).filter(x => x < 10));
            S.used = new Map();
            beginRun();
            return enterStep();
        }
        function startSkip(mi) {
            const gi = MILESTONES[mi].groups.length - 1;
            S.mi = mi;
            S.mode = 'skip';
            S.queue = skipTargets(mi).map(n => ({ kind: 'test', n, gi, style: styleOf(mi), phase: 'skip' }));
            S.idx = 0;
            S.tests = 0;
            S.mistakes = 0;
            S.lastType = null;
            S.presented = new Set(MILESTONES.slice(0, mi + 1).flatMap(m => m.groups).flatMap(g => g.cards).filter(x => x < 10));
            S.used = new Map();
            beginRun();
            return enterStep();
        }
        function startPractice() {
            S.tests = 0;
            S.mistakes = 0;
            S.lastType = null;
            S.batches = 0;
            S.used = new Map();
            return practiceBatch();
        }
        // Keep going: another batch with running totals. The whole practice session, until you leave it, is one run:
        // no exercise (number + test type) repeats in it, so a batch can come up short when few are left.
        function practiceBatch() {
            S.mi = Math.max(...S.crossed);
            const gi = MILESTONES[S.mi].groups.length - 1;
            S.mode = 'practice';
            S.batches++;
            S.queue = practiceTargets().map(x => ({ kind: 'test', n: x.n, style: x.style, gi, phase: 'practice' }));
            S.idx = 0;
            S.presented = new Set(practiceGroups().flatMap(g => g.cards).filter(x => x < 10));
            beginRun();
            return enterStep();
        }

        // Build a number: a random number up to the learner's level, heard (spoken, replay button) or seen (digits,
        // speaker button that does not play on its own), built from a big tile bank. Batches of BUILD_TESTS; nothing
        // carries over between sessions. Never changes milestone progress.
        // The biggest number the learner has met: the top card or pool max of a crossed non-shortcut milestone (0 if none).
        function levelMax() {
            const normal = [...S.crossed].filter(i => !MILESTONES[i].short);
            return Math.max(0, ...normal.flatMap(i => MILESTONES[i].groups.flatMap(g => [...g.cards, g.pool ? g.pool.max : 0])));
        }
        // Special cases: numbers picked because they hit a tricky rule, open by level (shortcut cases by their crossed
        // shortcut milestone). make() returns { n, style }, or null when this try found no fitting number.
        function specialCases(max) {
            const cases = [], plain = n => n <= max ? { n, style: null } : null;
            const digits = () => String(randomUpTo(max)).split('').map(Number);
            // An ending on a random number's hundreds and above (10, 310, 2,410), or alone if that is too big.
            const ending = (id, list) => {
                const fit = list.filter(t => t <= max);
                if (fit.length) cases.push({ id, make: () => { const t = pick(fit); return plain(Math.floor(randomUpTo(max) / 100) * 100 + t) || plain(t); } });
            };
            ending('muoi', [10]);
            ending('muoi-lam', [15]);
            ending('mot', [21, 31, 41, 51, 61, 71, 81, 91]);
            ending('tu', [24, 34, 44, 54, 64, 74, 84, 94]);
            ending('lam', [25, 35, 45, 55, 65, 75, 85, 95]);
            if (max >= 101) cases.push({ id: 'linh', make: () => { // empty tens: 105, 2,307
                const d = digits();
                if (d.length < 3) return null;
                d[d.length - 2] = 0;
                d[d.length - 1] = rnd(1, 9);
                return plain(+d.join(''));
            } });
            if (max >= 1001) cases.push({ id: 'khong-tram', make: () => { // empty hundreds: 2,050, 3,007
                const d = digits();
                if (d.length < 4) return null;
                d[d.length - 3] = 0;
                if (!d[d.length - 1] && !d[d.length - 2]) d[d.length - 1] = rnd(1, 9);
                return plain(+d.join(''));
            } });
            // One case per group of a crossed shortcut milestone, said short; both short-tens groups follow one rule.
            MILESTONES.forEach((m, i) => {
                if (!m.short || !S.crossed.has(i)) return;
                m.groups.forEach((g, gi) => {
                    if (m.short !== 'tens' || gi === 0) cases.push({ id: m.id + '-' + gi, make: () => ({ n: draw(g), style: m.short }) });
                });
            });
            // Scale traps: a digit and zeros from 10,000 up (mười nghìn, trăm nghìn, triệu, …).
            for (let k = 4; 10 ** k <= max; k++) cases.push({ id: 'scale' + k, make: () => plain(rnd(1, 9) * 10 ** k) });
            return cases;
        }
        // Special cases come 1 in 3 exercises, 1 in 5 once every open case has been answered right in this session,
        // then 1 in 7 from the next full round on.
        const RATIOS = [3, 5, 7];
        const specialRatio = () => RATIOS[Math.min(S.specialRound, RATIOS.length - 1)];
        function noteSpecial(id) {
            S.specialDone.add(id);
            if (specialCases(levelMax()).every(c => S.specialDone.has(c.id))) {
                S.specialRound++;
                S.specialDone = new Set();
            }
        }
        // The next exercise: a special case (one not yet cleared this round) 1 in specialRatio() times, else a plain
        // random number. Never a number + type pair already asked this session, never a number in `near` (the steps
        // either side). null when nothing new is left.
        function nextBuildStep(near) {
            const max = levelMax(), todo = specialCases(max).filter(c => !S.specialDone.has(c.id));
            let special = todo.length && Math.random() < 1 / specialRatio() ? pick(todo) : null;
            let spent = true; // no try found the special case a number + type not asked yet
            for (let i = 0; i < 400; i++) {
                if (i === 200 && special) {
                    // That case has nothing new left: it counts as cleared (so it cannot hold the round up), and a
                    // plain random number takes its place.
                    if (spent) noteSpecial(special.id);
                    special = null;
                }
                const x = special ? special.make() : { n: randomUpTo(max), style: null };
                if (!x) continue;
                const type = shuffle(buildTypes).find(t => !S.asked.has(x.n + '|' + t));
                if (!type) continue;
                spent = false;
                if (near.includes(x.n)) continue;
                S.asked.add(x.n + '|' + type);
                return { kind: 'test', n: x.n, style: x.style, phase: 'buildnum', type, special: special ? special.id : null };
            }
            return null;
        }
        function startBuildNum(canSpeak) {
            S.mode = 'buildnum';
            S.tests = 0;
            S.mistakes = 0;
            S.batches = 0;
            S.asked = new Set();
            S.specialDone = new Set();
            S.specialRound = 0;
            buildTypes = canSpeak ? ['hear', 'see'] : ['see'];
            return buildNumBatch();
        }
        function buildNumBatch() {
            S.mi = Math.max(...S.crossed);
            S.batches++;
            S.queue = Array.from({ length: BUILD_TESTS }, () => ({ kind: 'test', pending: true })); // picked in settle()
            S.idx = 0;
            S.presented = new Set(practiceGroups().flatMap(g => g.cards).filter(x => x < 10));
            beginRun();
            return enterStep();
        }
        function next() {
            S.idx++;
            return enterStep();
        }
        const current = () => S.queue[S.idx];
        // The non-DOM half of the mock's finish(): count the answer and bring a miss back (not in a skip test).
        function answer(correct) {
            const step = current();
            S.tests++;
            if (correct && step.special) noteSpecial(step.special);
            if (!correct) {
                S.mistakes++;
                if (S.mode !== 'skip') requeue(step);
            }
        }
        const choiceNumbers = step => shuffle([step.n, ...distractors(step.n, S.mi, step.gi, 3, shortOptions(step) ? x => !!shortWords(x, step.style) : null)]);
        const firstOpen = () => MILESTONES.findIndex((m, i) => !S.crossed.has(i));
        const canOpen = mi => S.crossed.has(mi) || mi === firstOpen();
        // XP/activity for the run that just ended: practice totals run across batches, so take the delta.
        function runDelta() {
            const attempted = S.tests - runStart.tests;
            return { attempted, correct: attempted - (S.mistakes - runStart.mistakes) };
        }

        return {
            S,
            startMilestone, startSkip, startPractice, practiceBatch, startBuildNum, buildNumBatch, levelMax, next, current, answer,
            choiceNumbers, buildTiles, firstOpen, canOpen, runDelta,
            setListening(on) { listening = !!on; },
            // Pure helpers, exported for the tests.
            buildQueue, skipTargets, distractors, mutations, has, knownWords, specialCases,
        };
    }

    window.NumbersCore = { toWords, shortWords, say, formatNumber, inPool, buildWords, checkBuild, optionWords, randomUpTo, SKIP_TESTS, PRACTICE_TESTS, BUILD_TESTS, MANY_TILES, create };
})();
