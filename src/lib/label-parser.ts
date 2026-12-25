/**
 * label-parser.ts
 *
 * Parser for standardized geospatial Label datasets (CSV format) supporting:
 * 1. Three columns: Target, Color, Label (also accepts 描述區域, 底色, 懸浮物件)
 *    - Target: ADM0[::ADM1][::ADM2] or union expressions ('|', '||', '( ... )')
 *    - Color : REQUIRED region fill color — either a meta color variable declared
 *              via `// @color.<name>: <cssColor>` (e.g. `default`, `red`) or an
 *              explicit CSS color literal (#hex / rgb / rgba / hsl / hsla).
 *    - Label : OPTIONAL floating object — may be empty for color-only rows,
 *              otherwise ![alt](link), "text", or composite badge ![alt](link) "text".
 * 2. Dataset metadata headers:
 *    - // @id: flags
 *    - // @nameZh: 國旗
 *    - // @nameEn: National Flag
 *    - // @shortBadge: 🏳️ 國旗
 *    - // @imageSize: 1.0 (or iconSize)
 *    - // @imageAspect: 1.0 (optional sprite width/height ratio; default 1.5)
 *    - // @goto: lat=-14.5&lon=-53.0&ratio=3.5 (auto-fly camera when dataset activates)
 *    - // @legend: true (default false; show draggable color legend window)
 *    - // @color.default: #2b394d
 *    - // @color.<varName>: <cssColor> [| <meaning> [| <description>]]
 */

export type TargetAstNode =
  | { type: "single"; target: string }
  | { type: "dissolve"; children: TargetAstNode[] }
  | { type: "group"; children: TargetAstNode[] };

export interface ParsedLabelDef {
  type: "image" | "text" | "badge";
  imageUrl?: string;
  text?: string;
  alt?: string;
}

export interface LabelGotoCamera {
  lat: number;
  lon: number;
  ratio?: number;
}

export interface LabelColorLegendItem {
  /** Declared variable name from `@color.<key>` */
  key: string;
  /** Resolved CSS color literal */
  color: string;
  /** Short meaning / title of this color */
  label: string;
  /** Optional brief description */
  description?: string;
}

export interface LabelDatasetMetadata {
  id: string;
  nameZh: string;
  nameEn: string;
  shortBadge: string;
  imageSize?: number;
  imageAspect?: number;
  /** Optional auto-jump camera target (`// @goto: lat=...&lon=...&ratio=...`) */
  goto?: LabelGotoCamera;
  /** Whether to show the draggable legend window (`// @legend: true`, default false) */
  legend: boolean;
  /** Ordered legend entries parsed from `// @color.<key>: <cssColor> | <label> [| <description>]` */
  colorLegend: LabelColorLegendItem[];
  textColor?: string;
  bgColor?: string;
  borderColor?: string;
  /** Color variables declared via `// @color.<name>: <cssColor>` in meta header */
  colors: Record<string, string>;
  [key: string]: any;
}

export interface ParsedLabelItem {
  id: string;
  rawTarget: string;
  targetAst: TargetAstNode;
  atomicTargets: string[];
  /** Resolved CSS fill color for the target region(s) (required) */
  fillColor: string;
  /** Raw token from the Color column (e.g. "default", "red", "#3b5998") */
  rawColor: string;
  /** Optional floating label definition (null when Label column is empty) */
  labelDef: ParsedLabelDef | null;
  extraProps?: Record<string, string>;
}

export interface ParsedLabelDataset {
  metadata: LabelDatasetMetadata;
  items: ParsedLabelItem[];
}

export interface LabelManifestEntry {
  file: string;
  id?: string;
}

// -------------------------------------------------------------
// 1. Target Grammar Tokenizer & Recursive Descent Parser
// -------------------------------------------------------------

const TOKEN_LPAREN = "LPAREN";
const TOKEN_RPAREN = "RPAREN";
const TOKEN_SINGLE_PIPE = "SINGLE_PIPE";
const TOKEN_DOUBLE_PIPE = "DOUBLE_PIPE";
const TOKEN_IDENT = "IDENT";

interface Token {
  type: string;
  value: string;
}

