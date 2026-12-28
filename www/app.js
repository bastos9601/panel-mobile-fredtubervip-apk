// ==========================================
// CONFIGURACIÓN Y VARIABLES GLOBALES
// ==========================================

let supabaseClient = null;
let currentUser = null;
let currentUserType = null; // 'admin' o 'reseller'
let currentReseller = null; // Datos del revendedor si es tipo reseller
let allCodes = [];
let panelAssistantHistory = [];
let panelAssistantSessionName = '';
let panelAssistantAlertFingerprint = null;
let panelAssistantSessionReady = false;

const DEFAULT_APK_CATALOG = [
    { id: 'dowforge', name: 'Dowforge', url: 'https://dowforge.netlify.app/dowforge/6367074' },
    { id: 'vort3s-tv', name: 'Vort3s tv', url: 'https://dowforge.netlify.app/dowforge/0312218' },
    { id: 'cine-x-tv', name: 'Cine x tv', url: 'https://dowforge.netlify.app/dowforge/3632942' },
    { id: 'fred-plus-mobile', name: 'Fred+ mobile', url: 'https://dowforge.netlify.app/dowforge/3313878' },
    { id: 'fredd-plus-tv-android', name: 'Fredd+ tv Android', url: 'https://dowforge.netlify.app/dowforge/0123551' },
    { id: 'fredtus-mobile-espin', name: 'Fredtus tv MOBILE con espin', url: 'https://dowforge.netlify.app/dowforge/4255682' },
    { id: 'fredtus-android-espin', name: 'Fredtus tv Android con espín', url: 'https://dowforge.netlify.app/dowforge/6270856' },
    { id: 'vip-latino', name: 'Vip_latino', url: 'https://dowforge.netlify.app/dowforge/8990599' },
    { id: 'movie-plus', name: 'Movie +', url: 'https://dowforge.netlify.app/dowforge/4392889' },
    { id: 'youtube-premium-mobile', name: 'YouTubes premium MOBILE', url: 'https://dowforge.netlify.app/dowforge/8283637' },
    { id: 'youtube-music-mobile', name: 'YouTube miusic mobile', url: 'https://dowforge.netlify.app/dowforge/6227125' },
    { id: 'youtube-android-tv', name: 'YouTubes Android tv', url: 'https://dowforge.netlify.app/dowforge/4561229' },
    { id: 'auvore', name: 'Auvore', url: 'https://dowforge.netlify.app/dowforge/7396233' },
    { id: 'vip-play', name: 'VIP play', url: 'https://dowforge.netlify.app/dowforge/9202061' },
    { id: 'ipk-lg', name: 'Ipk LG', url: 'https://dowforge.netlify.app/dowforge/6168897' },
    { id: 'fredtuber-vip', name: 'Fredtuber vip', url: 'https://dowforge.netlify.app/dowforge/1472614' },
    { id: 'fredplay', name: 'Fredplay', url: 'https://dowforge.netlify.app/dowforge/0101013' }
];
let APK_CATALOG = [...DEFAULT_APK_CATALOG];
const LOCAL_APK_LOGOS = new Set(['auvore', 'dowforge', 'movie-plus', 'fredplay', 'fredtuber-vip', 'vip-latino', 'vip-play', 'vort3s-tv', 'youtube-premium-mobile']);

function apkLogoMarkup(product) {
    const logo = /^https:\/\//i.test(product.logo_url || '') ? product.logo_url : LOCAL_APK_LOGOS.has(product.id) ? `logos/${product.id}.png` : '';
    const initials = String(product.name || 'APK').split(/\s+/).slice(0, 2).map(word => word[0] || '').join('').toUpperCase();
    return `<span class="apk-logo" aria-hidden="true">${escapeHtml(initials)}${logo ? `<img src="${escapeHtml(logo)}" alt="" onerror="this.remove()">` : ''}</span>`;
}

const APK_DESCRIPTION_MARKER = /(?:\n|^)\[\[FREDAPP_APKS?:([a-z0-9,-]+)\]\]$/;

function splitCodeDescription(value = '') {
    const text = String(value || '');
    const match = text.match(APK_DESCRIPTION_MARKER);
    if (!match) return { description: text, apkIds: [] };
    return {
        description: text.slice(0, match.index).trimEnd(),
        apkIds: [...new Set(match[1].split(',').filter(id => getApkProduct(id)))]
    };
}

function storeCodeDescription(description, apkIds) {
    const cleanDescription = String(description || '').trim();
    const validApkIds = [...new Set((Array.isArray(apkIds) ? apkIds : [apkIds]).filter(id => getApkProduct(id)))];
    return validApkIds.length
        ? `${cleanDescription}${cleanDescription ? '\n' : ''}[[FREDAPP_APKS:${validApkIds.join(',')}]]`
        : (cleanDescription || null);
}

function getApkProduct(apkId) {
    return APK_CATALOG.find(product => product.id === apkId) || null;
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

function beginPanelAssistantSession() {
    const assistant = document.getElementById('panelAssistant');
    const messages = document.getElementById('panelAssistantMessages');
    if (!assistant || !messages) return;

    panelAssistantSessionName = currentUserType === 'admin'
        ? 'Admin'
        : (currentReseller?.full_name || currentReseller?.username || 'usuario');
    panelAssistantHistory = [];
    panelAssistantAlertFingerprint = null;
    panelAssistantSessionReady = true;
    messages.replaceChildren();
    assistant.classList.remove('hidden');
    document.getElementById('panelAssistantSettingsToggle').classList.toggle('hidden', currentUserType !== 'admin');
    document.getElementById('panelAssistantKeyPanel').classList.add('hidden');
    document.getElementById('panelAssistantKeyStatus').textContent = 'La clave se guarda en Supabase Vault y no se devuelve a la aplicación.';
    setPanelAssistantBadge(0);
    appendPanelAssistantMessage('assistant', `Hola, ${panelAssistantSessionName}. Estoy aquí para ayudarte con el panel, las APK y el estado de tus códigos.`, { remember: false });
    openPanelAssistant();
    if (currentUserType === 'admin') refreshPanelAssistantKeyStatus();
}

function resetPanelAssistantSession() {
    panelAssistantSessionReady = false;
    panelAssistantSessionName = '';
    panelAssistantAlertFingerprint = null;
    panelAssistantHistory = [];
    document.getElementById('panelAssistant')?.classList.add('hidden');
    document.getElementById('panelAssistantWindow')?.classList.add('hidden');
    document.getElementById('panelAssistantLauncher')?.setAttribute('aria-expanded', 'false');
    document.getElementById('panelAssistantMessages')?.replaceChildren();
}

function openPanelAssistant() {
    const windowElement = document.getElementById('panelAssistantWindow');
    if (!windowElement) return;
    windowElement.classList.remove('hidden');
    document.getElementById('panelAssistantLauncher')?.setAttribute('aria-expanded', 'true');
    setPanelAssistantBadge(0);
    const messages = document.getElementById('panelAssistantMessages');
    if (messages) messages.scrollTop = messages.scrollHeight;
}

function closePanelAssistant() {
    document.getElementById('panelAssistantWindow')?.classList.add('hidden');
    document.getElementById('panelAssistantLauncher')?.setAttribute('aria-expanded', 'false');
}

function togglePanelAssistant() {
    const windowElement = document.getElementById('panelAssistantWindow');
    if (!windowElement) return;
    if (windowElement.classList.contains('hidden')) openPanelAssistant();
    else closePanelAssistant();
}

function setPanelAssistantBadge(count) {
    const badge = document.getElementById('panelAssistantBadge');
    if (!badge) return;
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.classList.toggle('hidden', count <= 0);
}

function appendPanelAssistantMessage(role, text, { remember = true, pending = false } = {}) {
    const messages = document.getElementById('panelAssistantMessages');
    if (!messages) return null;
    const item = document.createElement('div');
    item.className = `assistant-message ${role}${pending ? ' pending' : ''}`;
    item.textContent = text;
    messages.appendChild(item);
    if (remember) panelAssistantHistory.push({ role, text });
    messages.scrollTop = messages.scrollHeight;
    return item;
}

function getAssistantExpiryData() {
    const now = Date.now();
    const sevenDays = now + 7 * 24 * 60 * 60 * 1000;
    const expired = [];
    const expiring = [];
    for (const code of allCodes) {
        const expiresAt = new Date(code.expires_at).getTime();
        if (!Number.isFinite(expiresAt)) continue;
        const metadata = splitCodeDescription(code.description);
        const appNames = metadata.apkIds.map(getApkProduct).filter(Boolean).map(product => product.name);
        const entry = { code: String(code.code || ''), expiresAt, appNames, active: Boolean(code.active) };
        if (expiresAt < now) expired.push(entry);
        else if (code.active && expiresAt <= sevenDays) expiring.push(entry);
    }
    return { expired, expiring };
}

function formatAssistantDate(timestamp) {
    return new Date(timestamp).toLocaleString('es-PE', {
        timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });
}

function formatAssistantCodeList(entries, statusText) {
    if (!entries.length) return `No hay códigos ${statusText}.`;
    const shown = entries.slice(0, 8).map(entry => {
        const apps = entry.appNames.length ? ` · ${entry.appNames.join(', ')}` : '';
        return `• ${entry.code || 'Sin código'} — ${formatAssistantDate(entry.expiresAt)}${apps}`;
    });
    if (entries.length > shown.length) shown.push(`• Y ${entries.length - shown.length} más.`);
    return shown.join('\n');
}

function updatePanelAssistantExpiryNotice() {
    if (!panelAssistantSessionReady) return;
    const { expired, expiring } = getAssistantExpiryData();
    const fingerprint = [...expired.map(item => `x:${item.code}:${item.expiresAt}`), ...expiring.map(item => `e:${item.code}:${item.expiresAt}`)].sort().join('|');
    if (fingerprint === panelAssistantAlertFingerprint) return;
    const isFirstCheck = panelAssistantAlertFingerprint === null;
    panelAssistantAlertFingerprint = fingerprint;
    setPanelAssistantBadge(expired.length + expiring.length);

    let notice;
    if (expired.length || expiring.length) {
        const parts = [];
        if (expired.length) parts.push(`${expired.length} vencido${expired.length === 1 ? '' : 's'}`);
        if (expiring.length) parts.push(`${expiring.length} por vencer en 7 días`);
        notice = `${isFirstCheck ? 'Aviso al entrar' : 'Actualización'}: tienes ${parts.join(' y ')}.\n${formatAssistantCodeList(expired, 'vencidos')}${expired.length && expiring.length ? '\n\n' : ''}${formatAssistantCodeList(expiring, 'por vencer')}`;
    } else {
        notice = isFirstCheck ? 'Revisé tus códigos: no hay códigos vencidos ni por vencer durante los próximos 7 días.' : 'Actualicé el estado: no hay códigos vencidos ni por vencer durante los próximos 7 días.';
    }
    appendPanelAssistantMessage('assistant', notice, { remember: false });
    if (document.getElementById('panelAssistantWindow')?.classList.contains('hidden')) setPanelAssistantBadge(expired.length + expiring.length);
}

function getLocalPanelAssistantAnswer(question) {
    const normalized = question.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
    const matchedCode = allCodes.find(item => item.code && normalized.includes(String(item.code).toLocaleLowerCase('es')));
    if (matchedCode) {
        const expiresAt = new Date(matchedCode.expires_at).getTime();
        const metadata = splitCodeDescription(matchedCode.description);
        const apps = metadata.apkIds.map(getApkProduct).filter(Boolean).map(product => product.name);
        const status = expiresAt < Date.now() ? 'está vencido' : matchedCode.active ? 'está vigente' : 'está inactivo';
        return `El código ${matchedCode.code} ${status}. Vence: ${formatAssistantDate(expiresAt)}.${apps.length ? ` APK: ${apps.join(', ')}.` : ''}`;
    }
    if (/(venc|expir|caduc)/.test(normalized)) {
        const { expired, expiring } = getAssistantExpiryData();
        if (/por vencer|proxim|pr[oó]xim|7 dias|semana/.test(normalized)) return formatAssistantCodeList(expiring, 'por vencer');
        if (/vencid|caducad/.test(normalized)) return formatAssistantCodeList(expired, 'vencidos');
        return `Códigos vencidos (${expired.length}):\n${formatAssistantCodeList(expired, 'vencidos')}\n\nCódigos por vencer en 7 días (${expiring.length}):\n${formatAssistantCodeList(expiring, 'por vencer')}`;
    }
    if (/cuant|total|estadistic|resumen/.test(normalized) && /codigo|acceso/.test(normalized)) {
        const { expired, expiring } = getAssistantExpiryData();
        const active = allCodes.filter(item => item.active && new Date(item.expires_at) >= new Date()).length;
        return `En tu vista hay ${allCodes.length} códigos: ${active} vigentes, ${expiring.length} por vencer dentro de 7 días y ${expired.length} vencidos.`;
    }
    if (/(apk|aplicacion|descarga|dowforge)/.test(normalized)) {
        const apps = APK_CATALOG.map(product => {
            const code = getDowforgeCode(product.url);
            return `• ${product.name}${code ? ` · Dowforge ${code}` : ''}`;
        });
        return apps.length ? `Aplicaciones disponibles en el catálogo:\n${apps.join('\n')}` : 'No hay aplicaciones cargadas en el catálogo.';
    }
    if (/credito/.test(normalized) && currentUserType === 'reseller' && currentReseller) {
        return `Tu saldo actual es de ${Number(currentReseller.credits || 0)} créditos. Si necesitas más, consulta al administrador.`;
    }
    return null;
}

async function sendPanelAssistantMessage(event) {
    event.preventDefault();
    const input = document.getElementById('panelAssistantInput');
    const question = input.value.trim();
    input.value = '';
    await sendPanelAssistantQuestion(question);
}

async function sendPanelAssistantQuestion(question) {
    const cleanQuestion = String(question || '').trim();
    if (!cleanQuestion || !panelAssistantSessionReady) return;
    openPanelAssistant();
    appendPanelAssistantMessage('user', cleanQuestion);
    const localAnswer = getLocalPanelAssistantAnswer(cleanQuestion);
    if (localAnswer) {
        appendPanelAssistantMessage('assistant', localAnswer);
        return;
    }

    const input = document.getElementById('panelAssistantInput');
    const submit = document.querySelector('#panelAssistantForm button[type="submit"]');
    input.disabled = true;
    submit.disabled = true;
    const pending = appendPanelAssistantMessage('assistant', 'Estoy revisando eso…', { remember: false, pending: true });
    const { expired, expiring } = getAssistantExpiryData();
    const active = allCodes.filter(item => item.active && new Date(item.expires_at) >= new Date()).length;
    const apps = APK_CATALOG.map(product => ({ name: product.name, dowforgeCode: getDowforgeCode(product.url) || null }));
    const safeHistory = panelAssistantHistory.slice(0, -1)
        .filter(item => !/\b\d{5,}\b/.test(item.text))
        .slice(-6)
        .map(item => ({ role: item.role, text: item.text.slice(0, 1000) }));
    try {
        const { data, error } = await supabaseClient.functions.invoke('panel-assistant', {
            body: {
                action: 'chat',
                message: cleanQuestion,
                role: currentUserType,
                userName: panelAssistantSessionName,
                apps,
                history: safeHistory,
                codeStats: { total: allCodes.length, active, expiringSoon: expiring.length, expired: expired.length },
            },
        });
        pending?.remove();
        if (error) throw error;
        appendPanelAssistantMessage('assistant', data?.answer || 'No recibí una respuesta. Intenta de nuevo.');
    } catch (error) {
        pending?.remove();
        console.error('Panel assistant request failed:', error);
        appendPanelAssistantMessage('assistant', 'No pude conectar con Gemini. El administrador debe configurar la clave y desplegar la función del asistente en Supabase.');
    } finally {
        input.disabled = false;
        submit.disabled = false;
        input.focus();
    }
}

function togglePanelAssistantKeyPanel() {
    if (currentUserType !== 'admin') return;
    const panel = document.getElementById('panelAssistantKeyPanel');
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) refreshPanelAssistantKeyStatus();
}

