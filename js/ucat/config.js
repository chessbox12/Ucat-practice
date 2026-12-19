/* Public runtime config for online accounts (Supabase). Only the project URL
 * and the PUBLISHABLE (anon) key belong here: never a service_role/secret key.
 * Leave both empty to run with browser-only accounts. See docs/supabase.md. */
window.UCAT_CONFIG = window.UCAT_CONFIG || { supabaseUrl: "", supabaseKey: "" };
