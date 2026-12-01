// Neyen · "Lente": the whole app in one module, bundled by build.js.
// Data lives in its own DOM-free modules: the techniques (presets.js),
// the strings (i18n.js), the practice history (history.js), the reminder
// (reminder-ics.js) and the reading under the app (seo-content.js).
import { PRESETS, GOALS } from './presets.js';
import { i18n } from './i18n.js';
import {
  addSession,
  setMoodAfter,
  getStats,
  MIN_RECORDED_SECS,
} from './history.js';
import { googleCalendarUrl, buildIcs, icsPath, SITE } from './reminder-ics.js';
import { SEO, AUTHOR, renderPage, pageMeta } from './seo-content.js';

const $ = (s) => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(`neyen.${k}`);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`neyen.${k}`, JSON.stringify(v));
    } catch {}
  },
};

/* ── Language ──────────────────────────────────────────────────── */
// A built page carries its language and technique on <html> (build.js
// writes one page per language and per technique). Its language wins
// over the saved one, so the URL always matches what's on screen.
const pageLang = document.documentElement.dataset.pageLang;
const pageTechnique = document.documentElement.dataset.pageTechnique || null;
// The language button has a target only on a built site
const built = Boolean(document.getElementById('lang-btn')?.dataset.href);
let lang =
  pageLang ??
  store.get('lang', null) ??
  ((navigator.language || 'es').startsWith('es') ? 'es' : 'en');
if (!i18n[lang]) lang = 'es';
const T = () => i18n[lang];
const goalName = (id) => T()[GOALS.find((g) => g.id === id).label];
const L = (p, field) => p[`${field}${lang === 'es' ? 'Es' : 'En'}`];

/* ── Techniques, in the app's goal order ───────────────────────── */
const TECHNIQUES = GOALS.flatMap((g) => PRESETS.filter((p) => p.goal === g.id));
const DURATIONS = [0, 3, 5, 10];
const PHASE_SHAPE = [
  { from: 0, to: 1 },
  { from: 1, to: 1 },
  { from: 1, to: 0 },
  { from: 0, to: 0 },
];
let tech =
  TECHNIQUES.find(
    (p) => p.soundDir === (pageTechnique ?? store.get('tech', 'coherent')),
  ) ?? TECHNIQUES[0];
let duration = store.get('duration', 0);
if (!DURATIONS.includes(duration)) duration = 0;

/* ── Type: words that arrive letter by letter ──────────────────── */
function splitInto(el, text, step = 38, delay = 0) {
  el.textContent = '';
  [...text].forEach((ch, i) => {
    const s = document.createElement('span');
    s.className = 'l';
    s.textContent = ch;
    s.style.animationDelay = `${delay + i * step}ms`;
    el.appendChild(s);
  });
}
const phaseEl = $('#phase');
const countEl = $('#count');
let phaseText = '';
let phaseSwap = 0;
function setPhase(text, hint = false) {
  if (text === phaseText) return;
  phaseText = text;
  clearTimeout(phaseSwap);
  const apply = () => {
    phaseEl.classList.remove('out');
    phaseEl.classList.toggle('hint', hint);
    splitInto(phaseEl, text, hint ? 18 : 42);
  };
  if (phaseEl.textContent) {
    phaseEl.classList.add('out');
    phaseSwap = setTimeout(apply, 240);
  } else apply();
}
let countText = '';
function setCount(n) {
  const t = n == null ? '' : String(n);
  if (t === countText) return;
  countText = t;
  countEl.innerHTML = t ? `<span>${t}</span>` : '';
}

