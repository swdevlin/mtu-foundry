import { getApiKey } from "./api-key.js";
import { fetchLibrarySearch } from "./mtu-api.js";
import { journalState, openSystemJournal } from "./import-system.js";
import { getStarmapTheme } from "./starmap-theme.js";
import { showsRefereeView, toggleStarmapViewer, wantsRefereeView } from "./starmap-viewer.js";
import { buildStarmapUrl, MTU_ORIGIN, parseStarmapView, parseSystemId, readStarmapMessage, REFERENCE_VIEW } from "./starmap-url.js";

const MODULE_ID = "my-traveller-universe";

// How long the map may take to report that it started before the help is shown.
const READY_TIMEOUT_MS = 20000;

const DEFAULT_SIZE = { width: 1100, height: 750 };
const VIEW_SIZES = {
  star: { width: 760, height: 640 },
  object: { width: 1000, height: 700 },
  travel: { width: 900, height: 600 },
  reference: { width: 520, height: 700 },
};
const VIEWPORT_MARGIN = 20;

// The most matches to get in each rulebook, as many as the page gets for a player.
const SEARCH_LIMIT = 5;

// Each star or object window opens a little further down and right, so that none hides another.
const CASCADE_STEP = 30;
const CASCADE_LENGTH = 8;

// No top-level navigation: nothing in the frame can replace the Foundry page. The frame is on MTU's origin, not Foundry's,
// so allow-same-origin gives it its own storage and nothing of Foundry's.
const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox";

const JOURNAL_HOOKS = ["createJournalEntry", "updateJournalEntry", "deleteJournalEntry"];

// The page of the reference search has no API key. For a GM this module does the search, with the key.
function searchesAsGm() {
  return !!game.user?.isGM && !!getApiKey();
}

// The open windows by application id: the starmap, the reference search, and one for each star, object or travel table
// opened from the starmap.
const starmapWindows = new Map();

const STARMAP_ID = "mtu-starmap";

// A star is only unique within its star system, so the hex is part of the id.
function windowId(view) {
  return view ? [STARMAP_ID, ...Object.values(view)].join("_") : STARMAP_ID;
}

function initialPosition(view) {
  const size = view ? VIEW_SIZES[view.view] : DEFAULT_SIZE;
  const width = Math.min(size.width, window.innerWidth - VIEWPORT_MARGIN);
  const height = Math.min(size.height, window.innerHeight - VIEWPORT_MARGIN);
  if (!view) return { width, height };

  const offset = (starmapWindows.size % CASCADE_LENGTH) * CASCADE_STEP;
  return {
    width,
    height,
    left: Math.min((window.innerWidth - width) / 2 + offset, window.innerWidth - width),
    top: Math.min((window.innerHeight - height) / 2 + offset, window.innerHeight - height),
  };
}

// Built when the starmap is first opened, because foundry.applications.api is not needed before then.
let StarmapWindow = null;

