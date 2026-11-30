const prayerText = document.querySelector('#prayer-text').textContent;
const blessings = prayerText.split(/^##[ \t]+/m).slice(1);
document.body.insertAdjacentHTML('beforeend', `
  <div class="reader">
    <header class="reader-header">
      <div class="progress" aria-hidden="true"></div>
      <span class="count" role="status" aria-live="polite" aria-atomic="true"></span>
    </header>

    <main class="pages" aria-label="ברכות תפילת העמידה" tabindex="0"></main>
  </div>
`);

const reader = document.querySelector('.pages');
const pages = blessings.map((blessing, index) => {
  const [title, ...lines] = blessing.trim().split(/\r?\n/);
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
  reader.append(page);
  return page;
});
const progress = document.querySelector('.progress');
const count = document.querySelector('.count');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const markers = pages.map(() => progress.appendChild(document.createElement('span')));
let current = -1;

function updateProgress() {
  if (pages.length === 0) return;

  const readerTop = reader.getBoundingClientRect().top;
  const index = pages.findLastIndex(page => page.getBoundingClientRect().top <= readerTop + 1);
  const active = Math.max(0, index);
  if (active === current) return;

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

function turnPage(step) {
  const target = pages[current + step];
  if (!target) return;
  scrollReader(target.getBoundingClientRect().top - reader.getBoundingClientRect().top);
}

reader.addEventListener('scroll', updateProgress, { passive: true });
window.addEventListener('resize', updateProgress);
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const steps = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
  if (!Object.hasOwn(steps, event.key)) return;

  if (current < 0) return;

  const step = steps[event.key];
  const pageBounds = pages[current].getBoundingClientRect();
  const readerBounds = reader.getBoundingClientRect();
  const remaining = step > 0
    ? pageBounds.bottom - readerBounds.bottom
    : readerBounds.top - pageBounds.top;

  event.preventDefault();
  if (remaining > 1) {
    scrollReader(step * Math.min(remaining, reader.clientHeight * 0.85));
    return;
  }
  turnPage(step);
});

updateProgress();
