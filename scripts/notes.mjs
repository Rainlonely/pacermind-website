/* Load only the public running summary or the requested language of the archive. */
const root = document.querySelector('#notes');
const t = (en, cn) => window.PM_I18N.text(en, cn);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

const files = new Map();
function load(path) {
  if (!files.has(path)) {
    files.set(path, fetch(path).then(response => {
      if (!response.ok) throw Error('notes');
      return response.json();
    }).catch(error => {
      files.delete(path);
      throw error;
    }));
  }
  return files.get(path);
}

async function runningNotes({running}) {
  if (running.source !== 'assets/data/journey-summary.json' || running.status !== 'published') {
    throw Error('source');
  }
  const {runs} = await load(running.source);
  return runs.slice(0, running.limit).filter(r => r.note?.trim()).map(r => `
    <article class="note-entry run-note" id="run-${esc(r.id)}">
      <div class="note-meta">
        <time datetime="${esc(r.date)}">${esc(r.date)}</time>
        <span>${esc(r.distanceKm)} km · ${esc(r.duration)}</span>
      </div>
      <details>
        <summary><h2 dir="auto">${esc(r.title?.trim() || t('Run', '跑步'))}</h2></summary>
        <p class="note-original" dir="auto">${esc(r.note)}</p>
      </details>
    </article>`).join('');
}

async function developmentNotes({development}, lang) {
  const copy = await load(`assets/data/development/${lang}.json`);
  const entries = development.filter(n => n.status === 'published' && /^\d+\.\d+(?:\.\d+)?$/.test(n.version));
  const jump = t('Versions', '版本目录');
  const series = new Map();
  for (const entry of entries) {
    const major = entry.version.split('.')[0];
    if (!series.has(major)) series.set(major, []);
    series.get(major).push(entry);
  }
  const month = entry => esc(entry.date.slice(0, 7).replace('-', '.'));
  return `<div class="dev-archive">
    <nav class="dev-index" aria-label="${esc(jump)}">
      <select data-version-jump aria-label="${esc(jump)}">
        <option value="">${esc(jump)} (${entries.length})</option>
        ${entries.map(({version}) => `<option value="v${version}">${version} · ${esc(copy[version].title)}</option>`).join('')}
      </select>
      ${[...series].map(([major, group]) => `
        <a href="#v${group[0].version}"><b>${major}.x</b>
          <span>${month(group.at(-1))} — ${month(group[0])}</span>
        </a>`).join('')}
    </nav>
    <div class="dev-pages">
      ${entries.map(({version, date}) => `
        <article class="note-entry dev-note" id="v${version}" tabindex="-1">
          <div class="note-meta"><a href="#v${version}">v${version}</a>
            <time datetime="${esc(date)}">${esc(date)}</time>
          </div>
          <h2>${esc(copy[version].title)}</h2>
          <p>${esc(copy[version].body)}</p>
        </article>`).join('')}
    </div>
  </div>`;
}

const category = () => /^#(?:development|v\d+\.\d+(?:\.\d+)?)$/.test(location.hash) ? 'development' : 'running';
let active;
let generation = 0;

// On a direct link the browser may resolve the fragment before the JSON arrives.
function markEntry(scroll = false) {
  root.querySelector('[aria-current="location"]')?.removeAttribute('aria-current');
  const entry = document.getElementById(location.hash.slice(1));
  if (!entry?.matches('.note-entry')) return;
  entry.setAttribute('aria-current', 'location');
  if (entry.matches('.run-note')) entry.querySelector('details').open = true;
  if (scroll) entry.scrollIntoView({behavior: 'instant'});
}

async function render() {
  const id = ++generation;
  const lang = window.PM_I18N.lang;
  active = category();
  const dev = active === 'development';
  const focusTab = document.activeElement?.matches('[data-tab]');
  root.innerHTML = `
    <div class="notes-heading">
      <span class="eyebrow">${t('PACERMIND / FIELD NOTES')}</span>
      <h1>${t('A run. A thought.<br>A work in progress.', '一段路，一点念头。<br>慢慢做，慢慢跑。')}</h1>
    </div>
    <div class="notes-tabs" role="group" aria-label="${esc(t('Note categories', '笔记分类'))}">
      <button data-tab="running" aria-pressed="${!dev}">${t('Running notes', '跑步笔记')}</button>
      <button data-tab="development" aria-pressed="${dev}">${t('Development notes', '开发笔记')}</button>
    </div>
    <p class="notes-caption">${dev
      ? t('A few thoughts from building PacerMind between runs. Dates mark iOS version changes.', '一边跑步，一边做 PacerMind。按版本往回翻，看看当时都在想些什么。')
      : t('Original notes keep the language and wording in which they were written.', '跑步笔记保留书写时的原文与语言。')}</p>
    <div data-entries><p role="status">${t('Loading notes…', '正在加载笔记…')}</p></div>`;
  if (focusTab) root.querySelector('[aria-pressed=true]').focus({preventScroll: true});
  const list = root.querySelector('[data-entries]');
  try {
    const index = await load('assets/data/notes-index.json');
    if (id !== generation) return;
    const html = dev ? await developmentNotes(index, lang) : await runningNotes(index);
    if (id !== generation) return;
    list.innerHTML = html;
    markEntry(true);
  } catch {
    list.innerHTML = `<p role="alert">${t('Published notes could not be loaded. Try reloading.', '公开笔记加载失败，请刷新重试。')}</p>`;
  }
}

root.addEventListener('click', event => {
  const tab = event.target.closest('[data-tab]');
  if (tab && tab.dataset.tab !== active) location.hash = tab.dataset.tab;
});
root.addEventListener('change', event => {
  const select = event.target;
  if (!select.matches('[data-version-jump]') || !select.value) return;
  const entry = document.getElementById(select.value);
  select.value = '';
  if (location.hash === '#' + entry.id) markEntry(true);
  else location.hash = entry.id;
  entry.focus({preventScroll: true});
});
window.addEventListener('hashchange', () => {
  if (location.hash !== '#main' && active !== category()) render();
  else markEntry();
});
document.addEventListener('pm:language', render);
render();
