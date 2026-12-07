# Pull Request Duration Widget

An Azure DevOps Services dashboard widget showing the average time pull requests
were open for a repository in the current project.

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

Add **Pull Request Duration** to a project team dashboard, configure the
repository and lookback period, and save. The widget refreshes when the
dashboard loads and when its configuration changes.

## Metric

The widget includes completed and abandoned pull requests whose **closed date**
falls within the selected rolling 7, 30, 60, 90, or 365 days. It averages
`closedDate - creationDate` across those pull requests, including PRs created
before the lookback window. It shows an empty state when none qualify.

The Git API exposes the current draft flag but not a reliable history of draft
transitions. Consequently the duration **includes draft time**, including for
PRs abandoned while in draft; it is not a time-to-review metric.
