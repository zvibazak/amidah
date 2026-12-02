const prayerTexts = new Map(
  Array.from(document.querySelectorAll('[data-nusach], #prayer-text'), source => {
    const blessings = source.textContent.split(/^##[ \t]+/m).slice(1).map(blessing => {
      const [title, ...lines] = blessing.trim().split(/\r?\n/);
      return { title, lines };
    });
    return [source.dataset.nusach ?? 'ashkenaz', blessings];
  })
);
document.body.insertAdjacentHTML('beforeend', `
  <div class="reader">
    <header class="reader-header">
      <div class="progress" aria-hidden="true"></div>
      <span class="count" role="status" aria-live="polite" aria-atomic="true"></span>
      <a class="settings-link" href="#settings" aria-label="הגדרות" title="הגדרות">
        <span aria-hidden="true">⚙︎</span>
      </a>
    </header>

    <main class="pages" aria-label="ברכות תפילת העמידה" tabindex="0"></main>
  </div>

  <main class="settings" aria-labelledby="settings-title" hidden>
    <div class="settings-heading">
      <h1 id="settings-title" tabindex="-1">הגדרות</h1>
      <a class="return-link" href="#prayer">חזרה לתפילה <span aria-hidden="true">←</span></a>
    </div>

    <form class="settings-form">
      <label class="setting">
        <span>פונט</span>
        <select name="font">
          <option value="original">הפונט הקיים</option>
          <option value="frank">פרנק־ריהל ליברה</option>
          <option value="sans">Arial</option>
        </select>
      </label>

      <label class="setting">
        <span>גודל הטקסט</span>
        <select name="size">
          <option value="small">קטן</option>
          <option value="normal">רגיל</option>
          <option value="large">גדול</option>
          <option value="largest">גדול מאוד</option>
        </select>
      </label>

      <label class="setting">
        <span>נוסח התפילה</span>
        <select name="nusach">
          <option value="ashkenaz">אשכנז</option>
          <option value="sefard">ספרד</option>
          <option value="edot">עדות המזרח</option>
        </select>
      </label>
    </form>

    <section class="sample blessing" aria-labelledby="sample-heading">
      <h2 id="sample-heading">תצוגה מקדימה</h2>
      <p></p>
    </section>

    <details class="sources">
      <summary>מקורות הנוסחים</summary>
      <p>הנוסחים ערוכים לשחרית של יום חול בחורף.</p>
      <ul>
        <li><a href="https://www.sefaria.org/Siddur_Ashkenaz,_Weekday,_Shacharit,_Amidah?lang=he">אשכנז</a></li>
        <li><a href="https://www.sefaria.org/Siddur_Sefard,_Weekday_Shacharit,_Amidah?lang=he">ספרד · סידור מצודה, 1981</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY</a>)</li>
        <li><a href="https://www.sefaria.org/Siddur_Edot_HaMizrach,_Weekday_Shacharit,_Amida?lang=he">עדות המזרח · מהדורת שליח ציבור</a> (<a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>)</li>
      </ul>
    </details>
  </main>
`);

const reader = document.querySelector('.pages');
const readerView = document.querySelector('.reader');
const settingsView = document.querySelector('.settings');
const settingsHeading = document.querySelector('#settings-title');
const settingsLink = document.querySelector('.settings-link');
const settingsForm = document.querySelector('.settings-form');
const settingsControls = Array.from(settingsForm.querySelectorAll('select'));
for (const option of Array.from(settingsForm.elements.nusach.options)) {
  if (!prayerTexts.has(option.value)) option.remove();
}
const sample = document.querySelector('.sample p');
const progress = document.querySelector('.progress');
const count = document.querySelector('.count');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const preferencesKey = 'amidah-preferences';
let pages = [];
let markers = [];
let current = -1;
let previousScrollTop = 0;
let returnPage = 0;
let displayedNusach;

function createPage({ title, lines }, index) {
  const headingId = 'blessing-' + (index + 1);
  const page = document.createElement('section');
  page.className = 'page';
  page.setAttribute('aria-labelledby', headingId);

  const content = document.createElement('div');
  content.className = 'blessing';

  const heading = document.createElement('h2');
  heading.id = headingId;
  heading.textContent = title;

  const text = document.createElement('p');
  text.textContent = lines.join('\n');

  content.append(heading, text);
  page.append(content);
  return page;
}

function restorePreferences() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(preferencesKey));
  } catch {
    return;
  }
  for (const control of settingsControls) {
    const value = saved?.[control.name];
    if (Array.from(control.options).some(option => option.value === value)) {
      control.value = value;
    }
  }
}