/* ── Dock: technique cards with a rhythm diagram ─────────────── */
function rhythmPath([a, b, c, d]) {
  const total = a + b + c + d;
  const W = 120,
    top = 6,
    bot = 32;
  const x = (s) => (s / total) * W;
  let t = 0;
  let p = `M0 ${bot}`;
  const curve = (dur, y0, y1) => {
    const x0 = x(t),
      x1 = x(t + dur);
    const k = (x1 - x0) * 0.42;
    p += ` C${(x0 + k).toFixed(1)} ${y0} ${(x1 - k).toFixed(1)} ${y1} ${x1.toFixed(1)} ${y1}`;
    t += dur;
  };
  const flat = (dur, y) => {
    t += dur;
    p += ` L${x(t).toFixed(1)} ${y}`;
  };
  if (a) curve(a, bot, top);
  if (b) flat(b, top);
  if (c) curve(c, top, bot);
  if (d) flat(d, bot);
  return p;
}
const firstSentence = (s) => (s.match(/^[^.]+\./) || [s])[0];
const cardsEl = $('#cards');
function renderCards() {
  cardsEl.innerHTML = '';
  TECHNIQUES.forEach((tq, i) => {
    const b = document.createElement('button');
    b.className = 'card';
    b.style.animationDelay = `${0.25 + i * 0.09}s`;
    b.dataset.id = tq.soundDir;
    b.setAttribute('aria-pressed', String(tq === tech));
    const warn = L(tq, 'warn');
    b.innerHTML = `
      <span class="goal">${goalName(tq.goal)}</span>
      <span class="name">${L(tq, 'name')}</span>
      <svg viewBox="0 0 120 38" aria-hidden="true">
        <path d="${rhythmPath(tq.timing)}"/>
      </svg>
      <span class="timing">${tq.timing.join(' · ')}</span>
      ${warn ? `<span class="warn">⚠ ${firstSentence(warn)}</span>` : ''}`;
    b.addEventListener('click', () => chooseTechnique(tq));
    b.addEventListener('pointermove', (e) => {
      if (reduced) return;
      const r = b.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width,
        py = (e.clientY - r.top) / r.height;
      b.classList.add('tilting');
      b.style.setProperty('--ry', `${(px - 0.5) * 10}deg`);
      b.style.setProperty('--rx', `${(0.5 - py) * 10}deg`);
      b.style.setProperty('--mx', `${px * 100}%`);
      b.style.setProperty('--my', `${py * 100}%`);
    });
    b.addEventListener('pointerleave', () => {
      b.classList.remove('tilting');
      b.style.setProperty('--rx', '0deg');
      b.style.setProperty('--ry', '0deg');
    });
    // the info button sits beside the card, never inside it
    const wrap = document.createElement('div');
    wrap.className = 'card-wrap';
    const info = document.createElement('button');
    info.className = 'info-btn';
    info.textContent = 'i';
    info.setAttribute('aria-label', T().info(L(tq, 'name')));
    info.addEventListener('click', () => openInfo(tq));
    wrap.style.animationDelay = b.style.animationDelay;
    wrap.append(b, info);
    cardsEl.appendChild(wrap);
  });
  // the chosen technique in view in the scrolling row
  scrollToCard(TECHNIQUES.indexOf(tech), 'instant');
  renderDots();
}

/* The row scrolls sideways, which is easy to miss: dots under it say how
   many there are, it slides to the next card once on the first visits,
   and a mouse wheel over it moves it card by card. */
const dotsEl = $('#card-dots');
const cardLeft = (i) => {
  const w = cardsEl.children[i];
  return w ? w.offsetLeft - (cardsEl.clientWidth - w.offsetWidth) / 2 : 0;
};
function scrollToCard(i, behavior = 'smooth') {
  if (i >= 0) cardsEl.scrollTo({ left: cardLeft(i), behavior });
}
const rowScrolls = () => cardsEl.scrollWidth > cardsEl.clientWidth + 2;
function cardInView() {
  const at = cardsEl.scrollLeft;
  let best = 0;
  for (let i = 1; i < cardsEl.children.length; i++)
    if (Math.abs(cardLeft(i) - at) < Math.abs(cardLeft(best) - at)) best = i;
  return best;
}
function renderDots() {
  dotsEl.innerHTML = '';
  TECHNIQUES.forEach((_, i) => {
    const d = document.createElement('button');
    d.tabIndex = -1;
    d.addEventListener('click', () => scrollToCard(i));
    dotsEl.appendChild(d);
  });
  syncDots();
}
function syncDots() {
  dotsEl.hidden = !rowScrolls(); // a wide screen shows them all
  const on = cardInView();
  [...dotsEl.children].forEach((d, i) => d.classList.toggle('on', i === on));
}
cardsEl.addEventListener('scroll', syncDots, { passive: true });
addEventListener('resize', syncDots);