export function tokenizeTargetExpression(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: TOKEN_LPAREN, value: "(" });
      i++;
      continue;
    }

    if (ch === ")") {
      tokens.push({ type: TOKEN_RPAREN, value: ")" });
      i++;
      continue;
    }

    if (ch === "|") {
      if (i + 1 < n && input[i + 1] === "|") {
        tokens.push({ type: TOKEN_DOUBLE_PIPE, value: "||" });
        i += 2;
      } else {
        tokens.push({ type: TOKEN_SINGLE_PIPE, value: "|" });
        i += 1;
      }
      continue;
    }

    // Accumulate IDENT until special delimiter ( | ( ) \n \r
    let ident = "";
    while (i < n) {
      const c = input[i];
      if (c === "(" || c === ")" || c === "|" || c === "\n" || c === "\r") {
        break;
      }
      ident += c;
      i++;
    }

    const trimmed = ident.trim();
    if (trimmed.length > 0) {
      tokens.push({ type: TOKEN_IDENT, value: trimmed });
    }
  }

  return tokens;
}

/**
 * Parses a target expression into an AST supporting:
 * - A|B (dissolve)
 * - A||B (logical group)
 * - (A|B)||(C|D) (nested expressions)
 */
export function parseTargetExpression(input: string): TargetAstNode {
  const trimmed = (input || "").trim();
  if (!trimmed) {
    throw new Error(`Empty target expression: "${input}"`);
  }
  // Fast path: when no union operator ('|' / '||') is present, treat the whole string
  // as a single target so literal parentheses in official ADM1/ADM2 names
  // (e.g. "PNG::Northern (Oro) Province", "SLB::Capital Territory (Honiara)") parse cleanly.
  if (!trimmed.includes("|")) {
    return { type: "single", target: trimmed };
  }

  const tokens = tokenizeTargetExpression(trimmed);
  if (tokens.length === 0) {
    throw new Error(`Empty target expression: "${input}"`);
  }

  let pos = 0;

  function peek(): Token | null {
    return tokens[pos] || null;
  }

  function consume(expectedType?: string): Token {
    const token = tokens[pos];
    if (!token || (expectedType && token.type !== expectedType)) {
      throw new Error(
        `Unexpected token at position ${pos}: expected ${expectedType || "token"}, found "${
          token ? token.value : "EOF"
        }" in "${input}"`
      );
    }
    pos++;
    return token;
  }

  // Expression := GroupExpr
  function parseExpression(): TargetAstNode {
    return parseGroupExpr();
  }

  // GroupExpr := DissolveExpr ( '||' DissolveExpr )*
  function parseGroupExpr(): TargetAstNode {
    const left = parseDissolveExpr();
    const children: TargetAstNode[] = [left];

    while (pos < tokens.length && peek()?.type === TOKEN_DOUBLE_PIPE) {
      consume(TOKEN_DOUBLE_PIPE);
      children.push(parseDissolveExpr());
    }

    if (children.length === 1) return left;
    return { type: "group", children };
  }

  // DissolveExpr := PrimaryExpr ( '|' PrimaryExpr )*
  function parseDissolveExpr(): TargetAstNode {
    const left = parsePrimaryExpr();
    const children: TargetAstNode[] = [left];

    while (pos < tokens.length && peek()?.type === TOKEN_SINGLE_PIPE) {
      consume(TOKEN_SINGLE_PIPE);
      children.push(parsePrimaryExpr());
    }

    if (children.length === 1) return left;
    return { type: "dissolve", children };
  }

  // PrimaryExpr := '(' Expression ')' | IDENT
  function parsePrimaryExpr(): TargetAstNode {
    const token = peek();
    if (!token) {
      throw new Error(
        `Unexpected end of expression while parsing target: "${input}"`
      );
    }

    if (token.type === TOKEN_LPAREN) {
      consume(TOKEN_LPAREN);
      const expr = parseExpression();
      consume(TOKEN_RPAREN);
      return expr;
    }

    if (token.type === TOKEN_IDENT) {
      consume(TOKEN_IDENT);
      return { type: "single", target: token.value };
    }

    throw new Error(`Unexpected token: "${token.value}" in "${input}"`);
  }

  const ast = parseExpression();
  if (pos < tokens.length) {
    throw new Error(
      `Trailing tokens after parsing target expression: "${tokens[pos].value}" in "${input}"`
    );
  }
  return ast;
}

