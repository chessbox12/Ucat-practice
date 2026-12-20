# Supabase setup (live leaderboard)

Until this is done the leaderboard only shows accounts on the same device.

1. Create a free project at supabase.com (any region near your students, e.g. Sydney).
2. **SQL Editor → New query**: paste `leaderboard.sql`, press **Run**.
3. **Authentication → Sign In / Providers**: turn on **Allow anonymous sign-ins**.
   (Optional, recommended: Authentication → Attack Protection → enable CAPTCHA later if you see spam.)
4. **Project Settings → API Keys**: copy the **Project URL** and the **publishable** (anon) key.
   Never use the `service_role` / secret key in the site.
5. Put them in `js/ucat/config.js`:
   ```js
   window.UCAT_CONFIG = window.UCAT_CONFIG || { supabaseUrl: "https://xxxx.supabase.co", supabaseKey: "sb_publishable_..." };
   ```
6. Bump `config.js?v=` in `practice.html` and deploy.

How it works: each browser signs in anonymously, the student's totals (questions
answered, first-try accuracy, this week's count, streak, display name) are
upserted after every finished session, and the board listens on Realtime.
Row-level security means a student can only change their own row. Totals are
computed in the browser, so a determined student could post fake numbers; the
table rejects impossible values. Server-side marking comes with full Supabase
accounts.
