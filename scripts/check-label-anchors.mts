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
import {
  parseGotoSpec,
  parseLabelCsv,
  resolveLabelDatasetIdFromParam,
} from "../src/lib/label-parser.ts";
import {
  computeSolarPixel,
  computeSolarState,
  renderSolarLightingRgba,
} from "../src/lib/solar.ts";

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

// Verify ISO3 country codes CSV (* + 206 ISO3 codes & territories)
const iso3Raw = readFileSync(join(root, "public/data/labels/iso3.csv"), "utf8");
const iso3Ds = parseLabelCsv(iso3Raw, "iso3");
assert(iso3Ds.items.length === 207, `iso3.csv expected 207 rows (* + 206), got ${iso3Ds.items.length}`);
assert(
  iso3Ds.items[0].rawTarget === "*" &&
    iso3Ds.items[0].rawColor === "default" &&
    iso3Ds.items[0].labelDef === null,
  "iso3.csv wildcard default verified"
);
assert(
  iso3Ds.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text === "TWN" &&
    iso3Ds.items.find((it) => it.rawTarget === "USA")?.labelDef?.text === "USA" &&
    iso3Ds.items.find((it) => it.rawTarget === "FLK")?.labelDef?.text === "FLK" &&
    iso3Ds.items.find((it) => it.rawTarget === "PSE")?.labelDef?.text === "PSE" &&
    iso3Ds.items.find((it) => it.rawTarget === "HKG")?.labelDef?.text === "HKG",
  "iso3.csv standard country & territory codes verified"
);

// Verify 3-column CSV format (Target,Color,Label) & meta color variables
const flagsRaw = readFileSync(join(root, "public/data/labels/flags.csv"), "utf8");
const flagsDs = parseLabelCsv(flagsRaw, "flags");
assert(flagsDs.items.length === 206, `flags.csv expected 206 rows, got ${flagsDs.items.length}`);
assert(Boolean(flagsDs.metadata.colors.default), "flags.csv must declare @color.default");
assert(flagsDs.items.every((it) => it.fillColor.startsWith("#")), "every flags row must have resolved fillColor");

