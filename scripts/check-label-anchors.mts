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
assert(soilDs.items.length === 583, `soil-color.csv expected 583 rows, got ${soilDs.items.length}`);
assert(soilDs.items.every((it) => it.labelDef === null), "soil-color.csv rows must leave Label empty");
assert(
  soilDs.items.find((it) => it.rawTarget === "USA::Georgia")?.rawColor === "red_laterite" &&
    soilDs.items.find((it) => it.rawTarget === "USA::Iowa")?.rawColor === "chernozem" &&
    soilDs.items.find((it) => it.rawTarget === "CHN::Shaanxi Province")?.rawColor === "loess" &&
    soilDs.items.find((it) => it.rawTarget === "AUS::Western Australia")?.rawColor === "red_laterite" &&
    soilDs.items.find((it) => it.rawTarget === "CHL::*")?.rawColor === "warm_brown" &&
    soilDs.items.find((it) => it.rawTarget === "IDN::West Kalimantan")?.rawColor === "red_laterite" &&
    soilDs.items.find((it) => it.rawTarget === "JPN::Okinawa Prefecture")?.rawColor === "red_laterite" &&
    soilDs.items.find((it) => it.rawTarget === "PER::Loreto")?.rawColor === "red_laterite",
  "soil-color.csv iconic regions verified"
);

const koppenRaw = readFileSync(join(root, "public/data/labels/koppen-climate.csv"), "utf8");
const koppenDs = parseLabelCsv(koppenRaw, "koppen-climate");
assert(koppenDs.items.length === 570, `koppen-climate.csv expected 570 rows, got ${koppenDs.items.length}`);
assert(
  koppenDs.items.find((it) => it.rawTarget === "USA::California")?.labelDef?.text === "Csa" &&
    koppenDs.items.find((it) => it.rawTarget === "BRA::Amazonas")?.labelDef?.text === "Af" &&
    koppenDs.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text === "Cfa" &&
    koppenDs.items.find((it) => it.rawTarget === "GRL")?.labelDef?.text === "EF" &&
    koppenDs.items.find((it) => it.rawTarget === "JPN::Hokkaido")?.labelDef?.text === "Dfb" &&
    koppenDs.items.find((it) => it.rawTarget === "CHL::*")?.labelDef?.text === "Csa" &&
    koppenDs.items.find((it) => it.rawTarget === "IDN::East Nusa Tenggara")?.labelDef?.text === "Aw" &&
    koppenDs.items.find((it) => it.rawTarget === "PER::Loreto")?.labelDef?.text === "Af",
  "koppen-climate.csv iconic zones verified"
);

// Verify 4 new regional CSV datasets (each starts with `*,default,` with empty Label)
const brDdd1Raw = readFileSync(join(root, "public/data/labels/brazil-ddd-1digit.csv"), "utf8");
const brDdd1Ds = parseLabelCsv(brDdd1Raw, "brazil-ddd-1digit");
assert(brDdd1Ds.items.length === 10, `brazil-ddd-1digit.csv expected 10 rows, got ${brDdd1Ds.items.length}`);
assert(
  brDdd1Ds.items[0].rawTarget === "*" &&
    brDdd1Ds.items[0].rawColor === "default" &&
    brDdd1Ds.items[0].labelDef === null,
  "brazil-ddd-1digit.csv must start with *,default, and empty label"
);
const brDdd1Dissolves = brDdd1Ds.items.filter((it) => it.targetAst.type === "dissolve");
assert(
  brDdd1Dissolves.length === 6 &&
    brDdd1Ds.items.find((it) => it.labelDef?.text === "1X")?.rawTarget === "BRA::Sao Paulo" &&
    brDdd1Ds.items.find((it) => it.labelDef?.text === "6X")?.atomicTargets.length === 7 &&
    brDdd1Ds.items.find((it) => it.labelDef?.text === "9X")?.atomicTargets.length === 5,
  "brazil-ddd-1digit.csv unioned 1X-9X regions verified"
);

