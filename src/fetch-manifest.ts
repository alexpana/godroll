import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import type { ManifestResponse } from "./types.js";

const BUNGIE_BASE_URL = "https://www.bungie.net";
const MANIFEST_URL = `${BUNGIE_BASE_URL}/Platform/Destiny2/Manifest/`;
const DATA_DIR = path.join(process.cwd(), "data");
const MANIFEST_CACHE = path.join(DATA_DIR, "manifest.json");
const MANIFEST_CONTENT = path.join(DATA_DIR, "manifest-content.json");

const API_KEY = process.env.BUNGIE_API_KEY;

if (!API_KEY) {
  console.error("Error: BUNGIE_API_KEY not found in environment.");
  console.error("Create a .env file with: BUNGIE_API_KEY=your-key-here");
  process.exit(1);
}

async function fetchManifest(): Promise<void> {
  // Ensure data directory exists
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  console.log("Fetching manifest metadata...");

  const response = await fetch(MANIFEST_URL, {
    headers: {
      "X-API-Key": API_KEY,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch manifest: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as ManifestResponse;
  const manifestVersion = data.Response.version;
  const contentPath = data.Response.jsonWorldContentPaths.en;

  console.log(`Manifest version: ${manifestVersion}`);

  // Check if we already have this version cached
  if (fs.existsSync(MANIFEST_CACHE)) {
    const cached = JSON.parse(fs.readFileSync(MANIFEST_CACHE, "utf-8"));
    if (cached.version === manifestVersion && fs.existsSync(MANIFEST_CONTENT)) {
      console.log("Manifest already up to date.");
      return;
    }
  }

  // Download the full JSON world content
  const contentUrl = `${BUNGIE_BASE_URL}${contentPath}`;
  console.log(`Downloading manifest content (~100MB)...`);
  console.log(`URL: ${contentUrl}`);

  const contentResponse = await fetch(contentUrl, {
    headers: {
      "X-API-Key": API_KEY,
    },
  });

  if (!contentResponse.ok) {
    throw new Error(`Failed to fetch manifest content: ${contentResponse.status}`);
  }

  const content = await contentResponse.json();

  // Save manifest metadata
  fs.writeFileSync(
    MANIFEST_CACHE,
    JSON.stringify({ version: manifestVersion, contentPath }, null, 2)
  );

  // Save full content
  console.log("Saving manifest content...");
  fs.writeFileSync(MANIFEST_CONTENT, JSON.stringify(content));

  console.log("Manifest downloaded successfully!");
  console.log(`Saved to: ${MANIFEST_CONTENT}`);
}

fetchManifest().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
