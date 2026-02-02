# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Destiny 2 God Roll Viewer - A tool that fetches weapon data from the Bungie API and generates a static HTML page displaying god roll recommendations for Destiny 2 weapons.

## Commands

```bash
# Fetch/update the Destiny 2 manifest (~100MB download)
npm run fetch-manifest

# Fetch data for a specific weapon (by name or hash)
npm run fetch-weapon "M-17 Fast Talker"
npm run fetch-weapon 2742412890

# Generate the static HTML page from god-rolls.json
npm run generate
```

## Deployment

The site is hosted on GitHub Pages at **https://alexpana.github.io/godroll/**

To deploy updates:
```bash
npm run generate
git add docs/ god-rolls.json
git commit -m "Update god rolls"
git push
```

The `docs/` folder contains the static site served by GitHub Pages.

## Architecture

The project has a three-stage pipeline:

1. **fetch-manifest.ts** - Downloads the Destiny 2 manifest from Bungie API and caches it in `data/manifest-content.json`. The manifest contains all game definitions (items, perks, sockets, etc.).

2. **fetch-weapon.ts** - Looks up a weapon in the cached manifest, extracts its perk socket structure, downloads perk icons, and saves the processed weapon data to `data/items/{hash}.json`.

3. **generate-html.ts** - Reads `god-rolls.json` (user-defined god roll configurations), resolves perk data from weapon files and manifest, and generates `docs/index.html`.

## Adding New Weapons

1. Fetch the weapon data: `npm run fetch-weapon "Weapon Name"`
2. Look up god roll recommendations at https://www.blueberries.gg/weapons/{weapon-name}-god-rolls/
3. Add an entry to `god-rolls.json` with the hash, name, tier, URL, and roll configurations
4. Regenerate and deploy: `npm run generate && git add docs/ god-rolls.json && git commit -m "Add weapon" && git push`

## Key Files

- `god-rolls.json` - User-defined god rolls in format: `{ weapons: [{ hash, name, tier, url, rolls: [...] }] }`
- `docs/` - Static site output for GitHub Pages (index.html + icons)
- `data/manifest-content.json` - Cached Bungie manifest (gitignored, ~100MB)
- `data/items/*.json` - Processed weapon data with perk information
- `data/icons/` - Downloaded perk and weapon icons (copied to docs/data/icons/)

## Environment

Requires `BUNGIE_API_KEY` in `.env` file. Get an API key from https://www.bungie.net/en/Application

## Type Definitions

All Bungie API types and local data types are in `src/types.ts`. Key types:
- `WeaponData` - Processed weapon with perks
- `GodRollsInput` / `Roll` - God roll configuration schema
- `DestinyInventoryItemDefinition` - Bungie item definition