const brDdd2Raw = readFileSync(join(root, "public/data/labels/brazil-ddd-2digit.csv"), "utf8");
const brDdd2Ds = parseLabelCsv(brDdd2Raw, "brazil-ddd-2digit");
assert(brDdd2Ds.items.length === 68, `brazil-ddd-2digit.csv expected 68 rows (* + 67 DDD unions), got ${brDdd2Ds.items.length}`);
assert(
  brDdd2Ds.items[0].rawTarget === "*" &&
    brDdd2Ds.items[0].rawColor === "default" &&
    brDdd2Ds.items[0].labelDef === null,
  "brazil-ddd-2digit.csv must start with *,default, and empty label"
);
const brDdd2Dissolves = brDdd2Ds.items.filter((it) => it.targetAst.type === "dissolve");
const brDdd2TotalMunis = brDdd2Dissolves.reduce((acc, it) => acc + it.atomicTargets.length, 0);
assert(
  brDdd2Dissolves.length === 67 && brDdd2TotalMunis === 5570,
  `brazil-ddd-2digit.csv expected 67 dissolve unions covering 5570 municipalities, got ${brDdd2Dissolves.length} / ${brDdd2TotalMunis}`
);
assert(
  brDdd2Ds.items.find((it) => it.labelDef?.text === "11")?.fillColor ===
    brDdd1Ds.items.find((it) => it.labelDef?.text === "1X")?.fillColor &&
    brDdd2Ds.items.find((it) => it.labelDef?.text === "99")?.fillColor ===
      brDdd1Ds.items.find((it) => it.labelDef?.text === "9X")?.fillColor,
  "brazil-ddd-2digit.csv colors must match 1-digit colors"
);

const espCommRaw = readFileSync(join(root, "public/data/labels/spain-community-roads.csv"), "utf8");
const espCommDs = parseLabelCsv(espCommRaw, "spain-community-roads");
assert(espCommDs.items.length === 16, `spain-community-roads.csv expected 16 rows, got ${espCommDs.items.length}`);
assert(
  espCommDs.items[0].rawTarget === "*" &&
    espCommDs.items[0].rawColor === "default" &&
    espCommDs.items[0].labelDef === null &&
    espCommDs.items[1].rawTarget === "ESP::*" &&
    espCommDs.items[1].labelDef === null,
  "spain-community-roads.csv wildcard header rows verified"
);
assert(
  espCommDs.items.find((it) => it.rawTarget === "ESP::Castilla y León")?.labelDef?.text === "CL" &&
    espCommDs.items.find((it) => it.rawTarget === "ESP::Extremadura")?.labelDef?.text === "EX",
  "spain-community-roads.csv iconic codes verified"
);

const espProvRaw = readFileSync(join(root, "public/data/labels/spain-provincial-roads.csv"), "utf8");
const espProvDs = parseLabelCsv(espProvRaw, "spain-provincial-roads");
assert(espProvDs.items.length === 52, `spain-provincial-roads.csv expected 52 rows, got ${espProvDs.items.length}`);
assert(
  espProvDs.items[0].rawTarget === "*" &&
    espProvDs.items[0].rawColor === "default" &&
    espProvDs.items[0].labelDef === null &&
    espProvDs.items[1].rawTarget === "ESP::*::*" &&
    espProvDs.items[1].labelDef === null,
  "spain-provincial-roads.csv wildcard header rows verified"
);
assert(
  espProvDs.items.find((it) => it.rawTarget === "ESP::*::Cuenca")?.labelDef?.text === "CUV" &&
    espProvDs.items.find((it) => it.rawTarget === "ESP::*::Rioja, La")?.labelDef?.text === "LR" &&
    espProvDs.items.find((it) => it.rawTarget === "ESP::*::Balears, Illes")?.labelDef?.text === "Ma/Me/EI/PM/PMV",
  "spain-provincial-roads.csv iconic & comma-quoted provinces verified"
);

const euCrossRaw = readFileSync(join(root, "public/data/labels/europe-crossing-signs.csv"), "utf8");
const euCrossDs = parseLabelCsv(euCrossRaw, "europe-crossing-signs");
assert(euCrossDs.items.length === 45, `europe-crossing-signs.csv expected 45 rows (* + 44 countries), got ${euCrossDs.items.length}`);
assert(
  euCrossDs.items[0].rawTarget === "*" &&
    euCrossDs.items[0].rawColor === "default" &&
    euCrossDs.items[0].labelDef === null,
  "europe-crossing-signs.csv must start with *,default, and empty label"
);
assert(
  euCrossDs.items.slice(1).every((it) => it.labelDef?.type === "image" && it.labelDef.imageUrl?.endsWith(".svg")),
  "europe-crossing-signs.csv all 44 country rows must have SVG image labels"
);

