import { checkRequiredSettings, openImportDialog } from "./import-system.js";
import {
  MODULE_ID,
  buildGmData,
  buildOverviewData,
  buildPlayerData,
  buildSystemContext,
  buildTransitData,
  fetchLibrarySearch,
  fetchStarSystem,
  findMainWorld,
  mapWebpUrl,
  normalizeBodyPayload,
} from "./mtu-api.js";
import { moveApiKeyOutOfWorld, registerApiKeySetting } from "./api-key.js";
import { addMtuControl, addMtuControlV12, registerMtuLayerV12 } from "./mtu-menu.js";
import { openReference, openStarmap, updateStarmapTheme, updateStarmapViewer } from "./starmap-app.js";
import { registerStarmapThemeSetting } from "./starmap-theme.js";
import { registerStarmapViewerSetting } from "./starmap-viewer.js";
import { announceUpdate, registerUpdateSetting } from "./update-message.js";

function isV13Plus() {
  return Number(game.release?.generation ?? 0) >= 13;
}

/* -------------------------------- */
/* Init                             */
/* -------------------------------- */

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "defaultFolderName", {
    name: "MTU.settings.defaultFolderName.name",
    hint: "MTU.settings.defaultFolderName.hint",
    scope: "world",
    config: true,
    type: String,
    default: "MTU Imports",
    restricted: true
  });

  game.settings.register(MODULE_ID, "campaignSlug", {
    name: "MTU.settings.campaignSlug.name",
    hint: "MTU.settings.campaignSlug.hint",
    scope: "world",
    config: true,
    type: String,
    default: "",
    restricted: true
  });

  game.settings.register(MODULE_ID, "mDrive", {
    name: "MTU.settings.mDrive.name",
    hint: "MTU.settings.mDrive.hint",
    scope: "world",
    config: false,
    type: Number,
    default: 1,
    restricted: true
  });

  registerStarmapThemeSetting(updateStarmapTheme);

  if (isV13Plus()) {
    patchV13JournalDirectoryContext();
  } else {
    registerMtuLayerV12();
  }
});

/* -------------------------------- */
/* API key                          */
/* -------------------------------- */

Hooks.once("setup", () => {
  registerApiKeySetting(updateStarmapViewer);
  registerStarmapViewerSetting(updateStarmapViewer);
});
Hooks.once("ready", moveApiKeyOutOfWorld);

/* -------------------------------- */
/* Update message                   */
/* -------------------------------- */

Hooks.once("init", registerUpdateSetting);
Hooks.once("ready", announceUpdate);

/* -------------------------------- */
/* MTU button                       */
/* -------------------------------- */

function mtuCommands() {
  const commands = [
    { name: "starmap", label: "MTU.starmap.title", icon: "fa-solid fa-star", run: openStarmap },
    { name: "reference", label: "MTU.reference.title", icon: "fa-solid fa-book", run: openReference },
  ];
  if (game.user?.isGM) {
    commands.push({ name: "import", label: "MTU.button.import", icon: "fa-solid fa-satellite-dish", run: () => openImportDialog() });
  }
  return commands;
}

Hooks.on("getSceneControlButtons", (controls) => {
  if (isV13Plus()) addMtuControl(controls, mtuCommands());
  else addMtuControlV12(controls, mtuCommands());
});

// For macros: game.modules.get("my-traveller-universe").api.openStarmap(), or openReference()
Hooks.once("setup", () => {
  game.modules.get(MODULE_ID).api = { openStarmap, openReference };
});

/* -------------------------------- */
/* Shared helpers                   */
/* -------------------------------- */

function getElementFromMaybeJquery(value) {
  if (value instanceof HTMLElement) return value;
  if (value?.[0] instanceof HTMLElement) return value[0];
  return null;
}

function getJournalEntryFromLi(li) {
  const entryId =
    li?.data?.("documentId") ??
    li?.data?.("entityId") ??
    li?.data?.("entryId") ??
    li?.attr?.("data-document-id") ??
    li?.attr?.("data-entity-id") ??
    li?.attr?.("data-entry-id");

  if (entryId) return game.journal.get(entryId);

  const el = getElementFromMaybeJquery(li);
  if (!el) return null;

  const domEntryId =
    el.dataset?.documentId ||
    el.dataset?.entityId ||
    el.dataset?.entryId ||
    el.getAttribute("data-document-id") ||
    el.getAttribute("data-entity-id") ||
    el.getAttribute("data-entry-id");

  return domEntryId ? game.journal.get(domEntryId) : null;
}

