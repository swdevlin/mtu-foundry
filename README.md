# My Traveller Universe (MTU)

[![Foundry v12+](https://img.shields.io/badge/foundry-v12%2B-informational)](#compatibility)
[![Verified](https://img.shields.io/badge/verified-v14-brightgreen)](#compatibility)
[![Version](https://img.shields.io/github/v/release/swdevlin/mtu-foundry)](https://github.com/swdevlin/mtu-foundry/releases)
[![License](https://img.shields.io/github/license/swdevlin/mtu-foundry)](LICENSE)

Import and sync data from **My Traveller Universe** into Foundry journal entries.

https://mytravelleruniverse.net

---

## Overview

This module connects My Traveller Universe with [Foundry Virtual Tabletop](https://foundryvtt.com), allowing referees to bring generated star systems and stellar data directly into their worlds.

It creates structured journal entries with both player-facing and GM-only views, keeping sensitive information properly gated.

---

## Features

- Import MTU stellar objects using URL or ID
- Automatically creates multi-page journal entries:
  - Player data (live)
  - GM data (live, authenticated)
  - Player image
  - GM image (authenticated)
- Shows the factions of a balkanised main world: a summary and their relationships for players, and full details with the largest nations for the GM
- Adds an **MTU** button to the scene controls, to open the starmap, search the rulebooks or import a star system
- Adds right-click context options for:
  - Refreshing entries from MTU
  - Updating existing imports
- Secure GM data access via API key
- Tells GMs what changed in a chat message after an update
- **Starmap** window showing the campaign's interactive MTU starmap to the referee and players

---

## Usage

1. Click the MTU icon at the end of the scene controls on the left (GM only)
2. Click **Import MTU Star System** (the dish)
3. Paste either:
  - A full URL  
    `https://mytravelleruniverse.net/c/<campaign>/stellar_objects/<id>`
  - or just the numeric ID
4. The module creates a journal entry with linked MTU content

Imported entries are tagged, allowing future refresh without duplication.

---

## Starmap

Click the MTU icon at the end of the scene controls on the left, then **Starmap** (the star), to open the campaign's MTU starmap in a window. Everyone can use it, without an MTU account. Foundry needs an open scene for its controls to work.

- The window can be moved, resized and minimised. Its header menu has **Fill or restore window**, **Reload** and **Open in browser**.
- Clicking **Starmap** again brings the open window forward.
- Clicking a star opens its orbit map in a window of its own, and so does clicking a planet, belt, gas giant or moon for its details. **Travel Times** has its own window too. They stay open when the starmap is closed.
- If a star system has been imported, its side panel has a **Journal** button that opens the journal, for everyone who may read it, even if it has been renamed or moved. If not, a GM has an **Import** button that opens the import dialog with the system filled in.
- Players see what players may see. With the API key, a GM sees everything, as the referee does in MTU. **Switch referee / player view** in the window's header menu, or **Starmap view** in the module settings, changes to what players see, for when you share your screen. The window's title says when a GM has the player view.
- It changes nothing in MTU. To edit, open the starmap in a browser and sign in.
- **Starmap theme** in the module settings sets its colours, and those of the windows it opens. Everyone chooses their own.
- Macros can open it with `game.modules.get("my-traveller-universe").api.openStarmap()`.

### Reference

**Reference** (the book), next to **Starmap**, searches the campaign's rulebooks in a window of its own. Everyone can use it.

- A GM searches all of the campaign's rulebooks. This uses the API key, so without one a GM gets what players do.
- Players search those that the referee has made searchable by players in MTU's library.
- The starmap's own **Reference** panel does the same, but a GM with the player view searches there as a player.
- Macros can open it with `game.modules.get("my-traveller-universe").api.openReference()`.

### Setting it up

The referee does this once for each Foundry world.

1. In Foundry, open **Game Settings > Configure Settings > My Traveller Universe** and enter your **Campaign slug**. It is the part after `/c/` in the campaign's MTU address: `charted` in `https://mytravelleruniverse.net/c/charted`.
2. To see the referee's starmap and import journals, copy the **API Token** from MTU's Campaign Settings into **API key** in the module settings. Players do not need it. The key stays in that browser and is not shared with players, so enter it in each browser you run the game from.

### If it does not load

After 20 seconds without an answer from the map, the window shows the likely reasons: MTU is unavailable, or the campaign slug is wrong.

If the map forgets its position and layers, the browser is blocking storage for sites inside other sites. The map still works.

---

## GM Image Handling

Foundry image pages load using a plain `src` and do not support custom headers.

Because MTU protects GM-only images, those pages are rendered as live MTU-backed views inside a dedicated viewer instead of standard image pages.

---

## Installation

Install the module through Foundry’s **Install Module** interface using the module browser.

Or paste this address into **Manifest URL** at the bottom of that window:

```text
https://github.com/swdevlin/mtu-foundry/releases/latest/download/module.json
```

---

## Settings

| Setting | Scope | Description |
|--------|------|-------------|
| API key | This browser | Used for authenticated GM-only requests. Listed only for a GM |
| Default Journal Folder | World | Destination folder for imported entries |
| Campaign slug | World | The MTU campaign shown by the starmap, and used when importing by ID |
| Starmap theme | This browser | Colours of the starmap and its windows. For everyone, players included |
| Starmap view | This browser | Whether a GM's starmap shows everything or only what players may see. Listed only for a GM |

---

### Upgrading from 1.1 or earlier

The API key used to be a world setting, which Foundry sends to every player. The first GM to open the world after the upgrade has it moved to their browser and deleted from the world. Players could have read the old key, so **regenerate the API token** in MTU's Campaign Settings and enter the new one. Any other GM enters it in their own browser.

---

## Compatibility

- Minimum: Foundry VTT v12
- Verified: Foundry VTT v12, v13 and v14

---

## Limitations

- Requires access to MTU data
- GM-only pages require a valid API key
- Live pages and the starmap depend on MTU availability
- MTU counts how often each campaign uses the module's features, and the module's version. The names of your Foundry world and its users are not sent

---

## Platform Compatibility & Licensing

This module is designed for use with [Foundry Virtual Tabletop](https://foundryvtt.com).

Foundry Virtual Tabletop is proprietary software and is not included with this module.  
Use of Foundry VTT is subject to the  
[Foundry Virtual Tabletop License Agreement](https://foundryvtt.com/article/license/).

This module is developed under the Foundry VTT Limited License for module development.

---

## Traveller Fair Use

This project makes use of material from the Traveller role-playing game system.

Traveller and related marks are owned by Mongoose Publishing.  
This project is not affiliated with or endorsed by Mongoose Publishing.

Use of Traveller-related content is in accordance with the  
[Traveller Fair Use Policy](https://cdn.shopify.com/s/files/1/0609/6139/0839/files/Traveller_2300AD_Twilight_2000_Fair_Use_Policy_2025.pdf)

---

## License (Module Code)

This project is licensed under the MIT License.  
See the [LICENSE](LICENSE) file for details.