/**
 * Extracts all atomic target strings (ADM0[::ADM1][::ADM2]) referenced in an AST.
 */
export function extractAtomicTargets(node: TargetAstNode): string[] {
  if (node.type === "single") {
    return [node.target];
  }
  const set = new Set<string>();
  for (const child of node.children) {
    for (const t of extractAtomicTargets(child)) {
      set.add(t);
    }
  }
  return Array.from(set);
}

// -------------------------------------------------------------
// 2. Label Content Column Parser
// -------------------------------------------------------------

/**
 * Parses the Label column content:
 * - Empty -> null (color-only row, no floating object)
 * - ![alt](link) -> Image
 * - "text" / 'text' -> Text
 * - ![alt](link) "text" -> Badge
 * - Plain string fallback -> Text
 */
function unescapeLabelText(text: string): string {
  return text.replace(/\\n/g, "\n").trim();
}

export function parseLabelContent(raw: string): ParsedLabelDef | null {
  const str = (raw || "").trim();
  if (!str) return null;

  // 1. Badge: ![alt](url) "text"
  const badgeMatch1 = str.match(/^!\[(.*?)\]\((.*?)\)\s+["'](.*?)["']$/);
  if (badgeMatch1) {
    return {
      type: "badge",
      imageUrl: badgeMatch1[2].trim(),
      text: unescapeLabelText(badgeMatch1[3]),
      alt: badgeMatch1[1].trim(),
    };
  }

  // Badge: "text" ![alt](url)
  const badgeMatch2 = str.match(/^["'](.*?)["']\s+!\[(.*?)\]\((.*?)\)$/);
  if (badgeMatch2) {
    return {
      type: "badge",
      imageUrl: badgeMatch2[3].trim(),
      text: unescapeLabelText(badgeMatch2[1]),
      alt: badgeMatch2[2].trim(),
    };
  }

  // 2. Image: ![alt](url)
  const imgMatch = str.match(/^!\[(.*?)\]\((.*?)\)$/);
  if (imgMatch) {
    return {
      type: "image",
      imageUrl: imgMatch[2].trim(),
      alt: imgMatch[1].trim(),
    };
  }

  // 3. Quoted text: "texts" or 'texts'
  const textMatch = str.match(/^["'](.*)["']$/);
  if (textMatch) {
    return {
      type: "text",
      text: unescapeLabelText(textMatch[1]),
    };
  }

  // 4. Fallback plain text
  return {
    type: "text",
    text: unescapeLabelText(str),
  };
}

const CSS_COLOR_LITERAL_RE =
  /^(?:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|(?:rgb|rgba|hsl|hsla)\(\s*[^)]+\s*\))$/;

/**
 * Resolves a Color column token against declared meta color variables (`@color.<name>`)
 * or validates it as an explicit CSS color literal. Returns null if empty or invalid.
 */
export function resolveColorValue(
  rawColor: string,
  colorVars: Record<string, string>
): string | null {
  const trimmed = (rawColor || "").trim();
  if (!trimmed) return null;

  // Support both `default` and `$default` variable reference forms
  const varName = trimmed.startsWith("$") ? trimmed.slice(1).trim() : trimmed;
  if (varName && Object.prototype.hasOwnProperty.call(colorVars, varName)) {
    return colorVars[varName];
  }
  const lowerName = varName.toLowerCase();
  if (lowerName && Object.prototype.hasOwnProperty.call(colorVars, lowerName)) {
    return colorVars[lowerName];
  }

  if (CSS_COLOR_LITERAL_RE.test(trimmed)) {
    return trimmed;
  }

  return null;
}

// -------------------------------------------------------------
// 3. CSV Dataset & Metadata Header Parser
// -------------------------------------------------------------

/**
 * Parses a `@goto` camera specification supporting:
 * - URL query string: `lat=-14.5&lon=-53.0&ratio=3.5` (with optional leading `?` or full URL)
 * - Space/comma-separated key=value pairs: `lat=-14.5 lon=-53.0 ratio=3.5`
 * - Positional `lat, lon[, ratio]`: `-14.5, -53.0, 3.5`
 * Accepts `lon` or `lng`, and `ratio` or `zoom`.
 */
export function parseGotoSpec(raw: string): LabelGotoCamera | undefined {
  const trimmed = (raw || "").trim();
  if (!trimmed) return undefined;

  let lat = NaN;
  let lon = NaN;
  let ratio = NaN;

  // 1. Key=value style (URL, query string, or space/comma separated `lat=... lon=... ratio=...`)
  if (trimmed.includes("=")) {
    let queryPart = trimmed;
    const qIdx = queryPart.indexOf("?");
    if (qIdx !== -1) {
      queryPart = queryPart.slice(qIdx + 1);
    }
    const hashIdx = queryPart.indexOf("#");
    if (hashIdx !== -1) {
      queryPart = queryPart.slice(0, hashIdx);
    }
    // Allow spaces, commas, or semicolons between key=value pairs in addition to '&'
    const normalized = queryPart.replace(/[,\s;]+/g, "&");
    const params = new URLSearchParams(normalized);
    const latStr = params.get("lat");
    const lonStr = params.get("lon") ?? params.get("lng");
    const ratioStr = params.get("ratio") ?? params.get("zoom");
    if (latStr !== null) lat = parseFloat(latStr);
    if (lonStr !== null) lon = parseFloat(lonStr);
    if (ratioStr !== null) ratio = parseFloat(ratioStr);
  } else {
    // 2. Positional `lat, lon[, ratio]`
    const nums = trimmed
      .split(/[\s,]+/)
      .map((s) => parseFloat(s))
      .filter((n) => Number.isFinite(n));
    if (nums.length >= 2) {
      lat = nums[0];
      lon = nums[1];
      if (nums.length >= 3) ratio = nums[2];
    }
  }

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return undefined;
  }

  const out: LabelGotoCamera = { lat, lon };
  if (Number.isFinite(ratio) && ratio >= 0.5 && ratio <= 16) {
    out.ratio = Math.max(0.8, Math.min(14, ratio));
  }
  return out;
}

/**
 * Parses a complete CSV label file containing comment headers and Target,Color,Label rows.
 */
export function parseLabelCsv(
  csvText: string,
  defaultId = "custom-labels"
): ParsedLabelDataset {
  const lines = csvText.split(/\r?\n/);
  const metadata: LabelDatasetMetadata = {
    id: defaultId,
    nameZh: "自訂標籤",
    nameEn: "Custom Labels",
    shortBadge: "🏷️ 標籤",
    legend: false,
    colorLegend: [],
    colors: {},
  };

  // Track declared colors in declaration order to build fallback legend if @legend=true has no explicit labels
  const declaredColorsInOrder: Array<{
    key: string;
    color: string;
    label?: string;
    description?: string;
  }> = [];

  let headerIndex = -1;
  let headers: string[] = [];

  // 1. Parse top metadata headers (// @key: value and // @color.<varName>: <cssColor> [| <label> [| <desc>]])
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith("//")) {
      const colorVarMatch = line.match(
        /^\/\/\s*@color\.([a-zA-Z0-9_-]+)\s*:\s*(.*)$/
      );
      if (colorVarMatch) {
        const varName = colorVarMatch[1].trim();
        const rawSpec = colorVarMatch[2].trim();
        const pipeParts = rawSpec.split("|").map((p) => p.trim());
        const cssColor = pipeParts[0] || "";
        const legendLabel = pipeParts[1] || undefined;
        const legendDesc =
          pipeParts.length > 2
            ? pipeParts.slice(2).join(" | ").trim() || undefined
            : undefined;

        if (varName && CSS_COLOR_LITERAL_RE.test(cssColor)) {
          metadata.colors[varName] = cssColor;
          metadata.colors[varName.toLowerCase()] = cssColor;
          const existingIdx = declaredColorsInOrder.findIndex(
            (c) => c.key.toLowerCase() === varName.toLowerCase()
          );
          const entry = {
            key: varName,
            color: cssColor,
            label: legendLabel,
            description: legendDesc,
          };
          if (existingIdx >= 0) {
            declaredColorsInOrder[existingIdx] = entry;
          } else {
            declaredColorsInOrder.push(entry);
          }
        } else {
          console.warn(
            `[LabelParser] Invalid @color.${varName} value "${rawSpec}" in dataset "${metadata.id}".`
          );
        }
        continue;
      }

      const match = line.match(/^\/\/\s*@([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
      if (match) {
        const key = match[1];
        const val = match[2].trim();
        if (key === "imageSize" || key === "iconSize") {
          metadata[key] = parseFloat(val) || 1.0;
        } else if (key === "imageAspect" || key === "iconAspect") {
          metadata.imageAspect = parseFloat(val) || undefined;
        } else if (key === "legend") {
          const lower = val.toLowerCase();
          metadata.legend = lower === "true" || lower === "1" || lower === "yes";
        } else if (key === "goto") {
          const parsedGoto = parseGotoSpec(val);
          if (parsedGoto) {
            metadata.goto = parsedGoto;
          } else {
            console.warn(
              `[LabelParser] Invalid @goto value "${val}" in dataset "${metadata.id}".`
            );
          }
        } else {
          metadata[key] = val;
        }
      }
      continue;
    }

    // Found table header row (e.g. Target,Color,Label)
    if (headerIndex === -1) {
      headerIndex = i;
      headers = parseCsvRow(line).map((h) => h.trim().toLowerCase());
      break;
    }
  }

  // Finalize ordered colorLegend list:
  // - If any @color line provides an explicit `| <label>`, include all explicitly annotated colors (preserving order).
  // - Otherwise, if @legend=true with no explicit labels, fall back to all non-default declared colors using key as label.
  const annotatedColors = declaredColorsInOrder.filter((c) => Boolean(c.label));
  if (annotatedColors.length > 0) {
    metadata.colorLegend = annotatedColors.map((c) => ({
      key: c.key,
      color: c.color,
      label: c.label!,
      ...(c.description ? { description: c.description } : {}),
    }));
  } else if (metadata.legend) {
    metadata.colorLegend = declaredColorsInOrder
      .filter((c) => c.key.toLowerCase() !== "default")
      .map((c) => ({
        key: c.key,
        color: c.color,
        label: c.key,
      }));
  }

  if (headerIndex === -1) {
    return { metadata, items: [] };
  }

  const targetColIdx = headers.findIndex(
    (h) => h === "target" || h === "描述區域"
  );
  const colorColIdx = headers.findIndex(
    (h) => h === "color" || h === "底色" || h === "fill"
  );
  const labelColIdx = headers.findIndex(
    (h) => h === "label" || h === "懸浮物件"
  );

  if (targetColIdx === -1 || colorColIdx === -1 || labelColIdx === -1) {
    console.warn(
      `[LabelParser] CSV "${metadata.id}" missing required columns 'Target', 'Color', 'Label'. Headers found:`,
      headers
    );
    return { metadata, items: [] };
  }

  const items: ParsedLabelItem[] = [];

  // 2. Parse data rows
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!rawLine.trim() || rawLine.trim().startsWith("//")) continue;

    const row = parseCsvRow(rawLine);
    if (row.length === 0) continue;

    const rawTarget = (row[targetColIdx] || "").trim();
    const rawColor = (row[colorColIdx] || "").trim();
    const rawLabel = (row[labelColIdx] || "").trim();

    if (!rawTarget) continue;

    // Color column MUST NOT be empty and must resolve to a declared color variable or valid CSS color
    const fillColor = resolveColorValue(rawColor, metadata.colors);
    if (!fillColor) {
      console.warn(
        `[LabelParser] Row ${i + 1} in "${metadata.id}" has missing or undeclared Color "${rawColor}" ("${rawLine}"); skipping.`
      );
      continue;
    }

    try {
      const targetAst = parseTargetExpression(rawTarget);
      const atomicTargets = extractAtomicTargets(targetAst);
      const labelDef = parseLabelContent(rawLabel);

      const extraProps: Record<string, string> = {};
      for (let c = 0; c < headers.length; c++) {
        if (
          c !== targetColIdx &&
          c !== colorColIdx &&
          c !== labelColIdx &&
          row[c]
        ) {
          extraProps[headers[c]] = row[c].trim();
        }
      }

      items.push({
        id: `label-item-${metadata.id}-${items.length + 1}`,
        rawTarget,
        targetAst,
        atomicTargets,
        fillColor,
        rawColor,
        labelDef,
        extraProps: Object.keys(extraProps).length > 0 ? extraProps : undefined,
      });
    } catch (err) {
      console.warn(
        `[LabelParser] Failed to parse row ${i + 1} ("${rawLine}"):`,
        err
      );
    }
  }

  return { metadata, items };
}

/**
 * Standard CSV row parser handling quotes and commas.
 */
export function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 2;
          continue;
        } else {
          inQuotes = false;
          i++;
          continue;
        }
      }
      current += ch;
      i++;
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === ",") {
        fields.push(current);
        current = "";
        i++;
      } else {
        current += ch;
        i++;
      }
    }
  }

  fields.push(current);
  return fields;
}