function getJournalPageFromLi(app, li) {
  const pageId =
    li?.data?.("pageId") ??
    li?.data?.("page-id") ??
    li?.attr?.("data-page-id");

  if (pageId) return app.object.pages.get(pageId);

  const el = getElementFromMaybeJquery(li);
  if (!el) return null;

  const domPageId =
    el.dataset?.pageId ||
    el.getAttribute("data-page-id");

  return domPageId ? app.object.pages.get(domPageId) : null;
}

function isMtuJournal(entry) {
  return entry?.getFlag(MODULE_ID, "importSource") === "mytravelleruniverse";
}

function getEntryCampaignSlug(entry) {
  return entry.getFlag(MODULE_ID, "campaignSlug")
    ?? findFirstLiveMtuPage(entry)?.getFlag(MODULE_ID, "campaignSlug")
    ?? game.settings.get(MODULE_ID, "campaignSlug")
    ?? "";
}

function getEntryResourceId(entry) {
  return entry.getFlag(MODULE_ID, "resourceId")
    ?? findFirstLiveMtuPage(entry)?.getFlag(MODULE_ID, "resourceId")
    ?? "";
}

function findFirstLiveMtuPage(entry) {
  return entry.pages.find((page) => !!page.getFlag(MODULE_ID, "live")) ?? null;
}

function findMtuTextPage(entry, mode) {
  return entry.pages.find((page) =>
    page.type === "text" && page.getFlag(MODULE_ID, "mode") === mode
  ) ?? null;
}

function findSystemMapPage(entry) {
  return entry.pages.find((page) =>
    page.type === "image" && !!page.getFlag(MODULE_ID, "systemMap")
  ) ?? null;
}

/* -------------------------------- */
/* Journal sheet page context menu  */
/* -------------------------------- */

function getV12JournalSheetPageContextOptions(app) {
  return [
    {
      name: "MTU.menu.refreshFromMtu",
      icon: '<i class="fas fa-rotate"></i>',
      condition: (li) => {
        const page = getJournalPageFromLi(app, li);
        return !!page?.getFlag(MODULE_ID, "live");
      },
      callback: async (li) => {
        const page = getJournalPageFromLi(app, li);
        if (page) await refreshMtuPage(page, app);
      }
    },
  ];
}

function getV13JournalSheetPageContextOptions(app) {
  return [
    {
      name: "MTU.menu.refreshFromMtu",
      icon: '<i class="fas fa-rotate"></i>',
      condition: (li) => {
        const page = getJournalPageFromLi(app, li);
        return !!page?.getFlag(MODULE_ID, "live");
      },
      callback: async (li) => {
        const page = getJournalPageFromLi(app, li);
        if (page) await refreshMtuPage(page, app);
      }
    }
  ];
}

Hooks.on("renderJournalSheet", (app, html) => {
  if (!game.user?.isGM) return;

  if (!isV13Plus()) {
    new ContextMenu(html, ".pages-list .page", getV12JournalSheetPageContextOptions(app));
    return;
  }

  const root =
    html instanceof HTMLElement ? html :
      app?.element instanceof HTMLElement ? app.element :
        app?.element?.[0] instanceof HTMLElement ? app.element[0] :
          null;

  if (!root) {
    console.warn("MTU | Could not resolve JournalSheet root element in v13", { app, html });
    return;
  }

  new ContextMenu(root, ".pages-list .page", getV13JournalSheetPageContextOptions(app));
});

/* -------------------------------- */
/* Library search chat command      */
/* -------------------------------- */

