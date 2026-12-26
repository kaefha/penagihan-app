export type WorkspaceProjectType = "FBB" | "MBB";

export interface WorkspaceProject {
  id: string;
  name: string;
  code: string;
  projectType?: WorkspaceProjectType;
  description: string;
  icon: string;
  memberIds: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_WORKSPACE_ID = "ws-default";
export const WORKSPACE_COOKIE_NAME = "app_workspace_id";
export const WORKSPACE_CHANGED_EVENT = "app-workspace-changed";
