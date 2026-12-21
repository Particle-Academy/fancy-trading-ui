/**
 * The kit's `--fancy-*` tokens, for a chart that cannot read CSS.
 *
 * lightweight-charts paints onto a canvas, so `var(--fancy-surface)` means
 * nothing to it. Each colour of the built-in light and dark themes names the
 * token it follows here, and is read from the chart element's computed style.
 * **An unset token leaves the theme's own colour exactly as it is**, so with no
 * token set the chart is painted as it always was.
 *
 * A theme passed as an OBJECT is the host choosing its colours, and is used as
 * given.
 */
import type { ChartTheme } from "./engine.ts";

type TokenMap = { readonly [K in keyof ChartTheme]: `--fancy-${string}` };

export const LIGHT_TOKENS: TokenMap = {
  background: "--fancy-surface",
  text: "--fancy-text-soft",
  grid: "--fancy-border",
  up: "--fancy-p-success-600",
  down: "--fancy-p-danger-600",
  extended: "--fancy-p-neutral-500",
  separator: "--fancy-text-soft",
  band: "--fancy-p-warning-600",
  profile: "--fancy-p-info-500",
  heat: "--fancy-p-info-500",
};

export const DARK_TOKENS: TokenMap = {
  background: "--fancy-surface-dark",
  text: "--fancy-text-soft-dark",
  grid: "--fancy-border-dark",
  up: "--fancy-p-success-500",
  down: "--fancy-p-danger-500",
  extended: "--fancy-p-neutral-400",
  separator: "--fancy-text-soft-dark",
  band: "--fancy-p-warning-500",
  profile: "--fancy-p-info-400",
  heat: "--fancy-p-info-400",
};

type Rgba = readonly [r: number, g: number, b: number, a: number];

let probe: CanvasRenderingContext2D | null | undefined;

/** The channels of any CSS colour, or null when it cannot be read. */
function channels(value: string): Rgba | null {
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
    const digits = value.slice(1);
    const hex = digits.length === 3 ? [...digits].map((c) => c + c).join("") : digits;
    const at = (i: number) => parseInt(hex.slice(i, i + 2), 16);
    return [at(0), at(2), at(4), hex.length === 8 ? at(6) / 255 : 1];
  }
  // `oklch(…)`, a named colour and the rest go through a 1x1 canvas.
  if (probe === undefined) {
    try {
      probe =
        typeof document === "undefined"
          ? null
          : document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    } catch {
      probe = null;
    }
  }
  if (!probe) return null;
  // An invalid value leaves fillStyle alone, so it shows as two different answers.
  probe.fillStyle = "#000";
  probe.fillStyle = value;
  const first = probe.fillStyle;
  probe.fillStyle = "#fff";
  probe.fillStyle = value;
  if (probe.fillStyle !== first) return null;
  probe.clearRect(0, 0, 1, 1);
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!, a! / 255];
}

/** Write `color` the way `like` is written: opaque, translucent, or a bare `r,g,b` triple. */
function writeLike(like: string, [r, g, b, a]: Rgba): string {
  if (/^\d/.test(like)) return `${r},${g},${b}`;
  const alpha = /^rgba\(.*,\s*([\d.]+)\)$/.exec(like);
  const opacity = Number((a * (alpha ? Number(alpha[1]) : 1)).toFixed(3));
  return opacity === 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${opacity})`;
}

/** `base` with every colour whose token is set at `el` replaced by that token's value. */
export function resolveChartTheme(base: ChartTheme, tokens: TokenMap, el: Element): ChartTheme {
  const style = getComputedStyle(el);
  const out = { ...base };
  for (const key of Object.keys(tokens) as (keyof ChartTheme)[]) {
    const set = style.getPropertyValue(tokens[key]).trim();
    const color = set ? channels(set) : null;
    if (color) out[key] = writeLike(base[key], color);
  }
  return out;
}

/**
 * Call `onChange` whenever the tokens in scope at `el` may have changed: a class,
 * style or theme attribute on it or an ancestor, or a stylesheet added, edited or
 * loaded. The caller compares; this only says "look".
 */
export function watchThemeTokens(el: Element, onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  for (let node: Element | null = el; node; node = node.parentElement) {
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme", "data-fancy-theme"],
    });
  }
  const { head } = document;
  observer.observe(head, { childList: true, subtree: true, characterData: true });
  // A theme pack's <link> applies when it loads, not when it is added.
  head.addEventListener("load", onChange, true);
  return () => {
    observer.disconnect();
    head.removeEventListener("load", onChange, true);
  };
}
