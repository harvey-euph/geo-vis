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

console.log("label anchors & csv format ok");
