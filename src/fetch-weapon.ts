import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import type {
  DestinyInventoryItemDefinition,
  DestinyPlugSetDefinition,
  DestinySocketCategoryDefinition,
  WeaponData,
  PerkColumn,
  PerkData,
} from "./types.js";

const BUNGIE_BASE_URL = "https://www.bungie.net";
const DATA_DIR = path.join(process.cwd(), "data");
const MANIFEST_CONTENT = path.join(DATA_DIR, "manifest-content.json");
const ITEMS_DIR = path.join(DATA_DIR, "items");
const ICONS_DIR = path.join(DATA_DIR, "icons");

const API_KEY = process.env.BUNGIE_API_KEY;

// Socket category hash for weapon perks
const WEAPON_PERKS_CATEGORY = 4241085061;

interface ManifestContent {
  DestinyInventoryItemDefinition: Record<string, DestinyInventoryItemDefinition>;
  DestinyPlugSetDefinition: Record<string, DestinyPlugSetDefinition>;
  DestinySocketCategoryDefinition: Record<string, DestinySocketCategoryDefinition>;
}

let manifestContent: ManifestContent | null = null;

function loadManifest(): ManifestContent {
  if (manifestContent) return manifestContent;

  if (!fs.existsSync(MANIFEST_CONTENT)) {
    console.error("Manifest not found. Run 'npm run fetch-manifest' first.");
    process.exit(1);
  }

  console.log("Loading manifest...");
  const raw = fs.readFileSync(MANIFEST_CONTENT, "utf-8");
  manifestContent = JSON.parse(raw) as ManifestContent;
  console.log("Manifest loaded.");
  return manifestContent;
}

function findWeapon(nameOrHash: string): DestinyInventoryItemDefinition | null {
  const manifest = loadManifest();
  const items = manifest.DestinyInventoryItemDefinition;

  // Try as hash first
  const hash = parseInt(nameOrHash, 10);
  if (!isNaN(hash) && items[hash]) {
    return items[hash];
  }

  // Search by name (case-insensitive)
  const searchName = nameOrHash.toLowerCase();
  for (const item of Object.values(items)) {
    if (
      item.displayProperties?.name?.toLowerCase() === searchName &&
      item.itemTypeDisplayName &&
      (item.itemTypeDisplayName.includes("Weapon") ||
        item.itemTypeDisplayName.includes("Auto Rifle") ||
        item.itemTypeDisplayName.includes("Scout Rifle") ||
        item.itemTypeDisplayName.includes("Pulse Rifle") ||
        item.itemTypeDisplayName.includes("Hand Cannon") ||
        item.itemTypeDisplayName.includes("Sidearm") ||
        item.itemTypeDisplayName.includes("Submachine Gun") ||
        item.itemTypeDisplayName.includes("Shotgun") ||
        item.itemTypeDisplayName.includes("Sniper Rifle") ||
        item.itemTypeDisplayName.includes("Fusion Rifle") ||
        item.itemTypeDisplayName.includes("Grenade Launcher") ||
        item.itemTypeDisplayName.includes("Rocket Launcher") ||
        item.itemTypeDisplayName.includes("Sword") ||
        item.itemTypeDisplayName.includes("Machine Gun") ||
        item.itemTypeDisplayName.includes("Bow") ||
        item.itemTypeDisplayName.includes("Glaive") ||
        item.itemTypeDisplayName.includes("Trace Rifle"))
    ) {
      return item;
    }
  }

  return null;
}

