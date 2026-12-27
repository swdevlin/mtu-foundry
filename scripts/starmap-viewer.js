import { getApiKey } from "./api-key.js";

const MODULE_ID = "my-traveller-universe";
const SETTING = "starmapViewer";

/**
 * Call once game.user exists: the setting is only listed for a GM. It says whose view a GM's starmap has, and is kept in
 * their browser. `onChange` is called when it is changed.
 */
export function registerStarmapViewerSetting(onChange) {
  game.settings.register(MODULE_ID, SETTING, {
    name: "MTU.settings.starmapViewer.name",
    hint: "MTU.settings.starmapViewer.hint",
    scope: "client",
    config: !!game.user?.isGM,
    type: String,
    choices: { referee: "MTU.starmapViewer.referee", player: "MTU.starmapViewer.player" },
    default: "referee",
    onChange: () => onChange(),
  });
}

/** Whether this user wants the referee's view. Never for a player, whose browser may have a GM's settings. */
export function wantsRefereeView() {
  return !!game.user?.isGM && game.settings.get(MODULE_ID, SETTING) === "referee";
}

/** Whether the starmap can have it too: that takes the API key. */
export function showsRefereeView() {
  return wantsRefereeView() && !!getApiKey();
}

export function toggleStarmapViewer() {
  if (!game.user?.isGM) return null;
  return game.settings.set(MODULE_ID, SETTING, wantsRefereeView() ? "player" : "referee");
}