function applyPreferences() {
  const preferences = Object.fromEntries(new FormData(settingsForm));
  const { font, size, nusach } = preferences;
  document.documentElement.dataset.font = font;
  document.documentElement.dataset.size = size;
  const blessings = prayerTexts.get(nusach);
  const previewBlessing = blessings.find(blessing => blessing.title === 'ברכת השנים') ?? blessings[0];
  sample.textContent = previewBlessing?.lines.slice(0, 3).join('\n') ?? '';
  return preferences;
}

function renderPrayer(nusach) {
  if (nusach === displayedNusach) return;
  displayedNusach = nusach;
  pages = prayerTexts.get(nusach).map(createPage);
  markers = pages.map(() => document.createElement('span'));
  reader.replaceChildren(...pages);
  progress.replaceChildren(...markers);
  current = -1;
}

function restorePage(index) {
  const target = pages[index];
  if (!target) return;
  reader.scrollTo({
    top: reader.scrollTop + target.getBoundingClientRect().top - reader.getBoundingClientRect().top,
    behavior: 'instant'
  });
  settleProgress();
}

function updateView() {
  if (location.hash === '#settings') {
    if (!readerView.hidden) returnPage = Math.max(0, pageAt());
    readerView.hidden = true;
    settingsView.hidden = false;
    settingsHeading.focus();
    return;
  }

  const returning = !settingsView.hidden;
  settingsView.hidden = true;
  readerView.hidden = false;
  renderPrayer(settingsForm.elements.nusach.value);
  const linkedPage = /^#blessing-(\d+)$/.exec(location.hash);
  restorePage(linkedPage ? Number(linkedPage[1]) - 1 : returnPage);
  if (returning) settingsLink.focus({ preventScroll: true });
}

settingsForm.addEventListener('change', () => {
  const preferences = applyPreferences();
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(preferences));
  } catch {
    // Keep the chosen preferences for this visit when storage is unavailable.
  }
});
window.addEventListener('hashchange', updateView);

function pageAt(offset = 0) {
  const position = reader.getBoundingClientRect().top + offset + 1;
  return pages.findLastIndex(page => page.getBoundingClientRect().top <= position);
}

function showProgress(active) {
  if (active < 0 || active === current) return;
  current = active;
  count.textContent = 'ברכה ' + (current + 1) + ' מתוך ' + pages.length;
  markers.forEach((marker, index) => {
    marker.classList.toggle('read', index < current);
    marker.classList.toggle('current', index === current);
  });
}

function scrollReader(distance) {
  reader.scrollTo({
    top: reader.scrollTop + distance,
    behavior: reducedMotion.matches ? 'instant' : 'smooth'
  });
}

function turnPage(index) {
  const target = pages[index];
  if (!target) return;
  showProgress(index);
  scrollReader(target.getBoundingClientRect().top - reader.getBoundingClientRect().top);
}

function settleProgress() {
  if (readerView.hidden) return;
  previousScrollTop = reader.scrollTop;
  showProgress(pageAt());
}

const supportsScrollEnd = 'onscrollend' in reader;
let settleTimer;
reader.addEventListener('scroll', () => {
  const scrollTop = reader.scrollTop;
  const movingDown = scrollTop > previousScrollTop;
  previousScrollTop = scrollTop;

  // Follow the edge where a new blessing first enters the viewport.
  const leadingEdge = movingDown ? reader.clientHeight - 8 : 0;
  showProgress(pageAt(leadingEdge));

  if (!supportsScrollEnd) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settleProgress, 150);
  }
}, { passive: true });
reader.addEventListener('scrollend', settleProgress);
window.addEventListener('resize', settleProgress);
document.addEventListener('keydown', event => {
  if (readerView.hidden) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const steps = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
  if (!Object.hasOwn(steps, event.key)) return;

  const visiblePage = pageAt();
  if (visiblePage < 0) return;

  const step = steps[event.key];
  const pageBounds = pages[visiblePage].getBoundingClientRect();
  const readerBounds = reader.getBoundingClientRect();
  const remaining = step > 0
    ? pageBounds.bottom - readerBounds.bottom
    : readerBounds.top - pageBounds.top;

  event.preventDefault();
  if (remaining > 1) {
    scrollReader(step * Math.min(remaining, reader.clientHeight * 0.85));
    return;
  }
  turnPage(visiblePage + step);
});

restorePreferences();
applyPreferences();
updateView();
