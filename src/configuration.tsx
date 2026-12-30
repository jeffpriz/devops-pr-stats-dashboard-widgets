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
  targetBranches: string;
  loading: boolean;
  error?: string;
}

class Configuration extends React.Component<{ allRepositories?: boolean }, State> implements IWidgetConfiguration {
  state: State = { repositories: [], repositoryId: "", days: 30, targetBranches: "", loading: true };
  private widgetContext?: IWidgetConfigurationContext;

  componentDidMount() {
    SDK.init().then(() => {
      SDK.register(this.props.allRepositories ? "pr-all-closed-count-configuration" : "pr-duration-configuration", this);
      SDK.resize(400, 350);
    });
  }

  async load(settings: WidgetSettings, context: IWidgetConfigurationContext): Promise<WidgetStatus> {
    this.widgetContext = context;
    const config = parseSettings(settings.customSettings?.data, this.props.allRepositories);
    try {
      const repositories = this.props.allRepositories ? [] : await gitClient().getRepositories(await projectId());
      this.setState({
        repositories,
        repositoryId: config?.repositoryId || "",
        days: config?.days || 30,
        targetBranches: config?.targetBranches || "",
        loading: false
      });
      return WidgetStatusHelper.Success();
    } catch {
      this.setState({ loading: false, error: "Unable to load repositories. Check your project access." });
      return WidgetStatusHelper.Failure("Unable to load repositories. Check your project access.");
    }
  }

  private customSettings(repositoryId: string, days: LookbackDays, targetBranches: string) {
    return { data: JSON.stringify({ repositoryId, days, targetBranches }) };
  }

  private update(repositoryId: string, days: LookbackDays, targetBranches: string) {
    this.setState({ repositoryId, days, targetBranches, error: undefined });
    void this.widgetContext?.notify(
      ConfigurationEvent.ConfigurationChange,
      ConfigurationEvent.Args(this.customSettings(repositoryId, days, targetBranches))
    );
  }

  async onSave(): Promise<SaveStatus> {
    const { repositoryId, days, targetBranches, repositories } = this.state;
    if (!this.props.allRepositories && !repositories.some(repo => repo.id === repositoryId)) {
      this.setState({ error: "Select a repository." });
      return WidgetConfigurationSave.Invalid();
    }
    return WidgetConfigurationSave.Valid(this.customSettings(repositoryId, days, targetBranches));
  }

  render() {
    const { repositories, repositoryId, days, targetBranches, loading, error } = this.state;
    return <main className="configuration">
      {loading ? <Spinner label="Loading repositories" /> : <>
        {!this.props.allRepositories && <><label htmlFor="repository">Repository</label>
        <select id="repository" value={repositoryId} onChange={event => this.update(event.target.value, days, targetBranches)}>
          <option value="">Select a repository</option>
          {repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.name}</option>)}
        </select></>}
        <label htmlFor="days">Pull requests completed in the last</label>
        <select id="days" value={days} onChange={event => this.update(repositoryId, Number(event.target.value) as LookbackDays, targetBranches)}>
          {LOOKBACK_DAYS.map(day => <option key={day} value={day}>{day} days</option>)}
        </select>
        <label htmlFor="targetBranches">Target branches (comma-separated, * matches any text)</label>
        <input id="targetBranches" type="text" value={targetBranches} placeholder="All branches"
          onChange={event => this.update(repositoryId, days, event.target.value)} />
        {error && <p role="alert">{error}</p>}
      </>}
    </main>;
  }
}

const root = document.getElementById("root");
ReactDOM.render(<Configuration allRepositories={root?.dataset.allRepositories === "true"} />, root);
