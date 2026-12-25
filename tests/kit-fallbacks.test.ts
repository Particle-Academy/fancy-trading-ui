import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THEME_TOKENS } from "@particle-academy/react-fancy";

const SOURCES: Record<string, string> = Object.fromEntries(
  (readdirSync("src", { recursive: true, encoding: "utf8" }))
    .map((file) => file.split("\\").join("/"))
    .filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\./.test(file))
    .map((file) => [file, readFileSync(`src/${file}`, "utf8")]),
);

/**
 * Every `var(--fancy-x, fallback)` here carries its own copy of react-fancy's
 * default, and a copy can drift: the dark muted label sat at zinc-500 (3.7:1)
 * while react-fancy had moved on to zinc-400. So each fallback must equal
 * react-fancy's value for its token. The few that are meant to differ are in
 * KEPT, with the reason; a new difference fails, and so does a stale entry.
 */
const KIT: Record<string, [light: string, dark: string]> = {
  surface: ["white", "zinc-900"],
  "surface-muted": ["zinc-100", "zinc-800"],
  "surface-hover": ["zinc-50", "zinc-800/50"],
  border: ["zinc-200", "zinc-700"],
  "border-strong": ["zinc-500", "zinc-500"],
  input: ["white", "#1e1e24"],
  text: ["zinc-900", "zinc-100"],
  "text-soft": ["zinc-700", "zinc-300"],
  "text-subtle": ["zinc-600", "zinc-400"],
  "text-muted": ["zinc-500", "zinc-400"],
  "text-faint": ["zinc-400", "zinc-500"],
  focus: ["blue-500", "blue-400"],
  accent: ["blue-600", "blue-500"],
  error: ["red-600", "red-400"],
  success: ["emerald-700", "emerald-800"],
  "on-success": ["white", "white"],
};
const HUES: Record<string, string> = { neutral: "zinc", accent: "violet", info: "blue", success: "emerald", warning: "amber", danger: "red" };

/** Differences that are meant, as `token = fallback`. */
const KEPT: Record<string, string> = {
  "border = zinc-100": "the hairline between ladder rows",
  "border-strong = zinc-400": "the dashed outline of an order that is not confirmed",
  "border-strong-dark = zinc-600": "the same outline",
  "surface-muted = zinc-200": "the working-order chip on the ladder",
  "p-success-400 = green-400": "gain text keeps its green",
  "p-success-800 = green-800": "the same",
};

const ZINC: Record<string, string> = {
  "#fafafa": "zinc-50", "#f4f4f5": "zinc-100", "#e4e4e7": "zinc-200", "#d4d4d8": "zinc-300", "#a1a1aa": "zinc-400",
  "#71717a": "zinc-500", "#52525b": "zinc-600", "#3f3f46": "zinc-700", "#27272a": "zinc-800", "#18181b": "zinc-900",
  "#09090b": "zinc-950", "#fff": "white", "#ffffff": "white",
};
/** react-fancy's `secondary` scale is zinc, and turns itself over in dark mode. */
const FLIP: Record<string, string> = { 50: "950", 100: "900", 200: "800", 300: "700", 400: "600", 500: "500", 600: "400", 700: "300", 800: "200", 900: "100", 950: "50" };

const uncomment = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");

/** The colour a fallback paints, as a Tailwind name where it has one. */
function colourOf(fallback: string, dark: boolean): string {
  const value = fallback.trim().toLowerCase().replace(/_/g, " ");
  const mix = /^color-mix\(in oklab, ?var\(--color-([\w-]+)\) (\d+)%, ?transparent\)$/.exec(value);
  if (mix) return `${mix[1]}/${mix[2]}`;
  const name = /^var\(--color-([\w-]+)/.exec(value)?.[1];
  const step = name && /^secondary-(\d+)$/.exec(name)?.[1];
  if (step) return `zinc-${dark ? FLIP[step] : step}`;
  return name ?? ZINC[value] ?? value;
}

/** Every fallback that is not react-fancy's value for its token, as `token = fallback`. */
function differences(source: string): string[] {
  const reads = uncomment(source).matchAll(/var\(\s*--fancy-([\w-]+)\s*,\s*((?:[^()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*)\)/g);
  return [...reads].flatMap(([, token, fallback]) => {
    const dark = token!.endsWith("-dark");
    const paints = colourOf(fallback!, dark);
    const primitive = /^p-([a-z]+)-(\d+)$/.exec(token!);
    let kit = KIT[token!.replace(/-dark$/, "")]?.[dark ? 1 : 0];
    if (primitive) {
      kit = `${HUES[primitive[1]!]}-${primitive[2]}`;
      // A painted (canvas) colour is a plain hex or rgb; only zinc is compared by value.
      if (!/^[a-z]+-\d+$/.test(paints)) return [];
    }
    // Not a kit token, or `inherit`, which copies no value.
    if (!kit || paints === "inherit" || paints === kit) return [];
    return [`${token} = ${paints}`];
  });
}

describe("fallbacks of the kit's tokens", () => {
  it("the scan sees a drifted copy, in either scale, and ignores comments", () => {
    expect(differences("var(--fancy-text-muted-dark,var(--color-zinc-500))")).toEqual(["text-muted-dark = zinc-500"]);
    expect(differences("var(--fancy-text-muted-dark,var(--color-secondary-500))")).toEqual(["text-muted-dark = zinc-500"]);
    expect(differences("var(--fancy-text-muted-dark, #a1a1aa) var(--fancy-text-muted-dark,var(--color-secondary-600))")).toEqual([]);
    expect(differences("// var(--fancy-text-muted-dark,#71717a)")).toEqual([]);
  });

  it("equal react-fancy's own values", () => {
    const found = new Set(Object.values(SOURCES).flatMap(differences));
    expect([...found].sort()).toEqual(Object.keys(KEPT).sort());
  });

  it("the table here is the installed react-fancy's own", () => {
    const name = (value: string, dark: boolean) => colourOf(value, dark);
    const roles = Object.entries(THEME_TOKENS as Record<string, { light: string; dark: string }>).filter(([role]) => role in KIT);
    expect(roles.length).toBeGreaterThan(8);
    expect(Object.fromEntries(roles.map(([role, v]) => [role, [name(v.light, false), name(v.dark, true)]]))).toEqual(
      Object.fromEntries(roles.map(([role]) => [role, KIT[role]])),
    );
  });
});
