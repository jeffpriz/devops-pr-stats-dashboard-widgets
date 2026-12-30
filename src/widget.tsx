import * as React from "react";
import * as SDK from "azure-devops-extension-sdk";
import { IConfigurableWidget, WidgetSettings, WidgetStatus, WidgetStatusHelper } from "azure-devops-extension-api/Dashboard";
import { GitPullRequestSearchCriteria, PullRequestStatus, PullRequestTimeRangeType } from "azure-devops-extension-api/Git";
import { Spinner } from "azure-devops-ui/Spinner";
import { gitClient, projectId } from "./azure";
import { TrendChart } from "./trend-chart";
import { closedTrend, countClosed, fetchPages, filterTargetBranches, formatDuration, parseSettings, summarize } from "./statistics";
import "azure-devops-ui/Core/core.css";
import "./style.css";

interface State {
  title: string;
  repositoryName?: string;
  targetBranches?: string;
  loading: boolean;
  count?: number;
  averageMilliseconds?: number;
  days?: number;
  trend?: ReturnType<typeof closedTrend>;
  repositoriesFound?: number;
  repositoriesReported?: number;
}

interface Props {
  kind: "duration" | "count" | "trend" | "all-count";
}

export class Widget extends React.Component<Props, State> implements IConfigurableWidget {
  state: State = { title: this.props.kind === "trend" ? "Closed Pull Request Trend" : this.props.kind === "all-count" ? "All Repository Closed Pull Requests" : this.props.kind === "count" ? "Closed Pull Requests" : "Average Pull Request Duration", loading: false };
  private request = 0;

  componentDidMount() {
    SDK.init().then(() => SDK.register(this.props.kind === "trend" ? "pr-closed-trend" : this.props.kind === "all-count" ? "pr-all-closed-count" : this.props.kind === "count" ? "pr-closed-count" : "pr-duration", this));
  }

  async preload(): Promise<WidgetStatus> {
    return WidgetStatusHelper.Success();
  }

  async load(settings: WidgetSettings): Promise<WidgetStatus> {
    const request = ++this.request;
    const config = parseSettings(settings.customSettings?.data, this.props.kind === "all-count");
    if (!config) {
      this.setState({ title: settings.name, repositoryName: undefined, targetBranches: undefined, loading: false, count: undefined, trend: undefined, repositoriesFound: undefined, repositoriesReported: undefined });
      return WidgetStatusHelper.Unconfigured();
    }

    const targetBranches = (config.targetBranches || "").split(",").map(pattern => pattern.trim()).filter(Boolean).join(", ");
    this.setState({ title: settings.name, repositoryName: undefined, targetBranches, loading: true, count: undefined, trend: undefined, repositoriesFound: undefined, repositoriesReported: undefined });
    try {
      const end = new Date();
      const start = new Date(end.getTime() - config.days * 24 * 60 * 60 * 1000);
      const project = await projectId();
      const criteria = {
        status: PullRequestStatus.Completed,
        queryTimeRangeType: PullRequestTimeRangeType.Closed,
        minTime: start,
        maxTime: end
      } as GitPullRequestSearchCriteria;
      if (this.props.kind === "all-count") {
        const repositories = await gitClient().getRepositories(project);
        let count = 0;
        let repositoriesReported = 0;
        for (const repository of repositories) {
          if (request !== this.request) return WidgetStatusHelper.Success();
          try {
            const prs = await fetchPages((skip, top) =>
              gitClient().getPullRequests(repository.id, criteria, project, undefined, skip, top));
            count += countClosed(filterTargetBranches(prs, config.targetBranches), start, end);
            repositoriesReported++;
          } catch (error) {
            const status = (error as { status?: number })?.status;
            if (status !== 401 && status !== 403) throw error;
          }
        }
        if (request === this.request) {
          this.setState({ count, days: config.days, repositoriesFound: repositories.length, repositoriesReported, loading: false });
        }
        return WidgetStatusHelper.Success();
      }
      const repository = await gitClient().getRepository(config.repositoryId, project);
      if (request !== this.request) return WidgetStatusHelper.Success();
      this.setState({ repositoryName: repository.name });
      const allPrs = await fetchPages((skip, top) =>
        gitClient().getPullRequests(config.repositoryId, criteria, project, undefined, skip, top));
      const prs = filterTargetBranches(allPrs, config.targetBranches);
      const result = this.props.kind === "trend"
        ? { trend: closedTrend(prs, end, config.days) }
        : this.props.kind === "count"
          ? { count: countClosed(prs, start, end), averageMilliseconds: undefined }
          : summarize(prs, start, end);
      if (request === this.request) {
        this.setState({ ...result, days: config.days, loading: false });
      }
      return WidgetStatusHelper.Success();
    } catch {
      if (request !== this.request) return WidgetStatusHelper.Success();
      this.setState({ loading: false });
      return WidgetStatusHelper.Failure("Unable to load pull requests. Check repository access and widget configuration.");
    }
  }

  reload(settings: WidgetSettings): Promise<WidgetStatus> {
    return this.load(settings);
  }

  render() {
    const { title, repositoryName, targetBranches, loading, count, averageMilliseconds, days, trend, repositoriesFound, repositoriesReported } = this.state;
    const displayTitle = this.props.kind === "duration" && title === "Pull Request Duration"
      ? "Average Pull Request Duration" : title;
    return <main className={this.props.kind === "trend" ? "widget trend-widget" : "widget"}>
      <h2 className={repositoryName ? "widget-title" : undefined} title={displayTitle}>{displayTitle}</h2>
      {repositoryName && <p className="repository-name" title={repositoryName}>{repositoryName}</p>}
      {targetBranches && <p className="target-branches" title={`Target branches: ${targetBranches}`}>Target branches: {targetBranches}</p>}
      {loading ? <Spinner label="Loading pull requests" /> : this.props.kind === "trend" && trend ?
        <TrendChart buckets={trend} days={days || 30} /> : count !== undefined &&
        (this.props.kind === "count" || this.props.kind === "all-count" ? <>
          <div className="average">{count}</div>
          <p>PR{count === 1 ? "" : "s"} completed in the last {days} days</p>
          {this.props.kind === "all-count" && <p>Based on {repositoriesReported} repositories out of {repositoriesFound} repositories found</p>}
        </> : count === 0 ? <p>No pull requests completed in the last {days} days.</p> :
          <>
            <div className="average duration">{formatDuration(averageMilliseconds || 0)}</div>
            <p>Average for {count} PR{count === 1 ? "" : "s"} completed in the last {days} days</p>
            <p className="note">Includes time in draft.</p>
          </>)}
    </main>;
  }
}
