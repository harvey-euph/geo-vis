/**
 * Norway's label must sit in Innlandet, not on the camera-fit center in Sweden.
 * Run: npm run check:anchors
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getLabelAnchorBakedCenter,
  getLabelAnchorCoord,
  getLabelAnchorSpec,
} from "../src/lib/label-anchors.ts";
import { storiesForSubject } from "../src/lib/story-cards.ts";
import { parseLabelCsv } from "../src/lib/label-parser.ts";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error(message);
}

const nor = getLabelAnchorSpec("NOR");
assert(nor?.kind === "adm1" && nor.name === "Innlandet", "NOR must name Innlandet");

const baked = getLabelAnchorBakedCenter("NOR");
assert(baked !== null, "NOR baked center missing");
const [lng, lat] = baked!;
assert(Math.hypot(lng - 10.42717, lat - 61.44409) < 0.05, "NOR left Innlandet");

const fitLng = (4.5 + 31.06) / 2;
const fitLat = (57.98 + 71.18) / 2;
assert(
  Math.hypot(lng - fitLng, lat - fitLat) > 1,
  "NOR anchor is the camera fit center in Sweden"
);

const hkg = getLabelAnchorCoord("HKG");
assert(
  hkg !== null && Math.hypot(hkg[0] - 114.1694, hkg[1] - 22.3193) < 0.001,
  "HKG coordinate missing"
);

const centroidSrc = readFileSync(join(root, "src/lib/label-manager.ts"), "utf8");
assert(
  !centroidSrc.includes("COUNTRY_PRIMARY_FIT_BBOX[shapeGroup]"),
  "label centroid still uses the camera fit box"
);

const norway = storiesForSubject({
  id: "ADM0_NOR",
  name: "Norway",
  level: "ADM0",
  parentName: "",
  code: "NOR",
  members: "",
  adm1Count: 11,
  adm2Count: 423,
});
assert(norway.length === 2, "country cards");
assert(norway[0].body.includes("NOR") && norway[1].body.includes("11"), "country facts");

const innlandet = storiesForSubject({
  id: "adm1",
  name: "Innlandet",
  level: "ADM1",
  parentName: "Norway",
  code: "NOR",
  members: "",
});
assert(
  innlandet[0].body.includes("Innlandet") && innlandet[0].body.includes("Norway"),
  "region card"
);

// Verify 3-column CSV format (Target,Color,Label) & meta color variables
const flagsRaw = readFileSync(join(root, "public/data/labels/flags.csv"), "utf8");
const flagsDs = parseLabelCsv(flagsRaw, "flags");
assert(flagsDs.items.length === 206, `flags.csv expected 206 rows, got ${flagsDs.items.length}`);
assert(Boolean(flagsDs.metadata.colors.default), "flags.csv must declare @color.default");
assert(flagsDs.items.every((it) => it.fillColor.startsWith("#")), "every flags row must have resolved fillColor");

const drivingRaw = readFileSync(join(root, "public/data/labels/driving-side.csv"), "utf8");
const drivingDs = parseLabelCsv(drivingRaw, "driving-side");
assert(drivingDs.items.length === 199, `driving-side.csv expected 199 rows, got ${drivingDs.items.length}`);
assert(drivingDs.items.every((it) => it.labelDef === null), "driving-side.csv rows must leave Label empty");
assert(
  drivingDs.items.find((it) => it.rawTarget === "JPN")?.rawColor === "left" &&
    drivingDs.items.find((it) => it.rawTarget === "TWN")?.rawColor === "right",
  "driving-side.csv JPN=left and TWN=right"
);

const svRaw = readFileSync(join(root, "public/data/labels/street-view.csv"), "utf8");
const svDs = parseLabelCsv(svRaw, "street-view");
assert(svDs.items.length === 199, `street-view.csv expected 199 rows, got ${svDs.items.length}`);
assert(svDs.items.every((it) => it.labelDef === null), "street-view.csv rows must leave Label empty");
assert(
  svDs.items.find((it) => it.rawTarget === "TWN")?.rawColor === "yes" &&
    svDs.items.find((it) => it.rawTarget === "CHN")?.rawColor === "no",
  "street-view.csv TWN=yes and CHN=no"
);

const soilRaw = readFileSync(join(root, "public/data/labels/soil-color.csv"), "utf8");
const soilDs = parseLabelCsv(soilRaw, "soil-color");
assert(soilDs.items.length === 525, `soil-color.csv expected 525 rows, got ${soilDs.items.length}`);
assert(soilDs.items.every((it) => it.labelDef === null), "soil-color.csv rows must leave Label empty");
assert(
  soilDs.items.find((it) => it.rawTarget === "USA::Georgia")?.rawColor === "red_laterite" &&
    soilDs.items.find((it) => it.rawTarget === "USA::Iowa")?.rawColor === "chernozem" &&
    soilDs.items.find((it) => it.rawTarget === "CHN::Shaanxi Province")?.rawColor === "loess" &&
    soilDs.items.find((it) => it.rawTarget === "AUS::Western Australia")?.rawColor === "red_laterite",
  "soil-color.csv iconic regions verified"
);

const koppenRaw = readFileSync(join(root, "public/data/labels/koppen-climate.csv"), "utf8");
const koppenDs = parseLabelCsv(koppenRaw, "koppen-climate");
assert(koppenDs.items.length === 525, `koppen-climate.csv expected 525 rows, got ${koppenDs.items.length}`);
assert(
  koppenDs.items.find((it) => it.rawTarget === "USA::California")?.labelDef?.text === "Csa" &&
    koppenDs.items.find((it) => it.rawTarget === "BRA::Amazonas")?.labelDef?.text === "Af" &&
    koppenDs.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text === "Cfa" &&
    koppenDs.items.find((it) => it.rawTarget === "GRL")?.labelDef?.text === "EF",
  "koppen-climate.csv iconic zones verified"
);

const sampleCsv = [
  "// @id: test",
  "// @color.default: #1e293b",
  "// @color.accent: #3b82f6",
  "Target,Color,Label",
  "TWN,default,",
  "JPN,accent,\"Japan\"",
  "USA,,\"Missing color must be rejected\"",
  "FRA,unknownVar,\"Undeclared var must be rejected\"",
].join("\n");
const sampleDs = parseLabelCsv(sampleCsv, "test");
assert(sampleDs.items.length === 2, `expected 2 valid rows, got ${sampleDs.items.length}`);
assert(sampleDs.items[0].fillColor === "#1e293b" && sampleDs.items[0].labelDef === null, "color-only row with default var");
assert(sampleDs.items[1].fillColor === "#3b82f6" && sampleDs.items[1].labelDef?.text === "Japan", "accent var + text label");

console.log("label anchors & csv format ok");
