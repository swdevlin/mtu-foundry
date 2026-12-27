import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { announceUpdate, registerUpdateSetting, RELEASES } from "../scripts/update-message.js";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

let messages;
let settings;
let version;

beforeEach(() => {
  messages = [];
  version = "2.0";
  settings = { campaignSlug: "charted" };
  const gm = { id: "gm", isGM: true };
  const users = [gm, { id: "gm2", isGM: true }, { id: "player", isGM: false }];
  users.activeGM = gm;
  globalThis.foundry = { utils: { isNewerVersion: (a, b) => a.localeCompare(b, "en", { numeric: true }) > 0 } };
  globalThis.ChatMessage = { create: async (data) => { messages.push(data); } };
  globalThis.game = {
    user: gm,
    users,
    modules: { get: () => ({ version }) },
    i18n: { localize: (key) => key, format: (key, data) => `${key} ${data.version}` },
    settings: {
      register: (_module, key, data) => { settings[key] ??= data.default; },
      get: (_module, key) => settings[key],
      set: async (_module, key, value) => { settings[key] = value; },
    },
  };
  registerUpdateSetting();
});

test("tells the GMs once what changed", async () => {
  await announceUpdate();
  await announceUpdate();

  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].whisper, ["gm", "gm2"]);
  assert.match(messages[0].content, /MTU\.update\.version 2\.0/);
  assert.match(messages[0].content, /MTU\.update\.changes\.starmap</);
  assert.equal(settings.announcedVersion, "2.0");
});

test("only one GM's browser posts it, and never a player's", async () => {
  for (const user of game.users.slice(1)) {
    game.user = user;
    await announceUpdate();
  }
  assert.equal(messages.length, 0);
  assert.equal(settings.announcedVersion, "");
});

test("says nothing in a world that has just got the module", async () => {
  settings.campaignSlug = "";
  await announceUpdate();
  assert.equal(messages.length, 0);
  assert.equal(settings.announcedVersion, "2.0");
});

// These use versions far ahead of the real ones, which may have changes to announce.
test("says nothing for a version without listed changes", async () => {
  settings.announcedVersion = "99.0";
  version = "99.1";
  await announceUpdate();
  assert.equal(messages.length, 0);
  assert.equal(settings.announcedVersion, "99.1");
});

test("covers every version that was skipped, and none that is not installed", async (t) => {
  RELEASES.unshift({ version: "99.11", changes: [] }, { version: "99.10", changes: [] }, { version: "99.9", changes: [] });
  t.after(() => RELEASES.splice(0, 3));
  settings.announcedVersion = "99.0";
  version = "99.10";
  await announceUpdate();
  assert.deepEqual([...messages[0].content.matchAll(/version ([\d.]+)</g)].map((match) => match[1]), ["99.10", "99.9"]);
});

test("does not count it as announced if the message could not be posted", async () => {
  ChatMessage.create = async () => { throw new Error("no"); };
  await assert.rejects(announceUpdate());
  assert.equal(settings.announcedVersion, "");
});

test("has English text for every change, and the download matches the version", () => {
  const { update } = readJson("../lang/en.json").MTU;
  for (const { changes } of RELEASES) for (const change of changes) assert.ok(update.changes[change], change);

  const manifest = readJson("../module.json");
  assert.ok(manifest.download.includes(`/v${manifest.version}/`));
});
