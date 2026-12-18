// Supabase configuration — uses only the public anon key.
// Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env (or Vercel/Netlify env vars).
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const CARTO_API_KEY = import.meta.env.VITE_CARTO_API_KEY || '';

export const isConfigured = () =>
  Boolean(
    SUPABASE_URL &&
      SUPABASE_ANON_KEY &&
      !SUPABASE_URL.includes('YOUR_PROJECT_REF') &&
      !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY')
  );
