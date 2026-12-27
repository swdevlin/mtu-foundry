import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildStarmapUrl, isValidCampaignSlug, MTU_ORIGIN, parseStarmapView, parseSystemId, readStarmapMessage, REFERENCE_VIEW } from "../scripts/starmap-url.js";

globalThis.FormApplication = class {}; // the import dialog extends it
globalThis.Hooks = { on() {}, off() {} };
const { openReference, openStarmap, updateStarmapViewer } = await import("../scripts/starmap-app.js");

let settings;
let windows;
let warnings;

// Only what openStarmap needs of ApplicationV2. The window itself needs a browser.
class FakeApplication {
  constructor(options) {
    this.options = options;
    this.id = options.id;
    this.calls = [];
    this.rendered = false;
    this.minimized = false;
    windows.push(this);
  }
  async render() { this.rendered = true; return this; }
  async maximize() { this.minimized = false; this.calls.push("maximize"); }
  bringToFront() { this.calls.push("bringToFront"); }
  _getHeaderControls() { return [{ action: "reload" }]; }
  async close() { this.rendered = false; this._onClose({}); }
}

beforeEach(() => {
  settings = { campaignSlug: "charted", "apiKey-world": "secret-key", starmapViewer: "referee" };
  windows = [];
  warnings = [];
  globalThis.window = { innerWidth: 1000, innerHeight: 600, addEventListener() {}, removeEventListener() {} };
  globalThis.foundry = { applications: { api: { ApplicationV2: FakeApplication } } };
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  globalThis.game = {
    user: { isGM: false },
    world: { id: "world" },
    i18n: { localize: (key) => key, format: (key) => key },
    settings: {
      get: (_module, key) => {
        assert.ok(game.user.isGM || !key.startsWith("apiKey"), "a player's starmap must not read the API key");
        return settings[key];
      },
    },
  };
});

afterEach(async () => {
  await Promise.all(windows.filter((app) => app.rendered).map((app) => app.close()));
});

test("builds the embedded and the browser URL for a campaign", () => {
  assert.equal(buildStarmapUrl("charted"), "https://mytravelleruniverse.net/c/charted/starmap/embed");
  assert.equal(buildStarmapUrl("dn-6", { embed: false }), "https://mytravelleruniverse.net/c/dn-6/starmap");
});

test("rejects anything that is not a slug", () => {
  for (const slug of ["", "  ", null, undefined, 5, "a/b", "../x", "a?b=1", "a#b", "https://evil.example", "a b", "-a", "a%2fb"]) {
    assert.equal(isValidCampaignSlug(slug), false, String(slug));
    assert.equal(buildStarmapUrl(slug), null, String(slug));
  }
});

test("accepts a message only from the frame and from MTU", () => {
  const frame = {};
  const message = { source: frame, origin: MTU_ORIGIN, data: { type: "starmap.ready", version: 1 } };

  assert.equal(readStarmapMessage(message, frame), message.data);
  assert.equal(readStarmapMessage({ ...message, source: {} }, frame), null);
  assert.equal(readStarmapMessage({ ...message, origin: "https://evil.example" }, frame), null);
  assert.equal(readStarmapMessage({ ...message, data: { type: "starmap.ready", version: 2 } }, frame), null);
  assert.equal(readStarmapMessage({ ...message, data: null }, frame), null);
  assert.equal(readStarmapMessage({ ...message, source: undefined }, undefined), null);
});

test("builds the address of a star or object window", () => {
  const view = { view: "star", ref: "Ab", x: -111, y: 0 };
  const base = "https://mytravelleruniverse.net/c/charted/starmap/embed";

  assert.equal(buildStarmapUrl("charted", { windows: true }), `${base}?windows=1`);
  assert.equal(buildStarmapUrl("charted", { windows: true, view }), `${base}?windows=1&view=star&ref=Ab&x=-111&y=0`);
  assert.equal(buildStarmapUrl("charted", { embed: false, view }), `${base}?view=star&ref=Ab&x=-111&y=0`);
});

test("gives the embedded page the theme, but not MTU's own starmap", () => {
  const view = { view: "star", ref: "A", x: 1, y: 2 };

  assert.match(buildStarmapUrl("charted", { theme: "zhodani" }), /embed\?theme=zhodani$/);
  assert.match(buildStarmapUrl("charted", { embed: false, view, theme: "zhodani" }), /embed\?theme=zhodani&view=star/);
  assert.match(buildStarmapUrl("charted", { embed: false, theme: "zhodani" }), /\/starmap$/);
});

test("reads which star system a message is about", () => {
  assert.equal(parseSystemId({ systemId: 53438 }), 53438);
  for (const systemId of ["53438", 0, -1, 1.5, null, undefined]) assert.equal(parseSystemId({ systemId }), null, String(systemId));
});

