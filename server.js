// Minimal Express server, mirroring mmi-tutoring's setup so the two can be
// merged later. Production can also run as a Render static site (render.yaml).
// BASE_PATH=/Ucat-practice serves the site under the same case-sensitive
// prefix as GitHub Pages, which is how the browser tests run.
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const BASE = (process.env.BASE_PATH || "").replace(/\/$/, "");

app.set("case sensitive routing", true);
app.set("strict routing", true);
app.get(BASE + "/api/health", (_req, res) => res.json({ ok: true }));
// Old link: /practice now lives at /practice.html (the hash fragment is kept by the browser).
app.get(BASE + "/practice", (req, res) => res.redirect(301, BASE + "/practice.html"));
if (BASE) app.get(BASE, (_req, res) => res.redirect(301, BASE + "/"));
app.use(BASE || "/", express.static(__dirname, { index: "index.html", dotfiles: "ignore", caseSensitive: true }));
app.use((_req, res) => res.status(404).send("Not found"));

app.listen(PORT, () => console.log(`UCAT Mentor on http://localhost:${PORT}${BASE}/`));
