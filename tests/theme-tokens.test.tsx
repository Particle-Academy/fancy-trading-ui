/**
 * The interface reads the kit's `--fancy-*` tokens, so a theme pack restyles it,
 * and every fallback is the colour it painted before.
 *
 * One element is excluded on purpose: the mode marker. Its colours are forced so
 * that no stylesheet, theme pack included, can make live look like simulation.
 */
import { act } from "react";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const engine = vi.hoisted(() => ({
  created: [] as Record<string, unknown>[],
  setTheme: vi.fn(),
}));
vi.mock("../src/chart/engine.ts", async (original) => ({
  ...(await original<typeof import("../src/chart/engine.ts")>()),
  createChartEngine: (options: { theme: Record<string, unknown> }) => {
    engine.created.push(options.theme);
    return new Proxy({}, { get: (_, key) => (key === "setTheme" ? engine.setTheme : () => {}) });
  },
}));

import { DARK_THEME, LIGHT_THEME } from "../src/chart/engine.ts";
import { TradingChart, type TradingChartProps } from "../src/chart/TradingChart.tsx";
import { ModeMarker } from "../src/chrome/ModeMarker.tsx";
import { Withheld } from "../src/chrome/SurfaceChrome.tsx";
import { OrdersTable } from "../src/surfaces/blotter/Blotter.tsx";
import { OrderBook } from "../src/surfaces/book/OrderBook.tsx";
import { TimeAndSales } from "../src/surfaces/tape/TimeAndSales.tsx";
import { OrderTicket } from "../src/surfaces/ticket/OrderTicket.tsx";
import { Badge, Callout } from "@particle-academy/react-fancy";
import { encodeDirection } from "../src/direction.ts";
import { render } from "./render.tsx";

const page = document.documentElement;
const flush = () => act(async () => {});

beforeEach(() => {
  // jsdom has no canvas. The engine is faked, so a context that exists is enough;
  // it cannot read a colour, which is why the tokens below are hex.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  engine.created.length = 0;
  engine.setTheme.mockReset();
  page.removeAttribute("style");
  page.removeAttribute("class");
  document.head.innerHTML = "";
});

const chart = (props: Partial<TradingChartProps> = {}) => <TradingChart mode="sim" symbol="ES" bars={[]} {...props} />;

describe("the chart canvas", () => {
  test("no token set: painted with exactly the built-in theme", () => {
    const light = render(chart());
    expect(engine.created[0]).toEqual(LIGHT_THEME);
    light.unmount();
    render(chart({ theme: "dark" })).unmount();
    expect(engine.created[1]).toEqual(DARK_THEME);
    expect(engine.setTheme).not.toHaveBeenCalled();
  });

  test("a set token replaces its colour, and keeps the theme's opacity", () => {
    page.style.cssText =
      "--fancy-surface:#010203;--fancy-p-success-600:#0a0b0c;--fancy-p-neutral-500:#111213;--fancy-p-info-500:#212223";
    render(chart()).unmount();
    expect(engine.created[0]).toEqual({
      ...LIGHT_THEME,
      background: "rgb(1,2,3)",
      up: "rgb(10,11,12)",
      extended: "rgba(17,18,19,0.1)",
      profile: "rgba(33,34,35,0.35)",
      heat: "33,34,35",
    });
  });

  test("the dark theme reads the dark tokens", () => {
    page.style.cssText = "--fancy-surface:#010203;--fancy-surface-dark:#040506";
    render(chart({ theme: "dark" })).unmount();
    expect(engine.created[0]).toEqual({ ...DARK_THEME, background: "rgb(4,5,6)" });
  });

  test("a theme object is used as given", () => {
    page.style.setProperty("--fancy-surface", "#010203");
    render(chart({ theme: { ...LIGHT_THEME, up: "#123456" } })).unmount();
    expect(engine.created[0]).toEqual({ ...LIGHT_THEME, up: "#123456" });
  });

  test("repaints when a token changes or a theme pack is added, and only then", async () => {
    const h = render(chart());
    page.className = "unrelated";
    await flush();
    expect(engine.setTheme).not.toHaveBeenCalled();

    page.style.setProperty("--fancy-surface", "#010203");
    await flush();
    expect(engine.setTheme).toHaveBeenLastCalledWith({ ...LIGHT_THEME, background: "rgb(1,2,3)" });

    page.removeAttribute("style");
    await flush();
    expect(engine.setTheme).toHaveBeenLastCalledWith(LIGHT_THEME);

    const pack = document.createElement("style");
    pack.textContent = ":root{--fancy-p-danger-600:#0a0b0c}";
    document.head.append(pack);
    await flush();
    expect(engine.setTheme).toHaveBeenLastCalledWith({ ...LIGHT_THEME, down: "rgb(10,11,12)" });

    h.unmount();
    engine.setTheme.mockClear();
    page.style.setProperty("--fancy-surface", "#040506");
    await flush();
    expect(engine.setTheme).not.toHaveBeenCalled();
  });
});