// Wheel: only while the pointer is over the row, one card per notch; at
// either end the page scrolls as usual
let wheelBusy = false;
cardsEl.addEventListener(
  'wheel',
  (e) => {
    if (!rowScrolls() || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const next = cardInView() + Math.sign(e.deltaY);
    if (next < 0 || next >= TECHNIQUES.length) return;
    e.preventDefault();
    if (wheelBusy) return;
    wheelBusy = true;
    setTimeout(() => (wheelBusy = false), 380);
    scrollToCard(next);
  },
  { passive: false },
);

// Hint: on the first three visits, once the cards have risen in, the row
// slides to its neighbour and back. A touch on it cancels the way back.
function hintCards() {
  const seen = store.get('cardsHint', 0);
  if (reduced || seen >= 3 || !rowScrolls() || S.running) return;
  store.set('cardsHint', seen + 1);
  const from = cardInView();
  const to = from < TECHNIQUES.length - 1 ? from + 1 : from - 1;
  let touched = false;
  cardsEl.addEventListener('pointerdown', () => (touched = true), {
    once: true,
  });
  scrollToCard(to);
  setTimeout(() => !touched && !S.running && scrollToCard(from), 1100);
}

const durEl = $('#durations');
const thumb = $('#thumb');
function renderDurations() {
  durEl.querySelectorAll('button').forEach((b) => b.remove());
  DURATIONS.forEach((min) => {
    const b = document.createElement('button');
    b.textContent = min ? `${min} min` : '∞';
    if (!min) b.setAttribute('aria-label', T().infinite);
    b.setAttribute('aria-pressed', String(min === duration));
    b.addEventListener('click', () => {
      duration = min;
      store.set('duration', min);
      durEl
        .querySelectorAll('button')
        .forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      moveThumb();
    });
    durEl.appendChild(b);
  });
}
function moveThumb() {
  const b = durEl.querySelector('[aria-pressed="true"]');
  if (!b) return;
  thumb.style.width = `${b.offsetWidth}px`;
  thumb.style.transform = `translateX(${b.offsetLeft}px)`;
}

const eyebrow = $('#eyebrow');
function renderEyebrow(animate) {
  eyebrow.innerHTML = `${goalName(tech.goal)} · <em>${L(tech, 'name')}</em>`;
  if (animate)
    eyebrow.animate(
      [
        { opacity: 0, filter: 'blur(6px)' },
        { opacity: 1, filter: 'blur(0)' },
      ],
      {
        duration: 700,
        easing: 'cubic-bezier(.16,1,.3,1)',
      },
    );
}
function chooseTechnique(tq) {
  if (tq === tech) return;
  const wasRunning = S.running;
  if (wasRunning) stop(false, true);
  tech = tq;
  store.set('tech', tq.soundDir);
  cardsEl
    .querySelectorAll('.card')
    .forEach((c) =>
      c.setAttribute('aria-pressed', String(c.dataset.id === tq.soundDir)),
    );
  renderEyebrow(true);
  drawTicks();
  sound.preload();
}

function drawTicks() {
  const g = $('#ticks');
  g.innerHTML = '';
  const total = tech.timing.reduce((s, v) => s + v, 0);
  let acc = 0;
  tech.timing.forEach((v) => {
    if (!v) return;
    const a = (acc / total) * Math.PI * 2 - Math.PI / 2;
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('class', 'tick');
    c.setAttribute('r', '1.6');
    c.setAttribute('cx', (100 + 99 * Math.cos(a)).toFixed(2));
    c.setAttribute('cy', (100 + 99 * Math.sin(a)).toFixed(2));
    g.appendChild(c);
    acc += v;
  });
}

/* ── Translate the static text ─────────────────────────────────── */
function applyLang() {
  document.documentElement.lang = lang;
  document.title = pageMeta(lang, pageTechnique).title;
  document
    .querySelectorAll('[data-i18n]')
    .forEach((el) => (el.textContent = T()[el.dataset.i18n]));
  document
    .querySelectorAll('[data-i18n-label]')
    .forEach((el) => el.setAttribute('aria-label', T()[el.dataset.i18nLabel]));
  const lb = $('#lang-btn');
  lb.textContent = T().other;
  lb.setAttribute('aria-label', T().otherLabel);
  lb.lang = lang === 'es' ? 'en' : 'es';
  orb.setAttribute('aria-label', S.running ? T().stop : T().start);
  renderCards();
  renderDurations();
  renderEyebrow(false);
  renderChannels();
  // a technique's page points down to that technique's own reading
  if (pageTechnique) $('.more').textContent = `${T().info(L(tech, 'name'))} ↓`;
  $('#help-text').innerHTML =
    T()
      .help.map((p) => `<p>${p}</p>`)
      .join('') + `<p>${T().keys}</p>`;
  // a built page ships its reading already rendered (with links)
  if (!built) $('#info').innerHTML = renderPage(lang, pageTechnique);
  requestAnimationFrame(moveThumb);
  if (!S.running) {
    phaseText = '';
    setPhase(T().tap, true);
  }
}
$('#lang-btn').addEventListener('click', (e) => {
  lang = lang === 'es' ? 'en' : 'es';
  store.set('lang', lang);
  // built site: the other language is its own page
  const href = e.currentTarget.dataset.href;
  if (href) return location.assign(href);
  applyLang();
  sound.preload(); // the voice guide follows the language
});

/* ── Breath engine ──────────────────────────────────────────────
   One clock: the AudioContext's, so the voice and cue tracks and
   the circle can never drift apart. */
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(Math.max(t, 0), 1));
const S = {
  running: false,
  t0: 0,
  breath: 0,
  shown: 0,
  scale: 0.86,
  cycles: 0,
  elapsed: 0,
  velocity: 0,
  phase: -1,
};
const COUNTDOWN = 3;
const orb = $('#orb');
const trail = $('#trail');
const comet = $('#comet');
const glow = orb.querySelector('.glow');
const ring = orb.querySelector('.ring');
const now = () =>
  sound.ctx ? sound.ctx.currentTime : performance.now() / 1000;

