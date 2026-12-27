import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getApiKey, moveApiKeyOutOfWorld, registerApiKeySetting } from "../scripts/api-key.js";
import { buildHeaders } from "../scripts/mtu-api.js";

const OLD_ID = "my-traveller-universe.apiKey";

let registered;
let browser;
let world;
let notices;
let keepsValues;

function oldSetting(value) {
  return {
    key: OLD_ID,
    _source: { value },
    async delete() { world = world.filter((setting) => setting !== this); },
  };
}

beforeEach(() => {
  registered = {};
  browser = {};
  world = [];
  notices = [];
  keepsValues = true;
  globalThis.ui = {
    notifications: {
      warn: (message) => notices.push(message),
      error: (message) => notices.push(message),
    },
  };
  globalThis.game = {
    user: { isGM: true },
    world: { id: "spinward" },
    i18n: { localize: (key) => key },
    settings: {
      storage: new Map([["world", { find: (test) => world.find(test) }]]),
      register: (_module, key, data) => { registered[key] = data; },
      get: (_module, key) => {
        assert.ok(registered[key], `${key} is not registered`);
        return browser[key] ?? registered[key].default;
      },
      set: async (_module, key, value) => { if (keepsValues) browser[key] = value; },
    },
  };
  registerApiKeySetting();
});

test("the key is kept in the browser, for one world", () => {
  assert.deepEqual(Object.keys(registered), ["apiKey-spinward"]);
  assert.equal(registered["apiKey-spinward"].scope, "client");
  assert.equal(registered["apiKey-spinward"].config, true);
});

test("the setting is not listed for a player", () => {
  game.user.isGM = false;
  registerApiKeySetting();

  assert.equal(registered["apiKey-spinward"].config, false);
});

test("no other script registers a key setting", () => {
  const main = readFileSync(new URL("../scripts/main.js", import.meta.url), "utf8");

  assert.doesNotMatch(main, /["']apiKey["']/);
});

test("only authenticated requests carry the key", () => {
  browser["apiKey-spinward"] = " token ";

  assert.equal(buildHeaders({ includeAuth: true }).Authorization, "Bearer token");
  assert.equal(buildHeaders().Authorization, undefined);
});

test("moves an old key to the GM's browser, deletes it from the world and says to replace it", async () => {
  world = [{ key: "my-traveller-universe.campaignSlug" }, oldSetting('"old-token"')];
  await moveApiKeyOutOfWorld();

  assert.equal(getApiKey(), "old-token");
  assert.deepEqual(world.map((setting) => setting.key), ["my-traveller-universe.campaignSlug"]);
  assert.deepEqual(notices, ["MTU.notify.apiKeyMoved"]);

  await moveApiKeyOutOfWorld();
  assert.equal(notices.length, 1);
});

test("keeps a newer key already in the browser", async () => {
  browser["apiKey-spinward"] = "new-token";
  world = [oldSetting('"old-token"')];
  await moveApiKeyOutOfWorld();

  assert.equal(getApiKey(), "new-token");
  assert.equal(world.length, 0);
});

test("quietly deletes an empty old setting", async () => {
  world = [oldSetting('""')];
  await moveApiKeyOutOfWorld();

  assert.equal(world.length, 0);
  assert.deepEqual(notices, []);
});

test("a player's browser never takes the key", async () => {
  game.user.isGM = false;
  world = [oldSetting('"old-token"')];
  await moveApiKeyOutOfWorld();

  assert.deepEqual(browser, {});
  assert.equal(world.length, 1);
});

test("does not delete the only copy if the browser cannot keep it", async (t) => {
  t.mock.method(console, "error", () => {});
  keepsValues = false;
  world = [oldSetting('"old-token"')];
  await moveApiKeyOutOfWorld();

  assert.equal(world.length, 1);
  assert.deepEqual(notices, ["MTU.notify.apiKeyMoveFailed"]);
});

test("says so if the world copy cannot be deleted", async (t) => {
  t.mock.method(console, "error", () => {});
  const setting = oldSetting('"old-token"');
  setting.delete = async () => { throw new Error("denied"); };
  world = [setting];
  await moveApiKeyOutOfWorld();

  assert.deepEqual(notices, ["MTU.notify.apiKeyMoveFailed"]);
});