describe("the DOM", () => {
  test("a gain reads the success token, with the green it always had behind it", () => {
    expect(encodeDirection("up").className).toBe(
      "text-[color:var(--fancy-p-success-800,var(--color-green-800))] " +
        "dark:text-[color:var(--fancy-p-success-400,var(--color-green-400))]",
    );
  });

  test("the colour-blind-safe pair does not follow a theme", () => {
    // A pack is free to make success and danger any hue. This palette is chosen
    // because its two hues are told apart, so no pack may move them.
    expect(encodeDirection("up", "blue-orange").className).toBe("text-sky-700 dark:text-sky-400");
    expect(encodeDirection("down", "blue-orange").className).toBe("text-orange-700 dark:text-orange-400");
  });

  test("the mode marker stays forced, whatever the tokens say", () => {
    page.style.cssText = "--fancy-p-danger-700:#00ff00;--fancy-p-warning-500:#00ff00";
    for (const [mode, background] of [["live", "rgb(185, 28, 28)"], ["sim", "rgb(245, 158, 11)"], ["replay", "rgb(109, 40, 217)"]] as const) {
      const h = render(<ModeMarker mode={mode} />);
      const el = h.find("[data-fancy-trading-mode]")!;
      expect(el.style.getPropertyValue("background-color")).toBe(background);
      expect(el.style.getPropertyPriority("background-color")).toBe("important");
      h.unmount();
    }
  });
});

/**
 * Classes are resolved the way Tailwind and the browser do: `/NN` is the alpha, and
 * `var(--token, fallback)` is the token when a host sets it, else the fallback.
 */
type Tokens = Record<string, string>;

function resolveVar(value: string, tokens: Tokens): string {
  const match = /^var\((--fancy-[a-z0-9-]+),(.*)\)$/.exec(value);
  if (!match) return value;
  return tokens[match[1] as string] ?? resolveVar(match[2] as string, tokens);
}

/** `dark:bg-[color:var(--fancy-p-x-500,var(--color-rose-500))]/10` to `dark:bg-rose-500/10`. */
function paint(cls: string, tokens: Tokens = {}): string {
  const match = /^(.*)-\[color:(.*)\](\/\d+)?$/.exec(cls);
  if (!match) return cls;
  const colour = resolveVar(match[2] as string, tokens).replace(/^var\(--color-([a-z]+-\d+)\)$/, "$1");
  return `${match[1]}-${colour}${match[3] ?? ""}`;
}

/** Every class of `el`, painted and sorted, so two elements can be compared whole. */
const classes = (el: Element, tokens?: Tokens) => [...el.classList].map((c) => paint(c, tokens)).sort();
/** The classes that still name a fixed palette colour once every token is set. */
const FIXED = /-(?:zinc|green|violet|indigo|blue)-\d+/;
/** Every token `el` reads, each set to a colour of its own. */
const allTokens = (el: Element): Tokens =>
  Object.fromEntries([...el.className.matchAll(/--fancy-[a-z0-9-]+/g)].map(([t], i) => [t, `#0000${String(i).padStart(2, "0")}`]));

