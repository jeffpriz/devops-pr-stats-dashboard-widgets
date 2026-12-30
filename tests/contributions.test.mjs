import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("dashboard widgets target the shared repository and timeframe configuration", async () => {
  const manifest = JSON.parse(await readFile(new URL("../vss-extension.json", import.meta.url), "utf8"));
  const widgets = manifest.contributions.filter(contribution => contribution.type === "ms.vss-dashboards-web.widget");
  assert.deepEqual(widgets.map(widget => widget.id), ["pr-duration", "pr-closed-count", "pr-all-closed-count", "pr-closed-trend"]);
  assert.equal(widgets[0].properties.name, "Average Pull Request Duration");
  const config = manifest.contributions.find(contribution => contribution.id === "pr-duration-configuration");
  assert.equal(config.type, "ms.vss-dashboards-web.widget-configuration");
  for (const widget of widgets) {
    assert.ok(widget.targets.includes("ms.vss-dashboards-web.widget-catalog"));
    assert.ok(widget.targets.includes(widget.id === "pr-all-closed-count" ? ".pr-all-closed-count-configuration" : `.${config.id}`));
  }
  assert.equal(widgets[1].properties.uri, "dist/count-widget.html");
  assert.equal(widgets[2].properties.uri, "dist/all-count-widget.html");
  assert.equal(widgets[3].properties.uri, "dist/trend-widget.html");
});

test("both widgets default to 2 by 1 and support widths up to 4 and heights up to 2", async () => {
  for (const file of ["vss-extension.json", "vss-extension-private.json"]) {
    const manifest = JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), "utf8"));
    const widgets = manifest.contributions.filter(contribution => contribution.type === "ms.vss-dashboards-web.widget");
    assert.deepEqual(widgets.map(widget => widget.id), ["pr-duration", "pr-closed-count", "pr-all-closed-count", "pr-closed-trend"]);
    for (const widget of widgets.slice(0, 3)) {
      assert.deepEqual(widget.properties.supportedSizes, [
        { rowSpan: 1, columnSpan: 2 },
        { rowSpan: 1, columnSpan: 3 },
        { rowSpan: 1, columnSpan: 4 },
        { rowSpan: 2, columnSpan: 2 },
        { rowSpan: 2, columnSpan: 3 },
        { rowSpan: 2, columnSpan: 4 }
      ]);
    }
    assert.deepEqual(widgets[3].properties.supportedSizes,
      [2, 3, 4].flatMap(rowSpan => [4, 5, 6, 7, 8].map(columnSpan => ({ rowSpan, columnSpan }))));
    assert.ok(widgets[3].targets.includes(".pr-duration-configuration"));
    assert.equal(widgets[2].properties.catalogIconUrl, widgets[1].properties.catalogIconUrl);
    const config = manifest.contributions.find(contribution => contribution.id === "pr-all-closed-count-configuration");
    assert.equal(config.type, "ms.vss-dashboards-web.widget-configuration");
    assert.equal(config.properties.uri, "dist/all-count-configuration.html");
    assert.ok(widgets[2].targets.includes(`.${config.id}`));
  }
});