const drivingRaw = readFileSync(join(root, "public/data/labels/driving-side.csv"), "utf8");
const drivingDs = parseLabelCsv(drivingRaw, "driving-side");
assert(drivingDs.items.length === 220, `driving-side.csv expected 220 rows, got ${drivingDs.items.length}`);
assert(drivingDs.items.every((it) => it.labelDef === null), "driving-side.csv rows must leave Label empty");
assert(
  drivingDs.items.find((it) => it.rawTarget === "JPN")?.rawColor === "left" &&
    drivingDs.items.find((it) => it.rawTarget === "TWN")?.rawColor === "right" &&
    drivingDs.items.find((it) => it.rawTarget === "RUS::*")?.rawColor === "right" &&
    drivingDs.items.find((it) => it.rawTarget === "RUS::Primorsky Krai")?.rawColor === "right_rhd",
  "driving-side.csv JPN=left, TWN=right, and RUS Far East/Siberia=right_rhd"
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
assert(koppenDs.items.length === 581, `koppen-climate.csv expected 581 rows, got ${koppenDs.items.length}`);
const koppenLabeledCount = koppenDs.items.filter((it) => it.labelDef !== null).length;
assert(
  koppenLabeledCount === 211,
  `koppen-climate.csv expected 211 deduplicated cluster labels, got ${koppenLabeledCount}`
);
assert(
  koppenDs.items.find((it) => it.rawTarget === "USA::California")?.labelDef?.text === "Csa" &&
    koppenDs.items.find((it) => it.rawTarget === "BRA::Amazonas")?.labelDef?.text === "Af" &&
    koppenDs.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text === "Cfa" &&
    koppenDs.items.find((it) => it.rawTarget === "GRL")?.labelDef?.text === "EF" &&
    koppenDs.items.find((it) => it.rawTarget === "JPN::Hokkaido")?.labelDef?.text === "Dfb" &&
    koppenDs.items.find((it) => it.rawTarget === "JPN::*")?.labelDef === null &&
    koppenDs.items.find((it) => it.rawTarget === "CHL::*")?.rawColor === "csa" &&
    koppenDs.items.find((it) => it.rawTarget === "CHL::*")?.labelDef === null &&
    koppenDs.items.find((it) => it.rawTarget === "IDN::East Nusa Tenggara")?.labelDef?.text === "Aw" &&
    koppenDs.items.find((it) => it.rawTarget === "PER::Loreto")?.rawColor === "af" &&
    koppenDs.items.find((it) => it.rawTarget === "PER::Loreto")?.labelDef === null,
  "koppen-climate.csv iconic zones and adjacent-cluster label deduplication verified"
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

// Verify @goto parser & regional CSV @goto metadata
const g1 = parseGotoSpec("lat=-14.5&lon=-53.0&ratio=3.5");
assert(g1?.lat === -14.5 && g1?.lon === -53.0 && g1?.ratio === 3.5, "@goto query string");
const g2 = parseGotoSpec("?lat=40.0&lng=-3.7&zoom=5.2");
assert(g2?.lat === 40.0 && g2?.lon === -3.7 && g2?.ratio === 5.2, "@goto leading ? with lng/zoom aliases");
const g3 = parseGotoSpec("lat=51.5 lon=15.0 ratio=3.6");
assert(g3?.lat === 51.5 && g3?.lon === 15.0 && g3?.ratio === 3.6, "@goto space-separated key=value");
const g4 = parseGotoSpec("23.7, 121.0, 6.5");
assert(g4?.lat === 23.7 && g4?.lon === 121.0 && g4?.ratio === 6.5, "@goto positional lat, lon, ratio");
assert(parseGotoSpec("lat=999&lon=0") === undefined, "@goto out-of-range lat rejected");
assert(
  brDdd1Ds.metadata.goto?.lat === -14.5 &&
    brDdd2Ds.metadata.goto?.lon === -53.0 &&
    espCommDs.metadata.goto?.ratio === 5.2 &&
    espProvDs.metadata.goto?.lat === 40.0 &&
    euCrossDs.metadata.goto?.lat === 51.5 &&
    euMembersDs.metadata.goto?.ratio === 3.4,
  "regional CSV datasets carry parsed @goto metadata"
);

// Verify URL `?label=` resolver
const dsMap = new Map([
  [flagsDs.metadata.id, flagsDs],
  [brDdd1Ds.metadata.id, brDdd1Ds],
  [espProvDs.metadata.id, espProvDs],
]);
assert(resolveLabelDatasetIdFromParam("brazil-ddd-1digit", dsMap) === "brazil-ddd-1digit", "?label exact id");
assert(resolveLabelDatasetIdFromParam("BRAZIL-DDD-1DIGIT.csv", dsMap) === "brazil-ddd-1digit", "?label case-insensitive + .csv");
assert(resolveLabelDatasetIdFromParam("none", dsMap) === "none", "?label=none");
assert(resolveLabelDatasetIdFromParam("nonexistent", dsMap) === null, "?label unknown returns null");

const phoneRaw = readFileSync(join(root, "public/data/labels/phone-formats.csv"), "utf8");
const phoneDs = parseLabelCsv(phoneRaw, "phone-formats");
assert(phoneDs.items.length > 90, `phone-formats.csv expected >90 rows, got ${phoneDs.items.length}`);
assert(
  phoneDs.items[0].rawTarget === "*" &&
    phoneDs.items[0].rawColor === "default" &&
    phoneDs.items[0].labelDef === null,
  "phone-formats.csv must start with *,default, and empty label"
);
const braPhone = phoneDs.items.find((it) => it.rawTarget === "BRA")?.labelDef?.text || "";
const twnPhone = phoneDs.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text || "";
assert(
  braPhone.includes("(XX) XXXX-XXXX") && braPhone.includes("\n(XX) 9XXXX-XXXX"),
  "phone-formats.csv BRA multi-line \\n parsed cleanly"
);
assert(
  twnPhone.includes("0X-XXXX-XXXX") && twnPhone.includes("\n09XX-XXX-XXX"),
  "phone-formats.csv TWN multi-line \\n parsed cleanly"
);

// Verify all 13 country area-code CSVs (wildcard default + @goto + valid rows)
const areaCodeFiles = [
  "france-area-codes.csv",
  "japan-area-codes.csv",
  "australia-area-codes.csv",
  "new-zealand-area-codes.csv",
  "thailand-area-codes.csv",
  "south-korea-area-codes.csv",
  "turkey-area-codes.csv",
  "italy-area-codes.csv",
  "indonesia-area-codes.csv",
  "argentina-area-codes.csv",
  "germany-area-codes.csv",
  "taiwan-area-codes.csv",
  "israel-area-codes.csv",
];
for (const file of areaCodeFiles) {
  const raw = readFileSync(join(root, "public/data/labels", file), "utf8");
  const id = file.replace(/\.csv$/, "");
  const ds = parseLabelCsv(raw, id);
  assert(ds.items.length >= 4, `${file} expected >=4 rows, got ${ds.items.length}`);
  assert(
    ds.items[0].rawTarget === "*" &&
      ds.items[0].rawColor === "default" &&
      ds.items[0].labelDef === null,
    `${file} must start with *,default, and empty label`
  );
  assert(Boolean(ds.metadata.goto), `${file} must declare @goto`);
}

// Verify US state highway shields CSV (all 56 USA ADM1 states/territories + local SVG assets)
const usHwyRaw = readFileSync(join(root, "public/data/labels/us-state-highways.csv"), "utf8");
const usHwyDs = parseLabelCsv(usHwyRaw, "us-state-highways");
assert(usHwyDs.items.length === 57, `us-state-highways.csv expected 57 rows (* + 56 USA ADM1), got ${usHwyDs.items.length}`);
assert(
  usHwyDs.items[0].rawTarget === "*" &&
    usHwyDs.items[0].rawColor === "default" &&
    usHwyDs.items[0].labelDef === null &&
    Boolean(usHwyDs.metadata.goto) &&
    usHwyDs.metadata.imageAspect === 1,
  "us-state-highways.csv header, @goto, and @imageAspect verified"
);
assert(
  usHwyDs.items.slice(1).every((it) => it.labelDef?.type === "image" && it.labelDef.imageUrl?.startsWith("/data/labels/us-highways/")),
  "us-state-highways.csv all 56 rows must point to local SVG shields"
);

// Verify ROC diplomatic allies CSV (* + TWN + 12 allies = 14 rows)
const rocAlliesRaw = readFileSync(join(root, "public/data/labels/roc-allies.csv"), "utf8");
const rocAlliesDs = parseLabelCsv(rocAlliesRaw, "roc-allies");
assert(rocAlliesDs.items.length === 14, `roc-allies.csv expected 14 rows (* + TWN + 12 allies), got ${rocAlliesDs.items.length}`);
assert(
  rocAlliesDs.items[0].rawTarget === "*" &&
    rocAlliesDs.items[0].rawColor === "default" &&
    rocAlliesDs.items[0].labelDef === null,
  "roc-allies.csv wildcard default verified"
);
const allyCodes = new Set(rocAlliesDs.items.filter((it) => it.rawColor === "ally").map((it) => it.rawTarget));
assert(
  allyCodes.size === 12 &&
    allyCodes.has("VAT") &&
    allyCodes.has("SWZ") &&
    allyCodes.has("PRY") &&
    allyCodes.has("PLW") &&
    allyCodes.has("TUV") &&
    !allyCodes.has("NRU"),
  "roc-allies.csv exact 12 current diplomatic allies verified"
);

// Verify ROC Taiwan global entry difficulty CSV (all 198 countries by complexity * approval probability)
const rocEntryRaw = readFileSync(join(root, "public/data/labels/roc-entry-difficulty.csv"), "utf8");
const rocEntryDs = parseLabelCsv(rocEntryRaw, "roc-entry-difficulty");
assert(rocEntryDs.items.length === 199, `roc-entry-difficulty.csv expected 199 rows (* + 198 countries), got ${rocEntryDs.items.length}`);
assert(
  rocEntryDs.items[0].rawTarget === "*" &&
    rocEntryDs.items[0].rawColor === "default" &&
    rocEntryDs.items[0].labelDef === null,
  "roc-entry-difficulty.csv wildcard default verified"
);
assert(
  rocEntryDs.items.find((it) => it.rawTarget === "JPN")?.rawColor === "tier1_easy" &&
    rocEntryDs.items.find((it) => it.rawTarget === "USA")?.rawColor === "tier2_simple" &&
    rocEntryDs.items.find((it) => it.rawTarget === "TUR")?.rawColor === "tier2_simple" &&
    rocEntryDs.items.find((it) => it.rawTarget === "CHN")?.rawColor === "tier3_moderate" &&
    rocEntryDs.items.find((it) => it.rawTarget === "MAR")?.rawColor === "tier4_hard" &&
    rocEntryDs.items.find((it) => it.rawTarget === "AZE")?.rawColor === "tier5_extreme" &&
    rocEntryDs.items.find((it) => it.rawTarget === "GEO")?.rawColor === "tier6_refused" &&
    rocEntryDs.items.find((it) => it.rawTarget === "MDA")?.rawColor === "tier6_refused",
  "roc-entry-difficulty.csv all 6 practical difficulty tiers verified"
);

// Verify ccTLD CSV (* + 203 countries/territories)
const tldRaw = readFileSync(join(root, "public/data/labels/tld.csv"), "utf8");
const tldDs = parseLabelCsv(tldRaw, "tld");
assert(tldDs.items.length === 204, `tld.csv expected 204 rows (* + 203 entries), got ${tldDs.items.length}`);
assert(
  tldDs.items[0].rawTarget === "*" &&
    tldDs.items[0].rawColor === "default" &&
    tldDs.items[0].labelDef === null,
  "tld.csv wildcard default verified"
);
assert(
  tldDs.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text === ".tw" &&
    tldDs.items.find((it) => it.rawTarget === "CHE")?.rawColor === "endonym" &&
    tldDs.items.find((it) => it.rawTarget === "CHE")?.labelDef?.text === ".ch" &&
    tldDs.items.find((it) => it.rawTarget === "TUV")?.rawColor === "commercial" &&
    tldDs.items.find((it) => it.rawTarget === "TUV")?.labelDef?.text === ".tv" &&
    tldDs.items.find((it) => it.rawTarget === "GBR")?.labelDef?.text === ".uk" &&
    tldDs.items.find((it) => it.rawTarget === "HKG")?.labelDef?.text === ".hk",
  "tld.csv iconic ccTLDs and categories verified"
);

// Verify ITU-T calling codes CSV (* + 205 countries/territories across 9 ITU zones)
const callRaw = readFileSync(join(root, "public/data/labels/calling-codes.csv"), "utf8");
const callDs = parseLabelCsv(callRaw, "calling-codes");
assert(callDs.items.length === 206, `calling-codes.csv expected 206 rows (* + 205 entries), got ${callDs.items.length}`);
assert(
  callDs.items[0].rawTarget === "*" &&
    callDs.items[0].rawColor === "default" &&
    callDs.items[0].labelDef === null,
  "calling-codes.csv wildcard default verified"
);
assert(
  callDs.items.find((it) => it.rawTarget === "TWN")?.rawColor === "zone8" &&
    callDs.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text === "+886" &&
    callDs.items.find((it) => it.rawTarget === "USA")?.rawColor === "zone1" &&
    callDs.items.find((it) => it.rawTarget === "GRL")?.rawColor === "zone2" &&
    callDs.items.find((it) => it.rawTarget === "FRA")?.rawColor === "zone3" &&
    callDs.items.find((it) => it.rawTarget === "DEU")?.rawColor === "zone4" &&
    callDs.items.find((it) => it.rawTarget === "BRA")?.rawColor === "zone5" &&
    callDs.items.find((it) => it.rawTarget === "AUS")?.rawColor === "zone6" &&
    callDs.items.find((it) => it.rawTarget === "KAZ")?.rawColor === "zone7" &&
    callDs.items.find((it) => it.rawTarget === "IND")?.rawColor === "zone9" &&
    callDs.items.find((it) => it.rawTarget === "XKX")?.labelDef?.text === "+383",
  "calling-codes.csv all 9 ITU zones and codes verified"
);

// Verify script special letters CSV (* + global writing systems & India ADM1)
const scriptRaw = readFileSync(join(root, "public/data/labels/script-special-letters.csv"), "utf8");
const scriptDs = parseLabelCsv(scriptRaw, "script-special-letters");
assert(scriptDs.items.length === 223, `script-special-letters.csv expected 223 rows (* + 222), got ${scriptDs.items.length}`);
assert(
  scriptDs.items[0].rawTarget === "*" &&
    scriptDs.items[0].rawColor === "default" &&
    scriptDs.items[0].labelDef === null,
  "script-special-letters.csv wildcard default verified"
);
assert(
  scriptDs.items.find((it) => it.rawTarget === "ESP")?.rawColor === "latin" &&
    scriptDs.items.find((it) => it.rawTarget === "ESP")?.labelDef?.text === "ESP: ñ ¿ ¡" &&
    scriptDs.items.find((it) => it.rawTarget === "MEX")?.labelDef?.text === "ESP" &&
    scriptDs.items.find((it) => it.rawTarget === "FRA")?.labelDef?.text === "FRA: é è ê ç œ" &&
    scriptDs.items.find((it) => it.rawTarget === "CAN")?.labelDef?.text === "FRA" &&
    scriptDs.items.find((it) => it.rawTarget === "BRA")?.labelDef?.text === "PRT" &&
    scriptDs.items.find((it) => it.rawTarget === "POL")?.labelDef?.text?.includes("ł") &&
    scriptDs.items.find((it) => it.rawTarget === "UKR")?.rawColor === "cyrillic" &&
    scriptDs.items.find((it) => it.rawTarget === "UKR")?.labelDef?.text?.includes("ї") &&
    scriptDs.items.find((it) => it.rawTarget === "SRB")?.rawColor === "latin_cyrillic" &&
    scriptDs.items.find((it) => it.rawTarget === "BIH")?.labelDef?.text === "SRB" &&
    scriptDs.items.find((it) => it.rawTarget === "GRC")?.rawColor === "greek" &&
    scriptDs.items.find((it) => it.rawTarget === "CYP")?.labelDef?.text === "GRC" &&
    scriptDs.items.find((it) => it.rawTarget === "GEO")?.rawColor === "georgian" &&
    scriptDs.items.find((it) => it.rawTarget === "ARM")?.rawColor === "armenian" &&
    scriptDs.items.find((it) => it.rawTarget === "ISR")?.rawColor === "hebrew" &&
    scriptDs.items.find((it) => it.rawTarget === "SAU")?.rawColor === "arabic" &&
    scriptDs.items.find((it) => it.rawTarget === "IRN")?.labelDef?.text?.includes("پ چ ژ گ") &&
    scriptDs.items.find((it) => it.rawTarget === "MAR")?.labelDef?.text?.includes("ⵣ ⵜ ⵎ") &&
    scriptDs.items.find((it) => it.rawTarget === "ETH")?.rawColor === "geez" &&
    scriptDs.items.find((it) => it.rawTarget === "ERI")?.labelDef?.text === "ETH" &&
    scriptDs.items.find((it) => it.rawTarget === "MDV")?.rawColor === "thaana" &&
    scriptDs.items.find((it) => it.rawTarget === "TWN")?.rawColor === "hanzi_trad" &&
    scriptDs.items.find((it) => it.rawTarget === "CHN")?.rawColor === "hanzi_simp" &&
    scriptDs.items.find((it) => it.rawTarget === "JPN")?.rawColor === "japanese" &&
    scriptDs.items.find((it) => it.rawTarget === "KOR")?.rawColor === "hangul" &&
    scriptDs.items.find((it) => it.rawTarget === "PRK")?.labelDef?.text === "KOR" &&
    scriptDs.items.find((it) => it.rawTarget === "BGD")?.rawColor === "bengali" &&
    scriptDs.items.find((it) => it.rawTarget === "LKA")?.rawColor === "sinhala" &&
    scriptDs.items.find((it) => it.rawTarget === "LKA")?.labelDef?.text === "Sinhala (ක ග ත න ළ)\n+ Tamil + ENG" &&
    scriptDs.items.find((it) => it.rawTarget === "NPL")?.rawColor === "devanagari" &&
    scriptDs.items.find((it) => it.rawTarget === "IND::Karnātaka")?.rawColor === "kannada" &&
    scriptDs.items.find((it) => it.rawTarget === "IND::Odisha")?.rawColor === "odia" &&
    scriptDs.items.find((it) => it.rawTarget === "IND::Mizoram")?.rawColor === "latin" &&
    scriptDs.items.find((it) => it.rawTarget === "THA")?.rawColor === "thai" &&
    scriptDs.items.find((it) => it.rawTarget === "LAO")?.rawColor === "lao" &&
    scriptDs.items.find((it) => it.rawTarget === "KHM")?.rawColor === "khmer" &&
    scriptDs.items.find((it) => it.rawTarget === "MMR")?.rawColor === "burmese" &&
    scriptDs.items.find((it) => it.rawTarget === "USA")?.rawColor === "latin" &&
    scriptDs.items.find((it) => it.rawTarget === "USA")?.labelDef === null,
  "script-special-letters.csv full global writing systems verified"
);

// Verify global stop sign text CSV (* + 207 entries including CAN ADM1 wildcard + Quebec/NB split)
const stopRaw = readFileSync(join(root, "public/data/labels/stop-sign-text.csv"), "utf8");
const stopDs = parseLabelCsv(stopRaw, "stop-sign-text");
assert(stopDs.items.length === 208, `stop-sign-text.csv expected 208 rows (* + 207), got ${stopDs.items.length}`);
assert(
  stopDs.items[0].rawTarget === "*" &&
    stopDs.items[0].rawColor === "default" &&
    stopDs.items[0].labelDef === null,
  "stop-sign-text.csv wildcard default verified"
);
assert(
  stopDs.items.find((it) => it.rawTarget === "CAN::*")?.rawColor === "stop" &&
    stopDs.items.find((it) => it.rawTarget === "CAN::Quebec")?.labelDef?.text === "ARRÊT" &&
    stopDs.items.find((it) => it.rawTarget === "MEX")?.labelDef?.text === "ALTO" &&
    stopDs.items.find((it) => it.rawTarget === "BRA")?.labelDef?.text === "PARE" &&
    stopDs.items.find((it) => it.rawTarget === "PRI")?.labelDef?.text === "PARE" &&
    stopDs.items.find((it) => it.rawTarget === "TUR")?.labelDef?.text === "DUR" &&
    stopDs.items.find((it) => it.rawTarget === "JPN")?.labelDef?.text === "▽ 止まれ" &&
    stopDs.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text === "停" &&
    stopDs.items.find((it) => it.rawTarget === "MYS")?.labelDef?.text === "BERHENTI" &&
    stopDs.items.find((it) => it.rawTarget === "ISR")?.rawColor === "hand" &&
    stopDs.items.find((it) => it.rawTarget === "IRN")?.rawColor === "ist" &&
    stopDs.items.find((it) => it.rawTarget === "SAU")?.rawColor === "qif" &&
    stopDs.items.find((it) => it.rawTarget === "RUS")?.labelDef?.text === "STOP",
  "stop-sign-text.csv global stop sign wording verified"
);

// Verify US front license plate requirements CSV (* + 56 USA ADM1)
const usPlateRaw = readFileSync(join(root, "public/data/labels/us-front-license-plate.csv"), "utf8");
const usPlateDs = parseLabelCsv(usPlateRaw, "us-front-license-plate");
assert(usPlateDs.items.length === 57, `us-front-license-plate.csv expected 57 rows (* + 56), got ${usPlateDs.items.length}`);
assert(
  usPlateDs.items[0].rawTarget === "*" &&
    usPlateDs.items[0].rawColor === "default" &&
    usPlateDs.items[0].labelDef === null &&
    Boolean(usPlateDs.metadata.goto),
  "us-front-license-plate.csv wildcard default & @goto verified"
);
assert(
  usPlateDs.items.find((it) => it.rawTarget === "USA::California")?.rawColor === "required" &&
    usPlateDs.items.find((it) => it.rawTarget === "USA::Texas")?.rawColor === "required" &&
    usPlateDs.items.find((it) => it.rawTarget === "USA::District of Columbia")?.rawColor === "required" &&
    usPlateDs.items.find((it) => it.rawTarget === "USA::Nevada")?.rawColor === "conditional" &&
    usPlateDs.items.find((it) => it.rawTarget === "USA::Florida")?.rawColor === "rear_only" &&
    usPlateDs.items.find((it) => it.rawTarget === "USA::Utah")?.rawColor === "rear_only" &&
    usPlateDs.items.find((it) => it.rawTarget === "USA::Ohio")?.rawColor === "rear_only" &&
    usPlateDs.items.find((it) => it.rawTarget === "USA::Alaska")?.rawColor === "rear_only" &&
    usPlateDs.items.find((it) => it.rawTarget === "USA::Puerto Rico")?.rawColor === "rear_only",
  "us-front-license-plate.csv 2026 state & territory rules verified"
);

// Verify diagnostic roadside flora CSV (* + 647 entries: 187 ADM0 + 460 ADM1 across 15 countries)
const floraRaw = readFileSync(join(root, "public/data/labels/flora-landscapes.csv"), "utf8");
const floraDs = parseLabelCsv(floraRaw, "flora-landscapes");
assert(floraDs.items.length === 648, `flora-landscapes.csv expected 648 rows (* + 647), got ${floraDs.items.length}`);
assert(
  floraDs.items[0].rawTarget === "*" &&
    floraDs.items[0].rawColor === "default" &&
    floraDs.items[0].labelDef === null,
  "flora-landscapes.csv wildcard default verified"
);
assert(
  floraDs.items.find((it) => it.rawTarget === "USA::Arizona")?.rawColor === "cactus_succulent" &&
    floraDs.items.find((it) => it.rawTarget === "USA::Arizona")?.labelDef?.text?.includes("巨人柱仙人掌") &&
    floraDs.items.find((it) => it.rawTarget === "MEX::Baja California")?.labelDef?.text?.includes("Cardón") &&
    floraDs.items.find((it) => it.rawTarget === "BRA::Parana")?.rawColor === "araucaria_southern" &&
    floraDs.items.find((it) => it.rawTarget === "BRA::Parana")?.labelDef?.text?.includes("巴西松") &&
    floraDs.items.find((it) => it.rawTarget === "NZL")?.rawColor === "araucaria_southern" &&
    floraDs.items.find((it) => it.rawTarget === "NZL")?.labelDef?.text?.includes("捲心菜樹") &&
    floraDs.items.find((it) => it.rawTarget === "ZAF::Western Cape")?.rawColor === "mediterranean_olive" &&
    floraDs.items.find((it) => it.rawTarget === "ZAF::Northern Cape")?.rawColor === "cactus_succulent" &&
    floraDs.items.find((it) => it.rawTarget === "MDG")?.labelDef?.text?.includes("猴麵包樹") &&
    floraDs.items.find((it) => it.rawTarget === "TWN")?.rawColor === "palm_tropical" &&
    floraDs.items.find((it) => it.rawTarget === "TWN")?.labelDef?.text?.includes("檳榔樹") &&
    floraDs.items.every((it) => !it.rawTarget.includes("|")),
  "flora-landscapes.csv diagnostic roadside plant species verified"
);

// Verify global capitals CSV (* + 197 capitals across ADM0/ADM1/nested-ADM2 + 37 parent wildcards = 235 rows)
const capRaw = readFileSync(join(root, "public/data/labels/capitals.csv"), "utf8");
const capDs = parseLabelCsv(capRaw, "capitals");
assert(capDs.items.length === 235, `capitals.csv expected 235 rows, got ${capDs.items.length}`);
assert(
  capDs.items[0].rawTarget === "*" &&
    capDs.items[0].rawColor === "default" &&
    capDs.items[0].labelDef === null,
  "capitals.csv wildcard default verified"
);
assert(
  capDs.items.find((it) => it.rawTarget === "SGP")?.rawColor === "capital" &&
    capDs.items.find((it) => it.rawTarget === "TWN::Taipei")?.rawColor === "capital" &&
    capDs.items.find((it) => it.rawTarget === "USA::District of Columbia")?.rawColor === "capital" &&
    capDs.items.find((it) => it.rawTarget === "FRA::Île-de-France::*")?.rawColor === "capital_parent" &&
    capDs.items.find((it) => it.rawTarget === "FRA::Île-de-France::Paris")?.rawColor === "capital" &&
    capDs.items.find((it) => it.rawTarget === "CAN::Ontario::Ottawa")?.rawColor === "capital" &&
    capDs.items.find((it) => it.rawTarget === "ITA::Centro::Lazio")?.rawColor === "capital" &&
    capDs.items.find((it) => it.rawTarget === "ZAF::Gauteng::City of Tshwane")?.rawColor === "capital",
  "capitals.csv nested ADM0/ADM1/ADM2 capital targets verified"
);

// Verify @legend: true meta (default false) and @color.<key>: <css> | <label> [| <description>] parser
assert(flagsDs.metadata.legend === false, "flags.csv legend must default to false");
assert(
  drivingDs.metadata.legend === true &&
    drivingDs.metadata.colorLegend.length === 3 &&
    drivingDs.metadata.colorLegend[0].key === "right" &&
    drivingDs.metadata.colorLegend[1].key === "right_rhd" &&
    drivingDs.metadata.colorLegend[0].label.includes("靠右") &&
    Boolean(drivingDs.metadata.colorLegend[0].description),
  "driving-side.csv @legend: true and colorLegend verified"
);
assert(
  rocEntryDs.metadata.legend === true &&
    rocEntryDs.metadata.colorLegend.length === 7 &&
    rocEntryDs.metadata.colorLegend[1].color === "#16a34a" &&
    rocEntryDs.metadata.colorLegend[1].label.includes("Lv.1"),
  "roc-entry-difficulty.csv @legend: true and 7-item colorLegend verified"
);
assert(
  floraDs.metadata.legend === true && floraDs.metadata.colorLegend.length === 10,
  "flora-landscapes.csv @legend: true and 10-item colorLegend verified"
);
assert(
  capDs.metadata.legend === true && capDs.metadata.colorLegend.length === 2,
  "capitals.csv @legend: true and 2-item colorLegend verified"
);
// Test fallback when @legend: true has no explicit pipe labels & rgba() CSS colors with spaces/commas
const legendFallbackDs = parseLabelCsv(
  [
    "// @id: legend-test",
    "// @legend: true",
    "// @color.default: #1e2430",
    "// @color.alpha: rgba(255, 128, 0, 0.85)",
    "// @color.beta: #22c55e",
    "Target,Color,Label",
    "TWN,alpha,TW",
  ].join("\n"),
  "legend-test"
);
assert(
  legendFallbackDs.metadata.legend === true &&
    legendFallbackDs.metadata.colorLegend.length === 2 &&
    legendFallbackDs.metadata.colorLegend[0].key === "alpha" &&
    legendFallbackDs.metadata.colorLegend[0].color === "rgba(255, 128, 0, 0.85)" &&
    legendFallbackDs.metadata.colorLegend[0].label === "alpha",
  "@legend: true fallback and rgba() color parsing verified"
);

// Verify real-time solar ephemeris & day/night terminator geometry
const decSolstice = computeSolarState(new Date("2026-12-25T12:00:00Z"));
assert(
  decSolstice.subsolarLat < -23.0 &&
    decSolstice.subsolarLat > -23.6 &&
    Math.abs(decSolstice.subsolarLon) < 2.0 &&
    decSolstice.sunAngularDiameterDeg > 0.54 &&
    decSolstice.sunAngularDiameterDeg < 0.545,
  "Dec 25 solar declination, noon longitude, and perihelion angular diameter verified"
);
const junSolstice = computeSolarState(new Date("2026-06-21T00:00:00Z"));
assert(
  junSolstice.subsolarLat > 23.0 &&
    Math.abs(junSolstice.subsolarLon) > 178.0 &&
    junSolstice.sunAngularDiameterDeg > 0.52 &&
    junSolstice.sunAngularDiameterDeg < 0.528,
  "Jun 21 solar declination, antimeridian noon, and aphelion angular diameter verified"
);
const noonPx = computeSolarPixel(1.0);
const midDayPx = computeSolarPixel(0.5);
const midnightPx = computeSolarPixel(-1.0);
assert(
  noonPx[0] === 255 &&
    noonPx[3] > midDayPx[3] &&
    midDayPx[3] > 0 &&
    midnightPx[0] < 10 &&
    midnightPx[3] > 140,
  "solar continuous pixel shading is brightest warm daylight at zenith and deep dark at midnight"
);
const rgba = renderSolarLightingRgba(decSolstice, 32, 16);
assert(rgba.length === 32 * 16 * 4, "solar RGBA raster buffer dimensions verified");

// Verify 2026 global ADM1 population density CSV (* + 199 countries + 3,178 ADM1s = 3,378 rows)
const popDensRaw = readFileSync(join(root, "public/data/labels/population-density-2026.csv"), "utf8");
const popDensDs = parseLabelCsv(popDensRaw, "population-density-2026");
assert(popDensDs.items.length === 3378, `population-density-2026.csv expected 3378 rows, got ${popDensDs.items.length}`);
assert(
  popDensDs.items[0].rawTarget === "*" &&
    popDensDs.items[0].rawColor === "default" &&
    popDensDs.items.every((it) => it.labelDef === null) &&
    popDensDs.metadata.legend === true &&
    popDensDs.metadata.colorLegend.length === 9,
  "population-density-2026.csv wildcard default, color-only rows, and 9-tier legend verified"
);
assert(
  popDensDs.items.find((it) => it.rawTarget === "TWN::Taipei")?.rawColor === "d8" &&
    popDensDs.items.find((it) => it.rawTarget === "TWN::Hualien County")?.rawColor === "d3" &&
    popDensDs.items.find((it) => it.rawTarget === "JPN::Tokyo")?.rawColor === "d8" &&
    popDensDs.items.find((it) => it.rawTarget === "USA::Alaska")?.rawColor === "d0" &&
    popDensDs.items.find((it) => it.rawTarget === "USA::District of Columbia")?.rawColor === "d8" &&
    popDensDs.items.find((it) => it.rawTarget === "CHN::Shanghai Municipality")?.rawColor === "d8" &&
    popDensDs.items.find((it) => it.rawTarget === "CHN::Tibet Autonomous Region")?.rawColor === "d1" &&
    popDensDs.items.find((it) => it.rawTarget === "IND::Delhi")?.rawColor === "d8" &&
    popDensDs.items.find((it) => it.rawTarget === "FRA::Guyane")?.rawColor === "d1" &&
    popDensDs.items.find((it) => it.rawTarget === "RUS::Khanty-Mansiysk Autonomous Okrug – Ugra")?.rawColor === "d1" &&
    popDensDs.items.find((it) => it.rawTarget === "ATA")?.rawColor === "d0",
  "population-density-2026.csv iconic global ADM1 density tiers verified"
);

console.log("label anchors & csv format ok");