const warned = new Set(store.get('warned', []));
/* A 1–5 "how do you feel?" scale; onPick(value, button) */
function moodScale(box, onPick) {
  box.innerHTML = `<fieldset><legend>${T().moodQ}</legend><div class="dots"></div>
    <div class="ends" aria-hidden="true"><span>${T().moodEnds[0]}</span><span>${T().moodEnds[1]}</span></div>
    <p class="thanks" aria-live="polite"></p></fieldset>`;
  const dots = box.querySelector('.dots');
  for (let v = 1; v <= 5; v++) {
    const b = document.createElement('button');
    b.textContent = v;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      dots
        .querySelectorAll('button')
        .forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      onPick(v);
    });
    dots.appendChild(b);
  }
}

/* At most one dialog between the tap and the session: "how do you
   feel?" (one tap answers and starts), with the safety note inside it
   the first time a technique has one */
let checkIn = store.get('checkIn', true);
function requestStart() {
  if (S.running) return;
  const warn = L(tech, 'warn');
  const needsNote = warn && !warned.has(tech.soundDir);
  S.moodBefore = null;
  if (!checkIn && !needsNote) return start();
  $('#notice-text').textContent = needsNote ? warn : '';
  const box = $('#checkin');
  box.innerHTML = '';
  if (checkIn)
    moodScale(box, (v) => {
      S.moodBefore = v;
      // a beat to see the choice, then breathe
      setTimeout(confirmStart, 350);
    });
  $('#notice-go').textContent =
    checkIn && !needsNote ? T().checkSkip : T().warnGo;
  $('#checkin-off').hidden = !checkIn;
  openOverlay('#notice', '#notice-go');
}
function confirmStart() {
  if (!$('#notice').classList.contains('open')) return;
  const warn = L(tech, 'warn');
  if (warn) {
    warned.add(tech.soundDir);
    store.set('warned', [...warned]);
  }
  closeOverlay('#notice');
  start();
}
$('#notice-go').addEventListener('click', confirmStart);
$('#checkin-off').addEventListener('click', () => {
  checkIn = false;
  store.set('checkIn', false);
  $('#checkin').innerHTML = '';
  $('#checkin-off').hidden = true;
  $('#notice-go').textContent = T().warnGo;
  if (!$('#notice-text').textContent) confirmStart();
  else $('#notice-go').focus();
});
$('#notice-cancel').addEventListener('click', () => {
  closeOverlay('#notice');
  orb.focus();
});

function start() {
  if (S.running) return;
  closeOverlay('#summary');
  sound.ensure(); // inside the tap: mobile browsers need the gesture
  S.running = true;
  // The session runs on its own timer, not on the drawing: the browser
  // stops drawing with the screen locked, and the session (its phases,
  // its time limit) has to keep going. Hidden pages get fewer timer
  // calls, which is fine: tick() works from the clock, not from counts.
  clearInterval(S.timer);
  S.timer = setInterval(tick, 250);
  S.cycles = 0;
  S.phase = -1;
  S.t0 = now() + COUNTDOWN;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  document.body.classList.add('in-session');
  orb.setAttribute('aria-label', T().stop);
  wake();
  sound.startSession(S.t0);
  wakeLock.on();
}
function stop(fromLimit = false, silent = false) {
  if (!S.running) return;
  S.running = false;
  clearInterval(S.timer);
  document.body.classList.remove('in-session');
  orb.setAttribute('aria-label', T().start);
  setCount(null);
  setPhase(T().tap, true);
  sound.stopSession();
  wakeLock.off();
  wake();
  // recorded in the app's own history: same streak, same list
  const entry =
    S.elapsed >= MIN_RECORDED_SECS
      ? addSession({
          secs: Math.round(S.elapsed),
          cycles: S.cycles,
          technique: tech.soundDir,
          moodBefore: S.moodBefore,
        })
      : null;
  if (!silent && (fromLimit || S.elapsed >= 20)) openSummary(S.elapsed, entry);
}
orb.addEventListener('click', () => (S.running ? stop() : requestStart()));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (panel.classList.contains('open')) return togglePanel(false);
    if (helpPanel.classList.contains('open')) return toggleHelp(false);
    if ($('#info-sheet').classList.contains('open'))
      return closeOverlay('#info-sheet');
    if ($('#notice').classList.contains('open')) return closeOverlay('#notice');
    if ($('#summary').classList.contains('open'))
      return closeOverlay('#summary');
    stop();
  }
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    S.running ? stop() : requestStart();
  }
});

