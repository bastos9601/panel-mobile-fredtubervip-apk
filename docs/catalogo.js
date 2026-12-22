const catalog = document.getElementById('catalog');
const search = document.getElementById('search');
const count = document.getElementById('count');
const empty = document.getElementById('empty');
const loadError = document.getElementById('loadError');
const retry = document.getElementById('retry');
let applications = [];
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

function renderCatalog() {
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
  const query = normalize(search.value.trim());
  const matches = applications.filter(app => normalize(app.name).includes(query));
  catalog.replaceChildren(...matches.map(app => {
    const card = document.createElement('article');
    card.className = 'app-card';
    const heading = document.createElement('div');
    heading.className = 'app-heading';
    const details = document.createElement('div');
    const title = document.createElement('h2');
    title.className = 'app-title';
    title.textContent = app.name;
    const label = document.createElement('p');
    label.className = 'app-label';
    label.textContent = 'Aplicación';
    details.append(title, label);
    heading.append(createLogo(app), details);
    const link = document.createElement('a');
    link.className = 'download-link';
    link.href = app.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.innerHTML = 'Ver descarga <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17 17 7M8 7h9v9"/></svg>';
    link.setAttribute('aria-label', `Abrir descarga de ${app.name}`);
    card.append(heading, link);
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
