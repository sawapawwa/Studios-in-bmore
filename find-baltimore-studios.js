#!/usr/bin/env node

/**
 * Find studios within a radius of Baltimore City, MD using OpenStreetMap data.
 *
 * Usage:
 *   node find-baltimore-studios.js
 *   node find-baltimore-studios.js --radius-miles 30 --output studios.json --csv studios.csv
 *   node find-baltimore-studios.js --enrich-websites
 */

const DEFAULT_CENTER = "Baltimore City, MD";
const DEFAULT_RADIUS_MILES = 30;
const MILES_TO_METERS = 1609.34;

function parseArgs(argv) {
  const args = {
    center: DEFAULT_CENTER,
    radiusMiles: DEFAULT_RADIUS_MILES,
    output: "studios-baltimore.json",
    csv: "studios-baltimore.csv",
    excel: "studios-baltimore.xlsx",
    enrichWebsites: false,
  };

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--center":
        args.center = argv[++i];
        break;
      case "--radius-miles":
        args.radiusMiles = Number(argv[++i]);
        break;
      case "--output":
        args.output = argv[++i];
        break;
      case "--csv":
        args.csv = argv[++i];
        break;
      case "--excel":
        args.excel = argv[++i];
        break;
      case "--enrich-websites":
        args.enrichWebsites = true;
        break;
      case "-h":
      case "--help":
        printHelp();
        process.exit(0);
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!Number.isFinite(args.radiusMiles) || args.radiusMiles <= 0) {
    throw new Error("--radius-miles must be a positive number");
  }

  return args;
}

function printHelp() {
  console.log(`\nFind studios around Baltimore City, MD and extract contact information.\n
Options:
  --center <text>         Center location for radius search (default: "${DEFAULT_CENTER}")
  --radius-miles <num>    Search radius in miles (default: ${DEFAULT_RADIUS_MILES})
  --output <file>         JSON output path (default: studios-baltimore.json)
  --csv <file>            CSV output path (default: studios-baltimore.csv)
  --excel <file>          Excel output path (default: studios-baltimore.xlsx)
  --enrich-websites       Try to scrape email/phone from listed websites
  -h, --help              Show this help message\n`);
}

async function writeExcelFile(outputPath, rows) {
  let XLSX;
  try {
    XLSX = await import("xlsx");
  } catch {
    throw new Error(
      'Excel export requires the "xlsx" package. Install with: npm install'
    );
  }

  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(workbook, worksheet, "Studios");
  XLSX.writeFile(workbook, outputPath);
}

