// Minimal Express server, mirroring mmi-tutoring's setup so the two can be
// merged later. Production can also run as a Render static site (render.yaml).
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/practice", (_req, res) => res.sendFile(path.join(__dirname, "practice.html")));
app.use(express.static(__dirname, { index: "index.html", dotfiles: "ignore" }));
app.use((_req, res) => res.status(404).sendFile(path.join(__dirname, "index.html")));

app.listen(PORT, () => console.log(`UCAT Mentor on http://localhost:${PORT}`));
