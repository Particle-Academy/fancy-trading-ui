/**
 * What the engine tells lightweight-charts to repaint when its theme changes.
 *
 * The volume bars carry their colour in the data and the axis borders in their
 * own options, so a theme change that only applied the layout left both in the
 * old theme.
 */
import { afterEach, expect, test, vi } from "vitest";

const lwc = vi.hoisted(() => ({
  chartOptions: vi.fn(),
  volume: { setData: vi.fn(), update: vi.fn() },
}));
vi.mock("lightweight-charts", () => ({
  CandlestickSeries: "candles",
  HistogramSeries: "volume",
  createChart: () => ({
    applyOptions: lwc.chartOptions,
    addSeries: (kind: string) =>
      kind === "volume"
        ? lwc.volume
        : { setData: vi.fn(), update: vi.fn(), applyOptions: vi.fn(), attachPrimitive: vi.fn() },
  }),
}));

import { DARK_THEME, LIGHT_THEME, createChartEngine } from "../src/chart/engine.ts";

const bar = (time: number, open: string, close: string) => ({ time, open, high: "3", low: "0", close, volume: "5" });
const colours = () => (lwc.volume.setData.mock.lastCall![0] as { color: string }[]).map((b) => b.color);

afterEach(() => vi.clearAllMocks());

test("a theme change recolours the volume bars, live ones included, and the axis borders", () => {
  const engine = createChartEngine({
    container: document.createElement("div"),
    attributionLogo: true,
    theme: LIGHT_THEME,
    showVolume: true,
  });
  engine.setBars([bar(1, "1", "2"), bar(2, "2", "1")]);
  engine.updateBar(bar(2, "1", "2")); // the forming bar turned up
  engine.updateBar(bar(3, "2", "1")); // a new bar
  engine.setTheme(DARK_THEME);

  expect(colours()).toEqual([DARK_THEME.up, DARK_THEME.up, DARK_THEME.down]);
  expect(lwc.chartOptions.mock.lastCall![0]).toMatchObject({
    timeScale: { borderColor: DARK_THEME.grid },
    rightPriceScale: { borderColor: DARK_THEME.grid },
  });
});
