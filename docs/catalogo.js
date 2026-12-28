const catalog = document.getElementById('catalog');
const search = document.getElementById('search');
const count = document.getElementById('count');
const empty = document.getElementById('empty');
const loadError = document.getElementById('loadError');
const retry = document.getElementById('retry');
let applications = [];
const covers = [
  ['#164d45', '#17283f', '#388d6c88'], ['#34366f', '#172b48', '#7963c988'],
  ['#174a68', '#1b2947', '#318ab388'], ['#5c345a', '#282442', '#ad598888'],
  ['#59432b', '#292c42', '#a77a4388'], ['#1d5157', '#222a4f', '#329c9a88']
];

function applyCover(element, name) {
  const index = [...name].reduce((sum, character) => sum + character.codePointAt(0), 0) % covers.length;
  const [start, end, accent] = covers[index];
  element.style.setProperty('--cover-a', start);
  element.style.setProperty('--cover-b', end);
  element.style.setProperty('--accent', accent);
}
const localLogos = new Set(['auvore', 'dowforge', 'movie-plus', 'fredplay', 'fredtuber-vip', 'vip-latino', 'vip-play', 'vort3s-tv', 'youtube-premium-mobile']);

function createLogo(app) {
  const logo = document.createElement('div');
  logo.className = 'app-logo';
  logo.setAttribute('aria-hidden', 'true');
  logo.textContent = app.name.split(/\s+/).slice(0, 2).map(word => word[0] || '').join('').toUpperCase();
  const url = /^https:\/\//i.test(app.logo_url || '') ? app.logo_url : localLogos.has(app.id) ? `logos/${app.id}.png` : '';
  if (url) {
    const image = document.createElement('img');
    image.alt = '';
    image.addEventListener('error', () => image.remove());
    image.src = url;
    logo.append(image);
  }
  return logo;
}

function getDowforgeCode(url) {
  try {
    const parsed = new URL(url);
    const trailingDigits = parsed.pathname.match(/(\d+)\/?$/)?.[1] || '';
    return trailingDigits.length >= 7 ? trailingDigits.slice(-7) : '';
  } catch {
    return '';
  }
}

function renderCatalog() {
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
  const query = normalize(search.value.trim());
  const matches = applications.filter(app => normalize(`${app.name} ${getDowforgeCode(app.url)}`).includes(query));
  catalog.replaceChildren(...matches.map(app => {
    const card = document.createElement('article');
    card.className = 'app-card';
    const visual = document.createElement('div');
    visual.className = 'app-visual';
    applyCover(visual, app.id || app.name);
    visual.append(createLogo(app));
    const body = document.createElement('div');
    body.className = 'app-body';
    const details = document.createElement('div');
    const title = document.createElement('h2');
    title.className = 'app-title';
    title.textContent = app.name;
    const label = document.createElement('p');
    label.className = 'app-label';
    label.textContent = 'Aplicación';
    details.append(title, label);
    const dowforgeCode = getDowforgeCode(app.url);
    if (dowforgeCode) {
      const code = document.createElement('p');
      code.className = 'app-code';
      code.textContent = `Código Dowforge: ${dowforgeCode}`;
      details.append(code);
    }
    const link = document.createElement('a');
    link.className = 'download-link';
    link.href = app.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.innerHTML = 'Ver descarga <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17 17 7M8 7h9v9"/></svg>';
    link.setAttribute('aria-label', `Abrir descarga de ${app.name}`);
    body.append(details, link);
    card.append(visual, body);
    return card;
  }));
  count.textContent = `${matches.length} aplicación${matches.length === 1 ? '' : 'es'} disponible${matches.length === 1 ? '' : 's'}`;
  empty.hidden = matches.length > 0;
}

async function loadCatalog() {
  count.textContent = 'Cargando aplicaciones…';
  loadError.hidden = true;
  empty.hidden = true;
  try {
    const response = await fetch(`${catalogConfig.url}/rest/v1/apk_catalog?select=*&order=name`, {
      headers: { apikey: catalogConfig.key }
    });
    if (!response.ok) throw new Error('No se pudo cargar el catálogo');
    const data = await response.json();
    applications = data.filter(app => typeof app.name === 'string' && typeof app.url === 'string' && app.url.startsWith('https://'));
    renderCatalog();
  } catch (error) {
    count.textContent = '';
    loadError.hidden = false;
    empty.hidden = true;
  }
}

search.addEventListener('input', renderCatalog);
retry.addEventListener('click', loadCatalog);
loadCatalog();