/**
 * Asynchronously loads and parses a CSV label dataset from a URL or static asset path.
 */
export async function loadLabelDatasetFromUrl(
  url: string,
  overrideId?: string
): Promise<ParsedLabelDataset> {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) {
    throw new Error(`Failed to fetch label dataset from ${url}: ${res.statusText}`);
  }
  const text = await res.text();
  const idFromUrl =
    overrideId || url.split("/").pop()?.replace(/\.csv$/i, "") || "dataset";
  const ds = parseLabelCsv(text, idFromUrl);
  if (overrideId) {
    ds.metadata.id = overrideId;
  }
  return ds;
}

/**
 * Resolves a URL `?label=` query parameter against loaded label datasets.
 * Accepts exact dataset id, case-insensitive id, or filename with `.csv` suffix.
 */
export function resolveLabelDatasetIdFromParam(
  rawParam: string | null | undefined,
  datasets: Map<string, ParsedLabelDataset>
): string | null {
  const trimmed = (rawParam || "").trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === "none") return "none";

  const stripped = trimmed.replace(/\.csv$/i, "");
  if (datasets.has(stripped)) return stripped;

  const lower = stripped.toLowerCase();
  for (const [id, ds] of datasets.entries()) {
    if (
      id.toLowerCase() === lower ||
      ds.metadata.id.toLowerCase() === lower
    ) {
      return id;
    }
  }
  return null;
}

