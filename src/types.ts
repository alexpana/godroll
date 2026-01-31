// Bungie API Types

export interface ManifestResponse {
  Response: {
    version: string;
    jsonWorldContentPaths: {
      en: string;
    };
  };
}

export interface DestinyInventoryItemDefinition {
  hash: number;
  displayProperties: {
    name: string;
    description: string;
    icon?: string;
    hasIcon: boolean;
  };
  itemTypeDisplayName?: string;
  itemSubType?: number;
  equippingBlock?: {
    ammoType: number;
    equipmentSlotTypeHash: number;
  };
  sockets?: {
    socketEntries: SocketEntry[];
    socketCategories: SocketCategory[];
  };
  inventory?: {
    tierTypeName?: string;
  };
}

export interface SocketEntry {
  socketTypeHash: number;
  singleInitialItemHash: number;
  reusablePlugSetHash?: number;
  randomizedPlugSetHash?: number;
  reusablePlugItems?: PlugItem[];
  plugSources: number;
}

export interface SocketCategory {
  socketCategoryHash: number;
  socketIndexes: number[];
}

export interface DestinyPlugSetDefinition {
  hash: number;
  reusablePlugItems: PlugItem[];
}

export interface PlugItem {
  plugItemHash: number;
  weight?: number;
}

export interface DestinySocketCategoryDefinition {
  hash: number;
  displayProperties: {
    name: string;
    description: string;
  };
  categoryStyle: number;
}

// Local data types

export interface WeaponData {
  hash: number;
  name: string;
  icon: string;
  iconLocal: string;
  itemTypeDisplayName: string;
  tierTypeName: string;
  ammoType: number;
  damageType: number;
  slot: number;
  perks: PerkColumn[];
}

// Damage type enum
export const DamageType: Record<number, string> = {
  0: "Kinetic",
  1: "Arc",
  2: "Solar",
  3: "Void",
  4: "Raid",
  5: "Stasis",
  6: "Strand",
};

export interface PerkColumn {
  columnIndex: number;
  categoryName: string;
  perks: PerkData[];
}

export interface PerkData {
  hash: number;
  name: string;
  description: string;
  icon: string;
  iconLocal: string;
}

// God roll input format

export interface GodRollsInput {
  weapons: WeaponGodRoll[];
}

export interface WeaponGodRoll {
  hash: number;
  name: string;
  url?: string;
  tier?: string;
  rolls: Roll[];
}

export interface Roll {
  name: string;
  barrel?: PerkTier;
  magazine?: PerkTier;
  perk1?: PerkTier;
  perk2?: PerkTier;
  masterwork?: PerkTier;
  origin?: PerkTier;
  // Legacy support
  column3?: PerkTier;
  column4?: PerkTier;
}

export interface PerkTier {
  best: string[];
  alsoGood?: string[];
}

// Ammo type enum
export const AmmoType: Record<number, string> = {
  1: "Primary",
  2: "Special",
  3: "Heavy",
};

// Equipment slot hashes
export const EquipmentSlot: Record<number, string> = {
  1498876634: "Kinetic",
  2465295065: "Energy",
  953998645: "Power",
};
