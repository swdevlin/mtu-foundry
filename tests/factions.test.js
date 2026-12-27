import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildFactions, buildGmData, buildPlayerData, normalizeBodyPayload } from "../scripts/mtu-api.js";

globalThis.game = { i18n: { localize: (key) => key, format: (key, data) => `${key} ${JSON.stringify(data)}` } };

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));

function nation(designation, details = {}) {
  return {
    designation, display_name: `Nation ${designation}`, population: 1500000, population_share: 0.25, tech_level: 8,
    low_common_tech_level: 4, per_capita_gwp: 360.0000000000001, development_score: 0.1296, hosts_starport: false, ...details,
  };
}

function faction(designation, details = {}) {
  return {
    designation, display_name: `Faction ${designation}`, profile: `${designation}-8-G`,
    strength: { code: "G", description: "Official government" },
    population: { code: 9, count: 6000000, share: 0.9398, major_cities: 24, major_city_population: 561859 },
    culture: { traits: [{ label: "Diversity", code: "D", value: 11, dm: 1 }] },
    government: {
      code: 8, type: "Civil Service Bureaucracy",
      structure: { judicial: { code: "M", description: "Multiple Councils" } },
      characteristics: { authority: { code: "E", description: "Executive" }, centralisation: { code: "C", description: "Confederal" } },
    },
    law_level: {
      code: 10,
      sub_classifications: { criminal_law: { code: 12, description: "Arbitrary verdicts" } },
      characteristics: { uniformity: { code: "T", description: "Territorial" }, death_penalty: { value: true } },
    },
    tech_level: { code: 8, descriptor: "Pre-Stellar" }, low_common_tech_level: 4,
    economics: { per_capita_gwp: 305.09, total_gwp: 2474443333935, inequality_rating: 64, development_score: 0.1098 },
    hosts_starport: false, nation_count: 1, nations: [nation(`${designation}.I`)], ...details,
  };
}

const world = () => ({
  type: "TerrestrialPlanet",
  government: {
    code: 7, type: "Balkanisation",
    factions: [
      faction("I", { hosts_starport: true, survey_records_html: "<p>seen</p>", classified_records_html: "<p>secret</p>" }),
      faction("II", { nation_count: 48, nations: [nation("II.I", { classified_records_html: "<p>secret</p>" })] }),
    ],
    relationships: [{ factions: ["I", "II"], code: 2, label: "Truce", description: "No opposition", notes: "secret pact" }],
  },
});

const playerFactions = (body) => buildPlayerData(normalizeBodyPayload(body, {})).factions;
const gmFactions = (body) => buildGmData(normalizeBodyPayload(body, {}), "test-campaign").factions;

function values(data, label) {
  return data.details.flatMap(({ rows }) => rows).find((row) => row.label === label).values;
}

test("the player page has a summary of the factions and their relationships", () => {
  const { summary, relationships } = playerFactions(world());

  assert.deepEqual(summary.map(({ name, hostsStarport }) => [name, hostsStarport]), [["Faction I", true], ["Faction II", false]]);
  assert.equal(summary[0].government, "8 — Civil Service Bureaucracy");
  assert.equal(summary[0].share, "94.0%");
  assert.equal(relationships[0].factions, "Faction I / Faction II");
  assert.equal(relationships[0].label, "2 — Truce");
});

test("the player page has nothing that only the GM may see", () => {
  const data = playerFactions(world());

  assert.deepEqual(data.records, [{ name: "Faction I", survey: "<p>seen</p>", classified: null }]);
  assert.doesNotMatch(JSON.stringify(data), /secret/);
  assert.equal(data.details, undefined);
  assert.equal(data.nations, undefined);
});

test("the GM page compares the factions, reading their nested law and government", () => {
  const data = gmFactions(world());

  assert.deepEqual(values(data, "MTU.label.authority"), ["E — Executive", "E — Executive"]);
  assert.deepEqual(values(data, "MTU.label.criminalLaw"), [12, 12]);
  assert.equal(values(data, "MTU.label.lawUniformity")[0], "T — Territorial");
  assert.deepEqual(values(data, "MTU.label.deathPenalty"), ["MTU.value.yes", "MTU.value.yes"]);
  assert.deepEqual(values(data, "MTU.label.diversity"), ["11 (DM ±1)", "11 (DM ±1)"]);
  assert.equal(data.relationships[0].notes, "secret pact");
  assert.deepEqual(data.records.map(({ name }) => name), ["Faction I", "Nation II.I"]);
});

test("the GM page lists nations, and says when there are more", () => {
  const [first, second] = gmFactions(world()).nations;

  assert.equal(first.rows[0].perCapitaGwp, "360 Cr");
  assert.equal(first.listed, null);
  assert.match(second.listed, /largestNations.*"listed":1,"count":"48"/);
});

test("a world's culture has the DMs that MTU gives, as its factions' does", () => {
  const population = { code: 9, diversity: 11, culture: { traits: [{ label: "Diversity", code: "D", value: 11, dm: 1 }] } };
  const rows = buildGmData(normalizeBodyPayload({ population }, {}), "test-campaign").population;
  const value = (label) => rows.find((row) => row.label === label).value;

  assert.equal(value("MTU.label.diversity"), "11 (DM ±1)");
  assert.equal(value("MTU.label.xenophilia"), "—");
});

test("a world without factions has none", () => {
  assert.equal(buildFactions(undefined), null);
  assert.equal(playerFactions({ government: { code: 4 } }), null);
  assert.equal(gmFactions({ government: { code: 7 } }), null);
});

test("every label has English text", () => {
  const keys = gmFactions(world()).details.flatMap(({ label, rows }) => [label, ...rows.map((row) => row.label)]);
  for (const template of ["player", "gm"]) {
    const html = readFileSync(new URL(`../templates/mtu-${template}.html`, import.meta.url), "utf8");
    keys.push(...[...html.matchAll(/localize "([^"]+)"/g)].map((match) => match[1]));
  }
  for (const key of keys) {
    assert.equal(typeof key.split(".").reduce((node, part) => node?.[part], lang), "string", key);
  }
});