/**
 * Loads the label dataset manifest (`/data/labels/index.json`) and fetches/parses all listed CSVs.
 * Supports either `{ "datasets": [{ "file": "flags.csv" }] }` or a string array `["flags.csv"]`.
 */
export async function loadAllLabelDatasets(
  manifestUrl?: string
): Promise<ParsedLabelDataset[]> {
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
  const resolvedManifestUrl =
    manifestUrl || `${basePath}/data/labels/index.json`;
  const baseDir = resolvedManifestUrl.slice(
    0,
    resolvedManifestUrl.lastIndexOf("/") + 1
  );
  let entries: LabelManifestEntry[] = [];

  try {
    const res = await fetch(resolvedManifestUrl, { cache: "no-cache" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${resolvedManifestUrl}`);
    }
    const raw = await res.json();
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.datasets) ? raw.datasets : [];
    for (const item of list) {
      if (typeof item === "string" && item.trim()) {
        entries.push({ file: item.trim() });
      } else if (item && typeof item.file === "string" && item.file.trim()) {
        entries.push({
          file: item.file.trim(),
          id: typeof item.id === "string" ? item.id.trim() : undefined,
        });
      }
    }
  } catch (err) {
    console.warn(`[LabelParser] Failed loading manifest ${resolvedManifestUrl}, falling back to flags.csv:`, err);
    entries = [{ file: "flags.csv", id: "flags" }];
  }

  const results = await Promise.all(
    entries.map(async (entry) => {
      const url = /^https?:\/\//i.test(entry.file)
        ? entry.file
        : entry.file.startsWith("/")
          ? basePath && !entry.file.startsWith(`${basePath}/`)
            ? `${basePath}${entry.file}`
            : entry.file
          : `${baseDir}${entry.file}`;
      try {
        return await loadLabelDatasetFromUrl(url, entry.id);
      } catch (err) {
        console.warn(`[LabelParser] Failed to load dataset ${url}:`, err);
        return null;
      }
    })
  );

  return results.filter((d): d is ParsedLabelDataset => d !== null);
}
