/* UCAT Studio cloud config (example).
 *
 * Copy to js/ucat/config.js and fill in your Supabase project's values
 * (Project Settings > API Keys). Leave both empty to keep the app local-only.
 *
 * supabaseKey must be the PUBLISHABLE key (sb_publishable_...) or the legacy
 * "anon" key. These are safe in the browser because row level security
 * protects the data. NEVER put the service_role / secret key (sb_secret_...)
 * here or anywhere in this repo: it bypasses row level security.
 */
window.UCAT_CONFIG = { supabaseUrl: "", supabaseKey: "" };
