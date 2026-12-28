import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function getDefaultKeyMapValue(variableName: string) {
  try {
    const value = JSON.parse(Deno.env.get(variableName) || '{}');
    return String(value.default || Object.values(value)[0] || '');
  } catch {
    return '';
  }
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || getDefaultKeyMapValue('SUPABASE_PUBLISHABLE_KEYS');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || getDefaultKeyMapValue('SUPABASE_SECRET_KEYS');
const serviceClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function getAuthenticatedAdmin(request: Request) {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.replace(/^Bearer\s+/i, '').trim();
  if (!token || !anonKey) return null;
  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await userClient.auth.getUser(token);
  return error || !data.user ? null : data.user;
}

async function hashIp(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || request.headers.get('cf-connecting-ip') || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse(405, { error: 'Método no permitido.' });
  if (!supabaseUrl || !serviceKey) return jsonResponse(500, { error: 'La función de Supabase no está configurada.' });

  try {
    const body = await request.json();
    const action = String(body?.action || 'chat');

    if (action === 'save-key') {
      if (!await getAuthenticatedAdmin(request)) return jsonResponse(401, { error: 'Inicia sesión como administrador para guardar la clave.' });
      const apiKey = String(body.apiKey || '').trim();
      if (apiKey.length < 20 || apiKey.length > 512) return jsonResponse(400, { error: 'La clave parece incompleta.' });
      const { error } = await serviceClient.rpc('set_panel_assistant_gemini_key', { p_api_key: apiKey });
      if (error) {
        console.error('Vault key save failed:', error.code || 'Database error', error.message);
        return jsonResponse(500, { error: 'Supabase rechazó el guardado.', detail: `${error.code || 'DB'}: ${error.message}`.slice(0, 180) });
      }
      return jsonResponse(200, { saved: true });
    }

    if (action === 'key-status') {
      if (!await getAuthenticatedAdmin(request)) return jsonResponse(401, { error: 'Inicia sesión como administrador para revisar la configuración.' });
      const { data, error } = await serviceClient.rpc('get_panel_assistant_gemini_key');
      if (error) throw error;
      return jsonResponse(200, { configured: Boolean(data) });
    }

    if (action !== 'chat') return jsonResponse(400, { error: 'Acción no válida.' });
    const message = String(body.message || '').trim();
    if (!message || message.length > 1200) return jsonResponse(400, { error: 'Escribe una consulta de hasta 1200 caracteres.' });

    const { data: allowed, error: quotaError } = await serviceClient.rpc('consume_panel_assistant_quota', { p_ip_hash: await hashIp(request) });
    if (quotaError) throw quotaError;
    if (!allowed) return jsonResponse(429, { error: 'Llegaste al límite temporal del asistente. Intenta de nuevo en un minuto.' });

    const { data: apiKey, error: keyError } = await serviceClient.rpc('get_panel_assistant_gemini_key');
    if (keyError) throw keyError;
    if (!apiKey) return jsonResponse(503, { error: 'El administrador todavía no ha configurado la clave de Gemini.' });

    const role = body.role === 'admin' ? 'administrador' : 'revendedor';
    const userName = String(body.userName || (role === 'administrador' ? 'Admin' : 'usuario'))
      .replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 60);
    const rawStats = body.codeStats && typeof body.codeStats === 'object' ? body.codeStats : {};
    const context = {
      apps: Array.isArray(body.apps) ? body.apps.slice(0, 40).map((app: { name?: string; dowforgeCode?: string | null }) => ({
        name: String(app?.name || '').slice(0, 80),
        dowforgeCode: app?.dowforgeCode ? String(app.dowforgeCode).replace(/\D/g, '').slice(-7) : null,
      })) : [],
      codeStats: {
        total: Math.max(0, Math.min(100000, Number(rawStats.total) || 0)),
        active: Math.max(0, Math.min(100000, Number(rawStats.active) || 0)),
        expiringSoon: Math.max(0, Math.min(100000, Number(rawStats.expiringSoon) || 0)),
        expired: Math.max(0, Math.min(100000, Number(rawStats.expired) || 0)),
      },
    };
    const history = Array.isArray(body.history)
      ? body.history.slice(-6).flatMap((item: { role?: string; text?: string }) => {
        const text = String(item?.text || '').slice(0, 1000);
        const role = item?.role === 'assistant' ? 'model' : item?.role === 'user' ? 'user' : '';
        return role && text ? [{ role, parts: [{ text }] }] : [];
      })
      : [];
    const systemInstruction = `Eres el asistente de ayuda de FREDTUBERVIP Panel. Responde en español claro, amable y breve. El usuario actual es ${userName} (${role}). Ayuda con las funciones del panel: inicio de sesión; crear, buscar, editar, renovar y eliminar códigos; enviarlos o reenviarlos por WhatsApp; revisar códigos vigentes, por vencer y vencidos; administrar aplicaciones, enlaces y logos; administrar revendedores y créditos (solo el administrador); actualizar la lista. Los códigos que vencen dentro de 7 días se consideran por vencer. Respeta el rol: un revendedor solo debe ver sus propios datos. Usa solo el contexto que se te envía; no inventes cifras, nombres ni resultados. El estado de códigos que recibes es un resumen, no contiene los códigos de acceso. Si preguntan por el valor de un código concreto, explica que la lista local del panel puede mostrarlo, pero no lo adivines. No pidas contraseñas ni claves de API. Si no sabes la respuesta, dilo y señala qué sección del panel puede ayudar.\nContexto actual del panel:\n${JSON.stringify(context)}`;

    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [...history, { role: 'user', parts: [{ text: message }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 650 },
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error('Gemini request failed:', response.status, result?.error?.status || 'API error');
      return jsonResponse(502, { error: 'Gemini no pudo responder. Revisa la clave guardada y vuelve a intentar.' });
    }
    const answer = result?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('').trim();
    if (!answer) return jsonResponse(502, { error: 'Gemini devolvió una respuesta vacía. Intenta de nuevo.' });
    return jsonResponse(200, { answer });
  } catch (error) {
    console.error('Panel assistant error:', error instanceof Error ? error.message : 'Unknown error');
    return jsonResponse(500, { error: 'No se pudo completar la solicitud del asistente.' });
  }
});
