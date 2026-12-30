import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("public and private manifests link to the extension privacy policy", async () => {
  const expectedUri = "https://github.com/jeffpriz/devops-pr-stats-dashboard-widgets/blob/main/PRIVACY.md";
  const policy = await readFile(new URL("../PRIVACY.md", import.meta.url), "utf8");

  for (const file of ["vss-extension.json", "vss-extension-private.json"]) {
    const manifest = JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), "utf8"));
    assert.equal(manifest.links.privacypolicy.uri, expectedUri);
  }

  assert.match(policy, /Information the extension accesses/);
  assert.match(policy, /How information is used and shared/);
  assert.match(policy, /does not send\s+this information to a publisher-operated server/);
  assert.match(policy, /does not include analytics, advertising, or tracking/);
});
