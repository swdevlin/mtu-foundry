# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repository is one of four that make up My Traveller Universe. Read `~/projects/traveller.md` before planning a change: it describes the contracts between them and what to change where. Update it when a contract changes.

A Foundry VTT module (v12, v13 & v14 compatible) that imports stellar object data from the MyTravellerUniverse (MTU) API into Foundry journal entries. Written in vanilla ES6 JavaScript — no build step, no npm, no TypeScript.

## Development & Deployment

There are no build tools or test runners. Development is done by editing files directly and deploying to a local Foundry installation.

**Local deploy** (copies files to Foundry's modules directory):
```powershell
.\deploy.ps1
```

**Release** is automated via GitHub Actions (`.github/workflows/release.yaml`) — triggered on GitHub release publication, validates that the tag matches `module.json` version, then packages and uploads `my-traveller-universe.zip`.

To bump a release, update `version` and the version in `download` in `module.json`, add what changed to `RELEASES` in `scripts/update-message.js` (texts in `lang/en.json`), and create a matching GitHub release tag. GMs get those changes in a chat message after they update.

## Architecture

All logic lives in `scripts/`. Files are loaded in this order (declared in `module.json`):
1. `mtu-lookups.js` — static lookup tables mapping Traveller UWP codes to human-readable text
2. `api-key.js` — API key storage, and moving a key saved by older versions out of the world
3. `mtu-api.js` — MTU API client and data transformation functions
4. `import-dialog.js` — `MtuImportDialog` FormApplication class
5. `starmap-url.js` — starmap URL building, slug validation and checking the page's messages
6. `starmap-theme.js` — each person's theme for the starmap windows, and the list of MTU's themes
7. `starmap-viewer.js` — whether a GM's starmap has the referee's or the player view
8. `import-system.js` — opening the import dialog, and finding the journal of a star system imported before
9. `starmap-app.js` — Starmap, star and object windows (ApplicationV2 with an iframe on MTU)
10. `mtu-menu.js` — MTU in the scene controls: a control with a button per command; v12 also needs an empty canvas layer for it
11. `update-message.js` — chat message to the GMs after an update, and the list of changes in each version
12. `main.js` — Foundry hook registration and UI wiring

**Data flow for a new import:**
1. GM clicks the MTU button in the scene controls, then "Import MTU Star System" → `MtuImportDialog` opens
2. Input parsed by `parseStellarObjectInput()` (accepts full URL or bare numeric ID)
3. `fetchStellarObject()` calls the MTU API with a bearer token
4. Raw payload transformed by `buildPlayerData()` and `buildGmData()`
5. Data rendered to HTML via Handlebars templates (`mtu-player.html`, `mtu-gm.html`)
6. Journal entry created with pages; Foundry flags store the source URL for later refresh

**Refresh flow:** Right-click a journal entry or page → "Refresh from MTU" → re-fetches and re-renders in place.

## Key Patterns

**v12/v13+ compatibility** — `main.js` has conditional branches throughout. v12 uses jQuery-style DOM manipulation on `html[0]`; v13 and later use native DOM on `html` directly. Always maintain both branches when touching UI code.

**Foundry flags** — Source metadata is stored on journal entries/pages using `setFlag('my-traveller-universe', ...)`. These flags are what enables the refresh context menu action.

**Localization** — All user-visible strings live in `lang/en.json` under `MTU.*` keys. Use `game.i18n.localize()` or `game.i18n.format()` rather than hardcoding strings.

**Settings** — World-scoped settings (`campaignSlug`, `defaultFolderName`, `mDrive`) are registered in `main.js`; access via `game.settings.get('my-traveller-universe', key)`. The API key is a per-world **client** setting in `api-key.js`; read it with `getApiKey()`. Never put it in a world or user setting, a flag or a socket message: players can read those. The only page it is given to is MTU's embedded starmap, for a GM, in a `postMessage` addressed to MTU's origin: never in a URL.

## Module Manifest

`module.json` is the authoritative source for the module ID (`my-traveller-universe`), Foundry compatibility range, and script load order. Keep `version` here in sync with release tags.
