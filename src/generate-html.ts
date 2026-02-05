import * as fs from "fs";
import * as path from "path";
import type { GodRollsInput, WeaponData, PerkData } from "./types.js";

const BUNGIE_BASE_URL = "https://www.bungie.net";
const DATA_DIR = path.join(process.cwd(), "data");
const ITEMS_DIR = path.join(DATA_DIR, "items");
const ICONS_DIR = path.join(DATA_DIR, "icons");
const MANIFEST_CONTENT = path.join(DATA_DIR, "manifest-content.json");
const GOD_ROLLS_PATH = path.join(process.cwd(), "god-rolls.json");
const DOCS_DIR = path.join(process.cwd(), "docs");
const DOCS_ICONS_DIR = path.join(DOCS_DIR, "data", "icons");
const OUTPUT_PATH = path.join(DOCS_DIR, "index.html");

// Cache for manifest perk lookups
let manifestCache: Record<string, any> | null = null;
const perkCache: Map<string, PerkData | null> = new Map();

const AmmoTypeNames: Record<number, string> = {
  1: "Primary",
  2: "Special",
  3: "Heavy",
};

const EquipmentSlotNames: Record<number, string> = {
  1498876634: "Kinetic",
  2465295065: "Energy",
  953998645: "Power",
};

const DamageTypeNames: Record<number, string> = {
  0: "Kinetic",
  1: "Kinetic",
  2: "Arc",
  3: "Solar",
  4: "Void",
  6: "Stasis",
  7: "Strand",
};

function loadGodRolls(): GodRollsInput {
  if (!fs.existsSync(GOD_ROLLS_PATH)) {
    console.error("god-rolls.json not found. Create one first.");
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(GOD_ROLLS_PATH, "utf-8"));
}

function loadManifest(): Record<string, any> {
  if (manifestCache) return manifestCache;
  if (!fs.existsSync(MANIFEST_CONTENT)) {
    console.error("Manifest not found. Run 'npm run fetch-manifest' first.");
    process.exit(1);
  }
  console.log("Loading manifest for perk lookup...");
  manifestCache = JSON.parse(fs.readFileSync(MANIFEST_CONTENT, "utf-8"));
  return manifestCache!;
}