async function getPanelAssistantErrorMessage(error) {
    const fallback = String(error?.message || 'Error de conexión.');
    const response = error?.context;
    if (!response || typeof response.clone !== 'function') return fallback.slice(0, 220);
    try {
        const body = await response.clone().json();
        const detail = body?.detail ? ` ${String(body.detail).slice(0, 160)}` : '';
        return `${String(body?.error || fallback).slice(0, 180)}${detail}`;
    } catch {
        return fallback.slice(0, 220);
    }
}

async function refreshPanelAssistantKeyStatus() {
    const status = document.getElementById('panelAssistantKeyStatus');
    if (!status || currentUserType !== 'admin' || !supabaseClient) return;
    status.textContent = 'Revisando configuración segura…';
    try {
        const { data, error } = await supabaseClient.functions.invoke('panel-assistant', { body: { action: 'key-status' } });
        if (error) throw error;
        status.textContent = data?.configured
            ? 'Gemini está configurado. Puedes guardar una clave nueva para reemplazarla.'
            : 'Todavía no hay una clave guardada. Pega una clave nueva de Gemini.';
    } catch (error) {
        console.warn('No se pudo revisar la clave de Gemini:', error);
        status.textContent = `No se pudo revisar la configuración: ${await getPanelAssistantErrorMessage(error)}`;
    }
}

async function savePanelAssistantKey(event) {
    event.preventDefault();
    if (currentUserType !== 'admin') return;
    const input = document.getElementById('panelAssistantApiKey');
    const status = document.getElementById('panelAssistantKeyStatus');
    const button = document.querySelector('#panelAssistantKeyForm button[type="submit"]');
    const apiKey = input.value.trim();
    if (!apiKey) return;
    button.disabled = true;
    status.textContent = 'Guardando en Supabase Vault…';
    try {
        const { error } = await supabaseClient.functions.invoke('panel-assistant', { body: { action: 'save-key', apiKey } });
        if (error) throw error;
        input.value = '';
        status.textContent = 'Clave guardada. No se muestra ni se devuelve a la APK.';
        appendPanelAssistantMessage('assistant', 'La clave de Gemini quedó guardada en Supabase Vault. Ya puedes preguntarme sobre el panel.');
    } catch (error) {
        console.error('No se pudo guardar la clave Gemini:', error);
        status.textContent = `No se pudo guardar: ${await getPanelAssistantErrorMessage(error)}`;
    } finally {
        button.disabled = false;
    }
}

function populateApkSelectors() {
    const codeOptions = document.getElementById('apkProductOptions');
    const filterSelect = document.getElementById('filterApk');
    if (!codeOptions || !filterSelect) return;
    const selectedIds = getSelectedApkIds();
    const currentFilter = filterSelect.value || 'all';
    codeOptions.replaceChildren();
    filterSelect.replaceChildren(new Option('Todas las aplicaciones', 'all'));

    APK_CATALOG.forEach(product => {
        const label = document.createElement('label');
        label.className = 'apk-option';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = 'apkProduct';
        checkbox.value = product.id;
        checkbox.checked = selectedIds.includes(product.id);
        checkbox.addEventListener('change', updateCodePreview);
        const name = document.createElement('span');
        name.textContent = product.name;
        label.append(checkbox, name);
        codeOptions.appendChild(label);

        const filterOption = document.createElement('option');
        filterOption.value = product.id;
        filterOption.textContent = product.name;
        filterSelect.appendChild(filterOption);
    });
    filterSelect.value = APK_CATALOG.some(product => product.id === currentFilter) ? currentFilter : 'all';
    updateCodePreview();
}

async function loadApkCatalog() {
    if (!supabaseClient) return;
    try {
        const { data, error } = await supabaseClient.from('apk_catalog').select('*').order('name');
        if (error) throw error;
        if (Array.isArray(data)) APK_CATALOG = data.map(item => ({ id: item.id, name: item.name, url: item.url, logo_url: item.logo_url }));
    } catch (error) {
        console.warn('No se pudo cargar apk_catalog; se usará el catálogo local.', error.message);
        APK_CATALOG = [...DEFAULT_APK_CATALOG];
    }
    populateApkSelectors();
    renderApkCatalog();
}

function bindCodePreview() {
    ['codeInput', 'expiresInput', 'monthsInput'].forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', updateCodePreview);
            input.addEventListener('change', updateCodePreview);
        }
    });
    const expiresInput = document.getElementById('expiresInput');
    if (expiresInput) {
        expiresInput.addEventListener('input', clearDemoIndicator);
        expiresInput.addEventListener('change', clearDemoIndicator);
    }
    updateCodePreview();
}

function clearDemoIndicator() {
    const expiresInput = document.getElementById('expiresInput');
    if (!expiresInput || expiresInput.getAttribute('data-is-demo') !== 'true') return;
    expiresInput.removeAttribute('data-is-demo');
    expiresInput.style.border = '';
    expiresInput.style.backgroundColor = '';
}

function updateCodePreview() {
    const appName = document.getElementById('previewAppName');
    const codeValue = document.getElementById('previewCode');
    const expiryValue = document.getElementById('previewExpiry');
    const appLinks = document.getElementById('previewApkLinks');
    if (!appName || !codeValue || !expiryValue || !appLinks) return;

    const products = getSelectedApkIds().map(getApkProduct).filter(Boolean);
    const code = document.getElementById('codeInput')?.value.trim();
    const expiry = document.getElementById('expiresInput')?.value;

    appName.textContent = products.length ? products.map(product => product.name).join(', ') : 'Selecciona una o varias aplicaciones';
    codeValue.textContent = code || 'Aún no ingresado';
    if (expiry) {
        const [datePart, timePart] = expiry.split('T');
        expiryValue.textContent = `${datePart.split('-').reverse().join('/')} · ${timePart}`;
    } else {
        expiryValue.textContent = 'Completa la fecha';
    }

    appLinks.replaceChildren(...products.map(product => {
        const link = document.createElement('a');
        link.className = 'preview-link';
        link.href = product.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `${product.name}: abrir enlace ↗`;
        return link;
    }));
    const selectionCount = document.getElementById('apkSelectionCount');
    if (selectionCount) selectionCount.textContent = `${products.length} aplicación${products.length === 1 ? '' : 'es'} seleccionada${products.length === 1 ? '' : 's'}`;
}

function getSelectedApkIds() {
    return [...document.querySelectorAll('input[name="apkProduct"]:checked')].map(input => input.value);
}

function setSelectedApkIds(apkIds = []) {
    const selected = new Set(apkIds);
    document.querySelectorAll('input[name="apkProduct"]').forEach(input => { input.checked = selected.has(input.value); });
    updateCodePreview();
}

// Configuración por defecto
const DEFAULT_CONFIG = {
    url: 'https://sxhupinyysffokplogvj.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN4aHVwaW55eXNmZm9rcGxvZ3ZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEzMDkzMzQsImV4cCI6MjA5Njg4NTMzNH0.6edPJtwQ_9x0fDzjQBT6DxwHS0h-HhJxoNspW_gP73s'
};

// ==========================================
// INICIALIZACIÓN
// ==========================================

document.addEventListener('DOMContentLoaded', function() {
    // Cargar configuración guardada
    loadConfig();
    populateApkSelectors();
    bindCodePreview();
    
    // Event Listeners
    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    document.getElementById('resellerLoginForm').addEventListener('submit', handleResellerLogin);
    document.getElementById('codeForm').addEventListener('submit', handleSaveCode);
    document.getElementById('configForm').addEventListener('submit', handleSaveConfig);
    document.getElementById('apkProductForm').addEventListener('submit', saveApkProduct);
    document.getElementById('panelAssistantLauncher').addEventListener('click', togglePanelAssistant);
    document.getElementById('panelAssistantClose').addEventListener('click', closePanelAssistant);
    document.getElementById('panelAssistantForm').addEventListener('submit', sendPanelAssistantMessage);
    document.getElementById('panelAssistantKeyForm').addEventListener('submit', savePanelAssistantKey);
    document.getElementById('panelAssistantSettingsToggle').addEventListener('click', togglePanelAssistantKeyPanel);
    document.querySelectorAll('[data-assistant-question]').forEach(button => {
        button.addEventListener('click', () => sendPanelAssistantQuestion(button.dataset.assistantQuestion || ''));
    });
    
    // Verificar si ya hay sesión
    checkSession();
});

// ==========================================
// CONFIGURACIÓN DE SUPABASE
// ==========================================

function loadConfig() {
    // Usar siempre la configuración interna por defecto
    // (se ignora cualquier configuración guardada para que no pida configurar)
    initSupabase(DEFAULT_CONFIG.url, DEFAULT_CONFIG.key);
    document.getElementById('supabaseUrl').value = DEFAULT_CONFIG.url;

    // Ocultar el botón/sección de configuración, ya que se maneja internamente
    const configSection = document.querySelector('.config-section');
    if (configSection) {
        configSection.style.display = 'none';
    }
}

function showConfig() {
    document.getElementById('configModal').classList.remove('hidden');
}

function closeConfigModal() {
    document.getElementById('configModal').classList.add('hidden');
}

function handleSaveConfig(e) {
    e.preventDefault();
    
    const url = document.getElementById('supabaseUrl').value.trim();
    const key = document.getElementById('supabaseKey').value.trim();
    
    if (!url || !key) {
        showToast('Por favor completa todos los campos', 'error');
        return;
    }
    
    // Guardar configuración
    const config = { url, key };
    localStorage.setItem('supabase_config', JSON.stringify(config));
    
    // Inicializar Supabase
    initSupabase(url, key);
    
    closeConfigModal();
    
    // Ocultar botón de configurar después de guardar
    document.querySelector('.config-section').style.display = 'none';
    
    showToast('Configuración guardada correctamente', 'success');
}

function initSupabase(url, key) {
    try {
        supabaseClient = supabase.createClient(url, key);
        console.log('Supabase inicializado correctamente');
    } catch (error) {
        console.error('Error al inicializar Supabase:', error);
        showToast('Error al conectar con Supabase', 'error');
    }
}

// ==========================================
// AUTENTICACIÓN
// ==========================================

// Cambiar entre formularios de login
function switchLoginType(type) {
    const adminForm = document.getElementById('loginForm');
    const resellerForm = document.getElementById('resellerLoginForm');
    const buttons = document.querySelectorAll('.user-type-btn');
    
    buttons.forEach(btn => btn.classList.remove('active'));
    
    if (type === 'admin') {
        adminForm.classList.remove('hidden');
        resellerForm.classList.add('hidden');
        buttons[0].classList.add('active');
    } else {
        adminForm.classList.add('hidden');
        resellerForm.classList.remove('hidden');
        buttons[1].classList.add('active');
    }
}

async function checkSession() {
    if (!supabaseClient) {
        return;
    }
    
    // Verificar sesión de Supabase Auth (admin)
    try {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (session) {
            currentUser = session.user;
            currentUserType = 'admin';
            showAdminPanel();
            return;
        }
    } catch (error) {
        console.error('Error al verificar sesión:', error);
    }
    
    // Verificar sesión de revendedor en localStorage
    const resellerSession = localStorage.getItem('reseller_session');
    if (resellerSession) {
        try {
            const session = JSON.parse(resellerSession);
            // Verificar que la sesión no haya expirado (24 horas)
            if (new Date(session.expires) > new Date()) {
                await loginAsReseller(session.resellerId);
            } else {
                localStorage.removeItem('reseller_session');
            }
        } catch (error) {
            console.error('Error al restaurar sesión de revendedor:', error);
            localStorage.removeItem('reseller_session');
        }
    }
}

async function handleLogin(e) {
    e.preventDefault();
    
    if (!supabaseClient) {
        showToast('Por favor configura Supabase primero', 'error');
        showConfig();
        return;
    }
    
    const email = document.getElementById('adminEmail').value;
    const password = document.getElementById('adminPassword').value;
    
    try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email,
            password
        });
        
        if (error) throw error;
        
        currentUser = data.user;
        currentUserType = 'admin';
        showToast('Login exitoso', 'success');
        showAdminPanel();
    } catch (error) {
        console.error('Error en login:', error);
        const errorEl = document.getElementById('loginError');
        errorEl.textContent = error.message || 'Error al iniciar sesión';
        errorEl.classList.add('show');
    }
}

// Nueva función: Login de revendedor
async function handleResellerLogin(e) {
    e.preventDefault();
    
    if (!supabaseClient) {
        showToast('Por favor configura Supabase primero', 'error');
        showConfig();
        return;
    }
    
    const username = document.getElementById('resellerLoginUsername').value.trim();
    const password = document.getElementById('resellerLoginPassword').value;
    
    console.log('🔐 Intentando login de revendedor:', username);
    
    try {
        // Buscar revendedor por username
        console.log('📡 Buscando revendedor en DB...');
        const { data: resellers, error: fetchError } = await supabaseClient
            .from('resellers')
            .select('*')
            .eq('username', username)
            .eq('active', true)
            .single();
        
        console.log('📊 Resultado de búsqueda:', { resellers, fetchError });
        
        if (fetchError || !resellers) {
            console.log('❌ Revendedor no encontrado');
            throw new Error('Usuario o contraseña incorrectos');
        }
        
        console.log('✅ Revendedor encontrado:', resellers.username);
        
        // Verificar contraseña (comparación simple - en producción usar bcrypt)
        // Por ahora usamos comparación directa
        console.log('🔍 Intentando verificar con RPC...');
        const { data: verifyData, error: verifyError } = await supabaseClient.rpc(
            'verify_reseller_password',
            { p_reseller_id: resellers.id, p_password: password }
        );
        
        console.log('📊 Resultado RPC:', { verifyData, verifyError });
        
        if (verifyError) {
            // Si la función no existe, comparar directamente (temporal)
            console.log('⚠️ RPC falló, comparando directamente...');
            const hashedPassword = await hashPassword(password);
            console.log('🔑 Hash guardado en DB:', resellers.password_hash);
            console.log('🔑 Hash calculado:', hashedPassword);
            console.log('🔍 ¿Son iguales?', resellers.password_hash === hashedPassword);
            
            if (resellers.password_hash !== hashedPassword) {
                console.log('❌ Hashes NO coinciden');
                throw new Error('Usuario o contraseña incorrectos');
            }
            console.log('✅ Hashes coinciden');
        } else if (!verifyData) {
            console.log('❌ RPC retornó false');
            throw new Error('Usuario o contraseña incorrectos');
        }
        
        // Actualizar último login
        await supabaseClient
            .from('resellers')
            .update({ last_login: new Date().toISOString() })
            .eq('id', resellers.id);
        
        // Guardar sesión en localStorage
        const session = {
            resellerId: resellers.id,
            username: resellers.username,
            expires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() // 24 horas
        };
        localStorage.setItem('reseller_session', JSON.stringify(session));
        
        await loginAsReseller(resellers.id);
        showToast('Login exitoso', 'success');
        
    } catch (error) {
        console.error('Error en login de revendedor:', error);
        const errorEl = document.getElementById('resellerLoginError');
        errorEl.textContent = error.message || 'Error al iniciar sesión';
        errorEl.classList.add('show');
    }
}

