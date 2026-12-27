import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

let dialogs;
let journals;

globalThis.FormApplication = class {
  constructor(object) { this.object = object; }
  render() { dialogs.push(this); }
  async close() { this.closed = true; }
};
const { findSystemJournal, journalState, openSystemJournal } = await import("../scripts/import-system.js");

function journal(flags) {
  const all = { importSource: "mytravelleruniverse", importType: "starSystem", campaignSlug: "charted", resourceId: "53438", ...flags };
  const entry = { opened: 0, testUserPermission: (user) => user.isGM || all.readable !== false, getFlag: (_module, key) => all[key] };
  entry.sheet = { render: () => { entry.opened += 1; } };
  return entry;
}

beforeEach(() => {
  dialogs = [];
  journals = [];
  globalThis.ui = { windows: {} };
  globalThis.game = {
    user: { isGM: true },
    world: { id: "w" },
    journal: { find: (test) => journals.find(test) },
    settings: { get: (_module, key) => (key === "campaignSlug" ? "charted" : "key") },
  };
});

test("finds the journal of a star system only by its campaign and id", () => {
  const match = journal();
  journals = [
    journal({ resourceId: "5343" }), journal({ campaignSlug: "drizzle" }), journal({ importType: undefined }),
    journal({ importSource: undefined }), match,
  ];
  assert.equal(findSystemJournal("charted", 53438), match);
  assert.equal(findSystemJournal("charted", 1), null);
});

test("opens the journal of a system that was imported before", async () => {
  journals = [journal()];
  await openSystemJournal("charted", 53438);
  assert.equal(journals[0].opened, 1);
  assert.equal(dialogs.length, 0);
});

test("opens the dialog with a new system filled in, in place of an open one", async () => {
  await openSystemJournal("charted", 1);
  ui.windows = { 5: dialogs[0] };
  await openSystemJournal("charted", 2);
  assert.equal(dialogs[0].closed, true);
  assert.equal(dialogs[1].getData().sourceUrl, "https://mytravelleruniverse.net/c/charted/star_systems/2");
});

test("a player can open a journal they may read, and nothing else", async () => {
  game.user.isGM = false;
  assert.equal(journalState("charted", 53438), "none");
  await openSystemJournal("charted", 53438);

  journals = [journal({ readable: false })];
  assert.equal(journalState("charted", 53438), "none");
  await openSystemJournal("charted", 53438);
  assert.equal(journals[0].opened + dialogs.length, 0);

  journals = [journal()];
  assert.equal(journalState("charted", 53438), "journal");
  await openSystemJournal("charted", 53438);
  assert.equal(journals[0].opened, 1);
});

test("a GM can import a system that has no journal", () => {
  assert.equal(journalState("charted", 53438), "import");
  journals = [journal()];
  assert.equal(journalState("charted", 53438), "journal");
});