async function geocodePlace(placeName) {
  const params = new URLSearchParams({
    q: placeName,
    format: "json",
    limit: "1",
  });

  const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
  const response = await fetch(url, {
    headers: {
      "User-Agent": "StudiosFinder/1.0 (contact: local-script)",
      "Accept-Language": "en",
    },
  });

  if (!response.ok) {
    throw new Error(`Geocoding request failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`Could not geocode place: ${placeName}`);
  }

  return {
    lat: Number(data[0].lat),
    lon: Number(data[0].lon),
    displayName: data[0].display_name,
  };
}

function overpassQuery(lat, lon, radiusMeters) {
  return `
[out:json][timeout:60];
(
  node(around:${radiusMeters},${lat},${lon})["name"~"studio",i];
  way(around:${radiusMeters},${lat},${lon})["name"~"studio",i];
  relation(around:${radiusMeters},${lat},${lon})["name"~"studio",i];
  node(around:${radiusMeters},${lat},${lon})["amenity"="studio"];
  way(around:${radiusMeters},${lat},${lon})["amenity"="studio"];
  relation(around:${radiusMeters},${lat},${lon})["amenity"="studio"];
);
out center tags;`;
}

function buildAddress(tags = {}) {
  const parts = [
    [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" "),
    tags["addr:city"],
    tags["addr:state"],
    tags["addr:postcode"],
    tags["addr:country"],
  ].filter(Boolean);

  return parts.join(", ");
}

function normalizePhone(text) {
  if (!text) return null;
  return text.replace(/\s+/g, " ").trim();
}

function extractEmails(text) {
  if (!text) return [];
  const matches = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
  return [...new Set(matches.map((m) => m.toLowerCase()))];
}

function extractPhones(text) {
  if (!text) return [];
  const matches = text.match(/(?:\+1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})/g) || [];
  return [...new Set(matches.map((m) => normalizePhone(m)))];
}

async function tryWebsiteContactInfo(url) {
  if (!url) return { websiteEmails: [], websitePhones: [] };

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { websiteEmails: [], websitePhones: [] };
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { websiteEmails: [], websitePhones: [] };
  }

  try {
    const res = await fetch(parsed.toString(), {
      headers: { "User-Agent": "StudiosFinder/1.0 (contact: local-script)" },
      redirect: "follow",
    });
    if (!res.ok) return { websiteEmails: [], websitePhones: [] };

    const html = await res.text();
    const websiteEmails = extractEmails(html);
    const websitePhones = extractPhones(html);

    return { websiteEmails, websitePhones };
  } catch {
    return { websiteEmails: [], websitePhones: [] };
  }
}

function toCsv(rows) {
  const headers = [
    "business_name",
    "address",
    "city",
    "state",
    "postcode",
    "phone",
    "email",
    "website",
    "latitude",
    "longitude",
    "source",
  ];

  const escape = (value) => {
    const str = value == null ? "" : String(value);
    if (str.includes('"') || str.includes(",") || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(","));
  }
  return lines.join("\n");
}

async function main() {
  const fs = await import("node:fs/promises");
  const args = parseArgs(process.argv);

  console.log(`Geocoding center: ${args.center}`);
  const center = await geocodePlace(args.center);
  const radiusMeters = Math.round(args.radiusMiles * MILES_TO_METERS);

  console.log(`Searching for studios within ${args.radiusMiles} miles (${radiusMeters} meters)...`);

  const query = overpassQuery(center.lat, center.lon, radiusMeters);
  const response = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: query,
    headers: {
      "Content-Type": "text/plain",
      "User-Agent": "StudiosFinder/1.0 (contact: local-script)",
    },
  });

  if (!response.ok) {
    throw new Error(`Overpass request failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const elements = data.elements || [];

  const seen = new Set();
  const results = [];

  for (const element of elements) {
    const tags = element.tags || {};
    const name = tags.name;
    if (!name) continue;

    const key = `${name.toLowerCase()}|${tags["addr:housenumber"] || ""}|${tags["addr:street"] || ""}|${tags["addr:postcode"] || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const basePhone = normalizePhone(
      tags.phone || tags["contact:phone"] || tags["telephone"] || ""
    );
    const baseEmail = (tags.email || tags["contact:email"] || "").trim() || null;
    const website = tags.website || tags["contact:website"] || null;

    let websiteEmails = [];
    let websitePhones = [];
    if (args.enrichWebsites && website) {
      const enriched = await tryWebsiteContactInfo(website);
      websiteEmails = enriched.websiteEmails;
      websitePhones = enriched.websitePhones;
    }

    const lat = element.lat ?? element.center?.lat ?? null;
    const lon = element.lon ?? element.center?.lon ?? null;

    results.push({
      business_name: name,
      address: buildAddress(tags),
      city: tags["addr:city"] || "",
      state: tags["addr:state"] || "",
      postcode: tags["addr:postcode"] || "",
      phone: [basePhone, ...websitePhones].filter(Boolean).join(" | "),
      email: [baseEmail, ...websiteEmails].filter(Boolean).join(" | "),
      website: website || "",
      latitude: lat,
      longitude: lon,
      source: "OpenStreetMap/Overpass",
    });
  }

  results.sort((a, b) => a.business_name.localeCompare(b.business_name));

  await fs.writeFile(args.output, JSON.stringify({
    search_center: center,
    radius_miles: args.radiusMiles,
    total_results: results.length,
    studios: results,
  }, null, 2));

  await fs.writeFile(args.csv, toCsv(results));
  await writeExcelFile(args.excel, results);

  console.log(`Done. Found ${results.length} studios.`);
  console.log(`JSON: ${args.output}`);
  console.log(`CSV:  ${args.csv}`);
  console.log(`Excel:${args.excel}`);
  console.log("Note: contact data depends on what businesses publish in OpenStreetMap and their websites.");
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
