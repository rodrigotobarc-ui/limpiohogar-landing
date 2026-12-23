/**
 * LimpioHogar - Configuración de Supabase (clientes y agenda)
 * Clave publicable: es pública y segura para usar en el navegador.
 * Requiere supabase-js v2 cargado antes desde el CDN.
 */

const LH_SUPABASE_URL = 'https://rngzpqhfapfglxpuxmwa.supabase.co';
const LH_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_zwPZw3yFV93UUtWks8L3vw_yxz40WRZ';

window.lhSupabase = (window.supabase && typeof window.supabase.createClient === 'function')
  ? window.supabase.createClient(LH_SUPABASE_URL, LH_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null;