function tick() {
  if (!S.running) {
    S.breath = 0;
    return;
  }
  const since = now() - S.t0;
  if (since < 0) {
    S.breath = 0;
    S.elapsed = 0;
    setPhase(T().getReady);
    setCount(Math.ceil(-since));
    setProgress(0);
    return;
  }
  S.elapsed = since;
  const total = tech.timing.reduce((s, v) => s + v, 0);
  const inCycle = since % total;
  S.cycles = Math.floor(since / total);
  let acc = 0;
  for (let i = 0; i < 4; i++) {
    const dur = tech.timing[i];
    if (!dur) continue;
    if (inCycle < acc + dur) {
      const ph = PHASE_SHAPE[i];
      S.breath = ph.from + (ph.to - ph.from) * ease((inCycle - acc) / dur);
      if (S.phase !== i) {
        S.phase = i;
        navigator.vibrate?.(30);
      }
      setPhase(T().phases[i]);
      setCount(dur >= 2 ? Math.ceil(dur - (inCycle - acc)) : null);
      break;
    }
    acc += dur;
  }
  setProgress(inCycle / total);
  setText($('#s-time'), fmt(since));
  setText($('#s-cycle'), String(S.cycles + 1));
  if (duration && since >= duration * 60) stop(true);
  if (tech.autoLimitCycles && S.cycles >= tech.autoLimitCycles) stop(true);
}
// The comet turns with a transform (set in frame()); only the trail
// needs repainting, and only when it has grown
function setProgress(p) {
  S.progress = p;
  const dash = `${p.toFixed(4)} 1`;
  if (trail.style.strokeDasharray !== dash) trail.style.strokeDasharray = dash;
}
// writing the same text again would still cost a layout
function setText(el, v) {
  if (el.textContent !== v) el.textContent = v;
}
const fmt = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* Keep the screen on during a session */
const wakeLock = {
  lock: null,
  async on() {
    try {
      this.lock = await navigator.wakeLock?.request('screen');
    } catch {}
  },
  off() {
    this.lock?.release().catch(() => {});
    this.lock = null;
  },
};

/* ── Overlays (summary, safety note) ───────────────────────────── */
// While a dialog is open, everything else on the page is inert, so Tab
// and screen readers stay inside it; closing gives focus back to
// whatever opened it.
let overlayOpener = null;
function setInert(open) {
  for (const node of document.body.children)
    node.inert = Boolean(open) && node !== open && node.tagName !== 'SCRIPT';
}
function openOverlay(sel, focusSel) {
  const el = $(sel);
  if (!document.querySelector('.overlay.open'))
    overlayOpener = document.activeElement;
  el.classList.add('open');
  setInert(el);
  setTimeout(() => $(focusSel)?.focus(), 50);
}
function closeOverlay(sel) {
  $(sel).classList.remove('open');
  const still = document.querySelector('.overlay.open');
  setInert(still);
  if (still) return;
  if (overlayOpener?.isConnected && overlayOpener !== document.body)
    overlayOpener.focus({ preventScroll: true });
  overlayOpener = null;
}

// The .ics for "Apple / Outlook": the built site serves one per half hour
// (a real https URL is what makes iOS offer "Add to Calendar"); in
// development there are none, so it is made on the spot.
let icsBlobUrl = null;
function icsLink(time) {
  if (built) return `href="${icsPath(lang, time).slice(1)}"`;
  if (icsBlobUrl) URL.revokeObjectURL(icsBlobUrl);
  const ics = buildIcs({ time, lang, startDate: new Date(), siteUrl: SITE });
  icsBlobUrl = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  return `href="${icsBlobUrl}" download="neyen-${time.replace(':', '')}.ics"`;
}
function openSummary(secs, entry) {
  $('#sum-text').textContent =
    `${fmt(secs)} · ${T().cycles(S.cycles)} · ${L(tech, 'name')}`;
  splitInto($('#sum-title'), T().done, 45, 250);
  const stats = getStats();
  $('#sum-streak').textContent = entry ? T().streak(stats.streak) : '';
  // "how do you feel?": one tap, saved with the session
  const mood = $('#mood');
  mood.innerHTML = '';
  if (entry) {
    moodScale(mood, (v) => {
      setMoodAfter(entry.id, v);
      const before = entry.moodBefore;
      mood.querySelector('.thanks').textContent = before
        ? T().moodDelta(before, v)
        : T().moodThanks;
    });
  }
  // next steps: a reminder once it's becoming a habit, and the way to the coach
  const links = [];
  if (entry && stats.sessions >= 2) {
    const time = store.get('reminder', null)?.time || '08:00';
    links.push(
      `<p>${T().reminder} <a href="${googleCalendarUrl({ time, lang })}" target="_blank" rel="noopener">Google Calendar</a> · <a ${icsLink(time)}>${T().reminderIcs}</a></p>`,
    );
  }
  links.push(
    `<a href="${AUTHOR.web}" target="_blank" rel="noopener">${T().coach}</a>`,
  );
  $('#sum-links').innerHTML = links.join('');
  openOverlay('#summary', '#again');
}

