import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { addMtuControl, addMtuControlV12, registerMtuLayerV12 } from "../scripts/mtu-menu.js";

let ran;
let commands;

beforeEach(() => {
  ran = [];
  commands = ["starmap", "import"].map((label) => ({ name: label, label, icon: "x", run: () => ran.push(label) }));
});

test("v13 and later get a control, after the others, with a button for each command", () => {
  const controls = { notes: { order: 9 }, tokens: { order: 1 } };
  addMtuControl(controls, commands);

  assert.equal(controls.mtu.order, 10);
  assert.deepEqual(Object.keys(controls.mtu.tools), ["starmap", "import"]);
  for (const tool of Object.values(controls.mtu.tools)) assert.equal(tool.button, true);

  controls.mtu.tools.import.onChange();
  assert.deepEqual(ran, ["import"]);
});

test("v12 gets a control after the others, with a button for each command", () => {
  const controls = [{ name: "token" }];
  addMtuControlV12(controls, commands);

  const [, mtu] = controls;
  assert.equal(mtu.activeTool, "", "no button looks chosen");
  assert.deepEqual(mtu.tools.map(({ name, button }) => [name, button]), [["starmap", true], ["import", true]]);

  mtu.tools[1].onClick();
  assert.deepEqual(ran, ["import"]);
});

test("the v12 control has a canvas layer of the same name", () => {
  globalThis.InteractionLayer = class { static get layerOptions() { return { zIndex: 0 }; } };
  globalThis.foundry = { utils: { mergeObject: (a, b) => ({ ...a, ...b }) } };
  globalThis.CONFIG = { Canvas: { layers: { tokens: {} } } };
  const controls = [];
  registerMtuLayerV12();
  addMtuControlV12(controls, commands);

  const { layerClass, group } = CONFIG.Canvas.layers[controls[0].layer];
  assert.equal(layerClass.layerOptions.name, controls[0].layer);
  assert.equal(group, "interface");
});
