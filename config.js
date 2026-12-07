
// Configurações públicas do Nosso Novo Lar

const SUPABASE_URL =
  "https://wzmvozmlucybphrogqiq.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_Rzlk14SPTi46vTsuqnuXKQ_cK3uEKgf";

const TURNSTILE_SITE_KEY =
  "0x4AAAAAAGjSZHFbsIwV7w4e";

const EDGE_FUNCTION_NAME =
  "reservar-presente-seguro";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);
