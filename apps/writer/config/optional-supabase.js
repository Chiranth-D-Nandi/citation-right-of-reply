// Optional shared slip store configuration (Supabase anon key only; RLS enforces append-only policy).
// Leave empty for default portable local-only mode.
export const SUPABASE = { url: "", anonKey: "" };
export const enabled = () => Boolean(SUPABASE.url && SUPABASE.anonKey);
