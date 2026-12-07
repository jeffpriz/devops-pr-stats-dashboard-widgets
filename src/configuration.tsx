import * as React from "react";
import * as ReactDOM from "react-dom";
import * as SDK from "azure-devops-extension-sdk";
import {
  ConfigurationEvent, IWidgetConfiguration, IWidgetConfigurationContext, SaveStatus,
  WidgetConfigurationSave, WidgetSettings, WidgetStatus, WidgetStatusHelper
} from "azure-devops-extension-api/Dashboard";
import { GitRepository } from "azure-devops-extension-api/Git";
import { Spinner } from "azure-devops-ui/Spinner";
import { gitClient, projectId } from "./azure";
import { LOOKBACK_DAYS, LookbackDays, parseSettings } from "./statistics";
import "azure-devops-ui/Core/core.css";
import "./style.css";

interface State {
  repositories: GitRepository[];
  repositoryId: string;
  days: LookbackDays;
  loading: boolean;
  error?: string;
}

class Configuration extends React.Component<{}, State> implements IWidgetConfiguration {
  state: State = { repositories: [], repositoryId: "", days: 30, loading: true };
  private widgetContext?: IWidgetConfigurationContext;

  componentDidMount() {
    SDK.init().then(() => {
      SDK.register("pr-duration-configuration", this);
      SDK.resize(400, 250);
    });
  }

  async load(settings: WidgetSettings, context: IWidgetConfigurationContext): Promise<WidgetStatus> {
    this.widgetContext = context;
    const config = parseSettings(settings.customSettings?.data);
    try {
      const repositories = await gitClient().getRepositories(await projectId());
      this.setState({
        repositories,
        repositoryId: config?.repositoryId || "",
        days: config?.days || 30,
        loading: false
      });
      return WidgetStatusHelper.Success();
    } catch {
      this.setState({ loading: false, error: "Unable to load repositories. Check your project access." });
      return WidgetStatusHelper.Failure("Unable to load repositories. Check your project access.");
    }
  }

  private customSettings(repositoryId: string, days: LookbackDays) {
    return { data: JSON.stringify({ repositoryId, days }) };
  }

  private update(repositoryId: string, days: LookbackDays) {
    this.setState({ repositoryId, days, error: undefined });
    void this.widgetContext?.notify(
      ConfigurationEvent.ConfigurationChange,
      ConfigurationEvent.Args(this.customSettings(repositoryId, days))
    );
  }

  async onSave(): Promise<SaveStatus> {
    const { repositoryId, days, repositories } = this.state;
    if (!repositories.some(repo => repo.id === repositoryId)) {
      this.setState({ error: "Select a repository." });
      return WidgetConfigurationSave.Invalid();
    }
    return WidgetConfigurationSave.Valid(this.customSettings(repositoryId, days));
  }

  render() {
    const { repositories, repositoryId, days, loading, error } = this.state;
    return <main className="configuration">
      {loading ? <Spinner label="Loading repositories" /> : <>
        <label htmlFor="repository">Repository</label>
        <select id="repository" value={repositoryId} onChange={event => this.update(event.target.value, days)}>
          <option value="">Select a repository</option>
          {repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.name}</option>)}
        </select>
        <label htmlFor="days">Pull requests completed in the last</label>
        <select id="days" value={days} onChange={event => this.update(repositoryId, Number(event.target.value) as LookbackDays)}>
          {LOOKBACK_DAYS.map(day => <option key={day} value={day}>{day} days</option>)}
        </select>
        {error && <p role="alert">{error}</p>}
      </>}
    </main>;
  }
}

ReactDOM.render(<Configuration />, document.getElementById("root"));
