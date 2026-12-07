import * as React from "react";
import * as ReactDOM from "react-dom";
import * as SDK from "azure-devops-extension-sdk";
import { IConfigurableWidget, WidgetSettings, WidgetStatus, WidgetStatusHelper } from "azure-devops-extension-api/Dashboard";
import { GitPullRequestSearchCriteria, PullRequestStatus, PullRequestTimeRangeType } from "azure-devops-extension-api/Git";
import { Spinner } from "azure-devops-ui/Spinner";
import { gitClient, projectId } from "./azure";
import { fetchPages, parseSettings, summarize } from "./statistics";
import "azure-devops-ui/Core/core.css";
import "./style.css";

interface State {
  title: string;
  loading: boolean;
  count?: number;
  averageMilliseconds?: number;
  days?: number;
}

class Widget extends React.Component<{}, State> implements IConfigurableWidget {
  state: State = { title: "Pull Request Duration", loading: false };
  private request = 0;

  componentDidMount() {
    SDK.init().then(() => SDK.register("pr-duration", this));
  }

  async preload(): Promise<WidgetStatus> {
    return WidgetStatusHelper.Success();
  }

  async load(settings: WidgetSettings): Promise<WidgetStatus> {
    const request = ++this.request;
    const config = parseSettings(settings.customSettings?.data);
    if (!config) {
      this.setState({ title: settings.name, loading: false, count: undefined });
      return WidgetStatusHelper.Unconfigured();
    }

    this.setState({ title: settings.name, loading: true, count: undefined });
    try {
      const end = new Date();
      const start = new Date(end.getTime() - config.days * 24 * 60 * 60 * 1000);
      const project = await projectId();
      const criteria = {
        status: PullRequestStatus.All,
        queryTimeRangeType: PullRequestTimeRangeType.Closed,
        minTime: start,
        maxTime: end
      } as GitPullRequestSearchCriteria;
      const prs = await fetchPages((skip, top) =>
        gitClient().getPullRequests(config.repositoryId, criteria, project, undefined, skip, top));
      const result = summarize(prs, start, end);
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
    const { title, loading, count, averageMilliseconds, days } = this.state;
    return <main className="widget">
      <h2>{title}</h2>
      {loading ? <Spinner label="Loading pull requests" /> : count !== undefined &&
        (count === 0 ? <p>No pull requests closed in the last {days} days.</p> :
          <>
            <div className="average">{((averageMilliseconds || 0) / 3600000).toFixed(1)} hours</div>
            <p>Average for {count} PR{count === 1 ? "" : "s"} closed in the last {days} days</p>
            <p className="note">Includes time in draft.</p>
          </>)}
    </main>;
  }
}

ReactDOM.render(<Widget />, document.getElementById("root"));
