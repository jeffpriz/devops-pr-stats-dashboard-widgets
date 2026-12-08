import * as React from "react";
import * as SDK from "azure-devops-extension-sdk";
import { IConfigurableWidget, WidgetSettings, WidgetStatus, WidgetStatusHelper } from "azure-devops-extension-api/Dashboard";
import { GitPullRequestSearchCriteria, PullRequestStatus, PullRequestTimeRangeType } from "azure-devops-extension-api/Git";
import { Spinner } from "azure-devops-ui/Spinner";
import { gitClient, projectId } from "./azure";
import { countClosed, fetchPages, formatDuration, parseSettings, summarize } from "./statistics";
import "azure-devops-ui/Core/core.css";
import "./style.css";

interface State {
  title: string;
  repositoryName?: string;
  loading: boolean;
  count?: number;
  averageMilliseconds?: number;
  days?: number;
}

interface Props {
  kind: "duration" | "count";
}

export class Widget extends React.Component<Props, State> implements IConfigurableWidget {
  state: State = { title: this.props.kind === "count" ? "Closed Pull Requests" : "Average Pull Request Duration", loading: false };
  private request = 0;

  componentDidMount() {
    SDK.init().then(() => SDK.register(this.props.kind === "count" ? "pr-closed-count" : "pr-duration", this));
  }

  async preload(): Promise<WidgetStatus> {
    return WidgetStatusHelper.Success();
  }

  async load(settings: WidgetSettings): Promise<WidgetStatus> {
    const request = ++this.request;
    const config = parseSettings(settings.customSettings?.data);
    if (!config) {
      this.setState({ title: settings.name, repositoryName: undefined, loading: false, count: undefined });
      return WidgetStatusHelper.Unconfigured();
    }

    this.setState({ title: settings.name, repositoryName: undefined, loading: true, count: undefined });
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
      const prs = await fetchPages((skip, top) =>
        gitClient().getPullRequests(config.repositoryId, criteria, project, undefined, skip, top));
      const result = this.props.kind === "count"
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
    const { title, repositoryName, loading, count, averageMilliseconds, days } = this.state;
    const displayTitle = this.props.kind === "duration" && title === "Pull Request Duration"
      ? "Average Pull Request Duration" : title;
    return <main className="widget">
      <h2 className={repositoryName ? "widget-title" : undefined} title={displayTitle}>{displayTitle}</h2>
      {repositoryName && <p className="repository-name" title={repositoryName}>{repositoryName}</p>}
      {loading ? <Spinner label="Loading pull requests" /> : count !== undefined &&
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
