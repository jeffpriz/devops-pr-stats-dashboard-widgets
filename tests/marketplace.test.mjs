import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Marketplace overviews include license and support links", async () => {
  for (const file of ["vss-extension.json", "vss-extension-private.json"]) {
    const manifest = JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), "utf8"));
    const overview = await readFile(new URL(`../${manifest.content.details.path}`, import.meta.url), "utf8");
    const license = await readFile(new URL(`../${manifest.content.license.path}`, import.meta.url), "utf8");

    assert.match(overview, /## Support\b/);
    assert.ok(overview.includes(`](${manifest.links.support.uri})`));
    assert.match(overview, /## License\b/);
    assert.ok(overview.includes(`](${manifest.repository.uri}/blob/main/${manifest.content.license.path})`));
    assert.match(license, /GNU GENERAL PUBLIC LICENSE/);
  }
});
