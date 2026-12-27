const CONTROL_NAME = "mtu";

let closeOpenMenu = null;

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

/**
 * Add the MTU button to the scene controls of v12, whose controls need a canvas layer of their own. It opens a menu of the
 * commands, or runs the command if there is only one.
 */
export function addMtuButtonV12(html, commands) {
  const controls = html[0]?.querySelector(".main-controls");
  if (!controls || !commands.length || controls.querySelector(".mtu-menu-button")) return;

  const hasMenu = commands.length > 1;
  const title = game.i18n.localize(hasMenu ? "MTU.menu.title" : commands[0].label);
  const button = document.createElement("li");
  button.className = "scene-control mtu-menu-button mtu-icon";
  button.dataset.tooltip = title;
  button.setAttribute("role", "button");
  button.setAttribute("aria-label", title);
  if (hasMenu) {
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-expanded", "false");
  }
  button.addEventListener("click", () => {
    if (!hasMenu) commands[0].run();
    else if (closeOpenMenu) closeOpenMenu();
    else openMenu(button, commands);
  });
  controls.append(button);
}

function openMenu(button, commands) {
  const menu = document.createElement("div");
  menu.className = "mtu-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", game.i18n.localize("MTU.menu.title"));

  const items = commands.map(({ label, icon, run }) => {
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitem");
    const image = document.createElement("i");
    image.className = `fa-fw ${icon}`;
    item.append(image, game.i18n.localize(label));
    item.addEventListener("click", () => {
      close();
      run();
    });
    return item;
  });
  menu.append(...items);

  function onPointerDown(event) {
    if (!menu.contains(event.target) && !button.contains(event.target)) close();
  }

  // Before Foundry's own listener, which would open its main menu on Escape and pan the scene with the arrows.
  function onKeyDown(event) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === "Escape") {
      close();
      button.focus();
    } else if (step) {
      items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
    } else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function close() {
    menu.remove();
    button.setAttribute("aria-expanded", "false");
    window.removeEventListener("pointerdown", onPointerDown, { capture: true });
    window.removeEventListener("keydown", onKeyDown, { capture: true });
    window.removeEventListener("blur", close);
    closeOpenMenu = null;
  }

  // In the page, not the scene controls, which fade and cut off what reaches outside them.
  document.body.append(menu);
  const { right, top } = button.getBoundingClientRect();
  menu.style.left = `${right + 8}px`;
  menu.style.top = `${Math.max(0, Math.min(top, window.innerHeight - menu.offsetHeight))}px`;

  window.addEventListener("pointerdown", onPointerDown, { capture: true });
  window.addEventListener("keydown", onKeyDown, { capture: true });
  // A click in a frame, such as the starmap, is not seen here.
  window.addEventListener("blur", close);
  button.setAttribute("aria-expanded", "true");
  closeOpenMenu = close;
  items[0].focus();
}
