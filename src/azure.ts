import * as SDK from "azure-devops-extension-sdk";
import { getClient } from "azure-devops-extension-api";
import { CommonServiceIds, IProjectPageService } from "azure-devops-extension-api/Common";
import { GitRestClient } from "azure-devops-extension-api/Git";

export async function projectId(): Promise<string> {
  const service = await SDK.getService<IProjectPageService>(CommonServiceIds.ProjectPageService);
  const project = await service.getProject();
  if (!project) throw new Error("No Azure DevOps project is available.");
  return project.id;
}

export function gitClient(): GitRestClient {
  return getClient(GitRestClient);
}