/* About one technique: description, how, when, the full note */
let infoTech = null;
function openInfo(tq) {
  infoTech = tq;
  const extra = SEO[lang].techniques[tq.soundDir] || {};
  const warn = L(tq, 'warn');
  $('#info-title').textContent = L(tq, 'name');
  $('#info-body').innerHTML = `
    <p class="timing">${goalName(tq.goal)} · ${tq.timing.join(' · ')}</p>
    <p>${L(tq, 'desc')}</p>
    ${extra.how ? `<p>${extra.how}</p>` : ''}
    ${extra.when ? `<p>${extra.when}</p>` : ''}
    ${warn ? `<p class="warn">⚠ ${warn}</p>` : ''}`;
  openOverlay('#info-sheet', '#info-go');
}
$('#info-go').addEventListener('click', () => {
  closeOverlay('#info-sheet');
  chooseTechnique(infoTech);
  // the note was just read in full: it counts as seen
  warned.add(infoTech.soundDir);
  store.set('warned', [...warned]);
  requestStart();
});
$('#info-close').addEventListener('click', () => closeOverlay('#info-sheet'));

/* Help popover */
const helpPanel = $('#help-panel');
const helpBtn = $('#help');
function toggleHelp(open = !helpPanel.classList.contains('open')) {
  helpPanel.classList.toggle('open', open);
  helpBtn.setAttribute('aria-expanded', String(open));
}
helpBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleHelp();
});
document.addEventListener('click', (e) => {
  if (helpPanel.classList.contains('open') && !helpPanel.contains(e.target))
    toggleHelp(false);
});
$('#again').addEventListener('click', requestStart);
$('#close').addEventListener('click', () => {
  closeOverlay('#summary');
  orb.focus();
});

/* ── Sound ──────────────────────────────────────────────────────
   Four channels:
   - voice: the app's voice guide (<dir>-voice-<lang>.mp3), first
     helperCycles cycles; turned on later, it stays on
   - cues:  the app's phase cues (<dir>-breathing.mp3)
   - breath: generated air — filtered noise that follows the circle,
     brighter breathing in, darker breathing out
   - music: the app's ambient track, in the background
   The two tracks are exactly one cycle long and are scheduled on the
   AudioContext clock, cycle by cycle, a few seconds ahead. */