test("reads which star or object to open, and nothing else", () => {
  const star = { view: "star", ref: "A", x: 1, y: -2 };
  assert.deepEqual(parseStarmapView({ type: "starmap.openView", version: 1, ...star, extra: 1 }), star);
  assert.deepEqual(parseStarmapView({ view: "object", ref: "51", x: 0, y: 0 }), { view: "object", ref: "51", x: 0, y: 0 });

  assert.deepEqual(parseStarmapView({ view: "travel", ref: "system", x: 0, y: 0 }), { view: "travel", ref: "system", x: 0, y: 0 });

  for (const change of [
    { view: "travel" }, { view: "sector" }, { view: "toString" }, { view: undefined }, { ref: "A&x=1" }, { ref: "../x" }, { ref: "51" }, { ref: 5 },
    { view: "object" }, { view: "object", ref: "0" }, { x: "1" }, { y: 1.5 }, { y: null },
  ]) assert.equal(parseStarmapView({ ...star, ...change }), null, JSON.stringify(change));
  assert.equal(parseStarmapView(null), null);
});

test("opens one window, no larger than the browser, and brings it forward the next time", async () => {
  const [first, second] = await Promise.all([openStarmap(), openStarmap()]);
  first.minimized = true;
  const third = await openStarmap();

  assert.equal(windows.length, 1);
  assert.equal(second, first);
  assert.equal(third, first);
  assert.deepEqual(first.options.position, { width: 980, height: 580 });
  assert.deepEqual(first.calls.slice(-2), ["maximize", "bringToFront"]);
});

test("the reference search has its own window, beside the starmap", async () => {
  const starmap = await openStarmap();
  const reference = await openReference();

  assert.notEqual(reference, starmap);
  assert.equal(await openReference(), reference);
  assert.equal(windows.length, 2);
  assert.ok(starmap.rendered);
  assert.match(buildStarmapUrl("charted", { windows: true, view: REFERENCE_VIEW }), /embed\?windows=1&view=reference$/);
  assert.match(buildStarmapUrl("charted", { embed: false, view: REFERENCE_VIEW }), /\/c\/charted\/library\/search$/);
});

test("tells the page when this module does the search, and says when a GM has no key for it", async () => {
  assert.match(buildStarmapUrl("charted", { view: REFERENCE_VIEW, search: true }), /embed\?search=host&view=reference$/);
  assert.doesNotMatch(buildStarmapUrl("charted", { search: false }), /search/);

  await openReference();
  game.user.isGM = true;
  await openReference();
  assert.deepEqual(warnings, []);

  settings["apiKey-world"] = "";
  await openReference();
  assert.deepEqual(warnings, ["MTU.reference.noKey"]);
});

// Shows the reference window with a stand-in for its frame, and sends it a search from the page.
async function searchFromPage(query) {
  const replies = [];
  const element = () => ({
    dataset: {}, classList: { add() {}, remove() {} }, setAttribute() {}, append() {}, addEventListener() {},
    contentWindow: { postMessage: (data, origin) => replies.push({ data, origin }) },
  });
  let onMessage;
  globalThis.document = { createElement: element };
  window.addEventListener = (type, listener) => { if (type === "message") onMessage = listener; };

  const app = await openReference();
  app.element = element();
  const [frame] = await app._renderHTML();
  app._onFirstRender({}, {});
  onMessage({ source: frame.contentWindow, origin: MTU_ORIGIN, data: { type: "starmap.search", version: 1, query } });
  await new Promise((resolve) => setImmediate(resolve));
  return { url: frame.src, replies };
}

test("searches with the API key for a GM, and does not give the reference page the key", async (t) => {
  const groups = [{ rulebook: { title: "Referee's book" } }];
  const fetched = t.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => groups }));
  game.user.isGM = true;

  const { url, replies } = await searchFromPage(" jump ");
  const [address, { headers }] = fetched.mock.calls[0].arguments;

  assert.match(address, /\/c\/charted\/api\/rulebooks\/search\?q=jump&per_rulebook_limit=5$/);
  assert.match(headers.Authorization, /secret-key/);
  assert.match(url, /search=host/);
  assert.deepEqual(replies, [{ data: { type: "starmap.searchResults", version: 1, groups }, origin: MTU_ORIGIN }]);
  assert.doesNotMatch(url + JSON.stringify(replies), /secret-key/);
});

// Shows the starmap with a stand-in for its frame, and lets the page send messages.
async function startStarmap() {
  const sent = [];
  const element = () => ({
    dataset: {}, classList: { add() {}, remove() {} }, setAttribute() {}, append() {}, addEventListener() {},
    contentWindow: { postMessage: (data, origin) => sent.push({ data, origin }) },
  });
  let onMessage;
  globalThis.document = { createElement: element };
  window.addEventListener = (type, listener) => { if (type === "message") onMessage = listener; };

  const app = await openStarmap();
  app.element = element();
  const [frame] = await app._renderHTML();
  app._onFirstRender({}, {});
  const post = (data, origin = MTU_ORIGIN) => onMessage({ source: frame.contentWindow, origin, data: { version: 1, ...data } });
  const keys = () => sent.filter(({ data }) => data.type === "starmap.apiKey");
  return { app, frame, post, keys };
}

