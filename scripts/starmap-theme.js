const MODULE_ID = "my-traveller-universe";
const SETTING = "starmapTheme";

// The keys of MTU's themes, from ApplicationHelper::THEMES there. MTU shows its default for one that it does not have.
export const THEMES = [
  "dark",
  "light",
  "aslan",
  "bwap",
  "darrian",
  "deepnight",
  "droyne",
  "hiver",
  "imperium",
  "kkree",
  "solomani",
  "swordworlds",
  "vargr",
  "vegan",
  "zhodani",
];

/** Call at init. Each person has their own theme, kept in their browser. `onChange` is called when it is changed. */
export function registerStarmapThemeSetting(onChange) {
  game.settings.register(MODULE_ID, SETTING, {
    name: "MTU.settings.starmapTheme.name",
    hint: "MTU.settings.starmapTheme.hint",
    scope: "client",
    config: true,
    type: String,
    choices: Object.fromEntries(THEMES.map((theme) => [theme, `MTU.theme.${theme}`])),
    default: "dark",
    onChange: () => onChange(),
  });
}

export function getStarmapTheme() {
  return game.settings.get(MODULE_ID, SETTING);
}