async function downloadIcon(iconPath: string, localName: string): Promise<string> {
  if (!iconPath) return "";

  const url = `${BUNGIE_BASE_URL}${iconPath}`;
  const ext = path.extname(iconPath) || ".png";
  const localPath = path.join(ICONS_DIR, `${localName}${ext}`);
  const relativePath = `data/icons/${localName}${ext}`;

  if (fs.existsSync(localPath)) {
    return relativePath;
  }

  console.log(`Downloading icon: ${localName}`);

  const response = await fetch(url, {
    headers: API_KEY ? { "X-API-Key": API_KEY } : {},
  });

  if (!response.ok) {
    console.warn(`Failed to download icon: ${url}`);
    return "";
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(localPath, buffer);

  return relativePath;
}

async function fetchWeaponPerks(weapon: DestinyInventoryItemDefinition): Promise<PerkColumn[]> {
  const manifest = loadManifest();
  const items = manifest.DestinyInventoryItemDefinition;
  const plugSets = manifest.DestinyPlugSetDefinition;

  const perkColumns: PerkColumn[] = [];

  if (!weapon.sockets?.socketEntries || !weapon.sockets?.socketCategories) {
    return perkColumns;
  }

  // Find the perks category
  const perksCategory = weapon.sockets.socketCategories.find(
    (cat) => cat.socketCategoryHash === WEAPON_PERKS_CATEGORY
  );

  if (!perksCategory) {
    console.log("No perks category found for weapon");
    return perkColumns;
  }

  console.log(`Perk socket indexes: ${perksCategory.socketIndexes.join(", ")}`);

  for (let i = 0; i < perksCategory.socketIndexes.length; i++) {
    const socketIndex = perksCategory.socketIndexes[i];
    const socketEntry = weapon.sockets.socketEntries[socketIndex];

    if (!socketEntry) continue;

    // Get plug items - either from a plug set or directly on the socket entry
    let plugItems: { plugItemHash: number }[] = [];

    const plugSetHash =
      socketEntry.randomizedPlugSetHash || socketEntry.reusablePlugSetHash;

    if (plugSetHash) {
      const plugSet = plugSets[plugSetHash];
      if (plugSet?.reusablePlugItems) {
        plugItems = plugSet.reusablePlugItems;
      }
    } else if (socketEntry.reusablePlugItems) {
      // Some weapons have perks directly on the socket entry
      plugItems = socketEntry.reusablePlugItems;
    }

    if (plugItems.length === 0) continue;

    const perks: PerkData[] = [];

    for (const plugItem of plugItems) {
      const perkDef = items[plugItem.plugItemHash];
      if (!perkDef?.displayProperties?.name) continue;

      // Skip placeholder perks (like "Randomized Perks")
      const name = perkDef.displayProperties.name;
      if (name.includes("Randomized") || name.includes("Empty") || name.includes("Socket")) {
        continue;
      }

      const iconLocal = await downloadIcon(
        perkDef.displayProperties.icon || "",
        `perk_${perkDef.hash}`
      );

      perks.push({
        hash: perkDef.hash,
        name: perkDef.displayProperties.name,
        description: perkDef.displayProperties.description || "",
        icon: perkDef.displayProperties.icon || "",
        iconLocal,
      });
    }

    // Dedupe by name (keep first occurrence)
    const seen = new Set<string>();
    const uniquePerks = perks.filter((p) => {
      if (seen.has(p.name)) return false;
      seen.add(p.name);
      return true;
    });

    // Label as columns 3 and 4 (standard D2 perk column terminology)
    const columnNum = i + 3;
    perkColumns.push({
      columnIndex: columnNum,
      categoryName: `Column ${columnNum}`,
      perks: uniquePerks,
    });
  }

  return perkColumns;
}

async function fetchWeapon(nameOrHash: string): Promise<void> {
  // Ensure directories exist
  if (!fs.existsSync(ITEMS_DIR)) {
    fs.mkdirSync(ITEMS_DIR, { recursive: true });
  }
  if (!fs.existsSync(ICONS_DIR)) {
    fs.mkdirSync(ICONS_DIR, { recursive: true });
  }

  const weapon = findWeapon(nameOrHash);

  if (!weapon) {
    console.error(`Weapon not found: ${nameOrHash}`);
    process.exit(1);
  }

  console.log(`Found weapon: ${weapon.displayProperties.name} (${weapon.hash})`);
  console.log(`Type: ${weapon.itemTypeDisplayName}`);

  // Download weapon icon
  const iconLocal = await downloadIcon(
    weapon.displayProperties.icon || "",
    `weapon_${weapon.hash}`
  );

  // Fetch all perks
  const perks = await fetchWeaponPerks(weapon);

  console.log(`\nPerk columns: ${perks.length}`);
  for (const col of perks) {
    console.log(`  ${col.categoryName}: ${col.perks.length} perks`);
  }

  const weaponData: WeaponData = {
    hash: weapon.hash,
    name: weapon.displayProperties.name,
    icon: weapon.displayProperties.icon || "",
    iconLocal,
    itemTypeDisplayName: weapon.itemTypeDisplayName || "Unknown",
    tierTypeName: weapon.inventory?.tierTypeName || "Legendary",
    ammoType: weapon.equippingBlock?.ammoType || 1,
    damageType: weapon.defaultDamageType || 0,
    slot: weapon.equippingBlock?.equipmentSlotTypeHash || 0,
    perks,
  };

  const outputPath = path.join(ITEMS_DIR, `${weapon.hash}.json`);
  fs.writeFileSync(outputPath, JSON.stringify(weaponData, null, 2));
  console.log(`\nSaved to: ${outputPath}`);

  // Print available perks for easy reference
  console.log("\n--- Available Perks ---");
  for (const col of perks) {
    console.log(`\n${col.categoryName}:`);
    for (const perk of col.perks) {
      console.log(`  - ${perk.name}`);
    }
  }
}

// Main
const args = process.argv.slice(2);
if (args.length === 0) {
  console.log("Usage: npm run fetch-weapon <weapon-name-or-hash>");
  console.log('Example: npm run fetch-weapon "M-17 Fast Talker"');
  console.log("Example: npm run fetch-weapon 2742412890");
  process.exit(1);
}

fetchWeapon(args.join(" ")).catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