function getStarmapWindowClass() {
  StarmapWindow ??= class MtuStarmapWindow extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: STARMAP_ID,
      classes: ["mtu-starmap"],
      window: {
        title: "MTU.starmap.title",
        icon: "mtu-icon",
        resizable: true,
        minimizable: true,
        controls: [
          { icon: "fa-solid fa-expand", label: "MTU.starmap.toggleSize", action: "toggleSize" },
          { icon: "fa-solid fa-rotate-right", label: "MTU.starmap.reload", action: "reload" },
          { icon: "fa-solid fa-arrow-up-right-from-square", label: "MTU.starmap.openInBrowser", action: "openInBrowser" },
        ],
      },
      actions: {
        toggleSize: function () { this.toggleSize(); },
        reload: function () { this.reload(); },
        openInBrowser: function () { this.openInBrowser(); },
        toggleViewer: function () { toggleStarmapViewer(); },
      },
    };

    #campaignSlug;
    #view;
    #name = null;
    #shownSystemId = null;
    #frame = null;
    #help = null;
    #readyTimer = null;
    #restorePosition = null;
    #fullPosition = null;
    #showsPlayerView = false;

    constructor({ campaignSlug, view = null, ...options }) {
      super(options);
      this.#campaignSlug = campaignSlug;
      this.#view = view;
    }

    get title() {
      const name = this.#name ?? game.i18n.localize("MTU.starmap.title");
      return this.#showsPlayerView ? game.i18n.format("MTU.starmap.playerViewTitle", { name }) : name;
    }

    // The reference search is not part of the map: a GM's always finds everything.
    get #isReference() {
      return this.#view?.view === REFERENCE_VIEW.view;
    }

    get #isReferees() {
      return !this.#isReference && showsRefereeView();
    }

    // In the referee's view the page's own search has the key. In the player view it must find what players find.
    get #searchesAsGm() {
      return this.#isReference && searchesAsGm();
    }

    _getHeaderControls() {
      const controls = super._getHeaderControls();
      if (!game.user?.isGM || this.#isReference) return controls;
      return [...controls, { icon: "fa-solid fa-user-secret", label: "MTU.starmap.toggleViewer", action: "toggleViewer" }];
    }

    get campaignSlug() {
      return this.#campaignSlug;
    }

    /* Rendering: the frame is built once, so that rendering again never reloads the map. */

    async _renderHTML() {
      if (this.#frame) return null;

      const frame = document.createElement("iframe");
      frame.className = "mtu-starmap-frame";
      frame.title = game.i18n.localize("MTU.starmap.frameTitle");
      frame.setAttribute("sandbox", SANDBOX);
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      this.#frame = frame;
      this.#help = this.#buildHelp();
      return [frame, this.#help];
    }

    _replaceHTML(result, content) {
      if (result) content.replaceChildren(...result);
    }

    _onFirstRender(context, options) {
      super._onFirstRender?.(context, options);
      window.addEventListener("message", this.#onMessage);
      window.addEventListener("blur", this.#onWindowBlur);
      for (const hook of JOURNAL_HOOKS) Hooks.on(hook, this.#sendJournalState);
      this.element.addEventListener("pointerdown", this.#onPointerDown, { capture: true });
      this.reload();
    }

    _onClose(options) {
      super._onClose?.(options);
      window.removeEventListener("message", this.#onMessage);
      window.removeEventListener("blur", this.#onWindowBlur);
      for (const hook of JOURNAL_HOOKS) Hooks.off(hook, this.#sendJournalState);
      this.#endFrameShield();
      clearTimeout(this.#readyTimer);
      this.#frame = null;
      if (starmapWindows.get(this.id) === this) starmapWindows.delete(this.id);
    }

    // v14 can move an application to its own browser window. That would reload the frame and lose the map's state.
    _canDetach() {
      return false;
    }

    #buildHelp() {
      const help = document.createElement("div");
      help.className = "mtu-starmap-help";
      help.setAttribute("role", "alert");
      help.hidden = true;

      const text = document.createElement("p");
      text.textContent = game.i18n.format("MTU.starmap.notReady", {
        slug: this.#campaignSlug,
      });

      const buttons = document.createElement("div");
      buttons.className = "mtu-starmap-help-buttons";
      for (const [action, label] of [
        ["reload", "MTU.starmap.reload"],
        ["openInBrowser", "MTU.starmap.openInBrowser"],
      ]) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.action = action;
        button.textContent = game.i18n.localize(label);
        buttons.append(button);
      }

      help.append(text, buttons);
      return help;
    }

    /* The frame is on another site: its `load` event fires for a blocked page too, so the map says when it has started. */

    #onMessage = (event) => {
      const data = readStarmapMessage(event, this.#frame?.contentWindow);
      switch (data?.type) {
        case "starmap.ready":
          clearTimeout(this.#readyTimer);
          this.#help.hidden = true;
          // It may have been changed while the page loaded.
          this.sendTheme();
          this.#showViewer(data.referee === true, data.refereeProblem);
          break;
        // The page asks before it starts. The message can only be read by a page of MTU, which issued the key.
        case "starmap.needApiKey":
          this.#send("starmap.apiKey", { apiKey: this.#isReferees ? getApiKey() : null });
          break;
        case "starmap.focus":
          this.#raise();
          break;
        case "starmap.viewTitle":
          this.#setName(data.title);
          break;
        case "starmap.openView": {
          const view = parseStarmapView(data);
          if (view) openWindow(this.#campaignSlug, view);
          break;
        }
        case "starmap.systemShown":
          this.#shownSystemId = parseSystemId(data);
          this.#sendJournalState();
          break;
        case "starmap.search":
          this.#search(data.query);
          break;
        case "starmap.openJournal": {
          const systemId = parseSystemId(data);
          if (systemId) openSystemJournal(this.#campaignSlug, systemId);
          break;
        }
      }
    };

    // Tells the page which button to show for the star system in its side panel, again when a journal changes.
    #sendJournalState = () => {
      if (!this.#shownSystemId) return;
      this.#send("starmap.journalState", {
        systemId: this.#shownSystemId,
        state: journalState(this.#campaignSlug, this.#shownSystemId),
      });
    };

    async #search(query) {
      if (typeof query !== "string" || !this.#searchesAsGm) return this.#send("starmap.searchResults", { groups: null });

      let groups = null;
      try {
        groups = await fetchLibrarySearch(this.#campaignSlug, query.trim(), true, SEARCH_LIMIT);
      } catch (err) {
        console.error("MTU | Could not search the rulebooks", err);
      }
      this.#send("starmap.searchResults", { groups });
    }

    sendTheme() {
      this.#send("starmap.theme", { theme: getStarmapTheme() });
    }

    #send(type, details) {
      this.#frame?.contentWindow?.postMessage({ type, version: 1, ...details }, MTU_ORIGIN);
    }

    #setName(name) {
      if (!this.#view || typeof name !== "string") return;
      this.#name = name;
      this.#updateTitle();
    }

    // Rendering just the frame of the application updates its title.
    #updateTitle() {
      this.render({ window: { title: this.title } });
    }

    // Says in the title when a GM sees what players see, and why if it is not what they chose.
    #showViewer(isReferee, problem) {
      if (!game.user?.isGM || this.#isReference) return;
      this.#showsPlayerView = !isReferee;
      this.#updateTitle();
      if (isReferee || !this.#isReferees) return;
      ui.notifications.warn(game.i18n.localize(problem === "refused" ? "MTU.starmap.keyRefused" : "MTU.starmap.keyUnchecked"));
    }

    /** Load the page again if whose view it has was changed. */
    updateViewer() {
      if (!this.#isReference) this.reload();
    }

    reload() {
      if (!this.#frame) return;
      clearTimeout(this.#readyTimer);
      this.#help.hidden = true;
      this.#readyTimer = setTimeout(() => { this.#help.hidden = false; }, READY_TIMEOUT_MS);
      this.#frame.src = buildStarmapUrl(this.#campaignSlug, {
        windows: true, view: this.#view, theme: getStarmapTheme(), search: this.#searchesAsGm, referee: this.#isReferees,
      });
    }

    openInBrowser() {
      window.open(buildStarmapUrl(this.#campaignSlug, { embed: false, view: this.#view, theme: getStarmapTheme() }), "_blank", "noopener");
    }

    /* The frame would swallow the pointer events of a window drag or resize that crosses it. */

    #onPointerDown = (event) => {
      this.element.classList.add("mtu-starmap-moving");
      // Foundry only does this once the pointer moves on the handle, and a quick drag outwards leaves it before that.
      if (event.target.matches(".window-resize-handle")) event.target.setPointerCapture(event.pointerId);
      window.addEventListener("pointerup", this.#endFrameShield, { capture: true });
      window.addEventListener("pointercancel", this.#endFrameShield, { capture: true });
    };

    #endFrameShield = () => {
      this.element?.classList.remove("mtu-starmap-moving");
      window.removeEventListener("pointerup", this.#endFrameShield, { capture: true });
      window.removeEventListener("pointercancel", this.#endFrameShield, { capture: true });
    };

    // A click on the map goes to the frame, so Foundry does not see it to raise the window. Focus moving there shows it.
    #onWindowBlur = () => {
      if (document.activeElement === this.#frame) this.#raise();
    };

    // v14 moves the keyboard to Foundry's page when it raises a window, so give it back to the map.
    #raise() {
      if (!this.rendered || ui.activeWindow === this) return;
      this.bringToFront();
      this.#frame.focus();
    }

    /* Foundry's own maximize() only undoes minimize(), so this fills the browser window and goes back. */

    async toggleSize() {
      if (this.minimized) await this.maximize();
      const { left, top, width, height } = this.position;
      const isFull = this.#fullPosition
        && Object.entries(this.#fullPosition).every(([key, value]) => this.position[key] === value);

      if (isFull) {
        this.#fullPosition = null;
        this.setPosition(this.#restorePosition);
      } else {
        this.#restorePosition = { left, top, width, height };
        this.setPosition({ left: 0, top: 0, width: window.innerWidth, height: window.innerHeight });
        // Foundry may allow less than was asked for.
        this.#fullPosition = Object.fromEntries(["left", "top", "width", "height"].map((key) => [key, this.position[key]]));
      }
    }
  };
  return StarmapWindow;
}

/** Give every open window the theme from the settings, without loading its page again. */
export function updateStarmapTheme() {
  for (const app of starmapWindows.values()) app.sendTheme();
}

/** Load the open windows again after the choice of view, or the API key, was changed. */
export function updateStarmapViewer() {
  if (wantsRefereeView() && !getApiKey()) warnOfNoKey();
  for (const app of starmapWindows.values()) app.updateViewer();
}

function warnOfNoKey() {
  ui.notifications.warn(game.i18n.localize("MTU.starmap.noKey"));
}

/** Open the campaign's starmap, or bring it forward if it is already open. */
export function openStarmap() {
  if (wantsRefereeView() && !getApiKey()) warnOfNoKey();
  return openCampaignWindow();
}

/** Open the search of the rulebooks, or bring it forward if it is already open. */
export function openReference() {
  if (game.user?.isGM && !getApiKey()) ui.notifications.warn(game.i18n.localize("MTU.reference.noKey"));
  return openCampaignWindow(REFERENCE_VIEW);
}

async function openCampaignWindow(view = null) {
  const campaignSlug = String(game.settings.get(MODULE_ID, "campaignSlug") ?? "").trim().toLowerCase();
  if (!buildStarmapUrl(campaignSlug)) {
    const key = game.user?.isGM ? "MTU.starmap.badSlugGm" : "MTU.starmap.badSlugPlayer";
    ui.notifications.warn(game.i18n.localize(key));
    return null;
  }

  const otherCampaigns = [...starmapWindows.values()].filter((app) => app.campaignSlug !== campaignSlug);
  await Promise.all(otherCampaigns.map((app) => app.close({ animate: false })));

  return openWindow(campaignSlug, view);
}

/** Open the starmap, or a star or object from it, or bring its window forward if it is already open. */
async function openWindow(campaignSlug, view = null) {
  const id = windowId(view);
  const open = starmapWindows.get(id);
  if (open) {
    if (open.minimized) await open.maximize();
    // Not there yet if it is clicked twice while the window first renders.
    if (open.rendered) open.bringToFront();
    return open;
  }

  const app = new (getStarmapWindowClass())({ id, campaignSlug, view, position: initialPosition(view) });
  starmapWindows.set(id, app);
  await app.render({ force: true });
  return app;
}
