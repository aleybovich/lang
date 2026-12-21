/**
 * Numbers trainer page — the numbers menu (milestones and Build a number), rendering, speech and keyboard.
 * All test logic lives in numbers-core.js; milestones come from numbers.json, crossed milestones from
 * IndexedDB (store.js). Data and UI text are only ever appended as text nodes; innerHTML (the h()
 * helper's `html`) is used only for the constant ICON SVGs.
 * Globals used: Store, NumbersCore
 */
(function () {
    'use strict';

    const Core = window.NumbersCore;
    const toWords = Core.toWords, fmt = Core.formatNumber;

    const bar = document.getElementById('bar');
    const stage = document.getElementById('stage');
    const footer = document.getElementById('footer');

    let milestones = [], engine = null;
    let view = 'menu', sound = true, timer = null;

    /* ---------- UI text (English) ---------- */
    const TEXT = {
        locked: 'Locked',
        check_btn: 'Check',
        practice_btn: 'Practice',
        next_btn: 'Next',
        continue_btn: 'Continue',
        start_btn: 'Start',
        correct_msg: 'Correct!',
        back_to_path: 'All apps',
        numbers_title: 'Numbers',
        numbers_lede: 'Each milestone shows a few new numbers as cards, then tests you on them before moving on.',
        numbers_unavailable: "Couldn't load the numbers. Connect to the internet once so the app can be saved for offline use.",
        numbers_again: 'Again',
        numbers_skip: 'Skip',
        numbers_skip_aria: 'Skip {title} with a {n}-question test',
        numbers_no_speech: 'This browser has no speech synthesis, so Build a number only shows digits.',
        numbers_no_voice: 'No Vietnamese voice was found on this device, so audio may be silent or sound wrong.',
        numbers_practice_one: 'Practice this milestone',
        numbers_practice_all: 'Practice all {n} finished milestones',
        numbers_back_to_milestones: 'Back to milestones',
        numbers_sound_on_label: 'Sound on. Turn off to skip listening tests',
        numbers_sound_off_label: 'Sound off. Turn on',
        numbers_sound_on_title: 'Sound on',
        numbers_sound_off_title: 'Sound off: no listening tests',
        numbers_new_word: 'New word',
        numbers_new_number: 'New number',
        numbers_card_of: 'Card {i} of {n}',
        numbers_test_me: 'Test me',
        numbers_hear: 'Hear it',
        numbers_hear_again: 'Hear it again',
        numbers_phase_check: 'Quick check',
        numbers_phase_review: 'Review so far',
        numbers_phase_retry: 'One more time',
        numbers_phase_skip: 'Skip test · {i} of {n}',
        numbers_ask_d2w: 'Which word is this?',
        numbers_ask_w2d: 'Which number is this?',
        numbers_ask_l2d: 'Which number did you hear?',
        numbers_ask_l2w: 'Which word did you hear?',
        numbers_ask_l2k: 'Type the number you hear',
        numbers_delete: 'Delete',
        numbers_version: 'Version {v}',
        numbers_ask_build: 'Build this number',
        numbers_new_shortcut: 'New shortcut',
        numbers_full_form: 'Full form: {words}',
        numbers_ask_short: 'How is this said for short?',
        numbers_ask_build_either: 'Build this number (short or full)',
        numbers_ask_build_short: 'Build the short form',
        numbers_built_full: 'You built the full form, which is right too. Short: {words}',
        numbers_not_quite: 'Not quite. It is:',
        numbers_your_answer: 'Your answer',
        numbers_done_all: 'Every exercise done',
        numbers_done_batch: '{n} done',
        numbers_done_another: 'Another {n} done',
        numbers_tests_no_misses: '{n} tests answered, no misses.',
        numbers_tests_one_miss: '{n} tests answered, 1 miss repeated until right.',
        numbers_tests_misses: '{n} tests answered, {m} misses repeated until right.',
        numbers_exhausted_msg: 'You have seen every number from these milestones in every test type. Finish another milestone for more, or start a fresh session.',
        numbers_fresh_session: 'Start a fresh session',
        numbers_keep_going: 'Keep going',
        numbers_crossed_title: 'Milestone crossed: {title}',
        numbers_skipped_title: 'Milestone skipped: {title}',
        numbers_next: 'Next: {title}',
        numbers_skip_next: 'Skip {title} with a quick test',
        numbers_not_skipped: 'Not skipped: {title}',
        numbers_skip_failed_msg: 'The skip test needs all {n} right. Go through the cards for this milestone, or try the test again.',
        numbers_learn: 'Learn {title}',
        numbers_menu_lede: 'Vietnamese numbers for English speakers.',
        numbers_milestones: 'Milestones',
        numbers_milestones_sub: 'Learn numbers step by step · {n} of {total} done',
        numbers_buildnum_title: 'Build a number',
        numbers_buildnum_sub: 'Hear or see a number, build its name (up to {max})',
        numbers_buildnum_locked: 'Unlocks after your first milestone',
        numbers_go: 'Go',
        numbers_back_to_numbers: 'Back to numbers',
        numbers_ask_hear: 'Build what you hear',
        numbers_ask_hear_either: 'Build what you hear (short or full)',
        numbers_built_batch: '{n} numbers built',
        numbers_built_another: 'Another {n} numbers built',
        numbers_built_one: '1 number built',
        numbers_built_another_one: '1 more number built',
        numbers_buildnum_exhausted: 'You have built every number at your level both ways. Finish another milestone for more, or start a fresh session.',
    };
    const t = key => TEXT[key] || key;
    const tf = (key, vars) => Object.entries(vars).reduce((s, [k, v]) => s.replaceAll('{' + k + '}', () => v), t(key));
    // numbers.json text is { "en-US": "…" }, as in Grammar Me.
    const localize = obj => !obj ? '' : typeof obj === 'string' ? obj : obj['en-US'] || '';

    function h(tag, attrs = {}, ...kids) {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) {
            if (k === 'class') el.className = v;
            else if (k === 'html') el.innerHTML = v;
            else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
            else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
        }
        kids.flat().forEach(c => { if (c != null && c !== false) el.append(c); });
        return el;
    }

    const ICON = {
        speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
        muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6M16 9l6 6"/></svg>',
        close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
        check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
        lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
        steps: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h5v-5h5v-5h5V4"/></svg>',
        back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
        blocks: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="13" width="8" height="7" rx="1.5"/><rect x="13" y="13" width="8" height="7" rx="1.5"/><rect x="8" y="4" width="8" height="7" rx="1.5"/></svg>',
        del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m17 9-6 6M11 9l6 6"/></svg>',
    };

    /* ---------- Speech (Vietnamese voice) ---------- */
    const canSpeak = 'speechSynthesis' in window;
    let viVoice = null, voicesMissing = false;
    function loadVoices() {
        const voices = speechSynthesis.getVoices();
        viVoice = voices.find(v => /^vi/i.test(v.lang)) || null;
        voicesMissing = voices.length > 0 && !viVoice;
        if (engine && (view === 'home' || view === 'menu')) render();
    }
    // Resolves when the current utterance has finished (or was cut off, or could not play).
    let speechDone = Promise.resolve();
    function speak(text, force) {
        if (!canSpeak || (!sound && !force)) return Promise.resolve();
        speechDone = new Promise(resolve => {
            try {
                speechSynthesis.cancel();
                const u = new SpeechSynthesisUtterance(text);
                u.lang = 'vi-VN';
                u.rate = 0.85;
                if (viVoice) u.voice = viVoice;
                u.onend = u.onerror = () => resolve();
                setTimeout(resolve, 2000 + text.length * 150); // some browsers never report the end
                speechSynthesis.speak(u);
            } catch (e) { resolve(); /* audio is optional */ }
        });
        return speechDone;
    }

    const inBuildNum = () => engine.S.mode === 'buildnum';

    /* ---------- Version and updates ---------- */
    // This page's version, shown on the numbers menu. Bump it with VERSION in sw.js (a test checks they match).
    const APP_VERSION = '6';
    // sw.js serves the app from its cache and takes over as soon as a new version is installed. Check for one on
    // every launch and whenever the app comes back on screen (a home screen app is usually resumed, not reloaded),
    // and reload into it once nothing is in progress: on the menus.
    let updateReady = false;
    const atMenu = () => view === 'menu' || view === 'home';
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        let controlled = !!navigator.serviceWorker.controller;
        navigator.serviceWorker.register('sw.js').then(reg => {
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') reg.update().catch(() => { /* offline */ });
            });
        }).catch(() => { /* no offline support */ });
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (!controlled) { controlled = true; return; } // a first visit's install taking over: already current
            updateReady = true;
            if (atMenu()) location.reload();
        });
    }

    /* ---------- Runs ---------- */
    function begin() {
        clearTimeout(timer);
        view = 'session';
    }
    function startMilestone(mi) {
        if (!engine.canOpen(mi)) return;
        begin();
        advance(engine.startMilestone(mi));
    }
    function startSkip(mi) {
        if (!engine.canOpen(mi)) return;
        begin();
        advance(engine.startSkip(mi));
    }
    function startPractice() {
        begin();
        advance(engine.startPractice());
    }
    function practiceBatch() {
        begin();
        advance(engine.practiceBatch());
    }
    function startBuildNum() {
        begin();
        advance(engine.startBuildNum(canSpeak));
    }
    function buildNumBatch() {
        begin();
        advance(engine.buildNumBatch());
    }
    function next() {
        clearTimeout(timer);
        advance(engine.next());
    }

    // After engine.startX() or engine.next(). A finished learn or skip run is always saved (the store keeps the
    // first crossing); a practice or Build a number batch never crosses a milestone.
    function advance(done) {
        if (done) {
            view = 'done';
            const S = engine.S;
            if (S.mode === 'learn' || S.mode === 'skip') Store.markCrossed(milestones[S.mi].id, S.mode === 'skip');
        }
        render();
    }
    function failSkip() {
        clearTimeout(timer);
        view = 'failed';
        render();
    }
    // Quitting mid-run records nothing: the milestone restarts. Build a number returns to the numbers menu.
    function goHome() {
        clearTimeout(timer);
        if (canSpeak) speechSynthesis.cancel();
        view = inBuildNum() ? 'menu' : 'home';
        render();
    }

    /* ---------- Rendering ---------- */
    function render() {
        if (updateReady && atMenu()) { location.reload(); return; } // a new version is waiting: back on a menu
        stage.replaceChildren();
        stage.classList.remove('scrolls');
        footer.replaceChildren();
        stage.scrollTop = 0;
        renderBar();
        if (view === 'menu') renderMenu();
        else if (view === 'home') renderHome();
        else if (view === 'done') renderDone();
        else if (view === 'failed') renderFailed();
        else {
            const step = engine.current();
            if (step.kind === 'present') renderPresent(step); else renderTest(step);
        }
    }

    function closeButton(label, onclick) {
        return h('button', { class: 'nm-icon-btn', id: 'closeBtn', 'aria-label': label, html: ICON.close, onclick });
    }
    const backKey = () => inBuildNum() ? 'numbers_back_to_numbers' : 'numbers_back_to_milestones';
    function renderBar() {
        if (view === 'menu') {
            bar.replaceChildren(
                closeButton(t('back_to_path'), () => { window.location.href = '../'; }),
                h('div', { class: 'nm-bar-title' }, t('numbers_title')),
                soundButton());
            return;
        }
        if (view === 'home') {
            bar.replaceChildren(
                h('button', {
                    class: 'nm-icon-btn', id: 'backBtn', 'aria-label': t('numbers_back_to_numbers'), html: ICON.back,
                    onclick: () => { view = 'menu'; render(); },
                }),
                h('div', { class: 'nm-bar-title' }, t('numbers_milestones')),
                soundButton());
            return;
        }
        const S = engine.S;
        const pct = view === 'done' ? 100 : Math.round(100 * S.idx / S.queue.length);
        bar.replaceChildren(
            closeButton(t(backKey()), goHome),
            h('div', { class: 'nm-progress', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 },
                h('div', { class: 'nm-progress-fill', style: 'width:' + pct + '%' })),
            soundButton());
    }
    function soundButton() {
        return h('button', {
            class: 'nm-icon-btn', id: 'soundBtn', 'aria-pressed': String(sound),
            'aria-label': sound ? t('numbers_sound_on_label') : t('numbers_sound_off_label'),
            title: sound ? t('numbers_sound_on_title') : t('numbers_sound_off_title'),
            html: sound ? ICON.speaker : ICON.muted,
            onclick: () => {
                sound = !sound;
                if (!sound && canSpeak) speechSynthesis.cancel();
                engine.setListening(sound && canSpeak);
                renderBar();
            },
        });
    }
    function primary(label, onclick, disabled) {
        const b = h('button', { class: 'nm-primary', id: 'primaryBtn', onclick, disabled: !!disabled }, label);
        footer.append(b);
        return b;
    }
    const practiceLabel = () => engine.S.crossed.size === 1
        ? t('numbers_practice_one')
        : tf('numbers_practice_all', { n: engine.S.crossed.size });

    function renderMenu() {
        const S = engine.S, max = engine.levelMax();
        // `off`: why the entry is unavailable (shown in place of the sub-line), or falsy.
        const entry = (id, icon, title, sub, onclick, off) => h('div', { class: 'nm-rung' + (off ? ' is-locked' : '') },
            h('button', { class: 'nm-rung-main', id, onclick, disabled: !!off },
                h('span', { class: 'nm-rung-mark mode', html: icon }),
                h('span', { class: 'nm-rung-text' },
                    h('span', { class: 'nm-rung-title' }, title),
                    h('span', { class: 'nm-rung-sub' }, off || sub)),
                h('span', { class: 'nm-rung-go' }, off ? null : t('numbers_go'))));
        stage.classList.add('scrolls');
        stage.append(h('p', { class: 'nm-lede' }, t('numbers_menu_lede')));
        stage.append(h('div', { class: 'nm-ladder' },
            entry('milestonesBtn', ICON.steps, t('numbers_milestones'),
                tf('numbers_milestones_sub', { n: S.crossed.size, total: milestones.length }), () => { view = 'home'; render(); }),
            // !max: nothing crossed, or only shortcut milestones.
            entry('buildBtn', ICON.blocks, t('numbers_buildnum_title'), tf('numbers_buildnum_sub', { max: fmt(max) }),
                startBuildNum, !max && t('numbers_buildnum_locked'))));
        footer.append(h('p', { class: 'nm-version', id: 'version' }, tf('numbers_version', { v: APP_VERSION })));
        if (!canSpeak) stage.append(h('p', { class: 'nm-notice' }, t('numbers_no_speech')));
        else if (voicesMissing) stage.append(h('p', { class: 'nm-notice' }, t('numbers_no_voice')));
    }

    function renderHome() {
        const S = engine.S, first = engine.firstOpen();
        stage.classList.add('scrolls');
        stage.append(h('p', { class: 'nm-lede' }, t('numbers_lede')));
        stage.append(h('div', { class: 'nm-ladder' }, milestones.map((m, i) => {
            const done = S.crossed.has(i), isFirst = i === first, title = localize(m.title);
            return h('div', { class: 'nm-rung' + (done ? ' is-done' : isFirst ? '' : ' is-locked') },
                h('button', { class: 'nm-rung-main', id: 'rung' + i, disabled: !done && !isFirst, onclick: () => startMilestone(i) },
                    h('span', { class: 'nm-rung-mark', html: done ? ICON.check : isFirst ? null : ICON.lock }, isFirst && !done ? String(i + 1) : null),
                    h('span', { class: 'nm-rung-text' },
                        h('span', { class: 'nm-rung-title' }, title),
                        h('span', { class: 'nm-rung-sub' }, localize(m.sub))),
                    h('span', { class: 'nm-rung-go' }, done ? t('numbers_again') : isFirst ? t('start_btn') : t('locked'))),
                isFirst && !done && h('button', {
                    class: 'nm-rung-skip', id: 'skip' + i,
                    'aria-label': tf('numbers_skip_aria', { title, n: Core.SKIP_TESTS }),
                    onclick: () => startSkip(i),
                }, t('numbers_skip')));
        })));
        if (S.crossed.size) footer.append(h('button', { class: 'nm-secondary', id: 'practiceBtn', onclick: startPractice }, practiceLabel()));
    }

    const numSize = s => s.length <= 2 ? 'xl' : s.length <= 5 ? 'lg' : s.length <= 9 ? 'md' : 'sm';
    const wordSize = s => s.length <= 10 ? 'lg' : s.length <= 26 ? 'md' : 'sm';

    // mode: 'full' (number + word + speaker), 'num' (+ speaker with extra.speaker), 'word', 'listen'
    function cardFace(n, mode, extra) {
        const words = (extra && extra.words) || toWords(n), digits = fmt(n), kids = [];
        if (extra && extra.verdict) kids.push(h('div', { class: 'nm-verdict' }, extra.verdict));
        if (mode === 'full' || mode === 'num') kids.push(h('div', { class: 'nm-num ' + numSize(digits) }, digits));
        if (mode === 'num' && extra && extra.speaker) kids.push(h('button', { class: 'nm-speak', 'aria-label': t('numbers_hear'), html: ICON.speaker, onclick: () => speak(words, true) }));
        if (mode === 'full' || mode === 'word') kids.push(h('div', { class: 'nm-word ' + wordSize(words), lang: 'vi' }, words));
        if (mode === 'full') kids.push(h('button', { class: 'nm-speak', 'aria-label': t('numbers_hear'), html: ICON.speaker, onclick: () => speak(words, true) }));
        if (mode === 'listen') kids.push(h('button', { class: 'nm-speak big', 'aria-label': t('numbers_hear_again'), html: ICON.speaker, onclick: () => speak(words, true) }));
        if (extra && extra.note) kids.push(h('div', { class: 'nm-note' }, extra.note));
        return kids;
    }

    // A number card that introduces a new word: the word is highlighted in the reading and a rule box explains it.
    function wordCardFace(n, wc, words) {
        const digits = fmt(n);
        return [
            h('div', { class: 'nm-num ' + numSize(digits) }, digits),
            h('div', { class: 'nm-word ' + wordSize(words), lang: 'vi' },
                words.split(' ').flatMap((w, i) => [i ? ' ' : null, w === wc.mark ? h('mark', {}, w) : w])),
            h('button', { class: 'nm-speak', 'aria-label': t('numbers_hear'), html: ICON.speaker, onclick: () => speak(words, true) }),
            h('div', { class: 'nm-rule' },
                h('div', { class: 'nm-rule-head', lang: 'vi' }, wc.rule),
                h('div', { class: 'nm-rule-text' }, localize(wc.text))),
        ];
    }
    function renderPresent(step) {
        const full = toWords(step.n), short = Core.shortWords(step.n, step.style), words = short || full;
        const note = [short && tf('numbers_full_form', { words: full }) + '.', step.note && localize(step.note)].filter(Boolean).join(' ') || null;
        stage.append(
            h('div', { class: 'nm-eyebrow new' }, short ? t('numbers_new_shortcut') : step.wordCard ? t('numbers_new_word') : t('numbers_new_number')),
            h('div', { class: 'nm-card' }, step.wordCard
                ? wordCardFace(step.n, step.wordCard, words)
                : cardFace(step.n, 'full', { words, note })),
            h('div', { class: 'nm-dots', 'aria-label': tf('numbers_card_of', { i: step.ci + 1, n: step.of }) },
                Array.from({ length: step.of }, (_, i) => h('i', { class: i <= step.ci ? 'on' : '' }))));
        primary(step.ci === step.of - 1 ? t('numbers_test_me') : t('next_btn'), next);
        speak(words);
    }

    /* ---------- Tests ---------- */
    const PHASE_KEY = { check: 'numbers_phase_check', review: 'numbers_phase_review', retry: 'numbers_phase_retry', practice: 'practice_btn', buildnum: 'numbers_buildnum_title' };
    const ASK_KEY = { d2w: 'numbers_ask_d2w', w2d: 'numbers_ask_w2d', l2d: 'numbers_ask_l2d', l2w: 'numbers_ask_l2w', l2k: 'numbers_ask_l2k', build: 'numbers_ask_build', f2s: 'numbers_ask_short' };
    // In a shortcut test the question names the form that is wanted.
    function askKey(type, full, short) {
        const either = short && Core.buildWords(full, short).either;
        if (type === 'hear') return either ? 'numbers_ask_hear_either' : 'numbers_ask_hear';
        if (type === 'see') return either ? 'numbers_ask_build_either' : 'numbers_ask_build';
        if (short && type === 'd2w') return 'numbers_ask_short';
        if (short && type === 'build') return either ? 'numbers_ask_build_either' : 'numbers_ask_build_short';
        return ASK_KEY[type];
    }

    function renderTest(step) {
        const S = engine.S, n = step.n, full = toWords(n), short = Core.shortWords(n, step.style), words = short || full;
        const type = step.type, hear = type === 'hear', see = type === 'see', listen = hear || type === 'l2d' || type === 'l2w' || type === 'l2k';
        const card = h('div', { class: 'nm-card' }, cardFace(n, listen ? 'listen' : type === 'w2d' || type === 'f2s' ? 'word' : 'num', { words: type === 'f2s' ? full : words, speaker: see }));
        stage.append(
            h('div', { class: 'nm-eyebrow' + (step.phase === 'retry' ? ' retry' : '') },
                step.phase === 'skip' ? tf('numbers_phase_skip', { i: S.idx + 1, n: S.queue.length }) : t(PHASE_KEY[step.phase])),
            card,
            h('div', { class: 'nm-ask' }, t(askKey(type, full, short))));

        function finish(correct, note) {
            engine.answer(correct);
            card.className = 'nm-card ' + (correct ? 'good' : 'bad');
            card.replaceChildren(...cardFace(n, 'full', { words, verdict: correct ? t('correct_msg') : t('numbers_not_quite'), note: note || (short ? tf('numbers_full_form', { words: full }) : null) }));
            if (correct) {
                // Let the number finish speaking (the read-out, or a listening prompt still playing), pause, then move on.
                (listen ? speechDone : speak(words)).then(() => {
                    if (view === 'session' && engine.current() === step) timer = setTimeout(next, 1000);
                });
            } else {
                speak(words);
                footer.replaceChildren();
                primary(t('continue_btn'), S.mode === 'skip' ? failSkip : next).focus();
            }
        }

        if (type === 'build' || hear || see) renderBuild(step, short, finish);
        else if (type === 'l2k') renderKeypad(step, finish);
        else renderChoice(step, type === 'w2d' || type === 'l2d', finish);
        if (listen) speak(words, hear); // a hear prompt plays even with the sound off
    }

    function renderChoice(step, digitOptions, finish) {
        const nums = engine.choiceNumbers(step);
        const labels = nums.map(x => digitOptions ? fmt(x) : Core.optionWords(step, x));
        const longest = Math.max(...labels.map(l => l.length));
        const cols = !digitOptions || longest > 9 ? '' : nums.length === 3 ? ' c3' : ' c2';
        const box = h('div', { class: 'nm-opts' + cols });
        nums.forEach((x, i) => {
            box.append(h('button', {
                class: 'nm-opt' + (digitOptions ? ' digit' + (longest > 9 ? ' long' : '') : ''), id: 'opt' + i,
                lang: digitOptions ? null : 'vi', 'data-n': x,
                onclick: e => {
                    const ok = x === step.n;
                    box.querySelectorAll('.nm-opt').forEach(b => { b.disabled = true; if (+b.dataset.n === step.n) b.classList.add('correct'); });
                    if (!ok) e.currentTarget.classList.add('incorrect');
                    finish(ok);
                },
            }, labels[i]));
        });
        stage.append(box);
    }

    function renderBuild(step, short, finish) {
        const many = step.type === 'hear' || step.type === 'see', tiles = engine.buildTiles(step.n, step.style, many);
        const placed = [];
        const answer = h('div', { class: 'nm-answer', 'aria-label': t('numbers_your_answer') });
        const bank = h('div', { class: 'nm-bank' + (many ? ' many' : '') });
        const check = primary(t('check_btn'), () => {
            const built = placed.map(i => tiles[i]), r = Core.checkBuild(built, step.n, step.style);
            // Mark each placed word against the word that belongs in that spot.
            [...answer.children].forEach((b, i) => b.classList.add(built[i] === r.target[i] ? 'right' : 'wrong'));
            answer.classList.add(r.ok ? 'good' : 'bad');
            stage.querySelectorAll('.nm-tile').forEach(b => { b.disabled = true; });
            check.remove();
            finish(r.ok, r.builtFull ? tf('numbers_built_full', { words: short }) : null);
        }, true);
        function paint() {
            answer.replaceChildren(...placed.map((ti, pos) =>
                h('button', { class: 'nm-tile', lang: 'vi', onclick: () => { placed.splice(pos, 1); paint(); } }, tiles[ti])));
            bank.replaceChildren(...tiles.map((w, ti) =>
                h('button', { class: 'nm-tile' + (placed.includes(ti) ? ' used' : ''), id: 'tile' + ti, lang: 'vi', onclick: () => { placed.push(ti); paint(); } }, w)));
            check.disabled = placed.length === 0;
        }
        stage.append(answer, bank);
        paint();
    }

    // Hear and type: a keypad (1–9, 0, delete); the typed number is shown grouped as it grows.
    const MAX_DIGITS = 13;
    function renderKeypad(step, finish) {
        let typed = '';
        const shown = h('div', { class: 'nm-typed', id: 'typed', role: 'status', 'aria-label': t('numbers_your_answer') });
        const pad = h('div', { class: 'nm-keypad' });
        const check = primary(t('check_btn'), () => {
            const ok = +typed === step.n;
            shown.classList.add(ok ? 'good' : 'bad');
            pad.remove(); // done with it: room for the answer card
            check.remove();
            finish(ok);
        }, true);
        function press(key) {
            if (key === 'del') typed = typed.slice(0, -1);
            else if (typed.length < MAX_DIGITS) typed = (typed === '0' ? '' : typed) + key; // no leading zeros
            shown.textContent = typed ? fmt(+typed) : '';
            check.disabled = !typed;
        }
        const key = d => h('button', { class: 'nm-key', id: 'key' + d, onclick: () => press(d) }, d);
        pad.append(...'123456789'.split('').map(key), h('span'), key('0'),
            h('button', { class: 'nm-key del', id: 'keyDel', 'aria-label': t('numbers_delete'), html: ICON.del, onclick: () => press('del') }));
        stage.append(shown, pad);
    }

    function testsLine() {
        const S = engine.S;
        if (!S.mistakes) return tf('numbers_tests_no_misses', { n: S.tests });
        if (S.mistakes === 1) return tf('numbers_tests_one_miss', { n: S.tests });
        return tf('numbers_tests_misses', { n: S.tests, m: S.mistakes });
    }
    function homeButton() {
        footer.append(h('button', { class: 'nm-ghost', id: 'homeBtn', onclick: goHome }, t(backKey())));
    }

    function renderDone() {
        const S = engine.S;
        if (inBuildNum()) {
            const count = S.queue.filter(s => s.phase !== 'retry').length;
            stage.append(h('div', { class: 'nm-done' },
                h('div', { class: 'nm-done-badge', html: ICON.check }),
                h('h2', {}, count === 1 ? t(S.batches > 1 ? 'numbers_built_another_one' : 'numbers_built_one')
                    : tf(S.batches > 1 ? 'numbers_built_another' : 'numbers_built_batch', { n: count })),
                h('p', {}, testsLine()),
                S.exhausted && h('p', {}, t('numbers_buildnum_exhausted'))));
            if (S.exhausted) primary(t('numbers_fresh_session'), startBuildNum);
            else primary(t('numbers_keep_going'), buildNumBatch);
            homeButton();
            return;
        }
        if (S.mode === 'practice') {
            const count = S.queue.filter(s => s.phase === 'practice').length;
            const done = h('div', { class: 'nm-done' },
                h('div', { class: 'nm-done-badge', html: ICON.check }),
                h('h2', {}, S.exhausted ? t('numbers_done_all') : tf(S.batches > 1 ? 'numbers_done_another' : 'numbers_done_batch', { n: count })),
                h('p', {}, testsLine()));
            stage.append(done);
            if (S.exhausted) {
                done.append(h('p', {}, t('numbers_exhausted_msg')));
                primary(t('numbers_fresh_session'), startPractice);
            } else {
                primary(t('numbers_keep_going'), practiceBatch);
            }
            homeButton();
            return;
        }
        const m = milestones[S.mi], nextMi = S.mi + 1;
        const nextOpen = nextMi < milestones.length && engine.canOpen(nextMi);
        const nextTitle = nextOpen && localize(milestones[nextMi].title);
        stage.append(h('div', { class: 'nm-done' },
            h('div', { class: 'nm-done-badge', html: ICON.check }),
            h('h2', {}, tf(S.mode === 'skip' ? 'numbers_skipped_title' : 'numbers_crossed_title', { title: localize(m.title) })),
            h('p', {}, testsLine())));
        if (nextOpen) primary(tf('numbers_next', { title: nextTitle }), () => startMilestone(nextMi));
        else primary(practiceLabel(), startPractice);
        if (nextOpen) footer.append(h('button', { class: 'nm-secondary', id: 'practiceBtn', onclick: startPractice }, practiceLabel()));
        if (nextOpen && !S.crossed.has(nextMi)) {
            footer.append(h('button', { class: 'nm-secondary', id: 'skipNextBtn', onclick: () => startSkip(nextMi) }, tf('numbers_skip_next', { title: nextTitle })));
        }
        homeButton();
    }

    function renderFailed() {
        const S = engine.S, title = localize(milestones[S.mi].title);
        stage.append(h('div', { class: 'nm-done' },
            h('h2', {}, tf('numbers_not_skipped', { title })),
            h('p', {}, tf('numbers_skip_failed_msg', { n: Core.SKIP_TESTS }))));
        primary(tf('numbers_learn', { title }), () => startMilestone(S.mi));
        homeButton();
    }

    function renderUnavailable() {
        bar.replaceChildren(h('div', { class: 'nm-bar-title' }, t('numbers_title')));
        stage.replaceChildren(h('p', { class: 'nm-notice' }, t('numbers_unavailable')));
        footer.replaceChildren();
        primary(t('back_to_path'), () => { window.location.href = '../'; });
    }

    document.addEventListener('keydown', e => {
        if (e.repeat) return;
        if (e.key === 'Enter') {
            const b = document.getElementById('primaryBtn');
            if (b && !b.disabled && document.activeElement !== b) {
                e.preventDefault(); // or the same Enter also presses what gets focus next (Continue after a miss)
                b.click();
            }
        } else if (document.getElementById('key0') && (/^[0-9]$/.test(e.key) || e.key === 'Backspace')) {
            const b = document.getElementById(e.key === 'Backspace' ? 'keyDel' : 'key' + e.key);
            if (!b.disabled) b.click();
        } else if (/^[1-4]$/.test(e.key)) {
            const b = document.getElementById('opt' + (+e.key - 1));
            if (b && !b.disabled) b.click();
        }
    });
    async function load() {
        let data = null, crossed = [];
        try {
            data = await fetch('numbers.json').then(r => r.ok ? r.json() : null);
        } catch (e) { /* offline with nothing cached */ }
        if (!data) {
            renderUnavailable();
            return;
        }
        try {
            crossed = await Store.crossed();
        } catch (e) { /* no IndexedDB (e.g. some private modes): progress lasts this visit only */ }
        milestones = data.milestones;
        engine = Core.create(milestones, crossed.map(c => c.milestoneId));
        engine.setListening(sound && canSpeak);
        render();
        if (canSpeak) {
            speechSynthesis.addEventListener('voiceschanged', loadVoices);
            loadVoices();
        }
    }

    load();
})();