async function downloadIcon(iconPath: string, localName: string): Promise<string> {
  if (!iconPath) return "";

  if (!fs.existsSync(ICONS_DIR)) {
    fs.mkdirSync(ICONS_DIR, { recursive: true });
  }
  if (!fs.existsSync(DOCS_ICONS_DIR)) {
    fs.mkdirSync(DOCS_ICONS_DIR, { recursive: true });
  }

  const ext = path.extname(iconPath) || ".png";
  const localPath = path.join(ICONS_DIR, `${localName}${ext}`);
  const docsPath = path.join(DOCS_ICONS_DIR, `${localName}${ext}`);
  const relativePath = `data/icons/${localName}${ext}`;

  if (fs.existsSync(localPath)) {
    // Ensure icon is also in docs folder
    if (!fs.existsSync(docsPath)) {
      fs.copyFileSync(localPath, docsPath);
    }
    return relativePath;
  }

  const url = `${BUNGIE_BASE_URL}${iconPath}`;
  console.log(`Downloading icon: ${localName}`);

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Failed to download icon: ${url}`);
      return "";
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(localPath, buffer);
    fs.writeFileSync(docsPath, buffer);
    return relativePath;
  } catch (err) {
    console.warn(`Error downloading icon: ${url}`);
    return "";
  }
}

async function findPerkInManifest(name: string): Promise<PerkData | null> {
  const cacheKey = name.toLowerCase();
  if (perkCache.has(cacheKey)) {
    return perkCache.get(cacheKey)!;
  }

  const manifest = loadManifest();
  const items = manifest.DestinyInventoryItemDefinition as Record<string, any>;

  const searchName = name.toLowerCase();

  // First pass: exact match
  for (const item of Object.values(items)) {
    if (
      item.displayProperties?.name?.toLowerCase() === searchName &&
      item.plug
    ) {
      const iconLocal = await downloadIcon(
        item.displayProperties.icon || "",
        `perk_${item.hash}`
      );

      const perk: PerkData = {
        hash: item.hash,
        name: name, // Use the search name for display
        description: item.displayProperties.description || "",
        icon: item.displayProperties.icon || "",
        iconLocal,
      };
      perkCache.set(cacheKey, perk);
      return perk;
    }
  }

  // Second pass: partial match (for masterworks like "Tier 10: Handling" -> "Handling")
  for (const item of Object.values(items)) {
    const itemName = item.displayProperties?.name?.toLowerCase() || "";
    if (
      item.plug &&
      item.displayProperties?.icon &&
      (itemName.endsWith(`: ${searchName}`) || itemName.endsWith(searchName))
    ) {
      const iconLocal = await downloadIcon(
        item.displayProperties.icon || "",
        `perk_${item.hash}`
      );

      const perk: PerkData = {
        hash: item.hash,
        name: name, // Use the search name for display
        description: item.displayProperties.description || "",
        icon: item.displayProperties.icon || "",
        iconLocal,
      };
      perkCache.set(cacheKey, perk);
      return perk;
    }
  }

  perkCache.set(cacheKey, null);
  return null;
}

function loadWeaponData(hash: number): WeaponData | null {
  const filePath = path.join(ITEMS_DIR, `${hash}.json`);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

async function findPerkByName(weapon: WeaponData, name: string, columnIndex: number): Promise<PerkData | null> {
  // First, try to find in weapon's stored perks
  const column = weapon.perks.find((c) => c.columnIndex === columnIndex);
  if (column) {
    const searchName = name.toLowerCase();
    const found = column.perks.find((p) => p.name.toLowerCase() === searchName);
    if (found) return found;
  }

  // Fall back to manifest lookup
  return findPerkInManifest(name);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function generatePerkHtml(
  perk: PerkData | null,
  perkName: string,
  isBest: boolean
): string {
  if (!perk) {
    return `
      <div class="perk perk-missing ${isBest ? "perk-best" : "perk-good"}">
        <div class="perk-icon-placeholder"></div>
        <div class="perk-content">
          <div class="perk-name">${escapeHtml(perkName)}</div>
          <div class="perk-description">Perk not found</div>
        </div>
      </div>
    `;
  }

  const iconSrc = perk.iconLocal || `https://www.bungie.net${perk.icon}`;

  return `
    <div class="perk ${isBest ? "perk-best" : "perk-good"}">
      <img class="perk-icon" src="${iconSrc}" alt="${escapeHtml(perk.name)}" />
      <div class="perk-content">
        <div class="perk-name">${escapeHtml(perk.name)}</div>
        <div class="perk-description">${escapeHtml(perk.description)}</div>
      </div>
    </div>
  `;
}

interface PerkSlot {
  label: string;
  key: string;
  columnIndex: number; // Maps to weapon data column
}

const PERK_SLOTS: PerkSlot[] = [
  { label: "Barrel", key: "barrel", columnIndex: 1 },
  { label: "Magazine", key: "magazine", columnIndex: 2 },
  { label: "Perk 1", key: "perk1", columnIndex: 3 },
  { label: "Perk 2", key: "perk2", columnIndex: 4 },
  { label: "Origin", key: "origin", columnIndex: 5 },
  { label: "Masterwork", key: "masterwork", columnIndex: 0 },
];

interface ResolvedPerk {
  name: string;
  icon: string;
  description: string;
}

async function resolvePerk(name: string, weapon: WeaponData | null, columnIndex: number): Promise<ResolvedPerk> {
  // First try to find in weapon's stored perks
  if (weapon && columnIndex > 0) {
    const column = weapon.perks.find((c) => c.columnIndex === columnIndex);
    if (column) {
      const searchName = name.toLowerCase();
      const found = column.perks.find((p) => p.name.toLowerCase() === searchName);
      if (found) {
        return {
          name: found.name,
          icon: found.iconLocal || `https://www.bungie.net${found.icon}`,
          description: found.description,
        };
      }
    }
  }

  // Fall back to manifest lookup
  const perk = await findPerkInManifest(name);
  if (perk) {
    return {
      name: perk.name,
      icon: perk.iconLocal || `https://www.bungie.net${perk.icon}`,
      description: perk.description,
    };
  }
  return { name, icon: "", description: "" };
}

