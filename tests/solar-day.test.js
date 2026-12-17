import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGmData, normalizeBodyPayload } from "../scripts/mtu-api.js";

globalThis.game = { i18n: { localize: (key) => key } };

const LABEL = "MTU.label.solarDay";

function environmentalRows(body) {
  return buildGmData(normalizeBodyPayload(body, {}), "test-campaign").environmental;
}

function solarDayRow(body) {
  return environmentalRows(body).find((row) => row.label === LABEL);
}

test("shows the solar day description between rotation and axial tilt", () => {
  const rows = environmentalRows({
    type: "Terrestrial",
    rotation: 26.2,
    axial_tilt: 23.4,
    solar_day_description: "26.41 hours",
  });
  const labels = rows.map((row) => row.label);
  const index = labels.indexOf(LABEL);

  assert.equal(rows[index].value, "26.41 hours");
  assert.equal(labels[index - 1], "MTU.label.rotation");
  assert.equal(labels[index + 1], "MTU.label.axialTilt");
});

test("shows the description for an older world with no numeric solar_day", () => {
  assert.equal(solarDayRow({ solar_day_description: "3.12 days" }).value, "3.12 days");
});

test("leaves the line out when the description is missing, null or empty", () => {
  assert.equal(solarDayRow({ rotation: 26.2, solar_day: 26.41 }), undefined);
  assert.equal(solarDayRow({ solar_day_description: null }), undefined);
  assert.equal(solarDayRow({ solar_day_description: "" }), undefined);
});

test("shows a permanent day for a tidally locked world", () => {
  const row = solarDayRow({
    tidal_lock: "1:1",
    solar_day_description: "Permanent day (1:1 lock)",
  });

  assert.equal(row.value, "Permanent day (1:1 lock)");
});

test("has an English label for the line", () => {
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));

  assert.equal(lang.MTU.label.solarDay, "Solar Day");
});
