# Pull Request Dashboard Widgets

Azure DevOps Services dashboard widgets showing the average time pull requests
were open and the number of pull requests completed for a repository in the current
project.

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

Add **Average Pull Request Duration** or **Closed Pull Requests** to a project team
dashboard, configure the repository and lookback period, and save. Each widget
has its own settings and refreshes when the dashboard loads and when its
configuration changes.

## Metrics

Both widgets include only completed pull requests whose **closed date**
falls within the selected rolling 7, 30, 60, 90, or 365 days, including PRs
created before the lookback window. Abandoned pull requests are excluded.
**Closed Pull Requests** shows the total,
including zero when none qualify. **Average Pull Request Duration** averages
`closedDate - creationDate` across those pull requests, displays the result in
days, hours, minutes, and seconds rounded to the nearest second, and shows an
empty state when none qualify.

The Git API exposes the current draft flag but not a reliable history of draft
transitions. Consequently the duration **includes draft time**; it is not a
time-to-review metric.
