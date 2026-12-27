import { MtuImportDialog } from "./import-dialog.js";
import { getApiKey } from "./api-key.js";
import { MTU_ORIGIN } from "./starmap-url.js";

const MODULE_ID = "my-traveller-universe";

// Only a GM's requests use the API key; players don't have it.
export function checkRequiredSettings() {
  const slug = game.settings.get(MODULE_ID, "campaignSlug");
  if (slug && (getApiKey() || !game.user.isGM)) return true;

  Dialog.prompt({
    title: game.i18n.localize("MTU.warn.configRequired.title"),
    content: `<p>${game.i18n.localize("MTU.warn.configRequired.body")}</p>`,
    label: game.i18n.localize("MTU.warn.configRequired.ok")
  });

  return false;
}

/** Open the import dialog, with the address of what to import filled in if it is known. */
export async function openImportDialog(sourceUrl = "") {
  if (!checkRequiredSettings()) return;

  // An open dialog would keep the address it has.
  const open = Object.values(ui.windows).find((app) => app instanceof MtuImportDialog);
  if (open) await open.close();
  new MtuImportDialog({ sourceUrl }).render(true);
}

/** The journal that a star system was imported to, by what the import recorded on it. Its name and folder may have changed. */
export function findSystemJournal(campaignSlug, systemId) {
  return game.journal.find((entry) => {
    const flag = (key) => entry.getFlag(MODULE_ID, key);
    return flag("importSource") === "mytravelleruniverse"
      && flag("importType") === "starSystem"
      && String(flag("resourceId")) === String(systemId)
      && String(flag("campaignSlug")).toLowerCase() === campaignSlug.toLowerCase();
  }) ?? null;
}

/**
 * What this user can do about the journal of a star system: "journal" to open it, "import" to create it, or "none".
 * A player is not told of a journal that they may not read.
 */
export function journalState(campaignSlug, systemId) {
  const journal = findSystemJournal(campaignSlug, systemId);
  if (journal?.testUserPermission(game.user, "OBSERVER")) return "journal";
  return !journal && game.user.isGM ? "import" : "none";
}

/** Open the journal of a star system, or for a GM the import dialog if it has none. */
export async function openSystemJournal(campaignSlug, systemId) {
  const state = journalState(campaignSlug, systemId);
  if (state === "journal") findSystemJournal(campaignSlug, systemId).sheet.render(true);
  if (state === "import") await openImportDialog(`${MTU_ORIGIN}/c/${campaignSlug}/star_systems/${systemId}`);
}
