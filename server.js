import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const port = 3001;

const dataPath = path.join(
  __dirname,
  "output",
  "playwright",
  "fund-letters",
  "latest-quarter-content",
  "latest-quarter-fund-letters-with-content.json",
);
const distPath = path.join(__dirname, "dist");

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function previewText(value, maxLength = 240) {
  const normalized = String(value || "").replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "";
  }

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength).trimEnd()}...`;
}

function loadDataset() {
  if (!fs.existsSync(dataPath)) {
    return {
      meta: {
        latestQuarter: null,
        generatedAtUtc: null,
        totalLetters: 0,
      },
      letters: [],
      error: `Missing dataset at ${dataPath}`,
    };
  }

  const raw = fs.readFileSync(dataPath, "utf-8");
  const payload = JSON.parse(raw);
  const letters = Array.isArray(payload.letters) ? payload.letters : [];

  const normalizedLetters = letters.map((letter, index) => {
    const textStem = letter.textPath ? path.basename(letter.textPath, path.extname(letter.textPath)) : "";
    const slug = textStem || `${String(index + 1).padStart(3, "0")}-${slugify(letter.title)}`;
    const fullText = String(letter.full_text || "");

    return {
      slug,
      title: letter.title,
      date: letter.date,
      year: letter.year,
      quarter: letter.quarter,
      wordCount: Number(letter.wordCount || 0),
      extractionType: letter.extractionType || "unknown",
      contentType: letter.contentType || "",
      status: letter.status || "unknown",
      sourceUrl: letter.url || letter.link || "",
      finalUrl: letter.finalUrl || "",
      rawPath: letter.rawPath || "",
      textPath: letter.textPath || "",
      preview: previewText(fullText),
      fullText,
    };
  });

  return {
    meta: {
      latestQuarter: payload.latestQuarter || null,
      generatedAtUtc: payload.generatedAtUtc || null,
      totalLetters: normalizedLetters.length,
      source: payload.source || null,
    },
    letters: normalizedLetters,
    error: null,
  };
}

function getDataset() {
  return loadDataset();
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/letters", (_req, res) => {
  const dataset = getDataset();
  res.json({
    meta: dataset.meta,
    error: dataset.error,
    letters: dataset.letters.map(({ fullText, ...letter }) => letter),
  });
});

app.get("/api/letters/:slug", (req, res) => {
  const dataset = getDataset();
  const letter = dataset.letters.find((item) => item.slug === req.params.slug);

  if (!letter) {
    res.status(404).json({ error: "Letter not found" });
    return;
  }

  res.json(letter);
});

if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
}

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const indexPath = path.join(distPath, "index.html");
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
    return;
  }

  res.status(404).send("Frontend build not found.");
});

app.listen(port, () => {
  console.log(`Whale Wisdom server listening on http://localhost:${port}`);
});
