export interface ModelSelection {
  provider: string;
  model: string;
}

export interface CompareSession {
  sessionId: string;
  label: string;
  columnThreadIds: string[];
  createdAt: number;
  updatedAt: number;
}

export const MAX_COLUMNS = 4;