function renderPerk(perk: ResolvedPerk, isAlsoGood: boolean = false): string {
  const iconHtml = perk.icon
    ? `<img class="perk-icon" src="${perk.icon}" alt="${escapeHtml(perk.name)}" />`
    : `<div class="perk-icon-placeholder"></div>`;

  const classes = isAlsoGood ? "perk perk-alt" : "perk";
  const descHtml = perk.description
    ? `<div class="perk-description">${escapeHtml(perk.description)}</div>`
    : "";

  return `
    <div class="${classes}">
      ${iconHtml}
      <div class="perk-content">
        <div class="perk-name">${escapeHtml(perk.name)}</div>
        ${descHtml}
      </div>
    </div>
  `;
}

async function formatPerkRow(
  tier: { best: string[]; alsoGood?: string[] } | undefined,
  weapon: WeaponData | null,
  columnIndex: number
): Promise<string> {
  if (!tier) return "";

  let html = '<div class="perk-list">';

  // Best perks
  for (const name of tier.best) {
    const perk = await resolvePerk(name, weapon, columnIndex);
    html += renderPerk(perk, false);
  }

  // Also good perks
  if (tier.alsoGood?.length) {
    html += '<div class="also-good-section"><span class="also-good-label">also good:</span>';
    for (const name of tier.alsoGood) {
      const perk = await resolvePerk(name, weapon, columnIndex);
      html += renderPerk(perk, true);
    }
    html += '</div>';
  }

  html += '</div>';
  return html;
}

