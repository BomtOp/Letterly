import "server-only";

function need(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local and fill it in.`);
  return value;
}
export const env = {
  get url() { return need("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL); },
  get key() { return need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY); },
  get secret() { return need("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY); },
  get site() { return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"; },
};
