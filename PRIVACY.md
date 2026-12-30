# Privacy Policy

Last updated: December 30, 2026

This policy describes the Pull Request Dashboard Widgets extension for Azure
DevOps, published by OneLuckiDev.

## Information the extension accesses

The widgets use your Azure DevOps identity and permissions to read project and
Git repository information and pull request metadata through the Azure DevOps
APIs. Depending on the widget and its configuration, this includes repository
names and IDs, pull request status, creation and completion dates, and target
branch names. The extension requests the `vso.code` scope. It does not inspect
or display pull request descriptions, comments, diffs, or source file contents.

The extension also saves widget settings through Azure DevOps, including the
selected repository (when applicable), lookback period, and optional target
branch patterns.

## How information is used and shared

The extension uses the information it reads only to calculate and display
pull request counts, average completion duration, and trends in your Azure
DevOps dashboard. Calculations run in the browser. The extension does not send
this information to a publisher-operated server or share it with advertisers
or analytics providers.

Azure DevOps provides the APIs, authentication, and dashboard configuration
storage used by the extension. Your use of Azure DevOps and its handling of
information are subject to Microsoft's privacy statements and your
organization's policies.

## Storage and retention

The extension does not maintain its own database or retain queried repository
or pull request data. Queried data is used in the dashboard while it is
displayed. Widget settings are retained by Azure DevOps as part of the
dashboard configuration until that configuration is changed or removed.

## Analytics and tracking

The extension does not include analytics, advertising, or tracking
functionality.

## Contact

For questions about this policy or the extension, [open an issue on GitHub](https://github.com/jeffpriz/devops-pr-stats-dashboard-widgets/issues).

## Changes to this policy

If this policy changes, the updated version will be published at this URL and
the “Last updated” date above will be revised.
