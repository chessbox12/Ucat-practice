// Minimal Express server, mirroring mmi-tutoring's setup so the two can be
// merged later. Production can also run as a Render static site (render.yaml).
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.get("/api/health", (_req, res) => res.json({ ok: true }));
// Pages are served at the root and at the GitHub Pages sub-path (/Ucat-practice/),
// so local tests can run at the same base path as the live site. All asset paths are relative.
// SITE_DIR=dist serves the public build from scripts/build-pages.sh instead of the repo.
const SITE = path.resolve(__dirname, process.env.SITE_DIR || ".");
const site = express.Router();
site.get("/practice", (_req, res) => res.sendFile(path.join(SITE, "practice.html")));
site.use(express.static(SITE, { index: "index.html", dotfiles: "ignore" }));
app.use("/Ucat-practice", (req, res, next) => (req.originalUrl === "/Ucat-practice" ? res.redirect(301, "/Ucat-practice/") : next()));
app.use("/Ucat-practice", site);
app.use(site);
app.use((_req, res) => res.status(404).sendFile(path.join(SITE, "index.html")));

app.listen(PORT, () => console.log(`UCAT Mentor on http://localhost:${PORT}`));