test("gives the starmap the API key for a GM, in a message to MTU only", async () => {
  game.user.isGM = true;
  const { app, frame, post, keys } = await startStarmap();

  assert.match(frame.src, /[?&]referee=host/);
  assert.doesNotMatch(frame.src, /secret-key/);
  post({ type: "starmap.needApiKey" }, "https://evil.example");
  assert.deepEqual(keys(), []);
  post({ type: "starmap.needApiKey" });
  assert.deepEqual(keys(), [{ data: { type: "starmap.apiKey", version: 1, apiKey: "secret-key" }, origin: MTU_ORIGIN }]);

  post({ type: "starmap.ready", referee: true });
  assert.equal(app.title, "MTU.starmap.title");
  assert.deepEqual(warnings, []);
});

test("never gives a player's starmap the API key", async () => {
  const { app, frame, post, keys } = await startStarmap();
  post({ type: "starmap.needApiKey" });
  post({ type: "starmap.ready", referee: false });

  assert.doesNotMatch(frame.src, /referee=/);
  assert.equal(keys()[0].data.apiKey, null);
  assert.equal(app.title, "MTU.starmap.title");
  assert.deepEqual(app._getHeaderControls().map(({ action }) => action), ["reload"]);
  assert.deepEqual(warnings, []);
});

test("a GM can switch to the player view, which gets no key and says so in the title", async () => {
  game.user.isGM = true;
  const { app, frame, post, keys } = await startStarmap();
  assert.deepEqual(app._getHeaderControls().map(({ action }) => action), ["reload", "toggleViewer"]);

  settings.starmapViewer = "player";
  updateStarmapViewer();
  assert.doesNotMatch(frame.src, /referee=|search=/);
  post({ type: "starmap.needApiKey" });
  post({ type: "starmap.ready", referee: false });

  assert.equal(keys()[0].data.apiKey, null);
  assert.equal(app.title, "MTU.starmap.playerViewTitle");
  assert.deepEqual(warnings, []);
});

test("tells a GM why the starmap is a player's: no key, or one that MTU refused or could not check", async () => {
  game.user.isGM = true;
  const { post } = await startStarmap();
  post({ type: "starmap.ready", referee: false, refereeProblem: "refused" });
  post({ type: "starmap.ready", referee: false, refereeProblem: "unchecked" });
  assert.deepEqual(warnings, ["MTU.starmap.keyRefused", "MTU.starmap.keyUnchecked"]);

  settings["apiKey-world"] = "";
  await openStarmap();
  assert.deepEqual(warnings.slice(2), ["MTU.starmap.noKey"]);
});

test("does no search for a player, and says when a GM's fails", async (t) => {
  const fetched = t.mock.method(globalThis, "fetch", async () => ({ ok: false, status: 500 }));
  t.mock.method(console, "error", () => {});

  const player = await searchFromPage("jump");
  assert.equal(fetched.mock.callCount(), 0);
  assert.doesNotMatch(player.url, /search=host/);
  assert.equal(player.replies[0].data.groups, null);
  await windows[0].close();

  game.user.isGM = true;
  const gm = await searchFromPage("jump");
  assert.equal(fetched.mock.callCount(), 1);
  assert.equal(gm.replies[0].data.groups, null);
});

test("opens a new window after it is closed, or for another campaign", async () => {
  const first = await openStarmap();
  await first.close();
  const second = await openStarmap();
  settings.campaignSlug = " Other ";
  const third = await openStarmap();

  assert.equal(windows.length, 3);
  assert.equal(second.rendered, false);
  assert.equal(third.campaignSlug, "other");
});

test("without a usable slug it opens nothing and says who can fix it", async () => {
  settings.campaignSlug = "";
  assert.equal(await openStarmap(), null);
  settings.campaignSlug = "https://evil.example/";
  game.user.isGM = true;
  assert.equal(await openStarmap(), null);

  assert.deepEqual(warnings, ["MTU.starmap.badSlugPlayer", "MTU.starmap.badSlugGm"]);
  assert.equal(windows.length, 0);
});

test("has English text for every starmap key", () => {
  const { starmap } = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).MTU;
  const source = readFileSync(new URL("../scripts/starmap-app.js", import.meta.url), "utf8");
  const keys = [...source.matchAll(/MTU\.starmap\.(\w+)/g)].map((match) => match[1]);

  assert.ok(keys.length > 5);
  for (const key of keys) assert.ok(starmap[key], key);
});