async function runLibrarySearch(term) {
  const campaignSlug = game.settings.get(MODULE_ID, "campaignSlug");

  try {
    const groups  = await fetchLibrarySearch(campaignSlug, term, game.user.isGM);
    const content = await renderTemplate(`modules/${MODULE_ID}/templates/mtu-library-results.html`, { term, groups });

    ChatMessage.create({
      content,
      whisper: [game.user.id],
      speaker: ChatMessage.getSpeaker(),
    });
  } catch (err) {
    console.error(err);
    ui.notifications.error(game.i18n.format("MTU.notify.libraryFetchFailed", { message: err.message }));
  }
}

Hooks.on("chatMessage", (chatLog, message) => {
  if (!message.startsWith("/library")) return true;

  const term = message.slice("/library".length).trim();
  if (!term) {
    ui.notifications.warn(game.i18n.localize("MTU.library.usage"));
    return false;
  }

  if (!checkRequiredSettings()) return false;

  runLibrarySearch(term);
  return false;
});

/* -------------------------------- */
/* Journal directory context menu   */
/* -------------------------------- */

function getV13JournalDirectoryContextOptions() {
  return [
    {
      name: "MTU.menu.refreshFromMtu",
      icon: '<i class="fas fa-rotate"></i>',
      condition: (li) => {
        const entry = getJournalEntryFromLi(li);
        return isMtuJournal(entry);
      },
      callback: async (li) => {
        const entry = getJournalEntryFromLi(li);
        if (entry) await refreshMtuJournalEntry(entry);
      }
    },
    {
      name: "MTU.menu.openImporter",
      icon: '<i class="fas fa-satellite-dish"></i>',
      condition: () => true,
      callback: async () => {
        openImportDialog();
      }
    }
  ];
}

function patchV13JournalDirectoryContext() {
  const JournalDirectoryClass = foundry?.applications?.sidebar?.tabs?.JournalDirectory;
  if (!JournalDirectoryClass) {
    console.warn("MTU | Could not find JournalDirectory class for v13 context patch");
    return;
  }

  if (JournalDirectoryClass.prototype._mtuPatchedEntryContextOptions) return;

  const original = JournalDirectoryClass.prototype._getEntryContextOptions;
  if (typeof original !== "function") {
    console.warn("MTU | JournalDirectory._getEntryContextOptions is not available");
    return;
  }

  JournalDirectoryClass.prototype._getEntryContextOptions = function (...args) {
    const options = original.call(this, ...args) ?? [];

    if (!game.user?.isGM) return options;
    if (options.some((o) => o?.name === "MTU.menu.refreshFromMtu")) return options;

    options.push(...getV13JournalDirectoryContextOptions());
    return options;
  };

  JournalDirectoryClass.prototype._mtuPatchedEntryContextOptions = true;
}

// v12 only
Hooks.on("getJournalDirectoryEntryContext", (_html, options) => {
  if (isV13Plus()) return;
  if (!game.user?.isGM) return;

  options.push(
    {
      name: "MTU.menu.refreshFromMtu",
      icon: '<i class="fas fa-rotate"></i>',
      condition: (li) => {
        const entry = getJournalEntryFromLi(li);
        return isMtuJournal(entry);
      },
      callback: async (li) => {
        const entry = getJournalEntryFromLi(li);
        if (entry) await refreshMtuJournalEntry(entry);
      }
    },
    {
      name: "MTU.menu.openImporter",
      icon: '<i class="fas fa-satellite-dish"></i>',
      condition: () => true,
      callback: async () => {
        openImportDialog();
      }
    }
  );
});

/* -------------------------------- */
/* Rendering and refresh logic      */
/* -------------------------------- */