async function loginAsReseller(resellerId) {
    try {
        const { data, error } = await supabaseClient
            .from('resellers')
            .select('*')
            .eq('id', resellerId)
            .single();
        
        if (error) throw error;
        
        currentReseller = data;
        currentUserType = 'reseller';
        showAdminPanel();
    } catch (error) {
        console.error('Error al cargar datos del revendedor:', error);
        showToast('Error al cargar datos del revendedor', 'error');
        logout();
    }
}

// Función de hash usando SHA-256 (nativo del navegador)
async function hashPassword(password) {
    // Convertir la contraseña a un array de bytes
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    
    // Generar hash SHA-256
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    
    // Convertir el buffer a string hexadecimal
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    
    return hashHex;
}

async function logout() {
    try {
        if (currentUserType === 'admin') {
            await supabaseClient.auth.signOut();
        } else if (currentUserType === 'reseller') {
            localStorage.removeItem('reseller_session');
        }
        
        currentUser = null;
        currentUserType = null;
        currentReseller = null;
        resetPanelAssistantSession();
        showLoginScreen();
        showToast('Sesión cerrada', 'info');
    } catch (error) {
        console.error('Error al cerrar sesión:', error);
        showToast('Error al cerrar sesión', 'error');
    }
}

// Toggle Sidebar (para móvil)
function toggleSidebar() {
    const sidebar = document.querySelector('.sidebar');
    sidebar.classList.toggle('active');
}

// Cerrar sidebar al hacer clic fuera de él (solo en móvil)
document.addEventListener('click', function(e) {
    if (window.innerWidth <= 1024) {
        const sidebar = document.querySelector('.sidebar');
        const menuToggle = document.querySelector('.menu-toggle');
        
        // Si el sidebar está abierto y se hace clic fuera de él y del botón
        if (sidebar && sidebar.classList.contains('active')) {
            if (!sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
                sidebar.classList.remove('active');
            }
        }
    }
});

// Cerrar sidebar al hacer clic en un enlace del menú (solo en móvil)
document.addEventListener('DOMContentLoaded', function() {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', function() {
            if (window.innerWidth <= 1024) {
                const sidebar = document.querySelector('.sidebar');
                if (sidebar) {
                    sidebar.classList.remove('active');
                }
            }
        });
    });
});

function showLoginScreen() {
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('adminPanel').classList.add('hidden');
}

async function showAdminPanel() {
    console.log('📱 showAdminPanel() INICIO');
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('adminPanel').classList.remove('hidden');
    beginPanelAssistantSession();
    await loadApkCatalog();
    
    console.log('📱 showAdminPanel() - Usuario:', currentUserType);
    
    // Esperar un momento para que el DOM se renderice
    setTimeout(() => {
        // Actualizar nombre de usuario en topbar
        const userDisplayName = document.getElementById('userDisplayName');
        const userRoleDisplay = document.getElementById('userRoleDisplay');
        const pageTitle = document.getElementById('pageTitle');
        const sidebarTitle = document.querySelector('.sidebar-title');
        
        console.log('🔍 Buscando elementos:', { userDisplayName, userRoleDisplay, pageTitle, sidebarTitle });
        
        if (userDisplayName && userRoleDisplay) {
            if (currentUserType === 'admin') {
                userDisplayName.textContent = currentUser.email;
                userRoleDisplay.textContent = 'ADMINISTRADOR';
                console.log('✅ Admin detectado:', currentUser.email);
                
                // Admin siempre ve "FREDTUBERVIP"
                if (pageTitle) pageTitle.textContent = 'FREDTUBERVIP PANEL';
                if (sidebarTitle) sidebarTitle.textContent = 'FREDTUBERVIP';
                
                // 🆕 Admin usa tema verde (FredTubeRVIP)
                document.getElementById('adminPanel').setAttribute('data-platform', 'fredtube');
                
            } else if (currentUserType === 'reseller') {
                userDisplayName.textContent = currentReseller.username;
                userRoleDisplay.textContent = 'REVENDEDOR';
                console.log('✅ Revendedor detectado:', currentReseller.username);
                
                // 🆕 Mostrar plataforma según configuración del revendedor
                const isFredcine = currentReseller.platform === 'fredcine';
                const platformName = isFredcine ? 'FREDCINE' : 'FREDTUBERVIP';
                if (pageTitle) pageTitle.textContent = `${platformName} PANEL`;
                if (sidebarTitle) sidebarTitle.textContent = platformName;
                console.log('🎬 Plataforma del revendedor:', platformName);
                
                // 🆕 Aplicar tema de color según plataforma (azul para FredCine, verde para FredTube)
                document.getElementById('adminPanel').setAttribute('data-platform', isFredcine ? 'fredcine' : 'fredtube');
            }
        } else {
            console.error('❌ No se encontraron elementos:', { userDisplayName, userRoleDisplay });
        }
        
        console.log('🔄 Llamando a updateUIByRole()...');
        updateUIByRole();
        console.log('✅ showAdminPanel() COMPLETADO');
    }, 100);
    
    console.log('🔄 Llamando a refreshCodes()...');
    refreshCodes();
}

async function copyPublicCatalogLink() {
    const input = document.getElementById('publicCatalogUrl');
    if (!input) return;
    try {
        await navigator.clipboard.writeText(input.value);
        showToast('Enlace del catálogo copiado.', 'success');
    } catch (error) {
        input.focus();
        input.select();
        showToast('Selecciona y copia el enlace del catálogo.', 'info');
    }
}

function renderApkCatalog() {
    const tbody = document.getElementById('apkCatalogTableBody');
    if (!tbody) return;
    const count = document.getElementById('apkCatalogCount');
    const cards = document.getElementById('apkCatalogCards');
    if (count) count.textContent = String(APK_CATALOG.length);
    if (!APK_CATALOG.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="loading">No hay aplicaciones en el catálogo.</td></tr>';
        if (cards) cards.innerHTML = '<div class="empty-state"><span>📦</span><strong>No hay aplicaciones disponibles</strong><small>Agrega una aplicación usando el formulario.</small></div>';
        return;
    }
    tbody.innerHTML = APK_CATALOG.map(product => `
        <tr>
            <td><div class="apk-logo-row">${apkLogoMarkup(product)}<div><strong>${escapeHtml(product.name)}</strong><small class="apk-catalog-id">${escapeHtml(product.id)}</small></div></div></td>
            <td><a href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer" class="apk-catalog-url">${escapeHtml(product.url)}</a>${getDowforgeCode(product.url) ? `<small class="apk-dowforge-code">Código Dowforge: ${escapeHtml(getDowforgeCode(product.url))}</small>` : ''}</td>
            <td><div class="apk-catalog-actions"><button class="btn btn-info btn-sm" onclick="editApkProduct('${escapeHtml(product.id)}')">✏️ Editar</button><button class="btn btn-danger btn-sm" onclick="deleteApkProduct('${escapeHtml(product.id)}')">🗑️ Eliminar</button></div></td>
        </tr>`).join('');
    if (cards) cards.innerHTML = APK_CATALOG.map(product => `
        <article class="apk-product-card">
            <div class="apk-product-card-heading"><div class="apk-logo-row">${apkLogoMarkup(product)}<strong>${escapeHtml(product.name)}</strong></div><span>APK</span></div>
            <a class="apk-product-card-url" href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(product.url)}</a>
            ${getDowforgeCode(product.url) ? `<small class="apk-dowforge-code">Código Dowforge: ${escapeHtml(getDowforgeCode(product.url))}</small>` : ''}
            <div class="apk-catalog-actions"><button class="btn btn-info btn-sm" onclick="editApkProduct('${escapeHtml(product.id)}')">✏️ Editar</button><button class="btn btn-danger btn-sm" onclick="deleteApkProduct('${escapeHtml(product.id)}')">🗑️ Eliminar</button></div>
        </article>`).join('');
}

function showApkProductForm(product = null) {
    const form = document.getElementById('apkProductForm');
    form.reset();
    document.getElementById('apkProductIdInput').value = product?.id || '';
    document.getElementById('apkProductNameInput').value = product?.name || '';
    document.getElementById('apkProductUrlInput').value = product?.url || '';
    document.getElementById('apkProductLogoInput').value = product?.logo_url || '';
    document.getElementById('apkProductFormTitle').textContent = product ? 'Editar aplicación' : 'Agregar aplicación';
    document.getElementById('apkProductCancelButton').classList.toggle('hidden', !product);
    if (!product) form.classList.remove('is-editing');
    else form.classList.add('is-editing');
    document.getElementById('apkProductNameInput').focus();
}

function editApkProduct(id) {
    const product = getApkProduct(id);
    if (product) showApkProductForm(product);
}

function cancelApkProductEdit() {
    showApkProductForm();
}

