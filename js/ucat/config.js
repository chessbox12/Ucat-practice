/* Public runtime config for online features (Supabase). Only the project URL
 * and the PUBLISHABLE (anon) key belong here: never a service_role/secret key.
 * Leave both empty to run browser-only (the leaderboard then shows accounts
 * on this device). Setup: supabase/README.md. */
window.UCAT_CONFIG = window.UCAT_CONFIG || { supabaseUrl: "", supabaseKey: "" };
