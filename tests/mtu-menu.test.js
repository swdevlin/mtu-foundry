import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { addMtuButtonV12, addMtuControl } from "../scripts/mtu-menu.js";

// Only what the button and its menu need of an element.
class FakeElement {
  constructor(selector) { this.selector = selector; this.children = []; this.dataset = {}; this.attributes = {}; this.className = ""; this.style = {}; this.offsetHeight = 80; }
  matches(selector) { return this.selector === selector; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { this[`on${type}`] = listener; }
  append(...children) { this.children.push(...children); }
  remove() { this.removed = true; }
  contains(other) { return this === other; }
  focus() { document.activeElement = this; }
  getBoundingClientRect() { return { right: 48, top: 500 }; }
  querySelector(selectors) {
    for (const child of this.children) {
      const names = [child.selector, ...child.className.split(" ").map((name) => `.${name}`)];
      const found = selectors.split(", ").some((selector) => names.includes(selector)) ? child : child.querySelector(selectors);
      if (found) return found;
    }
    return null;
  }
}

let listeners;
let ran;
let commands;

beforeEach(() => {
  listeners = {};
  ran = [];
  commands = ["starmap", "import"].map((label) => ({ name: label, label, icon: "x", run: () => ran.push(label) }));
  globalThis.game = { i18n: { localize: (key) => key } };
  globalThis.document = { createElement: () => new FakeElement(), body: new FakeElement() };
  globalThis.window = {
    innerHeight: 540,
    addEventListener: (type, listener) => { listeners[type] = listener; },
    removeEventListener: (type) => { delete listeners[type]; },
  };
});

function addButton() {
  const root = new FakeElement();
  const controls = new FakeElement(".main-controls");
  root.append(controls);
  addMtuButtonV12([root], commands);
  addMtuButtonV12([root], commands);
  assert.equal(controls.children.length, 1);
  return controls.querySelector(".mtu-menu-button");
}

const openMenus = () => document.body.children.filter((menu) => !menu.removed);

test("v13 and later get a control, after the others, with a button for each command", () => {
  const controls = { notes: { order: 9 }, tokens: { order: 1 } };
  addMtuControl(controls, commands);

  assert.equal(controls.mtu.order, 10);
  assert.deepEqual(Object.keys(controls.mtu.tools), ["starmap", "import"]);
  for (const tool of Object.values(controls.mtu.tools)) assert.equal(tool.button, true);

  controls.mtu.tools.import.onChange();
  assert.deepEqual(ran, ["import"]);
});

test("v12 gets one button that opens a menu of the commands", () => {
  addButton().onclick();
  const [menu] = openMenus();
  assert.equal(menu.children.length, 2);
  assert.equal(menu.style.top, "460px", "kept on the screen");
  assert.deepEqual(ran, []);

  menu.children[1].onclick();
  assert.deepEqual(ran, ["import"]);
  assert.equal(openMenus().length, 0);
  assert.deepEqual(listeners, {});
});

test("the menu closes on a second click, a click elsewhere, a click in a frame and Escape", () => {
  const button = addButton();
  const key = { key: "Escape", preventDefault() {}, stopImmediatePropagation() {} };
  for (const close of [
    () => button.onclick(), () => listeners.pointerdown({ target: new FakeElement() }), () => listeners.blur(), () => listeners.keydown(key),
  ]) {
    button.onclick();
    assert.equal(openMenus().length, 1);
    close();
    assert.equal(openMenus().length, 0);
  }
  assert.deepEqual(ran, []);
});

test("a single command runs without a menu", () => {
  commands = commands.slice(0, 1);
  addButton().onclick();
  assert.deepEqual(ran, ["starmap"]);
  assert.equal(openMenus().length, 0);
});

test("adds no button without scene controls", () => {
  assert.doesNotThrow(() => addMtuButtonV12([new FakeElement()], commands));
});
