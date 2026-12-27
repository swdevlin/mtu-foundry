import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerStarmapThemeSetting } from "../scripts/starmap-theme.js";

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const text = (key) => key.split(".").reduce((node, part) => node?.[part], lang);

test("everyone has their own theme setting, which reports a change", () => {
  let setting;
  let changes = 0;
  globalThis.game = { settings: { register: (_module, _key, data) => { setting = data; } } };
  registerStarmapThemeSetting(() => { changes += 1; });

  assert.equal(setting.scope, "client");
  assert.ok(setting.config && !setting.restricted);
  assert.ok(Object.hasOwn(setting.choices, setting.default));
  for (const key of [setting.name, setting.hint, ...Object.values(setting.choices)]) assert.ok(text(key), key);

  setting.onChange("zhodani");
  assert.equal(changes, 1);
});