describe("neutral badges and notices", () => {
  const instrument = {
    id: "ES", symbol: "ES", priceExp: 2, qtyExp: 0, priceDisplay: { kind: "decimal", places: 2 }, tickSize: "0.25", multiplier: "50", contractType: "linear",
  } as const;
  const book = { bids: [{ price: "5000.00", size: "10" }], asks: [{ price: "5000.25", size: "15" }], sync: "live", completeness: "consolidated" } as const;
  const BADGE = "[data-react-fancy-badge]";
  /** Each surface, and the text of its own neutral element. */
  const cases = [
    ["chart", chart(), BADGE, /^0 bars$/],
    ["measured profile", chart({ instrument, profilePrints: [{ price: "5000.00", size: "1" }], profileBucketSize: "0.25" } as never), "[data-fancy-trading-chart-profile=measured]", /./],
    ["cancelled order", <OrdersTable mode="sim" orders={[{ clientOrderId: "c", symbol: "ES", side: "buy", type: "limit", qty: "2", cumQty: "0", leavesQty: "2", status: "canceled", tif: "day", receivedAt: 1, updatedAt: 1 }]} />, BADGE, /cancel/i],
    ["book", <OrderBook mode="sim" instrument={instrument} state={book as never} />, BADGE, /^spread /],
    ["tape", <TimeAndSales mode="sim" instrument={instrument} prints={[]} />, "[data-fancy-trading-tape-delta]", /./],
    ["ticket", <OrderTicket mode="sim" instrument={instrument} value={{ side: "buy", type: "limit", qty: "1", limitPrice: "5000.00", tif: "day" } as never} onChange={() => {}} onSubmit={() => {}} clientOrderId="c" />, BADGE, /^B buy$/],
    ["notice", <Withheld limitation={{ reason: "not-subscribed", withheld: "Depth", detail: "x" } as never} />, "[data-react-fancy-callout]", /./],
  ] as const;
  const find = (el: React.ReactElement, sel: string, text: RegExp) => {
    const h = render(el);
    const found = h.all(sel).filter((e) => text.test(e.textContent!));
    expect(found).toHaveLength(1);
    const copy = found[0]!.cloneNode() as Element;
    h.unmount();
    return copy;
  };

  test.each(cases)("%s: with no token set, exactly the zinc react-fancy paints", (name, el, sel, text) => {
    const old = sel === "[data-react-fancy-callout]"
      ? <Callout color="zinc">x</Callout>
      : <Badge size="sm" color="zinc" variant={name === "cancelled order" ? "soft" : "outline"}>x</Badge>;
    expect(classes(find(el, sel, text))).toEqual(classes(find(old, sel.includes("callout") ? sel : BADGE, /x/)));
  });

  test.each(cases)("%s: setting the tokens repaints every colour, in light and dark", (_, el, sel, text) => {
    const found = find(el, sel, text);
    const tokens = allTokens(found);
    expect(Object.keys(tokens).length).toBeGreaterThanOrEqual(4);
    expect(classes(found, tokens).filter((c) => FIXED.test(c))).toEqual([]);
  });
});

/** Literals the package keeps, and why. Removed before the scan, so a new one fails. */
const ALLOWED: Array<[file: string, literal: RegExp, why: string]> = [
  ["chrome/ModeMarker.tsx", /forcedStyles\("#[0-9a-f]{6}", "#[0-9a-f]{6}"\)/g, "a safety device: live must never be themed to look like sim"],
  ["chart/engine.ts", /export const (?:LIGHT|DARK)_THEME: ChartTheme = \{[\s\S]*?\};/g, "the fallbacks theme-tokens.ts applies the tokens over"],
  ["direction.ts", /text-(?:sky|orange)-\d+/g, "the colour-blind-safe pair, chosen for its two hues"],
  ["surfaces/ticket/OrderTicket.tsx", /bg-black\/50/g, "a modal scrim, literal in react-fancy's Modal too"],
  ["chart/theme-tokens.ts", /"#(?:000|fff)"/g, "the canvas probe's two reference colours"],
];

/** Colour literals, palette classes and hue props left once comments and tokens are gone. */
function literals(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/var\(--fancy-[\w-]+,\s*(?:var\(--color-[\w-]+\)|#[0-9a-f]+|[a-z]+\([^()]*\))\s*\)/gi, "TOKEN");
  const hue = "zinc|gray|slate|secondary|primary|red|orange|amber|yellow|green|emerald|sky|blue|violet|rose";
  return [
    ...(code.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(\s*\d/gi) ?? []),
    ...(code.match(new RegExp(`\\b(?:bg|text|border|ring|divide|fill|stroke|outline)-(?:white|black|(?:${hue})-\\d+)\\b`, "g")) ?? []),
    ...(code.match(new RegExp(`"(?:${hue})"`, "g")) ?? []),
  ];
}

describe("no colour literal in the interface", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .map((f) => f.replaceAll("\\", "/"))
    .filter((f) => /\.(tsx?|css)$/.test(f))
    .map((name) => ({ name, source: readFileSync(`src/${name}`, "utf8") }));

  test("sees a literal, a palette class and a hue, and accepts tokens and intents", () => {
    expect(literals('a = "#64748b"; b = "text-secondary-500"; <B color="red" />')).toHaveLength(3);
    expect(literals('b = "text-[color:var(--fancy-text-muted,var(--color-secondary-500))]"; <B color="danger" />')).toEqual([]);
  });

  test("outside the listed exceptions", () => {
    const found = files.flatMap(({ name, source }) => {
      const rest = ALLOWED.filter(([file]) => file === "*" || file === name).reduce((s, [, re]) => s.replace(re, ""), source);
      return literals(rest).map((c) => `${name}: ${c}`);
    });
    expect(found).toEqual([]);
  });

  test("and every exception is still used", () => {
    const unused = ALLOWED.filter(([file, re]) => !files.some((f) => (file === "*" || file === f.name) && f.source.search(re) >= 0));
    expect(unused.map(([file, re]) => `${file} ${re}`)).toEqual([]);
  });
});
