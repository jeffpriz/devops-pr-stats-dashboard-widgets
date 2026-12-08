import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("both dashboard widgets target the shared repository and timeframe configuration", async () => {
  const manifest = JSON.parse(await readFile(new URL("../vss-extension.json", import.meta.url), "utf8"));
  const widgets = manifest.contributions.filter(contribution => contribution.type === "ms.vss-dashboards-web.widget");
  assert.deepEqual(widgets.map(widget => widget.id), ["pr-duration", "pr-closed-count"]);
  assert.equal(widgets[0].properties.name, "Average Pull Request Duration");
  const config = manifest.contributions.find(contribution => contribution.id === "pr-duration-configuration");
  assert.equal(config.type, "ms.vss-dashboards-web.widget-configuration");
  for (const widget of widgets) {
    assert.ok(widget.targets.includes("ms.vss-dashboards-web.widget-catalog"));
    assert.ok(widget.targets.includes(`.${config.id}`));
  }
  assert.equal(widgets[1].properties.uri, "dist/count-widget.html");
});

test("both widgets default to 2 by 1 and support widths up to 4 and heights up to 2", async () => {
  for (const file of ["vss-extension.json", "vss-extension-private.json"]) {
    const manifest = JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), "utf8"));
    const widgets = manifest.contributions.filter(contribution => contribution.type === "ms.vss-dashboards-web.widget");
    assert.deepEqual(widgets.map(widget => widget.id), ["pr-duration", "pr-closed-count"]);
    for (const widget of widgets) {
      assert.deepEqual(widget.properties.supportedSizes, [
        { rowSpan: 1, columnSpan: 2 },
        { rowSpan: 1, columnSpan: 3 },
        { rowSpan: 1, columnSpan: 4 },
        { rowSpan: 2, columnSpan: 2 },
        { rowSpan: 2, columnSpan: 3 },
        { rowSpan: 2, columnSpan: 4 }
      ]);
    }
  }
});