async function generateWeaponCard(
  godRoll: GodRollsInput["weapons"][0],
  weapon: WeaponData
): Promise<string> {
  // Ensure weapon icon is copied to docs folder
  if (weapon.iconLocal) {
    const localPath = path.join(process.cwd(), weapon.iconLocal);
    const docsPath = path.join(DOCS_ICONS_DIR, path.basename(weapon.iconLocal));
    if (fs.existsSync(localPath) && !fs.existsSync(docsPath)) {
      fs.copyFileSync(localPath, docsPath);
    }
  }
  const iconSrc = weapon.iconLocal || `https://www.bungie.net${weapon.icon}`;
  const ammoType = AmmoTypeNames[weapon.ammoType] || "Unknown";
  const slot = EquipmentSlotNames[weapon.slot] || "Unknown";
  const damageType = DamageTypeNames[weapon.damageType] || "Kinetic";

  let rollsHtml = "";

  for (const roll of godRoll.rolls) {
    let rowsHtml = "";

    // Map legacy column3/column4 to perk1/perk2
    const rollData = {
      ...roll,
      perk1: roll.perk1 || roll.column3,
      perk2: roll.perk2 || roll.column4,
    };

    for (const perkSlot of PERK_SLOTS) {
      const tier = rollData[perkSlot.key as keyof typeof rollData] as { best: string[]; alsoGood?: string[] } | undefined;
      if (!tier) continue;

      const perkHtml = await formatPerkRow(tier, weapon, perkSlot.columnIndex);
      if (!perkHtml) continue;

      rowsHtml += `
        <tr>
          <td class="slot-label">${perkSlot.label}</td>
          <td class="slot-perks">${perkHtml}</td>
        </tr>
      `;
    }

    // Extract just the roll type (e.g., "PvE" from "PvE Roll: All-Around")
    const badgeName = roll.name.split(/\s*Roll\s*|:/i)[0].trim();
    const rollTypeClass = badgeName.toLowerCase().includes('pvp') ? 'roll-badge-pvp' : 'roll-badge-pve';
    const tierBadge = godRoll.tier ? `<span class="tier-badge tier-${godRoll.tier.toLowerCase()}">${godRoll.tier}</span>` : "";

    rollsHtml += `
      <div class="roll">
        <div class="roll-badges-overlay">
          <span class="roll-badge ${rollTypeClass}">${escapeHtml(badgeName)}</span>
          ${tierBadge}
        </div>
        <table class="perk-table">
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;
  }

  const weaponName = godRoll.url
    ? `<a href="${escapeHtml(godRoll.url)}" target="_blank" class="weapon-name-link">${escapeHtml(weapon.name)}</a>`
    : escapeHtml(weapon.name);

  return `
    <div class="weapon-card">
      <div class="weapon-header">
        <img class="weapon-icon" src="${iconSrc}" alt="${escapeHtml(weapon.name)}" />
        <div class="weapon-info">
          <div class="weapon-name">${weaponName}</div>
          <div class="weapon-type">${escapeHtml(weapon.itemTypeDisplayName)}</div>
          <div class="weapon-meta"><span class="damage-${damageType.toLowerCase()}">${damageType}</span> | ${slot} | ${ammoType}</div>
        </div>
      </div>
      <div class="rolls">
        ${rollsHtml}
      </div>
    </div>
  `;
}

async function generateHtml(godRolls: GodRollsInput): Promise<string> {
  let weaponCardsHtml = "";
  let missingWeapons: string[] = [];

  for (const godRoll of godRolls.weapons) {
    const weapon = loadWeaponData(godRoll.hash);
    if (!weapon) {
      missingWeapons.push(`${godRoll.name} (${godRoll.hash})`);
      continue;
    }
    weaponCardsHtml += await generateWeaponCard(godRoll, weapon);
  }

  if (missingWeapons.length > 0) {
    console.warn("Warning: Missing weapon data for:");
    for (const name of missingWeapons) {
      console.warn(`  - ${name}`);
    }
    console.warn("Run 'npm run fetch-weapon <name>' to fetch them.");
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" type="image/svg+xml" href="favicon.svg">
  <title>Destiny 2 God Rolls</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
      background: #1d2122;
      color: #dbdee0;
      min-height: 100vh;
      padding: 20px;
    }

    h1 {
      text-align: center;
      margin-bottom: 30px;
      color: #fff;
      font-size: 2rem;
    }

    h1 span {
      color: #3498db;
    }

    .container {
      max-width: 900px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .weapon-card {
      background: #282f2f;
      border-radius: 8px;
      padding: 16px 20px;
      border: 1px solid #343c3d;
    }

    .weapon-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
      padding-bottom: 12px;
      border-bottom: 1px solid #343c3d;
    }

    .weapon-icon {
      width: 56px;
      height: 56px;
      border-radius: 6px;
      background: #1d2122;
    }

    .weapon-info {
      flex: 1;
    }

    .weapon-name {
      font-size: 1.1rem;
      font-weight: 600;
      color: #fff;
    }

    .weapon-name-link {
      color: inherit;
      text-decoration: none;
    }

    .weapon-name-link:hover {
      text-decoration: underline;
    }

    .weapon-type {
      color: #8c9b9d;
      font-size: 0.85rem;
    }

    .weapon-meta {
      color: #5e6d6f;
      font-size: 0.8rem;
    }

    .damage-kinetic {
      color: #c3bcb4;
    }

    .damage-arc {
      color: #7aecf5;
    }

    .damage-solar {
      color: #f2721b;
    }

    .damage-void {
      color: #b185df;
    }

    .damage-stasis {
      color: #4d88ff;
    }

    .damage-strand {
      color: #35e366;
    }

    .rolls {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .roll {
      background: #1d2122;
      border-radius: 6px;
      overflow: hidden;
      position: relative;
    }

    .roll-badges-overlay {
      position: absolute;
      top: 8px;
      right: 8px;
      display: flex;
      gap: 6px;
      z-index: 1;
    }

    .roll-badge {
      font-size: 0.65rem;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 3px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .roll-badge-pve {
      background: #3498db;
      color: #fff;
    }

    .roll-badge-pvp {
      background: #e74c3c;
      color: #fff;
    }

    .tier-badge {
      font-size: 0.65rem;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 3px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .tier-badge.tier-s {
      background: #f1c40f;
      color: #000;
    }

    .tier-badge.tier-a {
      background: #2ecc71;
      color: #000;
    }

    .tier-badge.tier-b {
      background: #3498db;
      color: #fff;
    }

    .tier-badge.tier-c {
      background: #9b59b6;
      color: #fff;
    }

    .tier-badge.tier-d {
      background: #e74c3c;
      color: #fff;
    }

    .perk-table {
      width: 100%;
      border-collapse: collapse;
    }

    .perk-table tr {
      border-bottom: 1px solid #282f2f;
    }

    .perk-table tr:last-child {
      border-bottom: none;
    }

    .slot-label {
      width: 100px;
      padding: 8px 12px;
      font-size: 0.75rem;
      font-weight: 600;
      color: #8c9b9d;
      background: #232a2a;
      text-align: left;
      vertical-align: middle;
    }

    .slot-perks {
      padding: 8px 12px;
      font-size: 0.85rem;
      color: #dbdee0;
    }

    .perk-list {
      display: flex;
      flex-direction: row;
      gap: 16px;
    }

    .perk {
      flex: 1;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px;
      background: #282f2f;
      border-radius: 6px;
    }

    .perk-alt {
      opacity: 0.7;
      background: #232a2a;
    }

    .perk-icon {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: #1d2122;
      flex-shrink: 0;
    }

    .perk-icon-placeholder {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: #343c3d;
      flex-shrink: 0;
    }

    .perk-content {
      flex: 1;
      min-width: 0;
    }

    .perk-name {
      font-size: 0.95rem;
      font-weight: 600;
      color: #fff;
      margin-bottom: 4px;
    }

    .perk-description {
      font-size: 0.8rem;
      color: #8c9b9d;
      line-height: 1.4;
    }

    .also-good-section {
      display: contents;
    }

    .also-good-label {
      display: none;
    }

    /* Mobile */
    @media (max-width: 500px) {
      .container {
        grid-template-columns: 1fr;
      }

      .perk-columns {
        grid-template-columns: 1fr;
      }

      .weapon-icon {
        width: 60px;
        height: 60px;
      }
    }
    .search-container {
      max-width: 900px;
      margin: 0 auto 20px;
    }

    .search-input {
      width: 100%;
      padding: 12px 16px;
      font-size: 1rem;
      background: #282f2f;
      border: 1px solid #343c3d;
      border-radius: 6px;
      color: #fff;
      outline: none;
    }

    .search-input::placeholder {
      color: #5e6d6f;
    }

    .search-input:focus {
      border-color: #3498db;
    }

    .weapon-card.hidden {
      display: none;
    }

    .no-results {
      text-align: center;
      color: #5e6d6f;
      padding: 40px;
      display: none;
    }

    .no-results.visible {
      display: block;
    }

    .useful-links {
      max-width: 900px;
      margin: 0 auto 20px;
      display: flex;
      justify-content: center;
      gap: 20px;
      flex-wrap: wrap;
    }

    .useful-links a {
      color: #8c9b9d;
      text-decoration: none;
      font-size: 0.9rem;
      transition: color 0.2s;
    }

    .useful-links a:hover {
      color: #3498db;
    }
  </style>
</head>
<body>
  <h1>God Rolls</h1>
  <div class="useful-links">
    <a href="https://www.blueberries.gg/" target="_blank">Blueberries</a>
    <a href="https://app.destinyitemmanager.com/" target="_blank">DIM</a>
    <a href="https://www.light.gg/" target="_blank">light.gg</a>
    <a href="https://destinyperks.com/" target="_blank">Destiny Perks</a>
    <a href="https://destinyrecipes.com/vault" target="_blank">Vault Cleaner</a>
  </div>
  <div class="search-container">
    <input type="text" class="search-input" placeholder="Search weapons..." id="searchInput" />
  </div>
  <div class="container" id="weaponContainer">
    ${weaponCardsHtml}
  </div>
  <div class="no-results" id="noResults">No weapons found</div>
  <script>
    const searchInput = document.getElementById('searchInput');
    const container = document.getElementById('weaponContainer');
    const noResults = document.getElementById('noResults');
    const weapons = container.querySelectorAll('.weapon-card');

    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase().trim();
      let visibleCount = 0;

      weapons.forEach(card => {
        const name = card.querySelector('.weapon-name').textContent.toLowerCase();
        const type = card.querySelector('.weapon-type').textContent.toLowerCase();
        const matches = !query || name.includes(query) || type.includes(query);

        card.classList.toggle('hidden', !matches);
        if (matches) visibleCount++;
      });

      noResults.classList.toggle('visible', visibleCount === 0);
    });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    });
  </script>
</body>
</html>`;
}

// Main
async function main() {
  if (!fs.existsSync(DOCS_DIR)) {
    fs.mkdirSync(DOCS_DIR, { recursive: true });
  }
  const godRolls = loadGodRolls();
  const html = await generateHtml(godRolls);
  fs.writeFileSync(OUTPUT_PATH, html);
  console.log(`Generated: ${OUTPUT_PATH}`);
  console.log(`Weapons: ${godRolls.weapons.length}`);
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