async function renderMtuContent(mode, system, campaignSlug) {
  switch (mode) {
    case "overview": {
      const mDrive = game.settings.get(MODULE_ID, "mDrive") ?? 1;
      return renderTemplate(`modules/${MODULE_ID}/templates/mtu-overview.html`, buildOverviewData(system, mDrive));
    }

    case "transit": {
      const mDrive = game.settings.get(MODULE_ID, "mDrive") ?? 1;
      return renderTemplate(`modules/${MODULE_ID}/templates/mtu-transit.html`, buildTransitData(system, mDrive));
    }

    case "systemSurvey":
      return system.survey_records_html ?? "";

    case "systemClassified":
      return system.classified_records_html ?? "";

    case "worldSurvey":
    case "worldClassified": {
      const mainWorld = findMainWorld(system);
      if (!mainWorld) {
        return `<p>${game.i18n.localize("MTU.notify.noMainWorld")}</p>`;
      }
      return mode === "worldSurvey"
        ? (mainWorld.survey_records_html ?? "")
        : (mainWorld.classified_records_html ?? "");
    }

    default: {
      const mainWorld = findMainWorld(system);
      if (!mainWorld) {
        return `<p>${game.i18n.localize("MTU.notify.noMainWorld")}</p>`;
      }
      const ctx = buildSystemContext(system);
      const star = system.primary_star ?? {};
      const primaryStarLabel = `${star.stellar_type ?? ""}${star.stellar_subtype ?? ""} ${star.stellar_class ?? ""}`.trim() || "—";
      const mainWorldCtx = {
        ...ctx,
        orbiting_name: mainWorld.orbiting_name || primaryStarLabel,
      };
      const normalizedBody = normalizeBodyPayload(mainWorld, mainWorldCtx);
      const data = mode === "gm" ? buildGmData(normalizedBody, campaignSlug) : buildPlayerData(normalizedBody);
      return renderTemplate(`modules/${MODULE_ID}/templates/mtu-${mode}.html`, data);
    }
  }
}

async function refreshMtuPage(page, app) {
  const campaignSlug = page.getFlag(MODULE_ID, "campaignSlug");
  const resourceId   = page.getFlag(MODULE_ID, "resourceId");
  const mode         = page.getFlag(MODULE_ID, "mode");

  if (!campaignSlug || !resourceId || !mode) {
    ui.notifications.error(game.i18n.localize("MTU.notify.pageMissingMetadata"));
    return;
  }

  try {
    const system  = await fetchStarSystem(campaignSlug, resourceId, "refresh");
    const content = await renderMtuContent(mode, system, campaignSlug);

    await page.update({
      "text.content": content,
      "text.format":  CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML
    });

    app?.render(true);
    ui.notifications.info(game.i18n.localize("MTU.notify.pageRefreshed"));
  } catch (err) {
    console.error(err);
    ui.notifications.error(game.i18n.format("MTU.notify.refreshFailed", { message: err.message }));
  }
}

async function refreshMtuJournalEntry(entry) {
  const campaignSlug = getEntryCampaignSlug(entry);
  const resourceId   = getEntryResourceId(entry);

  if (!campaignSlug || !resourceId) {
    ui.notifications.error(game.i18n.localize("MTU.notify.entryMissingMetadata"));
    return;
  }

  try {
    const system = await fetchStarSystem(campaignSlug, resourceId, "refresh");
    await updateMtuJournalPages(entry, system, { campaignSlug, resourceId, updateSystemMap: false });

    entry.sheet?.render(true);
    ui.notifications.info(game.i18n.format("MTU.notify.entryRefreshed", { name: entry.name }));
  } catch (err) {
    console.error(err);
    ui.notifications.error(game.i18n.format("MTU.notify.refreshFailed", { message: err.message }));
  }
}

async function updateMtuJournalPages(entry, system, { campaignSlug, resourceId, updateSystemMap }) {
  const updates = [];

  for (const mode of [
    "overview", "player", "gm", "transit",
    "systemSurvey", "systemClassified", "worldSurvey", "worldClassified",
  ]) {
    const page = findMtuTextPage(entry, mode);
    if (!page) continue;

    const content = await renderMtuContent(mode, system, campaignSlug);
    updates.push({
      _id: page.id,
      text: {
        content,
        format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML
      },
      flags: {
        [MODULE_ID]: {
          ...page.getFlag(MODULE_ID),
          live: true,
          mode,
          resourceId,
          campaignSlug,
        }
      }
    });
  }

  if (updateSystemMap) {
    const systemMapPage = findSystemMapPage(entry);
    if (systemMapPage && system.map_url) {
      updates.push({
        _id: systemMapPage.id,
        src: mapWebpUrl(system.map_url)
      });
    }
  }

  if (updates.length) {
    await entry.updateEmbeddedDocuments("JournalEntryPage", updates);
  }
}
