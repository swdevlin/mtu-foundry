const CONTROL_NAME = "mtu";

/**
 * Add MTU to the scene controls of v13 and later, with a button in the second column for each command.
 * `commands` are `{ name, label, icon, run }`.
 */
export function addMtuControl(controls, commands) {
  controls[CONTROL_NAME] = {
    name: CONTROL_NAME,
    order: Math.max(0, ...Object.values(controls).map((control) => control.order ?? 0)) + 1,
    title: "MTU.menu.title",
    icon: "mtu-icon",
    tools: Object.fromEntries(commands.map(({ name, label, icon, run }, order) => [name, {
      name,
      order,
      title: label,
      icon,
      button: true,
      onChange: () => run(),
    }])),
  };
}

/** Call at init in v12, whose scene controls each need a canvas layer to activate. This one is empty. */
export function registerMtuLayerV12() {
  class MtuLayer extends InteractionLayer {
    // The control is found by this name when the layer is activated.
    static get layerOptions() {
      return foundry.utils.mergeObject(super.layerOptions, { name: CONTROL_NAME });
    }
  }
  CONFIG.Canvas.layers[CONTROL_NAME] = { layerClass: MtuLayer, group: "interface" };
}

/** The same for v12, where the controls and their tools are arrays. */
export function addMtuControlV12(controls, commands) {
  controls.push({
    name: CONTROL_NAME,
    title: "MTU.menu.title",
    icon: "mtu-icon",
    layer: CONTROL_NAME,
    visible: true,
    activeTool: "",
    tools: commands.map(({ name, label, icon, run }) => ({
      name,
      title: label,
      icon,
      visible: true,
      button: true,
      onClick: () => run(),
    })),
  });
}
