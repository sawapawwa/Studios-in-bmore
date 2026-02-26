#!/usr/bin/env node

const path = require("node:path");
const express = require("express");
const { findStudios, toCsv, writeExcelFile } = require("./find-baltimore-studios");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.post("/api/search", async (req, res) => {
  try {
    const { center, radiusMiles, enrichWebsites, format } = req.body || {};

    const output = await findStudios({
      center: center || "Baltimore City, MD",
      radiusMiles: Number(radiusMiles) || 30,
      enrichWebsites: Boolean(enrichWebsites),
    });

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", 'attachment; filename="studios-baltimore.csv"');
      return res.send(toCsv(output.studios));
    }

    if (format === "excel") {
      const tmpPath = path.join(__dirname, `studios-${Date.now()}.xlsx`);
      await writeExcelFile(tmpPath, output.studios);
      return res.download(tmpPath, "studios-baltimore.xlsx", async () => {
        const fs = await import("node:fs/promises");
        await fs.unlink(tmpPath).catch(() => {});
      });
    }

    return res.json(output);
  } catch (error) {
    return res.status(500).json({ error: error.message || "Search failed" });
  }
});

app.listen(PORT, () => {
  console.log(`Studio Finder UI running at http://localhost:${PORT}`);
});
