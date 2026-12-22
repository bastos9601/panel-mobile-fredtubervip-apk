const catalog = document.getElementById('catalog');
const search = document.getElementById('search');
const count = document.getElementById('count');
const empty = document.getElementById('empty');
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
  const query = search.value.trim().toLocaleLowerCase('es');
  const matches = applications.filter(app => app.name.toLocaleLowerCase('es').includes(query));
  catalog.replaceChildren(...matches.map(app => {
    const card = document.createElement('article');
    const title = document.createElement('h2');
    title.textContent = app.name;
    const link = document.createElement('a');
    link.href = app.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Abrir descarga ↗';
    link.setAttribute('aria-label', `Abrir descarga de ${app.name}`);
    card.append(createLogo(app), title, link);
    return card;
  }));
  count.textContent = `${matches.length} aplicación${matches.length === 1 ? '' : 'es'} disponible${matches.length === 1 ? '' : 's'}`;
  empty.hidden = matches.length > 0;
}

async function loadCatalog() {
  count.textContent = 'Cargando aplicaciones…';
  try {
    const response = await fetch(`${catalogConfig.url}/rest/v1/apk_catalog?select=*&order=name`, {
      headers: { apikey: catalogConfig.key }
    });
    if (!response.ok) throw new Error('No se pudo cargar el catálogo');
    const data = await response.json();
    applications = data.filter(app => typeof app.name === 'string' && typeof app.url === 'string' && app.url.startsWith('https://'));
    renderCatalog();
  } catch (error) {
    count.textContent = 'No se pudo cargar el catálogo. Recarga la página para intentar de nuevo.';
    empty.hidden = true;
  }
}

search.addEventListener('input', renderCatalog);
loadCatalog();
