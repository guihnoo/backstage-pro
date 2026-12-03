export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

export const GOOGLE_EXPIRED_MESSAGE = 'A conexão com o Google expirou. Conecte de novo para voltar a sincronizar.';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function getEnv(name: string, fallback = '') {
  return Deno.env.get(name) ?? fallback;
}

export function getRedirectUri() {
  const explicit = getEnv('GOOGLE_REDIRECT_URI');
  if (explicit) return explicit;
  return `${getEnv('SUPABASE_URL').replace(/\/$/, '')}/functions/v1/google-calendar-callback`;
}

export function getAppUrl() {
  return getEnv('BACKSTAGE_APP_URL', 'https://backstage-pro-beta.vercel.app').replace(/\/$/, '');
}

export function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatBRL(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

// "state" do login com Google (segurança, 02/12/2026).
// Antes a assinatura usava só os 32 primeiros caracteres do segredo — numa chave JWT antiga
// isso é o cabeçalho "eyJhbGciOi...", igual em todo projeto Supabase, e o state não vencia.
// Agora: chave inteira (GOOGLE_STATE_SECRET, ou a service role), validade de 15 min e
// comparação em tempo constante. Formato: <userId>:<nonce>:<emitidoEmMs>:<assinatura>.
const STATE_TTL_MS = 15 * 60 * 1000;

async function hmacB64(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(`bp-google-state:${payload}`));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signState(userId: string, secret: string, now = Date.now()) {
  if (!secret || secret.length < 32) throw new Error('Segredo do state do Google ausente ou curto');
  const payload = `${userId}:${crypto.randomUUID()}:${now}`;
  return `${payload}:${await hmacB64(secret, payload)}`;
}

export async function verifyState(state: string, secret: string, now = Date.now()): Promise<string | null> {
  if (!state || !secret || secret.length < 32) return null;
  const parts = state.split(':');
  if (parts.length !== 4) return null;
  const [userId, nonce, issuedRaw, sigB64] = parts;
  const issued = Number(issuedRaw);
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !nonce || !Number.isFinite(issued)) return null;
  if (now - issued > STATE_TTL_MS || issued - now > 60_000) return null;
  const expected = await hmacB64(secret, `${userId}:${nonce}:${issuedRaw}`);
  return sameText(sigB64, expected) ? userId : null;
}

/** Segredo do state: GOOGLE_STATE_SECRET se existir; senão a service role inteira. */
export function googleStateSecret() {
  return getEnv('GOOGLE_STATE_SECRET') || getEnv('SUPABASE_SERVICE_ROLE_KEY');
}

export function eventToGooglePayload(event: Record<string, unknown>, clientName: string | null, includeFinancial: boolean) {
  const startDate = String(event.start_date);
  const endDate = String(event.end_date || event.start_date);
  const lines: string[] = [];
  if (event.location) lines.push(`📍 Local: ${event.location}`);
  if (includeFinancial && Number(event.daily_cache_value) > 0) {
    lines.push(`💰 Cachê/dia: ${formatBRL(Number(event.daily_cache_value))}`);
  }
  if (clientName) lines.push(`🏢 Cliente: ${clientName}`);
  if (event.observacoes_md) lines.push('', String(event.observacoes_md));
  lines.push('', `backstage://event/${event.id}`);
  const title = String(event.title || '');
  const baseSummary = clientName ? (title && title !== clientName ? `${clientName} — ${title}` : clientName) : title;
  // Cancelado continua no Google, avisando, mas não ocupa o horário
  const cancelled = event.status === 'cancelled' || event.status === 'cancelado';
  const common = {
    summary: cancelled ? `CANCELADO · ${baseSummary}` : baseSummary,
    description: lines.join('\n'),
    location: event.location || undefined,
    transparency: cancelled ? 'transparent' : 'opaque',
  };
  const hasTimes = Boolean(event.start_time && event.end_time);
  if (hasTimes) {
    const st = String(event.start_time).split(':');
    const et = String(event.end_time).split(':');
    return {
      ...common,
      start: { dateTime: `${startDate}T${st[0]?.padStart(2, '0')}:${st[1]?.padStart(2, '0')}:00`, timeZone: 'America/Sao_Paulo' },
      end: { dateTime: `${endDate}T${et[0]?.padStart(2, '0')}:${et[1]?.padStart(2, '0')}:00`, timeZone: 'America/Sao_Paulo' },
    };
  }
  return {
    ...common,
    start: { date: startDate },
    end: { date: addDaysISO(endDate, 1) },
  };
}

export async function refreshAccessToken(refreshToken: string) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: getEnv('GOOGLE_CLIENT_ID'),
      client_secret: getEnv('GOOGLE_CLIENT_SECRET'),
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.error || 'Token refresh failed');
  return data as { access_token: string; expires_in: number };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getAccessToken(serviceClient: any, userId: string) {
  const { data: conn, error } = await serviceClient.from('google_calendar_connections').select('*').eq('user_id', userId).single();
  if (error || !conn) throw new Error('Google Calendar não conectado');
  const expiresAt = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0;
  if (conn.access_token && expiresAt > Date.now() + 60_000) return conn.access_token;
  try {
    const tokens = await refreshAccessToken(conn.refresh_token);
    await serviceClient.from('google_calendar_connections').update({
      access_token: tokens.access_token,
      token_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('user_id', userId);
    return tokens.access_token;
  } catch (err) {
    // Token revogado ou expirado — auto-desconectar para parar spam de erros 500
    const msg = err instanceof Error ? err.message : '';
    const isTokenError = /invalid_grant|token.*expired|token.*revoked|revoked/i.test(msg);
    if (isTokenError) {
      await serviceClient.from('google_calendar_connections').delete().eq('user_id', userId);
      // Mantém as escolhas (agendas, opções) para a reconexão; o Perfil mostra o motivo
      await serviceClient.from('user_settings').update({
        google_calendar_connected: false,
        google_last_sync_error: GOOGLE_EXPIRED_MESSAGE,
      }).eq('user_id', userId);
    }
    throw new Error('Google Calendar não conectado: reconecte nas configurações do app');
  }
}

const BRAND_COLORS = ['#A64AFF', '#22d3ee', '#EAB308', '#22c55e', '#f43f5e', '#f97316', '#3b82f6', '#8b5cf6'];

export function pickDefaultClientColor(seed = '') {
  const text = String(seed).trim().toLowerCase();
  if (!text) return '#A64AFF';
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = text.charCodeAt(i) + ((hash << 5) - hash);
  return BRAND_COLORS[Math.abs(hash) % BRAND_COLORS.length];
}

export function normalizeGoogleDay(iso: string) {
  return String(iso).slice(0, 10);
}

export function normalizeTitleKey(value: string) {
  return String(value || '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}