const euMembersRaw = readFileSync(join(root, "public/data/labels/eu-members.csv"), "utf8");
const euMembersDs = parseLabelCsv(euMembersRaw, "eu-members");
assert(euMembersDs.items.length === 28, `eu-members.csv expected 28 rows (* + 27 EU members), got ${euMembersDs.items.length}`);
assert(
  euMembersDs.items[0].rawTarget === "*" &&
    euMembersDs.items[0].rawColor === "default" &&
    euMembersDs.items.every((it) => it.labelDef === null),
  "eu-members.csv wildcard header and empty labels verified"
);
const euSet = new Set(euMembersDs.items.slice(1).map((it) => it.rawTarget));
assert(
  euSet.size === 27 &&
    euSet.has("FRA") &&
    euSet.has("DEU") &&
    euSet.has("HRV") &&
    euSet.has("CYP") &&
    !euSet.has("GBR") &&
    !euSet.has("NOR") &&
    !euSet.has("CHE"),
  "eu-members.csv exact 27 EU member states verified"
);

const euPlatesRaw = readFileSync(join(root, "public/data/labels/eu-blue-strip-plates.csv"), "utf8");
const euPlatesDs = parseLabelCsv(euPlatesRaw, "eu-blue-strip-plates");
assert(euPlatesDs.items.length === 46, `eu-blue-strip-plates.csv expected 46 rows (* + 45 countries), got ${euPlatesDs.items.length}`);
assert(
  euPlatesDs.items[0].rawTarget === "*" &&
    euPlatesDs.items[0].rawColor === "default" &&
    euPlatesDs.items.every((it) => it.labelDef === null),
  "eu-blue-strip-plates.csv wildcard header and empty labels verified"
);
assert(
  euPlatesDs.items.find((it) => it.rawTarget === "FRA")?.rawColor === "eu_official" &&
    euPlatesDs.items.find((it) => it.rawTarget === "NOR")?.rawColor === "non_eu_standard" &&
    euPlatesDs.items.find((it) => it.rawTarget === "ISR")?.rawColor === "non_eu_standard" &&
    euPlatesDs.items.find((it) => it.rawTarget === "LBN")?.rawColor === "non_eu_standard" &&
    euPlatesDs.items.find((it) => it.rawTarget === "IRN")?.rawColor === "non_eu_standard" &&
    euPlatesDs.items.find((it) => it.rawTarget === "CUB")?.rawColor === "non_eu_standard" &&
    euPlatesDs.items.find((it) => it.rawTarget === "KOR")?.rawColor === "partial_optional" &&
    euPlatesDs.items.find((it) => it.rawTarget === "SEN")?.rawColor === "partial_optional" &&
    !euPlatesDs.items.some((it) => it.rawTarget === "CHE" || it.rawTarget === "ISL" || it.rawTarget === "RUS"),
  "eu-blue-strip-plates.csv key EU, non-EU, non-European, and excluded countries verified"
);

const sampleCsv = [
  "// @id: test",
  "// @color.default: #1e293b",
  "// @color.accent: #3b82f6",
  "Target,Color,Label",
  "*,default,",
  "USA::*,default,",
  "TWN,default,",
  "JPN,accent,\"Japan\"",
  "USA,,\"Missing color must be rejected\"",
  "FRA,unknownVar,\"Undeclared var must be rejected\"",
].join("\n");
const sampleDs = parseLabelCsv(sampleCsv, "test");
assert(sampleDs.items.length === 4, `expected 4 valid rows, got ${sampleDs.items.length}`);
assert(sampleDs.items[0].rawTarget === "*" && sampleDs.items[1].rawTarget === "USA::*", "wildcard targets parsed");
assert(sampleDs.items[2].fillColor === "#1e293b" && sampleDs.items[2].labelDef === null, "color-only row with default var");
assert(sampleDs.items[3].fillColor === "#3b82f6" && sampleDs.items[3].labelDef?.text === "Japan", "accent var + text label");

console.log("label anchors & csv format ok");