async function saveApkProduct(event) {
    event.preventDefault();
    if (currentUserType !== 'admin') return showToast('Solo el administrador puede editar el catálogo.', 'error');
    const originalId = document.getElementById('apkProductIdInput').value;
    const name = document.getElementById('apkProductNameInput').value.trim();
    const url = document.getElementById('apkProductUrlInput').value.trim();
    const logo_url = document.getElementById('apkProductLogoInput').value.trim();
    const id = originalId || name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!id || !name || !/^https:\/\//i.test(url)) return showToast('Completa el nombre y un enlace HTTPS válido.', 'error');
    if (logo_url && !/^https:\/\//i.test(logo_url)) return showToast('El enlace del logo debe usar HTTPS.', 'error');
    if (!originalId && getApkProduct(id)) return showToast('Ya existe una aplicación con un nombre similar. Edítala desde la lista.', 'error');
    const button = document.querySelector('#apkProductForm button[type="submit"]');
    button.disabled = true;
    try {
        const { error } = await supabaseClient.from('apk_catalog').upsert({ id, name, url, logo_url: logo_url || null, updated_at: new Date().toISOString() });
        if (error) throw error;
        showToast(originalId ? 'Aplicación actualizada.' : 'Aplicación agregada.', 'success');
        document.getElementById('apkProductForm').reset();
        document.getElementById('apkProductForm').classList.remove('is-editing');
        document.getElementById('apkProductIdInput').value = '';
        document.getElementById('apkProductFormTitle').textContent = 'Agregar aplicación';
        document.getElementById('apkProductCancelButton').classList.add('hidden');
        await loadApkCatalog();
        await refreshCodes({ silent: true });
    } catch (error) {
        console.error('Error al guardar aplicación:', error);
        showToast(`No se pudo guardar. Verifica la tabla apk_catalog y permisos: ${error.message}`, 'error');
    } finally {
        button.disabled = false;
    }
}

async function deleteApkProduct(id) {
    if (currentUserType !== 'admin') return showToast('Solo el administrador puede editar el catálogo.', 'error');
    const product = getApkProduct(id);
    if (!product) return;
    const confirmed = confirm(`¿Eliminar ${product.name} del catálogo?\n\nDejará de aparecer al crear códigos. Los enlaces de los códigos que solo tenían esta aplicación dejarán de estar disponibles al reenviarlos.`);
    if (!confirmed) return;
    try {
        const { error } = await supabaseClient.from('apk_catalog').delete().eq('id', id);
        if (error) throw error;
        showToast(`${product.name} fue eliminada del catálogo.`, 'success');
        await loadApkCatalog();
        await refreshCodes({ silent: true });
    } catch (error) {
        console.error('Error al eliminar aplicación:', error);
        showToast(`No se pudo eliminar. Verifica la tabla apk_catalog y permisos: ${error.message}`, 'error');
    }
}

// ==========================================
// GESTIÓN DE CÓDIGOS
// ==========================================

async function refreshCodes({ silent = false } = {}) {
    if (!supabaseClient) {
        showToast('Supabase no está configurado', 'error');
        return;
    }
    
    try {
        let query = supabaseClient
            .from('access_codes')
            .select(`
                *,
                resellers:created_by_reseller (
                    username,
                    full_name
                )
            `);
        
        // Si es revendedor, filtrar solo sus códigos
        if (currentUserType === 'reseller' && currentReseller) {
            query = query.eq('created_by_reseller', currentReseller.id);
        }
        // Si es admin, mostrar todos los códigos (no se aplica filtro)
        
        const { data, error } = await query.order('created_at', { ascending: false });
        
        if (error) throw error;
        
        allCodes = data || [];
        updatePanelAssistantExpiryNotice();

        // === Conteo real de dispositivos por código (tabla code_devices) ===
        try {
            const { data: devices, error: devErr } = await supabaseClient
                .from('code_devices')
                .select('code_id');
            if (!devErr && devices) {
                const counts = {};
                devices.forEach(d => { counts[d.code_id] = (counts[d.code_id] || 0) + 1; });
                allCodes.forEach(c => { c.device_count = counts[c.id] || 0; });
            }
        } catch (e) {
            console.warn('No se pudo cargar code_devices:', e);
        }

        updateStats();
        filterCodes();
        if (!silent) showToast('Lista de códigos actualizada', 'success');
    } catch (error) {
        console.error('Error al cargar códigos:', error);
        showToast('Error al cargar códigos: ' + error.message, 'error');
    }
}

function updateStats() {
    const now = new Date();
    const sevenDaysLater = new Date(now.getTime() + (7 * 24 * 60 * 60 * 1000));
    
    const active = allCodes.filter(c => c.active && new Date(c.expires_at) >= now).length;
    const expiring = allCodes.filter(c => {
        const expDate = new Date(c.expires_at);
        return c.active && expDate >= now && expDate <= sevenDaysLater;
    }).length;
    const expired = allCodes.filter(c => new Date(c.expires_at) < now).length;
    const total = allCodes.length;
    
    document.getElementById('totalActive').textContent = active;
    document.getElementById('expiringSoon').textContent = expiring;
    document.getElementById('totalExpired').textContent = expired;
    document.getElementById('totalCodes').textContent = total;
}

function renderCodes(codes) {
    const tbody = document.getElementById('codesTableBody');
    const cardsContainer = document.getElementById('cardsContainer');
    const resultCount = document.getElementById('codeResultCount');

    if (resultCount) {
        resultCount.textContent = codes.length === allCodes.length
            ? `${codes.length} ${codes.length === 1 ? 'código' : 'códigos'}`
            : `${codes.length} de ${allCodes.length} códigos`; 
    }
    
    if (codes.length === 0) {
        const emptyMessage = allCodes.length ? 'No hay códigos que coincidan con estos filtros.' : 'Aún no hay códigos. Crea uno para comenzar.';
        tbody.innerHTML = `<tr><td colspan="11" class="loading">${emptyMessage}</td></tr>`;
        cardsContainer.innerHTML = `<div class="empty-state"><span>📋</span><strong>${emptyMessage}</strong><small>Prueba ajustando los filtros o crea un código nuevo.</small></div>`;
        return;
    }
    
    // Renderizar tabla (para desktop)
    tbody.innerHTML = codes.map(code => {
        const codeMetadata = splitCodeDescription(code.description);
        const apkProducts = codeMetadata.apkIds.map(getApkProduct).filter(Boolean);
        const apkBadges = apkProducts.length ? apkProducts.map(product => `<span class="apk-badge">${escapeHtml(product.name)}</span>`).join(' ') : '<span class="muted-value">Sin asignar</span>';
        const expiresDate = new Date(code.expires_at);
        const now = new Date();
        const diffMs = expiresDate - now;
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        
        let timeLeftText = '';
        if (diffMs < 0) {
            timeLeftText = 'Expirado';
        } else if (diffHours < 48) {
            timeLeftText = `${diffHours} hora${diffHours !== 1 ? 's' : ''}`;
        } else {
            timeLeftText = `${diffDays} día${diffDays !== 1 ? 's' : ''}`;
        }
        
        // Determinar si alcanzó el límite de dispositivos
        const usedCount = code.used_count || 0;
        const maxUses = code.max_uses;
        const deviceCount = code.device_count || 0;
        const usesLimitReached = maxUses !== null && deviceCount >= maxUses;
        
        let statusBadge = '';
        if (!code.active) {
            statusBadge = '<span class="badge badge-secondary">Inactivo</span>';
        } else if (usesLimitReached) {
            statusBadge = '<span class="badge badge-danger">Límite Alcanzado</span>';
        } else if (diffMs < 0) {
            statusBadge = '<span class="badge badge-danger">Expirado</span>';
        } else if (code.is_demo) {
            statusBadge = '<span class="badge badge-warning">⏰ Demo</span>';
        } else if (diffDays <= 7) {
            statusBadge = '<span class="badge badge-warning">Por Expirar</span>';
        } else {
            statusBadge = '<span class="badge badge-success">Vigente</span>';
        }
        
        // Mostrar dispositivos: "2/3" o "2 (∞)" (ilimitado)
        let usesDisplay = `${deviceCount}`;
        if (maxUses !== null) {
            usesDisplay = `${deviceCount}/${maxUses} 📱`;
            if (usesLimitReached) {
                usesDisplay = `<span style="color: var(--danger); font-weight: bold;">${deviceCount}/${maxUses} ⚠️</span>`;
            }
        } else {
            // Sin límite: mostrar dispositivos registrados
            usesDisplay = `${deviceCount} 📱 <span style="color: var(--text-light); font-size: 0.9em;">(∞)</span>`;
        }
        
        // Determinar quién creó el código
        let createdBy = 'Admin';
        if (code.created_by_reseller && code.resellers) {
            createdBy = escapeHtml(code.resellers.username || code.resellers.full_name || 'Revendedor');
        }
        
        // Formatear número de WhatsApp
        const phoneDisplay = code.phone_number 
            ? `<a href="https://wa.me/${code.phone_number}" target="_blank" style="color: var(--success); text-decoration: none;">${code.phone_number}</a>`
            : '<span style="color: var(--text-light);">-</span>';
        
        // Botón de WhatsApp: solo mostrar si tiene número guardado
        const whatsappButton = code.phone_number 
            ? `<button onclick="sendExistingCodeViaWhatsApp('${escapeHtml(code.code)}', '${code.expires_at}')" class="btn btn-success btn-sm" title="Reenviar por WhatsApp">💬</button>`
            : '';
        
        // Mostrar columna "Creado Por" solo para admins
        const createdByCell = currentUserType === 'admin' ? `<td>${createdBy}</td>` : '';
        
        // Mostrar columna "WhatsApp" para todos
        const phoneCell = `<td>${phoneDisplay}</td>`;
        
        return `
            <tr>
                <td><strong>${escapeHtml(code.code)}</strong></td>
                <td>${escapeHtml(codeMetadata.description || '-')}</td>
                <td>${apkBadges}</td>
                <td>${statusBadge}</td>
                <td>${formatDateTimeSmartLocal(code.expires_at)}</td>
                <td>${timeLeftText}</td>
                <td>${usesDisplay}</td>
                ${createdByCell}
                ${phoneCell}
                <td>
                    <label class="toggle-switch">
                        <input type="checkbox" ${code.active ? 'checked' : ''} 
                               onchange="toggleActive('${code.id}', this.checked)">
                        <span class="toggle-slider"></span>
                    </label>
                </td>
                <td>
                    ${whatsappButton}
                    <button onclick="editCode('${code.id}')" class="btn btn-info btn-sm" title="Editar">✏️</button>
                    <button onclick="extendCode('${code.id}')" class="btn btn-success btn-sm" title="Extender Tiempo">⏰</button>
                    <button onclick="resetDevices('${code.id}')" class="btn btn-warning btn-sm" title="Liberar Dispositivos">📲</button>
                    <button onclick="deleteCode('${code.id}')" class="btn btn-danger btn-sm" title="Eliminar">🗑️</button>
                </td>
            </tr>
        `;
    }).join('');
    
    // Renderizar tarjetas (para móviles)
    cardsContainer.innerHTML = codes.map(code => {
        const codeMetadata = splitCodeDescription(code.description);
        const apkProducts = codeMetadata.apkIds.map(getApkProduct).filter(Boolean);
        const apkBadges = apkProducts.length ? apkProducts.map(product => `<span class="apk-badge">${escapeHtml(product.name)}</span>`).join(' ') : '<span class="muted-value">Sin asignar</span>';
        const expiresDate = new Date(code.expires_at);
        const now = new Date();
        const diffMs = expiresDate - now;
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        
        let timeLeftText = '';
        if (diffMs < 0) {
            timeLeftText = 'Expirado';
        } else if (diffHours < 48) {
            timeLeftText = `${diffHours} hora${diffHours !== 1 ? 's' : ''}`;
        } else {
            timeLeftText = `${diffDays} día${diffDays !== 1 ? 's' : ''}`;
        }
        
        // Determinar si alcanzó el límite de dispositivos
        const usedCount = code.used_count || 0;
        const maxUses = code.max_uses;
        const deviceCount = code.device_count || 0;
        const usesLimitReached = maxUses !== null && deviceCount >= maxUses;
        
        let statusBadge = '';
        if (!code.active) {
            statusBadge = '<span class="badge badge-secondary">Inactivo</span>';
        } else if (usesLimitReached) {
            statusBadge = '<span class="badge badge-danger">Límite Alcanzado</span>';
        } else if (diffMs < 0) {
            statusBadge = '<span class="badge badge-danger">Expirado</span>';
        } else if (code.is_demo) {
            statusBadge = '<span class="badge badge-warning">⏰ Demo</span>';
        } else if (diffDays <= 7) {
            statusBadge = '<span class="badge badge-warning">Por Expirar</span>';
        } else {
            statusBadge = '<span class="badge badge-success">Vigente</span>';
        }
        
        // Mostrar dispositivos: "2/3" o "2" (ilimitado)
        let usesDisplay = `${deviceCount} 📱`;
        if (maxUses !== null) {
            usesDisplay = `${deviceCount}/${maxUses} 📱`;
        }
        
        // Determinar quién creó el código (para tarjetas)
        let createdBy = 'Admin';
        if (code.created_by_reseller && code.resellers) {
            createdBy = escapeHtml(code.resellers.username || code.resellers.full_name || 'Revendedor');
        }
        
        // Formatear número de WhatsApp para tarjetas
        const phoneDisplayCard = code.phone_number 
            ? `<a href="https://wa.me/${code.phone_number}" target="_blank" style="color: var(--success); text-decoration: none;">${code.phone_number}</a>`
            : '<span style="color: var(--text-light);">-</span>';
        
        // Botón de WhatsApp: solo mostrar si tiene número guardado
        const whatsappButtonCard = code.phone_number 
            ? `<button onclick="sendExistingCodeViaWhatsApp('${escapeHtml(code.code)}', '${code.expires_at}')" class="btn btn-success btn-sm" title="Reenviar por WhatsApp">💬</button>`
            : '';
        
        // Mostrar "Creado Por" solo para admins
        const createdByRow = currentUserType === 'admin' ? `
            <div class="code-card-row">
                <span class="code-card-label">Creado Por:</span>
                <span class="code-card-value">${createdBy}</span>
            </div>
        ` : '';
        
        return `
            <div class="code-card">
                <div class="code-card-header">
                    <div class="code-card-title">${escapeHtml(code.code)}</div>
                    ${statusBadge}
                </div>
                <div class="code-card-body">
                    <div class="code-card-row">
                        <span class="code-card-label">Descripción:</span>
                        <span class="code-card-value">${escapeHtml(codeMetadata.description || '-')}</span>
                    </div>
                    <div class="code-card-row">
                        <span class="code-card-label">APK:</span>
                        <span class="code-card-value">${apkBadges}</span>
                    </div>
                    <div class="code-card-row">
                        <span class="code-card-label">Expira:</span>
                        <span class="code-card-value">${formatDateTimeSmartLocal(code.expires_at)}</span>
                    </div>
                    <div class="code-card-row">
                        <span class="code-card-label">Tiempo restante:</span>
                        <span class="code-card-value">${timeLeftText}</span>
                    </div>
                    <div class="code-card-row">
                        <span class="code-card-label">Usos:</span>
                        <span class="code-card-value${usesLimitReached ? ' text-danger' : ''}">${usesDisplay}</span>
                    </div>
                    ${createdByRow}
                    <div class="code-card-row">
                        <span class="code-card-label">WhatsApp:</span>
                        <span class="code-card-value">${phoneDisplayCard}</span>
                    </div>
                </div>
                <div class="code-card-footer">
                    <div class="code-card-toggle">
                        <span class="code-card-toggle-label">Activo:</span>
                        <label class="toggle-switch">
                            <input type="checkbox" ${code.active ? 'checked' : ''} 
                                   onchange="toggleActive('${code.id}', this.checked)">
                            <span class="toggle-slider"></span>
                        </label>
                    </div>
                    <div class="code-card-actions">
                        ${whatsappButtonCard}
                        <button onclick="editCode('${code.id}')" class="btn btn-info btn-sm">✏️</button>
                        <button onclick="extendCode('${code.id}')" class="btn btn-success btn-sm">⏰</button>
                        <button onclick="resetDevices('${code.id}')" class="btn btn-warning btn-sm" title="Liberar Dispositivos">📲</button>
                        <button onclick="deleteCode('${code.id}')" class="btn btn-danger btn-sm">🗑️</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function filterCodes() {
    const searchTerm = document.getElementById('searchCode').value.toLowerCase();
    const statusFilter = document.getElementById('filterStatus').value;
    const apkFilter = document.getElementById('filterApk').value;
    const resellerFilter = document.getElementById('filterReseller')?.value || 'all';
    const now = new Date();
    const sevenDaysLater = new Date(now.getTime() + (7 * 24 * 60 * 60 * 1000));
    
    let filtered = allCodes.filter(code => {
        // Filtro de búsqueda
        const codeMetadata = splitCodeDescription(code.description);
        const apkSearchNames = codeMetadata.apkIds.map(getApkProduct).filter(Boolean).map(product => product.name.toLowerCase()).join(' ');
        const matchesSearch = code.code.toLowerCase().includes(searchTerm) ||
                            codeMetadata.description.toLowerCase().includes(searchTerm) ||
                            apkSearchNames.includes(searchTerm);
        const matchesApk = apkFilter === 'all' || codeMetadata.apkIds.includes(apkFilter);
        const matchesReseller = resellerFilter === 'all' || code.created_by_reseller === resellerFilter;
        const expDate = new Date(code.expires_at);
        let matchesStatus = true;

        if (statusFilter === 'active') {
            matchesStatus = code.active && expDate >= now;
        } else if (statusFilter === 'expiring') {
            matchesStatus = code.active && expDate >= now && expDate <= sevenDaysLater;
        } else if (statusFilter === 'expired') {
            matchesStatus = expDate < now;
        } else if (statusFilter === 'inactive') {
            matchesStatus = !code.active;
        }

        return matchesSearch && matchesApk && matchesReseller && matchesStatus;
    });
    
    renderCodes(filtered);
}

function resetCodeFilters() {
    document.getElementById('searchCode').value = '';
    document.getElementById('filterApk').value = 'all';
    document.getElementById('filterStatus').value = 'all';
    const resellerFilter = document.getElementById('filterReseller');
    if (resellerFilter) resellerFilter.value = 'all';
    filterCodes();
}

// ==========================================
// OPERACIONES CRUD
// ==========================================

// Función para generar código aleatorio de 6 dígitos
function generateRandomCode() {
    // Generar un número aleatorio de 6 dígitos (100000 a 999999)
    const randomCode = Math.floor(100000 + Math.random() * 900000).toString();
    const codeInput = document.getElementById('codeInput');
    codeInput.value = randomCode;
    
    // Disparar el evento de cambio para actualizar la vista previa
    codeInput.dispatchEvent(new Event('input'));
    
    console.log('🔑 [DEBUG] Código aleatorio generado:', randomCode);
    
    // Efecto visual opcional
    codeInput.style.backgroundColor = '#e8f5e9';
    setTimeout(() => {
        codeInput.style.backgroundColor = '';
    }, 500);
}

function showAddCodeModal() {
    document.getElementById('modalTitle').textContent = 'Nuevo Código';
    document.getElementById('codeForm').reset();
    document.getElementById('codeId').value = '';
    setSelectedApkIds([]);
    document.getElementById('activeInput').checked = true;
    
    // Establecer 6 meses por defecto
    document.getElementById('monthsInput').value = '6';
    updateExpiryFromMonths();
    
    // Establecer límite de dispositivos por defecto (5 dispositivos)
    document.getElementById('maxUsesInput').value = '5';
    
    document.getElementById('codeForm').classList.remove('is-editing');
    
    // 🆕 Limpiar marcador de demo y estilos
    const expiresInput = document.getElementById('expiresInput');
    expiresInput.removeAttribute('data-is-demo');
    expiresInput.style.border = '';
    expiresInput.style.backgroundColor = '';
    
    // 🆕 Generar código automáticamente al crear nuevo
    generateRandomCode();
    
    updateCodePreview();
    
    document.getElementById('codeModal').classList.remove('hidden');
}

function editCode(id) {
    const code = allCodes.find(c => c.id === id);
    if (!code) return;
    
    // Convertir la fecha UTC a zona horaria local
    const utcDate = new Date(code.expires_at);
    const localDateString = formatDateTimeForInput(utcDate);
    const codeMetadata = splitCodeDescription(code.description);
    
    document.getElementById('modalTitle').textContent = 'Editar Código';
    document.getElementById('codeForm').classList.add('is-editing');
    document.getElementById('codeId').value = code.id;
    document.getElementById('codeInput').value = code.code;
    document.getElementById('descriptionInput').value = codeMetadata.description;
    setSelectedApkIds(codeMetadata.apkIds);
    document.getElementById('maxUsesInput').value = code.max_uses || '';
    
    // Configurar el hidden input con la fecha actual
    document.getElementById('expiresInput').value = localDateString;
    
    // Calcular cuántos meses faltan aproximadamente
    const now = new Date();
    const monthsDiff = Math.round((utcDate - now) / (1000 * 60 * 60 * 24 * 30));
    
    // Configurar el selector de meses
    if (monthsDiff >= 1 && monthsDiff <= 12) {
        document.getElementById('monthsInput').value = monthsDiff.toString();
    } else {
        document.getElementById('monthsInput').value = '6'; // valor por defecto
    }
    
    // Mostrar la fecha en el campo de solo lectura
    document.getElementById('expiresDisplay').value = formatDateTimeForDisplay(utcDate);
    
    const expiresInput = document.getElementById('expiresInput');
    if (code.is_demo) {
        expiresInput.setAttribute('data-is-demo', 'true');
        expiresInput.style.border = '2px solid #f59e0b';
        expiresInput.style.backgroundColor = '#fffbeb';
    } else {
        expiresInput.removeAttribute('data-is-demo');
        expiresInput.style.border = '';
        expiresInput.style.backgroundColor = '';
    }
    document.getElementById('activeInput').checked = code.active;
    
    // 🆕 Cargar número de WhatsApp con detección de código de país
    if (code.phone_number) {
        const phoneInput = document.getElementById('phoneInput');
        const countrySelect = document.getElementById('countryCodeSelect');
        
        let phoneNumber = code.phone_number.trim();
        let countryCode = '+51'; // Por defecto Perú
        let numberWithoutCode = phoneNumber;
        
        // Detectar código de país en el número guardado
        for (const code of Object.keys(phonePatterns)) {
            if (phoneNumber.startsWith(code)) {
                countryCode = code;
                numberWithoutCode = phoneNumber.substring(code.length);
                break;
            }
        }
        
        countrySelect.value = countryCode;
        phoneInput.value = numberWithoutCode;
        
        console.log(`📱 [EDIT] Cargado teléfono: ${countryCode} ${numberWithoutCode}`);
    } else {
        document.getElementById('phoneInput').value = '';
        document.getElementById('countryCodeSelect').value = '+51';
    }
    
    updateCodePreview();
    
    document.getElementById('codeModal').classList.remove('hidden');
}

function closeModal() {
    document.getElementById('codeModal').classList.add('hidden');
}

// ==========================================
// DETECCIÓN Y FORMATEO DE NÚMEROS DE TELÉFONO
// ==========================================

// Diccionario de patrones de números por país
const phonePatterns = {
    '+51': { regex: /^9\d{8}$/, length: 9, name: 'Perú' },           // Perú: 9 dígitos comenzando con 9
    '+52': { regex: /^[1-9]\d{9}$/, length: 10, name: 'México' },    // México: 10 dígitos
    '+57': { regex: /^3\d{9}$/, length: 10, name: 'Colombia' },      // Colombia: 10 dígitos comenzando con 3
    '+54': { regex: /^9?\d{9,10}$/, length: [10, 11], name: 'Argentina' }, // Argentina: 10-11 dígitos
    '+56': { regex: /^9\d{8}$/, length: 9, name: 'Chile' },          // Chile: 9 dígitos comenzando con 9
    '+593': { regex: /^9\d{8}$/, length: 9, name: 'Ecuador' },       // Ecuador: 9 dígitos comenzando con 9
    '+58': { regex: /^4\d{9}$/, length: 10, name: 'Venezuela' },     // Venezuela: 10 dígitos comenzando con 4
    '+591': { regex: /^[67]\d{7}$/, length: 8, name: 'Bolivia' },    // Bolivia: 8 dígitos comenzando con 6 o 7
    '+595': { regex: /^9\d{8}$/, length: 9, name: 'Paraguay' },      // Paraguay: 9 dígitos comenzando con 9
    '+598': { regex: /^9\d{7}$/, length: 8, name: 'Uruguay' },       // Uruguay: 8 dígitos comenzando con 9
    '+34': { regex: /^[6-7]\d{8}$/, length: 9, name: 'España' },     // España: 9 dígitos comenzando con 6 o 7
    '+1': { regex: /^\d{10}$/, length: 10, name: 'USA' }             // USA: 10 dígitos
};

// Detectar país automáticamente mientras el usuario escribe
function autoDetectCountry() {
    const input = document.getElementById('phoneInput');
    const select = document.getElementById('countryCodeSelect');
    
    if (!input || !select) return;
    
    // Limpiar el número: quitar espacios, guiones, paréntesis, signos +
    let cleanNumber = input.value.replace(/[\s\-\(\)\+]/g, '');
    
    // Si el número está vacío, no hacer nada
    if (cleanNumber.length < 3) return;
    
    // Intentar detectar el país
    for (const [code, pattern] of Object.entries(phonePatterns)) {
        if (pattern.regex.test(cleanNumber)) {
            select.value = code;
            console.log(`📱 [AUTO-DETECT] Detectado ${pattern.name} (${code}) para: ${cleanNumber}`);
            return;
        }
    }
}

// Formatear número al salir del campo (blur)
function formatPhoneNumber() {
    const input = document.getElementById('phoneInput');
    const select = document.getElementById('countryCodeSelect');
    
    if (!input || !select) return;
    
    let cleanNumber = input.value.replace(/[\s\-\(\)\+]/g, '');
    
    if (cleanNumber.length === 0) return;
    
    // Si el número ya tiene código de país, extraerlo
    for (const code of Object.keys(phonePatterns)) {
        const codeDigits = code.replace('+', '');
        if (cleanNumber.startsWith(codeDigits)) {
            cleanNumber = cleanNumber.substring(codeDigits.length);
            select.value = code;
            break;
        }
    }
    
    // Actualizar el input solo con el número sin código
    input.value = cleanNumber;
    
    console.log(`📱 [FORMAT] Número formateado: ${select.value} ${cleanNumber}`);
}

// Actualizar formato cuando se cambia el selector de país manualmente
function updatePhoneFormat() {
    const select = document.getElementById('countryCodeSelect');
    const input = document.getElementById('phoneInput');
    
    if (select && input) {
        console.log(`📱 [MANUAL] País cambiado a: ${select.value}`);
    }
}

// Obtener número completo con código de país
function getFullPhoneNumber() {
    const input = document.getElementById('phoneInput');
    const select = document.getElementById('countryCodeSelect');
    
    if (!input || !select) return '';
    
    const cleanNumber = input.value.replace(/[\s\-\(\)\+]/g, '');
    
    if (cleanNumber.length === 0) return '';
    
    return `${select.value}${cleanNumber}`;
}

// ==========================================
// FUNCIONES PARA REVENDEDORES (duplicadas para el otro formulario)
// ==========================================

function autoDetectResellerCountry() {
    const input = document.getElementById('resellerPhone');
    const select = document.getElementById('resellerCountryCodeSelect');
    
    if (!input || !select) return;
    
    let cleanNumber = input.value.replace(/[\s\-\(\)\+]/g, '');
    
    if (cleanNumber.length < 3) return;
    
    for (const [code, pattern] of Object.entries(phonePatterns)) {
        if (pattern.regex.test(cleanNumber)) {
            select.value = code;
            console.log(`📱 [AUTO-DETECT RESELLER] Detectado ${pattern.name} (${code})`);
            return;
        }
    }
}

function formatResellerPhoneNumber() {
    const input = document.getElementById('resellerPhone');
    const select = document.getElementById('resellerCountryCodeSelect');
    
    if (!input || !select) return;
    
    let cleanNumber = input.value.replace(/[\s\-\(\)\+]/g, '');
    
    if (cleanNumber.length === 0) return;
    
    for (const code of Object.keys(phonePatterns)) {
        const codeDigits = code.replace('+', '');
        if (cleanNumber.startsWith(codeDigits)) {
            cleanNumber = cleanNumber.substring(codeDigits.length);
            select.value = code;
            break;
        }
    }
    
    input.value = cleanNumber;
}

function updateResellerPhoneFormat() {
    const select = document.getElementById('resellerCountryCodeSelect');
    if (select) {
        console.log(`📱 [MANUAL RESELLER] País cambiado a: ${select.value}`);
    }
}

function getFullResellerPhoneNumber() {
    const input = document.getElementById('resellerPhone');
    const select = document.getElementById('resellerCountryCodeSelect');
    
    if (!input || !select) return '';
    
    const cleanNumber = input.value.replace(/[\s\-\(\)\+]/g, '');
    
    if (cleanNumber.length === 0) return '';
    
    return `${select.value}${cleanNumber}`;
}

async function handleSaveCode(e) {
    e.preventDefault();
    
    const id = document.getElementById('codeId').value;
    const code = document.getElementById('codeInput').value.trim();
    const description = document.getElementById('descriptionInput').value.trim();
    const apkProductIds = getSelectedApkIds();
    const maxUsesInput = document.getElementById('maxUsesInput').value.trim();
    const expires_at_input = document.getElementById('expiresInput').value;
    const active = document.getElementById('activeInput').checked;
    
    // 🆕 Obtener número completo con código de país
    const phone = getFullPhoneNumber();
    
    // 🆕 Detectar si es un código demo (5 horas)
    const expiresInput = document.getElementById('expiresInput');
    const isDemo = expiresInput.getAttribute('data-is-demo') === 'true';
    
    console.log('📱 [DEBUG] Número completo con código de país:', phone);
    console.log('⏱️ [DEBUG] Es demo:', isDemo);
    
    // 🆕 Si es revendedor y NO es demo, verificar créditos antes de crear
    if (currentUserType === 'reseller' && !id && !isDemo) {
        if (currentReseller.credits < 1) {
            showToast('No tienes créditos suficientes. Usa "Crear Demo" para códigos de prueba sin consumir créditos.', 'error');
            return;
        }
    }
    
    // ✅ Validar campos obligatorios
    if (!code) {
        showToast('El código PIN es obligatorio', 'error');
        return;
    }
    
    if (!description) {
        showToast('El nombre del cliente es obligatorio', 'error');
        return;
    }
    
    if (!phone) {
        showToast('El número de WhatsApp es obligatorio', 'error');
        return;
    }
    
    if (!expires_at_input) {
        showToast('La duración de validez es obligatoria', 'error');
        return;
    }

    if (!id && apkProductIds.length === 0) {
        showToast('Selecciona al menos una aplicación para el cliente.', 'error');
        document.getElementById('apkProductOptions')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }
    
    // Validar max_uses (ahora es obligatorio)
    let max_uses = null;
    if (maxUsesInput === '') {
        showToast('El límite de dispositivos es obligatorio', 'error');
        return;
    }
    
    const parsedMaxUses = parseInt(maxUsesInput);
    if (isNaN(parsedMaxUses) || parsedMaxUses < 1) {
        showToast('El límite de dispositivos debe ser un número positivo', 'error');
        return;
    }
    max_uses = parsedMaxUses;
    
    // 🆕 Validar número de WhatsApp
    const cleanPhone = phone.trim().replace(/[^\d+]/g, '');
    console.log('📱 [DEBUG] Número limpio:', cleanPhone);
    console.log('📱 [DEBUG] Longitud del número:', cleanPhone.length);
    
    if (cleanPhone.length < 10) {
        showToast('❌ Número de WhatsApp inválido. Debe tener al menos 10 dígitos.', 'error');
        return;
    }
    
    const phone_number = cleanPhone;
    console.log('📱 [DEBUG] Número validado para guardar:', phone_number);
    
    try {
        // ==============================
        // 🔥 FIX REAL (PERÚ -> UTC)
        // ==============================
        const [datePart, timePart] = expires_at_input.split("T");
        const [year, month, day] = datePart.split("-").map(Number);
        const [hour, minute] = timePart.split(":").map(Number);
        
        // Crear fecha como si fuera PERÚ (UTC-5)
        const utcDate = new Date(Date.UTC(year, month - 1, day, hour + 5, minute));
        const expires_at = utcDate.toISOString();
        
        console.log("Hora ingresada Perú:", expires_at_input);
        console.log("Guardado correcto UTC:", expires_at);
        console.log("Verificación Perú:", utcDate.toLocaleString("es-PE", { timeZone: "America/Lima" }));
        
        const codeData = {
            code,
            description: storeCodeDescription(description, apkProductIds),
            max_uses: max_uses,
            expires_at,
            active,
            phone_number: phone_number, // 🆕 Guardar número de WhatsApp (obligatorio)
            is_demo: isDemo // 🆕 Indicar si es demo (no consume créditos)
        };
        
        console.log('💾 [DEBUG] Datos a guardar en Supabase:', JSON.stringify(codeData, null, 2));
        console.log('💾 [DEBUG] phone_number es:', typeof phone_number, phone_number);
        console.log('💾 [DEBUG] is_demo es:', isDemo);
        
        // Si es revendedor, agregar su ID
        if (currentUserType === 'reseller' && currentReseller) {
            codeData.created_by_reseller = currentReseller.id;
            console.log('👤 [DEBUG] Agregado created_by_reseller:', currentReseller.id);
        }
        
        console.log('💾 [DEBUG] Datos FINALES a guardar:', JSON.stringify(codeData, null, 2));
        
        if (id) {
            console.log('📝 [DEBUG] Actualizando código existente, ID:', id);
            const { data: updatedData, error } = await supabaseClient
                .from('access_codes')
                .update(codeData)
                .eq('id', id)
                .select()
                .single();
            
            if (error) {
                console.error('❌ [DEBUG] Error en UPDATE:', error);
                throw error;
            }
            console.log('✅ [DEBUG] Código actualizado, respuesta:', updatedData);
            console.log('✅ [DEBUG] phone_number en respuesta:', updatedData?.phone_number);
            showToast('Código actualizado correctamente', 'success');
        } else {
            console.log('🆕 [DEBUG] Creando nuevo código');
            const { data: insertedCode, error } = await supabaseClient
                .from('access_codes')
                .insert([codeData])
                .select()
                .single();
            
            if (error) {
                console.error('❌ [DEBUG] Error al insertar:', error);
                console.error('❌ [DEBUG] Error completo:', JSON.stringify(error, null, 2));
                throw error;
            }
            
            console.log('✅ [DEBUG] Código creado correctamente:', insertedCode);
            console.log('✅ [DEBUG] phone_number guardado:', insertedCode?.phone_number);
            console.log('✅ [DEBUG] Todos los campos:', JSON.stringify(insertedCode, null, 2));
            
            // 🆕 Si es revendedor Y NO es demo, descontar crédito MANUALMENTE
            if (currentUserType === 'reseller' && !isDemo) {
                console.log('💰 [DEBUG] Descontando 1 crédito del revendedor...');
                console.log('💰 [DEBUG] ID revendedor:', currentReseller.id);
                console.log('💰 [DEBUG] Créditos antes:', currentReseller.credits);
                
                try {
                    const { data: updatedReseller, error: creditError } = await supabaseClient
                        .from('resellers')
                        .update({ 
                            credits: currentReseller.credits - 1,
                            total_credits_used: (currentReseller.total_credits_used || 0) + 1,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', currentReseller.id)
                        .select();
                    
                    console.log('💰 [DEBUG] Respuesta del UPDATE:', updatedReseller);
                    
                    if (creditError) {
                        console.error('❌ [DEBUG] Error al descontar crédito:', creditError);
                        showToast('⚠️ Código creado pero hubo error al descontar crédito', 'warning');
                    } else if (updatedReseller && updatedReseller.length > 0) {
                        console.log('✅ [DEBUG] Crédito descontado. Créditos restantes:', updatedReseller[0].credits);
                    } else {
                        console.warn('⚠️ [DEBUG] UPDATE ejecutado pero no devolvió filas. Puede ser problema de RLS.');
                        showToast('⚠️ Posible error con políticas de seguridad. Verifica créditos manualmente.', 'warning');
                    }
                } catch (creditErr) {
                    console.error('❌ [DEBUG] Excepción al descontar crédito:', creditErr);
                }
            } else if (currentUserType === 'reseller' && isDemo) {
                console.log('⏱️ [DEBUG] Es demo, NO se descuenta crédito');
            }
            
            // 🆕 Mensajes específicos para revendedores
            if (currentUserType === 'reseller') {
                if (isDemo) {
                    showToast(`Demo para ${apkProductIds.length} aplicación${apkProductIds.length === 1 ? '' : 'es'} creado. No se descontaron créditos.`, 'success');
                } else {
                    showToast(`Código para ${apkProductIds.length} aplicación${apkProductIds.length === 1 ? '' : 'es'} creado. Se descontó 1 crédito.`, 'success');
                    // Recargar datos del revendedor para actualizar créditos
                    await loginAsReseller(currentReseller.id);
                }
            } else {
                showToast(`Código para ${apkProductIds.length} aplicación${apkProductIds.length === 1 ? '' : 'es'} creado correctamente.`, 'success');
            }
            
            // Limpiar marcador de demo después de guardar
            expiresInput.removeAttribute('data-is-demo');
            expiresInput.style.border = '';
            expiresInput.style.backgroundColor = '';
        }
        
        closeModal();
        await refreshCodes({ silent: true });
        
        // 🆕 Siempre abrir WhatsApp al guardar (crear o editar)
        if (phone_number) {
            console.log('📱 [DEBUG] Abriendo WhatsApp con número:', phone_number);
            sendCodeViaWhatsApp(code, phone_number, expires_at, apkProductIds);
        }
    } catch (error) {
        console.error('❌ [DEBUG] Error al guardar código:', error);
        console.error('❌ [DEBUG] Detalles del error:', error.message, error.details, error.hint);
        showToast('Error: ' + error.message, 'error');
    }
}

async function toggleActive(id, active) {
    try {
        const { error } = await supabaseClient
            .from('access_codes')
            .update({ active })
            .eq('id', id);
        
        if (error) throw error;
        
        showToast(`Código ${active ? 'activado' : 'desactivado'}`, 'success');
        refreshCodes();
    } catch (error) {
        console.error('Error al cambiar estado:', error);
        showToast('Error al cambiar estado', 'error');
    }
}

async function deleteCode(id) {
    if (!confirm('¿Estás seguro de eliminar este código? Esta acción no se puede deshacer.')) {
        return;
    }
    
    try {
        const { error } = await supabaseClient
            .from('access_codes')
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        
        showToast('Código eliminado correctamente', 'success');
        refreshCodes();
    } catch (error) {
        console.error('Error al eliminar código:', error);
        showToast('Error al eliminar: ' + error.message, 'error');
    }
}

// Libera (borra) los dispositivos registrados de un código, para que pueda
// usarse en dispositivos nuevos sin superar el limite.
async function resetDevices(id) {
    if (!confirm('¿Liberar los dispositivos de este código? Los dispositivos actuales perderán el acceso y el código quedará libre para registrarse en dispositivos nuevos.')) {
        return;
    }
    try {
        const { error } = await supabaseClient
            .from('code_devices')
            .delete()
            .eq('code_id', id);

        if (error) throw error;

        showToast('Dispositivos liberados correctamente', 'success');
        refreshCodes();
    } catch (error) {
        console.error('Error al liberar dispositivos:', error);
        showToast('Error al liberar dispositivos: ' + error.message, 'error');
    }
}

async function extendCode(id) {
    const days = prompt('¿Cuántos días deseas extender el código?', '30');
    if (!days || isNaN(days) || parseInt(days) <= 0) {
        return;
    }
    
    try {
        const code = allCodes.find(c => c.id === id);
        if (!code) return;
        
        const currentExpiry = new Date(code.expires_at);
        currentExpiry.setDate(currentExpiry.getDate() + parseInt(days));
        
        const { error } = await supabaseClient
            .from('access_codes')
            .update({ expires_at: formatDateForInput(currentExpiry) })
            .eq('id', id);
        
        if (error) throw error;
        
        showToast(`Código extendido por ${days} días`, 'success');
        refreshCodes();
    } catch (error) {
        console.error('Error al extender código:', error);
        showToast('Error al extender: ' + error.message, 'error');
    }
}

// ==========================================
// UTILIDADES
// ==========================================

function updateExpiryFromMonths() {
    const months = document.getElementById('monthsInput').value;
    if (months && !isNaN(months) && parseInt(months) > 0) {
        const futureDate = new Date();
        futureDate.setMonth(futureDate.getMonth() + parseInt(months));
        
        // Actualizar el campo hidden para el envío del formulario
        document.getElementById('expiresInput').value = formatDateTimeForInput(futureDate);
        
        // Mostrar la fecha calculada en formato legible
        const expiresDisplay = document.getElementById('expiresDisplay');
        expiresDisplay.value = formatDateTimeForDisplay(futureDate);
        
        clearDemoIndicator();
        updateCodePreview();
        
        console.log(`📅 [DEBUG] Expiración configurada a ${months} mes(es):`, futureDate);
    }
}

// Función auxiliar para formatear la fecha en formato legible
function formatDateTimeForDisplay(date) {
    const options = { 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Lima'
    };
    return date.toLocaleString('es-PE', options);
}

function updateExpiryFromDays() {
    const days = document.getElementById('daysInput').value;
    if (days && !isNaN(days) && parseInt(days) > 0) {
        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + parseInt(days));
        document.getElementById('expiresInput').value = formatDateForInput(futureDate);
        clearDemoIndicator();
        updateCodePreview();
    }
}

function updateExpiryFromDemo() {
    const timeType = document.getElementById('demoTimeType').value;
    const timeValue = document.getElementById('demoTimeValue').value;
    
    if (!timeValue || isNaN(timeValue) || parseInt(timeValue) <= 0) {
        return;
    }
    
    // Usar fecha/hora actual local del sistema
    const futureDate = new Date();
    const value = parseInt(timeValue);
    
    if (timeType === 'hours') {
        futureDate.setHours(futureDate.getHours() + value);
    } else if (timeType === 'days') {
        futureDate.setDate(futureDate.getDate() + value);
    } else if (timeType === 'weeks') {
        futureDate.setDate(futureDate.getDate() + (value * 7));
    } else if (timeType === 'months') {
        futureDate.setMonth(futureDate.getMonth() + value);
    }
    
    document.getElementById('expiresInput').value = formatDateTimeForInput(futureDate);
    updateCodePreview();
}

// 🆕 Función para crear demo de 5 horas (no consume créditos)
function createDemo5Hours() {
    // Configurar fecha de expiración a 5 horas desde ahora
    const futureDate = new Date();
    futureDate.setHours(futureDate.getHours() + 5);
    
    // Actualizar el campo hidden
    document.getElementById('expiresInput').value = formatDateTimeForInput(futureDate);
    
    // Resetear el selector de meses ya que esto es un caso especial
    document.getElementById('monthsInput').value = '';
    
    // Mostrar la fecha en el campo de solo lectura
    document.getElementById('expiresDisplay').value = formatDateTimeForDisplay(futureDate);
    
    // Marcar visualmente que es un demo
    const expiresInput = document.getElementById('expiresInput');
    expiresInput.style.border = '2px solid #f59e0b';
    expiresInput.style.backgroundColor = '#fffbeb';
    updateCodePreview();
    
    // Agregar atributo para identificar que es demo (se usará al guardar)
    expiresInput.setAttribute('data-is-demo', 'true');
    
    showToast('⏱️ Configurado como Demo de 5 horas (NO consume créditos)', 'info');
}

function formatDateTimeForInput(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
}

async function testConnection() {
    if (!supabaseClient) {
        showToast('Supabase no está configurado', 'error');
        return;
    }
    
    try {
        const { data, error } = await supabaseClient
            .from('access_codes')
            .select('count');
        
        if (error) throw error;
        
        showToast('✅ Conexión exitosa con Supabase', 'success');
    } catch (error) {
        console.error('Error de conexión:', error);
        showToast('❌ Error de conexión: ' + error.message, 'error');
    }
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.remove('hidden');
    
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-ES', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
    });
}

function formatDateTimeSmart(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = date - now;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    
    // Si expira en menos de 48 horas, mostrar fecha y hora
    if (diffHours < 48 && diffHours >= 0) {
        return date.toLocaleString('es-ES', { 
            month: 'short', 
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }
    
    // De lo contrario, solo fecha
    return date.toLocaleDateString('es-ES', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
    });
}

function formatDateTimeSmartLocal(dateString) {
    const date = new Date(dateString);

    return date.toLocaleString('es-PE', {
        timeZone: 'America/Lima',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
}

function formatDateForInput(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text ? text.replace(/[&<>"']/g, m => map[m]) : '';
}


// ==========================================
// SISTEMA DE REVENDEDORES
// ==========================================

let allResellers = [];
let currentUserData = null;

// Agregar event listeners para formularios de revendedores
document.addEventListener('DOMContentLoaded', function() {
    // Event listeners existentes...
    const resellerForm = document.getElementById('resellerForm');
    const creditsForm = document.getElementById('creditsForm');
    
    if (resellerForm) {
        resellerForm.addEventListener('submit', handleSaveReseller);
    }
    if (creditsForm) {
        creditsForm.addEventListener('submit', handleManageCredits);
    }
});

// Actualizar UI según el rol del usuario
function updateUIByRole() {
    console.log('🔧 updateUIByRole() - Tipo de usuario:', currentUserType);
    
    if (currentUserType === 'admin') {
        console.log('✅ Mostrando elementos de ADMIN');
        
        // Agregar clase admin al body
        document.body.classList.add('admin');
        document.body.classList.remove('reseller');
        
        // Mostrar filtro por revendedor en códigos
        const filterReseller = document.getElementById('filterReseller');
        const createdByHeader = document.getElementById('createdByHeader');
        if (filterReseller) filterReseller.style.display = 'block';
        if (createdByHeader) createdByHeader.style.display = 'table-cell';
        
        // Ocultar elementos de créditos para revendedores
        const sidebarCredits = document.getElementById('sidebarCredits');
        const topbarCredits = document.getElementById('topbarCredits');
        const resellerBanner = document.getElementById('resellerCreditsBanner');
        
        if (sidebarCredits) sidebarCredits.style.display = 'none';
        if (topbarCredits) topbarCredits.style.display = 'none';
        if (resellerBanner) resellerBanner.style.display = 'none';
        
        // Mostrar menú de Notificaciones (solo admin)
        const notifNav = document.getElementById('sidebarNotifNav');
        if (notifNav) notifNav.style.display = 'flex';
        const apkCatalogNav = document.getElementById('sidebarApkCatalogNav');
        if (apkCatalogNav) apkCatalogNav.style.display = 'flex';
        
    } else if (currentUserType === 'reseller') {
        console.log('✅ Mostrando elementos de REVENDEDOR');
        
        // Agregar clase reseller al body
        document.body.classList.add('reseller');
        document.body.classList.remove('admin');
        
        // Ocultar filtro por revendedor
        const filterReseller = document.getElementById('filterReseller');
        const createdByHeader = document.getElementById('createdByHeader');
        if (filterReseller) filterReseller.style.display = 'none';
        if (createdByHeader) createdByHeader.style.display = 'none';
        
        // Mostrar créditos en sidebar
        const sidebarCredits = document.getElementById('sidebarCredits');
        if (sidebarCredits) {
            sidebarCredits.style.display = 'block';
            const sidebarCreditsAmount = document.getElementById('sidebarCreditsAmount');
            if (sidebarCreditsAmount) sidebarCreditsAmount.textContent = currentReseller.credits || 0;
        }
        
        // Mostrar créditos en topbar
        const topbarCredits = document.getElementById('topbarCredits');
        if (topbarCredits) {
            topbarCredits.style.display = 'block';
            const topbarCreditsAmount = document.getElementById('topbarCreditsAmount');
            if (topbarCreditsAmount) topbarCreditsAmount.textContent = currentReseller.credits || 0;
        }
        
        // Mostrar banner de créditos
        const resellerBanner = document.getElementById('resellerCreditsBanner');
        if (resellerBanner) {
            resellerBanner.style.display = 'block';
            const userCreditsDisplay = document.getElementById('userCreditsDisplay');
            if (userCreditsDisplay) userCreditsDisplay.textContent = currentReseller.credits || 0;
        }

        // Ocultar menú de Notificaciones (solo admin puede enviar)
        const notifNav = document.getElementById('sidebarNotifNav');
        if (notifNav) notifNav.style.display = 'none';
        const apkCatalogNav = document.getElementById('sidebarApkCatalogNav');
        if (apkCatalogNav) apkCatalogNav.style.display = 'none';
    }
    
    console.log('✅ updateUIByRole() completado - Body classes:', document.body.className);
}

// Cambiar entre tabs
function switchTab(tabName) {
    // Ocultar todos los tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.style.display = 'none';
        tab.classList.remove('active');
    });
    
    // Desactivar todos los nav items del sidebar
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Activar tab correspondiente
    const activeTab = document.getElementById(tabName + 'Tab');
    if (activeTab) {
        activeTab.style.display = 'block';
        activeTab.classList.add('active');
    }
    
    // Cargar datos según el tab
    if (tabName === 'codes') {
        refreshCodes();
    } else if (tabName === 'resellers') {
        refreshResellers();
    } else if (tabName === 'notifs') {
        // Solo admin puede usar notificaciones
        if (currentUserType !== 'admin') {
            showToast('Acceso no permitido', 'error');
            switchTab('codes');
            return;
        }
        refreshNotifs();
    } else if (tabName === 'apkCatalog') {
        if (currentUserType !== 'admin') {
            showToast('Acceso no permitido', 'error');
            switchTab('codes');
            return;
        }
        loadApkCatalog();
    }
    
    // Desactivar todos los botones
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Activar el tab seleccionado
    if (tabName === 'codes') {
        document.getElementById('codesTab').style.display = 'block';
        document.getElementById('codesTab').classList.add('active');
        document.querySelector('[onclick="switchTab(\'codes\')"]').classList.add('active');
    } else if (tabName === 'resellers') {
        document.getElementById('resellersTab').style.display = 'block';
        document.getElementById('resellersTab').classList.add('active');
        document.querySelector('[onclick="switchTab(\'resellers\')"]').classList.add('active');
        refreshResellers();
    } else if (tabName === 'apkCatalog') {
        document.getElementById('apkCatalogTab').style.display = 'block';
        document.getElementById('apkCatalogTab').classList.add('active');
        document.querySelector('[onclick="switchTab(\'apkCatalog\')"]').classList.add('active');
    }
}

// ==========================================
// GESTIÓN DE REVENDEDORES
// ==========================================

async function refreshResellers() {
    if (!supabaseClient) {
        showToast('Supabase no está configurado', 'error');
        return;
    }
    
    try {
        // Cargar datos de la vista reseller_stats
        const { data, error } = await supabaseClient
            .from('reseller_stats')
            .select('*')
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        allResellers = data || [];
        updateResellerStats();
        renderResellers(allResellers);
        showToast('Revendedores actualizados', 'success');
        
    } catch (error) {
        console.error('Error al cargar revendedores:', error);
        showToast('Error al cargar revendedores: ' + error.message, 'error');
    }
}

function updateResellerStats() {
    const total = allResellers.length;
    const active = allResellers.filter(r => r.active).length;
    const totalCredits = allResellers.reduce((sum, r) => sum + (r.total_credits_received || 0), 0);
    // Créditos usados = total de códigos creados por todos los revendedores
    // (cada código no-demo consume 1 crédito). Es el dato real y fiable.
    const usedCredits = allResellers.reduce((sum, r) => sum + (r.total_codes_created || 0), 0);
    
    document.getElementById('totalResellers').textContent = total;
    document.getElementById('activeResellers').textContent = active;
    document.getElementById('totalCreditsDistributed').textContent = totalCredits;
    document.getElementById('totalCreditsUsed').textContent = usedCredits;
}

function renderResellers(resellers) {
    const tbody = document.getElementById('resellersTableBody');
    const cardsContainer = document.getElementById('resellersCardsContainer');
    
    if (resellers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="loading">No hay revendedores registrados</td></tr>';
        cardsContainer.innerHTML = '<div class="loading">No hay revendedores registrados</div>';
        return;
    }
    
    // Renderizar tabla (desktop)
    tbody.innerHTML = resellers.map(reseller => {
        const creditsClass = reseller.credits < 10 ? 'credits-low' : '';
        
        return `
            <tr>
                <td><strong>${escapeHtml(reseller.full_name || '-')}</strong></td>
                <td>${escapeHtml(reseller.username)}</td>
                <td><span class="${creditsClass}">${reseller.credits}</span></td>
                <td>${reseller.total_codes_created || 0}</td>
                <td>${reseller.active_codes || 0}</td>
                <td>${reseller.total_uses || 0}</td>
                <td>
                    <span class="badge ${reseller.active ? 'badge-success' : 'badge-secondary'}">
                        ${reseller.active ? 'Activo' : 'Inactivo'}
                    </span>
                </td>
                <td>
                    <button onclick="showManageCreditsModal('${reseller.id}')" class="btn btn-success btn-sm" title="Gestionar Créditos">
                        💳
                    </button>
                    <button onclick="showCreditHistory('${reseller.id}')" class="btn btn-info btn-sm" title="Ver Historial">
                        📊
                    </button>
                    <button onclick="editReseller('${reseller.id}')" class="btn btn-info btn-sm" title="Editar">
                        ✏️
                    </button>
                    <button onclick="toggleResellerActive('${reseller.id}', ${!reseller.active})" class="btn btn-warning btn-sm" title="${reseller.active ? 'Desactivar' : 'Activar'}">
                        ${reseller.active ? '🔒' : '🔓'}
                    </button>
                    <button onclick="deleteReseller('${reseller.id}')" class="btn btn-danger btn-sm" title="Eliminar">
                        🗑️
                    </button>
                </td>
            </tr>
        `;
    }).join('');
    
    // Renderizar tarjetas (móvil)
    cardsContainer.innerHTML = resellers.map(reseller => {
        const creditsClass = reseller.credits < 10 ? 'text-danger' : '';
        
        return `
            <div class="code-card">
                <div class="code-card-header">
                    <div>
                        <div class="code-card-title">${escapeHtml(reseller.full_name || '-')}</div>
                        <small style="color: var(--text-light);">@${escapeHtml(reseller.username)}</small>
                    </div>
                    <span class="badge ${reseller.active ? 'badge-success' : 'badge-secondary'}">
                        ${reseller.active ? 'Activo' : 'Inactivo'}
                    </span>
                </div>
                <div class="code-card-body">
                    <div class="code-card-row">
                        <span class="code-card-label">Créditos:</span>
                        <span class="code-card-value ${creditsClass}">${reseller.credits}</span>
                    </div>
                    <div class="code-card-row">
                        <span class="code-card-label">Códigos Creados:</span>
                        <span class="code-card-value">${reseller.total_codes_created || 0}</span>
                    </div>
                    <div class="code-card-row">
                        <span class="code-card-label">Códigos Activos:</span>
                        <span class="code-card-value">${reseller.active_codes || 0}</span>
                    </div>
                    <div class="code-card-row">
                        <span class="code-card-label">Total Usos:</span>
                        <span class="code-card-value">${reseller.total_uses || 0}</span>
                    </div>
                </div>
                <div class="code-card-footer">
                    <div class="code-card-actions">
                        <button onclick="showManageCreditsModal('${reseller.id}')" class="btn btn-success btn-sm" title="Créditos">💳</button>
                        <button onclick="showCreditHistory('${reseller.id}')" class="btn btn-info btn-sm" title="Historial">📊</button>
                        <button onclick="editReseller('${reseller.id}')" class="btn btn-info btn-sm" title="Editar">✏️</button>
                        <button onclick="toggleResellerActive('${reseller.id}', ${!reseller.active})" class="btn btn-warning btn-sm" title="${reseller.active ? 'Desactivar' : 'Activar'}">
                            ${reseller.active ? '🔒' : '🔓'}
                        </button>
                        <button onclick="deleteReseller('${reseller.id}')" class="btn btn-danger btn-sm" title="Eliminar">🗑️</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// ==========================================
// MODALES DE REVENDEDORES
// ==========================================

function showAddResellerModal() {
    document.getElementById('resellerModalTitle').textContent = 'Nuevo Revendedor';
    document.getElementById('resellerForm').reset();
    document.getElementById('resellerId').value = '';
    document.getElementById('resellerActive').checked = true;
    document.getElementById('resellerCreditsInput').value = '0';
    document.getElementById('resellerPasswordNew').required = true;
    document.getElementById('passwordHint').textContent = 'Mínimo 6 caracteres';
    document.getElementById('resellerPlatform').value = 'fredtube'; // 🆕 Default a FredTube
    document.getElementById('resellerModal').classList.remove('hidden');
}

function editReseller(id) {
    const reseller = allResellers.find(r => r.id === id);
    if (!reseller) return;
    
    document.getElementById('resellerModalTitle').textContent = 'Editar Revendedor';
    document.getElementById('resellerId').value = reseller.id;
    document.getElementById('resellerUsername').value = reseller.username;
    document.getElementById('resellerUsername').disabled = true; // No permitir cambiar username
    document.getElementById('resellerName').value = reseller.full_name || '';
    document.getElementById('resellerPlatform').value = reseller.platform || 'fredtube'; // 🆕 Cargar plataforma
    
    // 🆕 Cargar número de WhatsApp con detección de código de país
    if (reseller.phone) {
        const phoneInput = document.getElementById('resellerPhone');
        const countrySelect = document.getElementById('resellerCountryCodeSelect');
        
        let phoneNumber = reseller.phone.trim();
        let countryCode = '+51'; // Por defecto Perú
        let numberWithoutCode = phoneNumber;
        
        // Detectar código de país en el número guardado
        for (const code of Object.keys(phonePatterns)) {
            if (phoneNumber.startsWith(code)) {
                countryCode = code;
                numberWithoutCode = phoneNumber.substring(code.length);
                break;
            }
        }
        
        countrySelect.value = countryCode;
        phoneInput.value = numberWithoutCode;
        
        console.log(`📱 [EDIT RESELLER] Cargado teléfono: ${countryCode} ${numberWithoutCode}`);
    } else {
        document.getElementById('resellerPhone').value = '';
        document.getElementById('resellerCountryCodeSelect').value = '+51';
    }
    
    document.getElementById('resellerPasswordNew').value = '';
    document.getElementById('resellerPasswordNew').required = false;
    document.getElementById('passwordHint').textContent = 'Deja vacío para mantener la contraseña actual';
    document.getElementById('resellerCreditsInput').value = reseller.credits || 0;
    document.getElementById('resellerCreditsInput').disabled = true; // Usar modal separado para créditos
    document.getElementById('resellerNotes').value = reseller.notes || '';
    document.getElementById('resellerActive').checked = reseller.active;
    document.getElementById('resellerModal').classList.remove('hidden');
}

function closeResellerModal() {
    document.getElementById('resellerModal').classList.add('hidden');
    document.getElementById('resellerUsername').disabled = false;
    document.getElementById('resellerCreditsInput').disabled = false;
    document.getElementById('resellerPasswordNew').required = true;
}

async function handleSaveReseller(e) {
    e.preventDefault();
    
    const id = document.getElementById('resellerId').value;
    const username = document.getElementById('resellerUsername').value.trim();
    const full_name = document.getElementById('resellerName').value.trim();
    const platform = document.getElementById('resellerPlatform').value; // 🆕 Obtener plataforma
    
    // 🆕 Obtener número completo con código de país
    const phone = getFullResellerPhoneNumber();
    
    const password = document.getElementById('resellerPasswordNew').value;
    const credits = parseInt(document.getElementById('resellerCreditsInput').value) || 0;
    const notes = document.getElementById('resellerNotes').value.trim();
    const active = document.getElementById('resellerActive').checked;
    
    // Debug
    console.log('Datos del formulario:', { id, username, full_name, platform, phone, password, credits, notes, active });
    
    if (!username || !full_name) {
        console.log('ERROR: Falta username o full_name', { username, full_name });
        showToast('Por favor completa los campos requeridos', 'error');
        return;
    }
    
    // Validar username (solo letras, números y guión bajo)
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        console.log('ERROR: Username tiene caracteres inválidos:', username);
        showToast('El nombre de usuario solo puede contener letras, números y guión bajo', 'error');
        return;
    }
    
    // Validar contraseña si es nuevo o si se está cambiando
    if (!id && !password) {
        console.log('ERROR: Falta contraseña para nuevo revendedor');
        showToast('La contraseña es requerida para nuevos revendedores', 'error');
        return;
    }
    
    if (password && password.length < 6) {
        console.log('ERROR: Contraseña muy corta:', password.length);
        showToast('La contraseña debe tener al menos 6 caracteres', 'error');
        return;
    }
    
    // 🆕 Validar número de WhatsApp si se proporciona
    if (phone && phone.length < 10) {
        showToast('❌ Número de WhatsApp inválido. Debe incluir código de país y número completo.', 'error');
        return;
    }
    
    console.log('📱 [RESELLER] Número completo:', phone);
    
    console.log('Validación OK, guardando...');
    
    try {
        const resellerData = {
            username,
            full_name,
            platform, // 🆕 Guardar plataforma
            notes: notes || null,
            active,
            phone: phone || null // 🆕 Guardar teléfono con código de país
        };
        
        // Agregar hash de contraseña si se proporcionó
        if (password) {
            resellerData.password_hash = await hashPassword(password);
        }
        
        if (id) {
            // Actualizar revendedor existente
            const { error } = await supabaseClient
                .from('resellers')
                .update(resellerData)
                .eq('id', id);
            
            if (error) throw error;
            showToast('Revendedor actualizado correctamente', 'success');
            
        } else {
            // Crear nuevo revendedor
            resellerData.credits = credits;
            
            const { data, error } = await supabaseClient
                .from('resellers')
                .insert([resellerData])
                .select()
                .single();
            
            if (error) throw error;
            
            // Registrar créditos iniciales si hay
            if (credits > 0) {
                await addCreditsTransaction(data.id, credits, 'initial', 'Créditos iniciales', null);
            }
            
            // 🆕 Enviar datos de acceso por WhatsApp si se proporcionó teléfono
            if (phone && password) {
                sendResellerAccessViaWhatsApp(username, password, phone, platform);
            }
            
            showToast('Revendedor creado correctamente', 'success');
        }
        
        closeResellerModal();
        refreshResellers();
        
    } catch (error) {
        console.error('Error al guardar revendedor:', error);
        showToast('Error: ' + error.message, 'error');
    }
}

async function toggleResellerActive(id, active) {
    try {
        const { error } = await supabaseClient
            .from('resellers')
            .update({ active })
            .eq('id', id);
        
        if (error) throw error;
        
        showToast(`Revendedor ${active ? 'activado' : 'desactivado'}`, 'success');
        refreshResellers();
        
    } catch (error) {
        console.error('Error al cambiar estado:', error);
        showToast('Error al cambiar estado', 'error');
    }
}

async function deleteReseller(id) {
    const reseller = allResellers.find(r => r.id === id);
    if (!reseller) return;
    
    // Verificar si tiene códigos creados
    if (reseller.total_codes_created > 0) {
        const confirmMsg = `⚠️ ADVERTENCIA\n\nEl revendedor "${reseller.full_name}" tiene ${reseller.total_codes_created} código(s) creado(s).\n\nSi lo eliminas:\n- Los códigos seguirán funcionando\n- Pero no se podrá rastrear quién los creó\n\n¿Estás seguro de eliminarlo?`;
        
        if (!confirm(confirmMsg)) {
            return;
        }
    } else {
        if (!confirm(`¿Estás seguro de eliminar al revendedor "${reseller.full_name}"?\n\nEsta acción no se puede deshacer.`)) {
            return;
        }
    }
    
    try {
        const { error } = await supabaseClient
            .from('resellers')
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        
        showToast('Revendedor eliminado correctamente', 'success');
        refreshResellers();
        
    } catch (error) {
        console.error('Error al eliminar revendedor:', error);
        showToast('Error al eliminar: ' + error.message, 'error');
    }
}

// ==========================================
// GESTIÓN DE CRÉDITOS
// ==========================================

function showManageCreditsModal(resellerId) {
    const reseller = allResellers.find(r => r.id === resellerId);
    if (!reseller) return;
    
    document.getElementById('creditsResellerId').value = reseller.id;
    document.getElementById('creditsResellerName').textContent = reseller.full_name || 'Sin nombre';
    document.getElementById('creditsResellerEmail').textContent = reseller.username;
    document.getElementById('creditsResellerCurrent').textContent = reseller.credits || 0;
    document.getElementById('creditsAmount').value = '';
    document.getElementById('creditsReason').value = '';
    
    document.getElementById('creditsModal').classList.remove('hidden');
}

function closeCreditsModal() {
    document.getElementById('creditsModal').classList.add('hidden');
}

async function handleManageCredits(e) {
    e.preventDefault();
    
    const resellerId = document.getElementById('creditsResellerId').value;
    const amount = parseInt(document.getElementById('creditsAmount').value);
    const reason = document.getElementById('creditsReason').value.trim();
    
    if (!amount || amount === 0) {
        showToast('Ingresa una cantidad válida', 'error');
        return;
    }
    
    if (!reason) {
        showToast('Ingresa un motivo para el cambio', 'error');
        return;
    }
    
    try {
        // Obtener créditos actuales
        const { data: resellerData, error: fetchError } = await supabaseClient
            .from('resellers')
            .select('credits')
            .eq('id', resellerId)
            .single();
        
        if (fetchError) throw fetchError;
        
        const currentCredits = resellerData.credits || 0;
        const newCredits = currentCredits + amount;
        
        // Validar que no queden créditos negativos
        if (newCredits < 0) {
            showToast('No se pueden quitar más créditos de los disponibles', 'error');
            return;
        }
        
        // Actualizar créditos
        const { error: updateError } = await supabaseClient
            .from('resellers')
            .update({ 
                credits: newCredits,
                updated_at: new Date().toISOString()
            })
            .eq('id', resellerId);
        
        if (updateError) throw updateError;
        
        // Registrar transacción
        const type = amount > 0 ? 'add' : 'refund';
        await addCreditsTransaction(resellerId, amount, type, reason, null);
        
        showToast(`Créditos ${amount > 0 ? 'agregados' : 'removidos'} correctamente`, 'success');
        closeCreditsModal();
        refreshResellers();
        
    } catch (error) {
        console.error('Error al gestionar créditos:', error);
        showToast('Error: ' + error.message, 'error');
    }
}

async function addCreditsTransaction(resellerId, amount, type, reason, relatedCodeId) {
    try {
        // Obtener balance actual
        const { data: resellerData } = await supabaseClient
            .from('resellers')
            .select('credits')
            .eq('id', resellerId)
            .single();
        
        const balanceAfter = resellerData?.credits || 0;
        
        const { error } = await supabaseClient
            .from('credit_transactions')
            .insert([{
                reseller_id: resellerId,
                amount,
                type,
                balance_after: balanceAfter,
                reason,
                related_code_id: relatedCodeId
            }]);
        
        if (error) throw error;
        
    } catch (error) {
        console.error('Error al registrar transacción:', error);
    }
}

// ==========================================
// HISTORIAL DE CRÉDITOS
// ==========================================

async function showCreditHistory(resellerId) {
    const reseller = allResellers.find(r => r.id === resellerId);
    if (!reseller) return;
    
    document.getElementById('historyResellerName').textContent = reseller.full_name || 'Sin nombre';
    document.getElementById('historyResellerEmail').textContent = reseller.email;
    document.getElementById('historyModal').classList.remove('hidden');
    
    // Cargar historial
    await loadCreditHistory(resellerId);
}

function closeHistoryModal() {
    document.getElementById('historyModal').classList.add('hidden');
}

async function loadCreditHistory(resellerId) {
    const tbody = document.getElementById('historyTableBody');
    tbody.innerHTML = '<tr><td colspan="5" class="loading">Cargando historial...</td></tr>';
    
    try {
        const { data, error } = await supabaseClient
            .from('credit_transactions')
            .select('*')
            .eq('reseller_id', resellerId)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="loading">No hay transacciones registradas</td></tr>';
            return;
        }
        
        tbody.innerHTML = data.map(tx => {
            const typeLabels = {
                'add': 'Agregar',
                'subtract': 'Usar',
                'refund': 'Reembolso',
                'initial': 'Inicial'
            };
            
            const typeClass = `transaction-${tx.type}`;
            const amountDisplay = tx.amount > 0 ? `+${tx.amount}` : tx.amount;
            
            return `
                <tr>
                    <td>${formatDateTimeSmartLocal(tx.created_at)}</td>
                    <td><span class="${typeClass}">${typeLabels[tx.type] || tx.type}</span></td>
                    <td class="${typeClass}">${amountDisplay}</td>
                    <td>${tx.balance_after}</td>
                    <td>${escapeHtml(tx.reason || '-')}</td>
                </tr>
            `;
        }).join('');
        
    } catch (error) {
        console.error('Error al cargar historial:', error);
        tbody.innerHTML = '<tr><td colspan="5" class="loading">Error al cargar historial</td></tr>';
    }
}

// ==========================================
// MODIFICAR FUNCIÓN DE CREAR CÓDIGO PARA REVENDEDORES
// ==========================================

// Función para enviar código por WhatsApp
function sendCodeViaWhatsApp(code, phone, expires_at, apkProductIds = []) {
    // Limpiar el número de teléfono (quitar espacios y caracteres no numéricos excepto +)
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    
    // Formatear fecha de expiración
    const expiryDate = new Date(expires_at);
    const formattedDate = expiryDate.toLocaleString('es-PE', { 
        timeZone: 'America/Lima',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    
    const selectedApks = (Array.isArray(apkProductIds) ? apkProductIds : [apkProductIds]).map(getApkProduct).filter(Boolean);

    if (selectedApks.length) {
        const downloads = selectedApks.map((product, index) => {
            const normalizedName = product.name.toLocaleLowerCase('es');
            const isAndroidTv = normalizedName.includes('android') && normalizedName.includes('tv');
            const dowforgeCode = isAndroidTv ? getDowforgeCode(product.url) : '';
            const codeLine = dowforgeCode ? `\nTu código de Dowforge: ${dowforgeCode}` : '';
            return `${index + 1}. *${product.name}*\n${product.url}${codeLine}`;
        }).join('\n\n');
        const message = `📺 *FREDTUBERVIP | Acceso*

Hola, aquí tienes los datos de tu acceso:

🔐 *Código:* ${code}
📅 *Válido hasta:* ${formattedDate}
📦 *Aplicaciones incluidas:* ${selectedApks.map(product => product.name).join(', ')}

*Descarga la aplicación que quieras usar:*
${downloads}

Instala cualquiera de las aplicaciones e ingresa el mismo código: *${code}*.

✅ ¡Tu acceso está listo!`;
        const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
        window.open(whatsappUrl, '_blank');
        showToast(`WhatsApp está listo con ${selectedApks.length} enlace${selectedApks.length === 1 ? '' : 's'} de descarga.`, 'success');
        return;
    }

    // Detectar plataforma del revendedor actual (o admin por defecto)
    let platform = 'fredtube'; // Por defecto para admin
    let isAdmin = true;
    if (currentUserType === 'reseller' && currentReseller) {
        platform = currentReseller.platform || 'fredtube';
        isAdmin = false;
    }
    
    // 🆕 Configuración por plataforma
    const platformConfig = {
        fredtube: {
            title: 'FREDTUBER VIP - Tu código de acceso',
            emoji: '🎉',
            appName: 'FREDTUBER VIP',
            downloadLink: 'http://aftv.news/3395208'
        },
        fredcine: {
            title: 'FREDCINE - Tu código de acceso',
            emoji: '🎬',
            appName: 'FREDCINE',
            downloadLink: 'http://aftv.news/6918330'
        }
    };
    
    const config = platformConfig[platform] || platformConfig.fredtube;
    
    // 🆕 Mensaje personalizado según tipo de usuario
    let message;
    
    if (isAdmin) {
        // Admin: Enviar mensaje con ambos links
        message = `🎉 *Tu código de acceso*

📱 *Tu código:* ${code}
⏰ *Válido hasta:* ${formattedDate}

*Pasos para activar:*

📺 *Para FREDTUBER VIP:*
1. Descarga: http://aftv.news/3395208
2. Instala la aplicación
3. Abre FREDTUBE
4. Ingresa tu código: ${code}

🎬 *Para FREDCINE:*
1. Descarga: http://aftv.news/6918330
2. Instala la aplicación
3. Abre FREDCINE
4. Ingresa tu código: ${code}

✅ ¡Disfruta del contenido!

_Cualquier duda, contáctanos._`;
    } else {
        // Revendedor: Enviar mensaje específico de su plataforma
        message = `${config.emoji} *${config.title}*

📱 *Tu código:* ${code}
⏰ *Válido hasta:* ${formattedDate}

*Pasos para activar:*
1. Descarga la app: ${config.downloadLink}
2. Instala la aplicación
3. Abre ${config.appName}
4. Ingresa tu código: ${code}

✅ ¡Disfruta del contenido!

_Cualquier duda, contáctanos._`;
    }
    
    // Crear URL de WhatsApp
    const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    
    // Abrir WhatsApp en nueva ventana
    window.open(whatsappUrl, '_blank');
    
    // Toast personalizado
    const toastMessage = isAdmin 
        ? '✅ WhatsApp abierto. Envía el código (incluye FREDTUBE y FREDCINE) al cliente.'
        : `✅ WhatsApp abierto. Envía el código de ${config.appName} al cliente.`;
    
    showToast(toastMessage, 'info');
}

// Función para reenviar un código existente por WhatsApp (usando el número guardado)
async function sendExistingCodeViaWhatsApp(code, expires_at) {
    // Buscar el código en la base de datos para obtener el número guardado
    const codeData = allCodes.find(c => c.code === code);
    
    // Verificar si tiene número guardado
    const savedPhone = codeData?.phone_number || '';
    
    if (!savedPhone) {
        showToast('❌ Este código no tiene un número de WhatsApp asociado. Edita el código para agregar uno.', 'error');
        return;
    }
    
    // Usar el número guardado directamente (sin pedir confirmación)
    const codeMetadata = splitCodeDescription(codeData?.description);
    sendCodeViaWhatsApp(code, savedPhone, expires_at, codeMetadata.apkIds);
    showToast('📱 Reenviando código por WhatsApp...', 'info');
}

// Función para enviar datos de acceso del panel al revendedor por WhatsApp
function sendResellerAccessViaWhatsApp(username, password, phone, platform = 'fredtube') {
    // Limpiar el número de teléfono (quitar espacios y caracteres no numéricos excepto +)
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    
    // 🆕 Configurar nombre y emoji según la plataforma
    const platformConfig = {
        fredtube: {
            name: 'FREDTUBE',
            emoji: '📺',
            color: 'rojo'
        },
        fredcine: {
            name: 'FREDCINE',
            emoji: '🎬',
            color: 'azul'
        }
    };
    
    const config = platformConfig[platform] || platformConfig.fredtube;
    
    // Enlace del panel de administración
    const panelLink = 'https://fredtube-pro.netlify.app/';
    
    // 🆕 Mensaje personalizado según la plataforma
    const message = `${config.emoji} *${config.name} - Panel de Revendedor*

¡Bienvenido al sistema de gestión de códigos!

🔐 *Tus datos de acceso:*
👤 Usuario: *${username}*
🔑 Contraseña: *${password}*

🌐 *Accede al panel aquí:*
${panelLink}

📋 *Instrucciones:*
1. Ingresa al enlace del panel
2. Selecciona "Revendedor" en el tipo de usuario
3. Ingresa tu usuario y contraseña
4. ¡Comienza a gestionar tus códigos de ${config.name}!

✅ *Funciones disponibles:*
• Crear códigos de acceso
• Ver códigos creados
• Gestionar demos de prueba (5 horas sin consumir créditos)
• Enviar códigos por WhatsApp
• Consultar tus créditos disponibles

⚠️ *Importante:*
• Guarda estos datos en un lugar seguro
• No compartas tu contraseña
• Contacta al administrador si necesitas más créditos

_¡Éxito en tus ventas de ${config.name}!_`;
    
    // Crear URL de WhatsApp
    const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    
    // Abrir WhatsApp en nueva ventana
    window.open(whatsappUrl, '_blank');
    
    showToast(`✅ WhatsApp abierto. Envía el mensaje con los datos de acceso de ${config.name} al revendedor.`, 'info');
}


// ==========================================
// NOTIFICACIONES A LA APP
// ==========================================

// Enviar (crear) una notificación. Desactiva las anteriores para que solo
// la nueva quede activa, y la app muestre la más reciente.
async function sendNotification(title, message) {
    if (!supabaseClient) {
        showToast('Supabase no está configurado', 'error');
        return;
    }
    try {
        // Desactivar notificaciones anteriores
        await supabaseClient
            .from('app_notifications')
            .update({ active: false })
            .eq('active', true);

        // Crear la nueva notificación activa
        const { error } = await supabaseClient
            .from('app_notifications')
            .insert([{ title: title, message: message, active: true }]);

        if (error) throw error;

        showToast('✅ Notificación enviada a la app', 'success');
        document.getElementById('notifForm').reset();
        refreshNotifs();
    } catch (error) {
        console.error('Error al enviar notificación:', error);
        showToast('Error al enviar: ' + error.message, 'error');
    }
}

async function refreshNotifs() {
    if (!supabaseClient) return;
    const tbody = document.getElementById('notifsTableBody');
    try {
        const { data, error } = await supabaseClient
            .from('app_notifications')
            .select('*')
            .order('id', { ascending: false })
            .limit(50);

        if (error) throw error;

        if (!data || data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="loading">No hay notificaciones</td></tr>';
            return;
        }

        tbody.innerHTML = data.map(n => {
            const fecha = n.created_at ? new Date(n.created_at).toLocaleString() : '-';
            const estado = n.active
                ? '<span class="badge badge-success">Activa</span>'
                : '<span class="badge badge-secondary">Inactiva</span>';
            const toggleBtn = n.active
                ? `<button onclick="toggleNotif(${n.id}, false)" class="btn btn-warning btn-sm" title="Desactivar">🔕</button>`
                : `<button onclick="toggleNotif(${n.id}, true)" class="btn btn-success btn-sm" title="Activar">🔔</button>`;
            return `
                <tr>
                    <td><strong>${escapeHtml(n.title || '')}</strong></td>
                    <td>${escapeHtml(n.message || '')}</td>
                    <td>${estado}</td>
                    <td>${fecha}</td>
                    <td>
                        ${toggleBtn}
                        <button onclick="deleteNotif(${n.id})" class="btn btn-danger btn-sm" title="Eliminar">🗑️</button>
                    </td>
                </tr>`;
        }).join('');
    } catch (error) {
        console.error('Error al cargar notificaciones:', error);
        tbody.innerHTML = '<tr><td colspan="5" class="loading">Error al cargar</td></tr>';
    }
}

async function toggleNotif(id, active) {
    try {
        if (active) {
            // Al activar una, desactivar las demás
            await supabaseClient.from('app_notifications').update({ active: false }).eq('active', true);
        }
        const { error } = await supabaseClient
            .from('app_notifications')
            .update({ active: active })
            .eq('id', id);
        if (error) throw error;
        showToast(active ? 'Notificación activada' : 'Notificación desactivada', 'success');
        refreshNotifs();
    } catch (error) {
        showToast('Error: ' + error.message, 'error');
    }
}

async function deleteNotif(id) {
    if (!confirm('¿Eliminar esta notificación?')) return;
    try {
        const { error } = await supabaseClient
            .from('app_notifications')
            .delete()
            .eq('id', id);
        if (error) throw error;
        showToast('Notificación eliminada', 'success');
        refreshNotifs();
    } catch (error) {
        showToast('Error: ' + error.message, 'error');
    }
}

// Conectar el formulario de notificaciones
document.addEventListener('DOMContentLoaded', function () {
    const notifForm = document.getElementById('notifForm');
    if (notifForm) {
        notifForm.addEventListener('submit', function (e) {
            e.preventDefault();
            const title = document.getElementById('notifTitle').value.trim();
            const message = document.getElementById('notifMessage').value.trim();
            if (!title || !message) {
                showToast('Completa título y mensaje', 'error');
                return;
            }
            sendNotification(title, message);
        });
    }
});
