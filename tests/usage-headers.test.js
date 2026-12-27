import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { fetchLibrarySearch, fetchStarSystem, fetchSubsector } from "../scripts/mtu-api.js";

let sent;

beforeEach(() => {
  sent = [];
  globalThis.game = {
    world: { id: "spinward", title: "Secret world" },
    user: { isGM: true, name: "Referee" },
    modules: new Map([["my-traveller-universe", { version: "2.0" }]]),
    settings: { get: () => "token" },
  };
  globalThis.fetch = async (_url, { headers }) => {
    sent.push(headers);
    return { ok: true, json: async () => ({}) };
  };
});

test("says which version it is, and what a journal's data is for", async () => {
  await fetchStarSystem("charted", "5", "import");
  await fetchStarSystem("charted", "5", "refresh");
  await fetchStarSystem("charted", "5");
  await fetchSubsector("charted", "5");
  await fetchLibrarySearch("charted", "jump", false);

  assert.deepEqual(sent.map((headers) => headers["X-MTU-Client"]), Array(5).fill("foundry/2.0"));
  assert.deepEqual(sent.map((headers) => headers["X-MTU-Action"]), ["import", "refresh", undefined, "import", undefined]);
  assert.doesNotMatch(JSON.stringify(sent), /Secret world|Referee|spinward/);
});
