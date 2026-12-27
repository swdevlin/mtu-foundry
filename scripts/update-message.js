const MODULE_ID = "my-traveller-universe";
const SETTING = "announcedVersion";
const RELEASES_URL = "https://github.com/swdevlin/mtu-foundry/releases";

/**
 * What each version changed, newest first: the names of texts under MTU.update.changes in lang/en.json.
 * A version that is not listed is not announced.
 */
export const RELEASES = [
  { version: "2.0.2", changes: ["refereeStarmap", "playerView"] },
  { version: "2.0.1", changes: ["menuV12"] },
  { version: "2.0", changes: ["starmap", "starmapWindows", "starmapTheme", "reference", "menu", "importButton", "apiKey", "factions", "cultureDms", "updateMessage"] },
];

/** Call at init. The last version whose changes this world was told about. */
export function registerUpdateSetting() {
  game.settings.register(MODULE_ID, SETTING, { scope: "world", config: false, type: String, default: "" });
}

function buildMessage(releases) {
  const text = (key) => game.i18n.localize(`MTU.update.${key}`);
  const sections = releases.map(({ version, changes }) => `
    <h3>${game.i18n.format("MTU.update.version", { version })}</h3>
    <ul>${changes.map((change) => `<li>${text(`changes.${change}`)}</li>`).join("")}</ul>`);

  return `
    <div class="mtu-update">
      <header><img src="modules/${MODULE_ID}/assets/icons/mtu-colour.png" alt=""><h2>${text("title")}</h2></header>
      ${sections.join("")}
      <p><a href="${RELEASES_URL}" target="_blank" rel="noopener">${text("allReleases")}</a></p>
    </div>`;
}

/** Call at ready. After an update, tell the GMs once what changed since the version this world last had. */
export async function announceUpdate() {
  // One GM's browser does it, however many are connected.
  if (!game.user?.isGM || game.users.activeGM !== game.user) return;

  const current = game.modules.get(MODULE_ID).version;
  const announced = game.settings.get(MODULE_ID, SETTING);
  if (announced === current) return;

  // Versions before 2.0 did not record this. A world that has a campaign used one; any other has just got the module.
  const isNewInstall = !announced && !game.settings.get(MODULE_ID, "campaignSlug");
  const isNewer = foundry.utils.isNewerVersion;
  const releases = isNewInstall ? [] : RELEASES.filter(({ version }) =>
    isNewer(version, announced || "0") && !isNewer(version, current));

  if (releases.length) {
    await ChatMessage.create({
      content: buildMessage(releases),
      speaker: { alias: game.i18n.localize("MTU.menu.title") },
      whisper: game.users.filter((user) => user.isGM).map((user) => user.id),
    });
  }
  await game.settings.set(MODULE_ID, SETTING, current);
}