const MUSIC_URL = 'assets/sounds/background-music.mp3';
const CH_DEFAULT = { voice: true, cues: true, breath: true, music: true };
const CH_LEVEL = { voice: 0.55, cues: 0.5, breath: 1, music: 0.35 };
// On/off per channel. The previous app saved { on, vol } per channel
// under the same key: keep its choice, drop its volume.
function loadSoundPrefs() {
  const saved = store.get('sound', {}) || {};
  const prefs = { ...CH_DEFAULT };
  for (const k of Object.keys(prefs))
    if (k in saved)
      prefs[k] = Boolean(
        typeof saved[k] === 'object' ? saved[k]?.on : saved[k],
      );
  return prefs;
}
const sound = {
  ctx: null,
  prefs: loadSoundPrefs(),
  vol: store.get('volume', 0.8),
  buffers: new Map(),
  session: null,
  music: null,
  ensure() {
    if (this.ctx) {
      // a gesture that didn't count (a scroll's touchend) left both waiting
      if (this.prefs.music && this.music.paused)
        this.music.play().catch(() => {});
      return this.ctx.resume?.();
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.vol;
    this.master.connect(ctx.destination);
    this.ch = {};
    for (const k of Object.keys(CH_DEFAULT)) {
      const g = ctx.createGain();
      g.gain.value = this.level(k);
      g.connect(this.master);
      this.ch[k] = g;
    }
    // the music rises out of silence (≈ 5 s) instead of starting at once
    this.ch.music.gain.setValueAtTime(0, ctx.currentTime);
    this.ch.music.gain.setTargetAtTime(
      this.level('music'),
      ctx.currentTime + 0.3,
      1.6,
    );
    // generated breath: looped noise → band-pass → air gain
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const n = ctx.createBufferSource();
    n.buffer = buf;
    n.loop = true;
    this.airFilter = ctx.createBiquadFilter();
    this.airFilter.type = 'bandpass';
    this.airFilter.frequency.value = 900;
    this.airFilter.Q.value = 0.7;
    this.air = ctx.createGain();
    this.air.gain.value = 0;
    n.connect(this.airFilter).connect(this.air).connect(this.ch.breath);
    n.start();
    // Ambient music: the decoded track looped by Web Audio, sample-exact.
    // An <audio loop> is not gapless on iOS Safari: at the end of each
    // pass (the track is 11 s) it seeks back and re-buffers, a ~1 s hole.
    this.load(MUSIC_URL).then((b) => {
      if (!b) return;
      const m = ctx.createBufferSource();
      m.buffer = b;
      m.loop = true;
      m.connect(this.ch.music);
      m.start();
    });
    // The <audio> element still plays the same file, silent (its output
    // goes nowhere): it is what iOS ties the lock-screen controls and the
    // "playback" audio session to (sound even with the silent switch on).
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    this.music = new Audio(MUSIC_URL);
    this.music.loop = true;
    ctx.createMediaElementSource(this.music);
    if (this.prefs.music) this.music.play().catch(() => {});
    // Lock screen / notification controls act on the music element.
    // The app never pauses it itself (muting only lowers its gain),
    // so a pause is always the person's: stop everything, and show
    // the music as off.
    this.music.addEventListener('pause', () => this.externalPause());
    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      try {
        ms.metadata = new MediaMetadata({
          title: 'Neyen',
          artist: T().tagline,
        });
        ms.setActionHandler('pause', () => this.music.pause());
        ms.setActionHandler('stop', () => this.music.pause());
        ms.setActionHandler('play', () => this.set('music', true));
      } catch {}
    }
    this.preload();
  },
  externalPause() {
    if (S.running) stop();
    if (this.prefs.music) {
      this.set('music', false);
      renderChannels();
    }
  },
  level(k) {
    return this.prefs[k] ? CH_LEVEL[k] : 0;
  },
  set(k, on) {
    this.prefs[k] = on;
    store.set('sound', this.prefs);
    this.ensure();
    if (!this.ctx) return;
    this.ch[k].gain.setTargetAtTime(this.level(k), this.ctx.currentTime, 0.12);
    if (k === 'music' && on && this.music.paused)
      this.music.play().catch(() => {});
    if (k === 'voice' && on && this.session) this.session.voiceKeep = true;
    syncEq();
  },
  setVolume(v) {
    this.vol = v;
    store.set('volume', v);
    if (this.ctx)
      this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  },
  url(kind) {
    const d = tech.soundDir;
    return kind === 'voice'
      ? `assets/sounds/${d}/${d}-voice-${lang}.mp3`
      : `assets/sounds/${d}/${d}-breathing.mp3`;
  },
  async load(url) {
    if (!this.ctx) return null;
    if (!this.buffers.has(url))
      this.buffers.set(
        url,
        fetch(url)
          .then((r) => r.arrayBuffer())
          .then((b) => this.ctx.decodeAudioData(b))
          .catch(() => null),
      );
    return this.buffers.get(url);
  },
  preload() {
    this.load(this.url('voice'));
    this.load(this.url('cues'));
  },
  startSession(t0) {
    if (!this.ctx) return;
    const bus = this.ctx.createGain();
    bus.connect(this.master);
    const s = (this.session = {
      t0,
      bus,
      next: 0,
      voiceKeep: false,
      sources: [],
    });
    s.cycleDur = tech.timing.reduce((a, b) => a + b, 0);
    s.helper = tech.helperCycles ?? 3;
    const urls = { voice: this.url('voice'), cues: this.url('cues') };
    const run = async () => {
      if (this.session !== s) return;
      const [voice, cues] = await Promise.all([
        this.load(urls.voice),
        this.load(urls.cues),
      ]);
      const t = this.ctx.currentTime;
      while (s.t0 + s.next * s.cycleDur < t + 3) {
        const at = s.t0 + s.next * s.cycleDur;
        if (at + s.cycleDur > t) {
          const off = Math.max(0, t - at);
          if (cues) this.play(s, cues, 'cues', at, off);
          if (voice && (s.next < s.helper || s.voiceKeep))
            this.play(s, voice, 'voice', at, off);
        }
        s.next++;
      }
    };
    run();
    s.timer = setInterval(run, 250);
  },
  play(s, buffer, chan, at, offset) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    src.connect(g).connect(this.ch[chan]);
    src.start(
      Math.max(at, this.ctx.currentTime),
      offset,
      Math.max(0.01, s.cycleDur - offset),
    );
    s.sources.push(src);
    src.onended = () => (s.sources = s.sources.filter((x) => x !== src));
  },
  stopSession() {
    const s = this.session;
    if (!s) return;
    this.session = null;
    clearInterval(s.timer);
    const t = this.ctx.currentTime;
    // fade everything scheduled, then let it go
    for (const src of s.sources) {
      try {
        src.stop(t + 0.5);
      } catch {}
    }
    for (const k of ['voice', 'cues']) {
      this.ch[k].gain.setTargetAtTime(0, t, 0.12);
      this.ch[k].gain.setTargetAtTime(this.level(k), t + 0.6, 0.05);
    }
  },
  frame(b, v) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const moving = S.running ? Math.min(Math.abs(v) * 0.09, 0.09) : 0;
    this.air.gain.setTargetAtTime(moving, t, 0.12);
    this.airFilter.frequency.setTargetAtTime(
      v >= 0 ? 750 + 600 * b : 480 + 380 * b,
      t,
      0.15,
    );
  },
};

