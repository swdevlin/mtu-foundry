const MODULE_ID = "my-traveller-universe";

// Where the key was kept before: a world setting, which Foundry sends to every player.
const OLD_SETTING_ID = `${MODULE_ID}.apiKey`;

// A client setting stays in this browser, but is shared by all the worlds on a server, whose campaigns have different keys.
function settingKey() {
  return `apiKey-${game.world.id}`;
}

/** Call once game.user exists: the setting is only listed for a GM. `onChange` is called when the key is changed. */
export function registerApiKeySetting(onChange = () => {}) {
  game.settings.register(MODULE_ID, settingKey(), {
    name: "MTU.settings.apiKey.name",
    hint: "MTU.settings.apiKey.hint",
    scope: "client",
    config: !!game.user?.isGM,
    type: String,
    default: "",
    onChange: () => onChange(),
  });
}

export function getApiKey() {
  return String(game.settings.get(MODULE_ID, settingKey()) ?? "").trim();
}

function storedValue(setting) {
  try {
    const value = JSON.parse(setting._source.value);
    return typeof value === "string" ? value.trim() : "";
  } catch {
    return "";
  }
}

/** Move a key saved by an earlier version out of the world and into this GM's browser. */
export async function moveApiKeyOutOfWorld() {
  if (!game.user?.isGM) return;

  const old = game.settings.storage.get("world").find((setting) => setting.key === OLD_SETTING_ID);
  if (!old) return;

  const key = storedValue(old);
  try {
    if (key && !getApiKey()) {
      await game.settings.set(MODULE_ID, settingKey(), key);
      if (getApiKey() !== key) throw new Error("the browser did not keep the key");
    }
    await old.delete();
  } catch (err) {
    console.error("MTU | Could not move the API key out of the world settings", err);
    ui.notifications.error(game.i18n.localize("MTU.notify.apiKeyMoveFailed"), { permanent: true });
    return;
  }

  if (key) ui.notifications.warn(game.i18n.localize("MTU.notify.apiKeyMoved"), { permanent: true });
}
