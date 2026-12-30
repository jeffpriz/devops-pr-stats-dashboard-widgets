# Pull Request Dashboard Widgets

Azure DevOps Services dashboard widgets showing the average time pull requests
were open, the number completed, and completion trends for a repository in the
current project.

## Build and install

Use Node.js 22.18 or later (Node.js 22 or later is required by the packaging
toolchain):

```sh
npm ci
npm test
npm run build
npm run package -- --publisher YOUR-PUBLISHER-ID
```

Create a Marketplace publisher if you do not already have one. Replace
`YOUR-PUBLISHER-ID` with its publisher ID; the manifest's placeholder is not a
usable publisher. The command creates a VSIX in `dist/`. Upload the VSIX to
the Visual Studio Marketplace, share the private extension with your Azure
DevOps organization, and install it in that organization. Increment the
version in `vss-extension.json` before uploading a new release. The extension
requests read access to code (`vso.code`); users also need permission to read
the selected repository.

The GitHub Actions CI workflow scans the code with CodeQL, runs the tests, and
builds the VSIX using `vss-extension.json`. Download the `extension-vsix`
artifact from a successful workflow run. CI does not publish the extension;
the package uses the publisher specified in the manifest.

Add **Average Pull Request Duration**, **Closed Pull Requests**, **All Repository
Closed Pull Requests**, or **Closed Pull Request Trend** to a project team dashboard,
configure the lookback period and, for single-repository widgets, the repository,
and save. Each widget
has its own settings and refreshes when the dashboard loads and when its
configuration changes.

Optionally enter comma-separated target branch patterns, such as
`main, develop, Release/*`. Matching is case-sensitive, `*` matches any
sequence of characters, and the optional `refs/heads/` prefix is ignored.
The configured patterns are displayed on the widget. Leave the field blank to
include all target branches.

## Metrics

All widgets include only completed pull requests whose **closed date**
falls within the selected rolling 7, 30, 60, 90, or 365 days, including PRs
created before the lookback window. Abandoned pull requests are excluded.
**Closed Pull Requests** shows the total,
including zero when none qualify. **Average Pull Request Duration** averages
`closedDate - creationDate` across those pull requests, displays the result in
days, hours, minutes, and seconds rounded to the nearest second, and shows an
empty state when none qualify.

**All Repository Closed Pull Requests** sums completed PRs across project
repositories and displays the number successfully reported out of the number
returned by the project repository listing. Repositories denied to the current
user are skipped; a repository is included only when all its PR pages are
retrieved successfully. Other errors are reported instead of showing an
incomplete total.

**Closed Pull Request Trend** displays counts in consecutive 7–14 day buckets
covering the entire selected rolling window. Bucket start dates are shown in
UTC; hovering over a bar shows its exact UTC bounds and count. The first
boundary is included, intermediate boundaries belong to the following bucket,
and the final boundary is included. The widget supports sizes from 2 rows by 4
columns through 4 rows by 8 columns.

The Git API exposes the current draft flag but not a reliable history of draft
transitions. Consequently the duration **includes draft time**; it is not a
time-to-review metric.