// The generated breath follows the circle, frame by frame. With the
// screen locked there are no frames, so it would hold one level: fade
// it out; the cues and the voice keep guiding.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && sound.air)
    sound.air.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.3);
});

// Browsers only allow sound after the person does something on the page.
// Wait for that first tap or key anywhere (a card, a link, the circle),
// not just the circle, so the music is already there when they start.
// Capture phase: buttons that stop propagation still count.
const FIRST_GESTURE = ['click', 'touchend', 'keydown'];
function onFirstGesture() {
  sound.ensure();
  // keep listening until the browser really lets it play
  if (sound.ctx?.state === 'running')
    FIRST_GESTURE.forEach((t) =>
      document.removeEventListener(t, onFirstGesture, true),
    );
}
FIRST_GESTURE.forEach((t) =>
  document.addEventListener(t, onFirstGesture, true),
);

/* Sound panel */
const panel = $('#sound-panel');
const soundBtn = $('#sound');
function renderChannels() {
  const wrap = $('#channels');
  wrap.innerHTML = '';
  for (const k of Object.keys(CH_DEFAULT)) {
    const [label, sub] = T().channels[k];
    const b = document.createElement('button');
    b.className = 'switch-row';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(sound.prefs[k]));
    b.innerHTML = `<span>${label}<small>${sub}</small></span><span class="switch" aria-hidden="true"></span>`;
    b.addEventListener('click', () => {
      const on = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', String(on));
      sound.set(k, on);
    });
    wrap.appendChild(b);
  }
  $('#volume').value = sound.vol;
}
$('#volume').addEventListener('input', (e) => {
  sound.ensure();
  sound.setVolume(+e.target.value);
});
function togglePanel(open = !panel.classList.contains('open')) {
  panel.classList.toggle('open', open);
  soundBtn.setAttribute('aria-expanded', String(open));
  if (open) sound.ensure();
}
soundBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  togglePanel();
});
document.addEventListener('click', (e) => {
  if (panel.classList.contains('open') && !panel.contains(e.target))
    togglePanel(false);
});
function syncEq() {
  document.body.classList.toggle(
    'sound-on',
    Object.values(sound.prefs).some(Boolean) && sound.vol > 0,
  );
}

/* ── Frame: only the circle moves ─────────────────────────────
   The background is a still CSS gradient. Between sessions nothing
   moves, so the loop sleeps; it runs during a session and while the
   circle settles after one. Per frame it only writes transforms and an
   opacity (the ring's and the glow's scale, the comet's turn), which
   the compositor applies without repainting. */
let last = 0,
  raf = 0;
function wake() {
  if (!raf) {
    last = performance.now() - FRAME_MS;
    raf = requestAnimationFrame(frame);
  }
}
// A breath is slow: 30 fps looks as smooth and is half the work
const FRAME_MS = 1000 / 30;
function frame(t) {
  raf = 0;
  // −2 ms of slack, so a 60 Hz screen draws every other frame
  if (t - last < FRAME_MS - 2) {
    raf = requestAnimationFrame(frame);
    return;
  }
  const dt = Math.min((t - last) / 1000, 0.1);
  last = t;
  tick(); // smooth while drawing; the timer covers the locked screen

  const prev = S.shown;
  S.shown += (S.breath - S.shown) * (1 - Math.exp(-dt * (S.running ? 14 : 3)));
  S.velocity = (S.shown - prev) / Math.max(dt, 1e-3);
  const target = S.running ? 0.72 + 0.4 * S.shown : 0.86;
  S.scale += (target - S.scale) * (1 - Math.exp(-dt * (S.running ? 14 : 4)));
  const sc = `scale(${S.scale.toFixed(4)})`;
  ring.style.transform = sc;
  glow.style.transform = sc;
  glow.style.opacity = (0.85 * S.shown).toFixed(3);
  comet.style.transform = `${sc} rotate(${(S.progress || 0).toFixed(4)}turn)`;
  sound.frame(S.shown, S.velocity);

  const settled =
    Math.abs(target - S.scale) < 5e-4 && Math.abs(S.breath - S.shown) < 1e-3;
  if (S.running || !settled) raf = requestAnimationFrame(frame);
}

/* ── Boot ──────────────────────────────────────────────────────── */
splitInto($('#wordmark'), 'Neyen', 90, 300);
applyLang();
drawTicks();
syncEq();
addEventListener('resize', moveThumb);
requestAnimationFrame(moveThumb);
wake();
setTimeout(hintCards, 2000);
