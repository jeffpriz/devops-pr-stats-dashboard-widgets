import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("both dashboard widgets target the shared repository and timeframe configuration", async () => {
  const manifest = JSON.parse(await readFile(new URL("../vss-extension.json", import.meta.url), "utf8"));
  const widgets = manifest.contributions.filter(contribution => contribution.type === "ms.vss-dashboards-web.widget");
  assert.deepEqual(widgets.map(widget => widget.id), ["pr-duration", "pr-closed-count"]);
  const config = manifest.contributions.find(contribution => contribution.id === "pr-duration-configuration");
  assert.equal(config.type, "ms.vss-dashboards-web.widget-configuration");
  for (const widget of widgets) {
    assert.ok(widget.targets.includes("ms.vss-dashboards-web.widget-catalog"));
    assert.ok(widget.targets.includes(`.${config.id}`));
  }
  assert.equal(widgets[1].properties.uri, "dist/count-widget.html");
});
