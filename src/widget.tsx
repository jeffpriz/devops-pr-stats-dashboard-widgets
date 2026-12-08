import * as React from "react";
import * as SDK from "azure-devops-extension-sdk";
import { IConfigurableWidget, WidgetSettings, WidgetStatus, WidgetStatusHelper } from "azure-devops-extension-api/Dashboard";
import { GitPullRequestSearchCriteria, PullRequestStatus, PullRequestTimeRangeType } from "azure-devops-extension-api/Git";
import { Spinner } from "azure-devops-ui/Spinner";
import { gitClient, projectId } from "./azure";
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
}

interface Props {
  kind: "duration" | "count" | "trend";
}

export class Widget extends React.Component<Props, State> implements IConfigurableWidget {
  state: State = { title: this.props.kind === "trend" ? "Closed Pull Request Trend" : this.props.kind === "count" ? "Closed Pull Requests" : "Average Pull Request Duration", loading: false };
  private request = 0;

  componentDidMount() {
    SDK.init().then(() => SDK.register(this.props.kind === "trend" ? "pr-closed-trend" : this.props.kind === "count" ? "pr-closed-count" : "pr-duration", this));
  }

  async preload(): Promise<WidgetStatus> {
    return WidgetStatusHelper.Success();
  }

  async load(settings: WidgetSettings): Promise<WidgetStatus> {
    const request = ++this.request;
    const config = parseSettings(settings.customSettings?.data);
    if (!config) {
      this.setState({ title: settings.name, repositoryName: undefined, targetBranches: undefined, loading: false, count: undefined, trend: undefined });
      return WidgetStatusHelper.Unconfigured();
    }

    const targetBranches = (config.targetBranches || "").split(",").map(pattern => pattern.trim()).filter(Boolean).join(", ");
    this.setState({ title: settings.name, repositoryName: undefined, targetBranches, loading: true, count: undefined, trend: undefined });
    try {
      const end = new Date();
      const start = new Date(end.getTime() - config.days * 24 * 60 * 60 * 1000);
      const project = await projectId();
      const repository = await gitClient().getRepository(config.repositoryId, project);
      if (request !== this.request) return WidgetStatusHelper.Success();
      this.setState({ repositoryName: repository.name });
      const criteria = {
        status: PullRequestStatus.Completed,
        queryTimeRangeType: PullRequestTimeRangeType.Closed,
        minTime: start,
        maxTime: end
      } as GitPullRequestSearchCriteria;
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
    const { title, repositoryName, targetBranches, loading, count, averageMilliseconds, days, trend } = this.state;
    const displayTitle = this.props.kind === "duration" && title === "Pull Request Duration"
      ? "Average Pull Request Duration" : title;
    return <main className={this.props.kind === "trend" ? "widget trend-widget" : "widget"}>
      <h2 className={repositoryName ? "widget-title" : undefined} title={displayTitle}>{displayTitle}</h2>
      {repositoryName && <p className="repository-name" title={repositoryName}>{repositoryName}</p>}
      {targetBranches && <p className="target-branches" title={`Target branches: ${targetBranches}`}>Target branches: {targetBranches}</p>}
      {loading ? <Spinner label="Loading pull requests" /> : this.props.kind === "trend" && trend ?
        <TrendChart buckets={trend} days={days || 30} /> : count !== undefined &&
        (this.props.kind === "count" ? <>
          <div className="average">{count}</div>
          <p>PR{count === 1 ? "" : "s"} completed in the last {days} days</p>
        </> : count === 0 ? <p>No pull requests completed in the last {days} days.</p> :
          <>
            <div className="average duration">{formatDuration(averageMilliseconds || 0)}</div>
            <p>Average for {count} PR{count === 1 ? "" : "s"} completed in the last {days} days</p>
            <p className="note">Includes time in draft.</p>
          </>)}
    </main>;
  }
}

function TrendChart({ buckets, days }: { buckets: ReturnType<typeof closedTrend>; days: number }) {
  const max = Math.max(1, ...buckets.map(bucket => bucket.count));
  const width = 740 / buckets.length;
  const labelStep = Math.ceil(buckets.length / 6);
  return <div className="trend-chart">
    <svg viewBox="0 0 800 260" preserveAspectRatio="none" role="img"
      aria-label={`Completed pull requests by close date over the last ${days} days`} aria-describedby="trend-description">
      <desc id="trend-description">{buckets.map(bucket =>
        `${bucket.start.toISOString()} to ${bucket.end.toISOString()}: ${bucket.count} completed PRs`
      ).join("; ")}</desc>
      <line x1="50" y1="210" x2="790" y2="210" stroke="currentColor" />
      <text x="44" y="215" textAnchor="end">0</text>
      <text x="44" y="25" textAnchor="end">{max}</text>
      {buckets.map((bucket, index) => {
        const x = 50 + index * width;
        const height = 190 * bucket.count / max;
        return <g key={bucket.start.toISOString()}>
          <rect x={x} y="20" width={width} height="190" fill="transparent">
            <title>{`${bucket.start.toISOString()} – ${bucket.end.toISOString()}: ${bucket.count} completed PRs`}</title>
          </rect>
          <rect x={x + width * 0.1} y={210 - height} width={width * 0.8} height={height} fill="#0078d4" pointerEvents="none" />
          {index % labelStep === 0 && <text x={Math.min(x, 690)} y="235">{bucket.start.toISOString().slice(0, 10)}</text>}
        </g>;
      })}
    </svg>
    <p>Bucket start dates (UTC)</p>
  </div>;
}
