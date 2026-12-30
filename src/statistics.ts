export const LOOKBACK_DAYS = [7, 30, 60, 90, 365] as const;
export type LookbackDays = typeof LOOKBACK_DAYS[number];

export interface Settings {
  repositoryId: string;
  days: LookbackDays;
  targetBranches?: string;
}

export function parseSettings(data?: string, allRepositories = false): Settings | undefined {
  try {
    const value = JSON.parse(data || "null");
    if (value && (allRepositories || (typeof value.repositoryId === "string" && value.repositoryId.trim())) &&
        LOOKBACK_DAYS.includes(value.days) &&
        (value.targetBranches === undefined || typeof value.targetBranches === "string")) {
      return { repositoryId: allRepositories ? "" : value.repositoryId, days: value.days,
        ...(value.targetBranches === undefined ? {} : { targetBranches: value.targetBranches }) };
    }
  } catch {
    // Invalid settings are treated as unconfigured.
  }
  return undefined;
}

export function filterTargetBranches<T extends { targetRefName?: string }>(prs: T[], targetBranches?: string): T[] {
  const patterns = (targetBranches || "").split(",").map(pattern => pattern.trim().replace(/^refs\/heads\//, "")).filter(Boolean);
  if (!patterns.length) return prs;
  return prs.filter(pr => {
    if (!pr.targetRefName) return false;
    const branch = pr.targetRefName.replace(/^refs\/heads\//, "");
    return patterns.some(pattern => {
      const parts = pattern.split("*");
      if (parts.length === 1) return branch === pattern;
      if (!branch.startsWith(parts[0]) || !branch.endsWith(parts[parts.length - 1])) return false;
      let position = parts[0].length;
      const end = branch.length - parts[parts.length - 1].length;
      for (const part of parts.slice(1, -1)) {
        const index = branch.indexOf(part, position);
        if (index < 0 || index + part.length > end) return false;
        position = index + part.length;
      }
      return position <= end;
    });
  });
}

export interface PullRequest {
  pullRequestId: number;
  status: number;
  creationDate: Date | string;
  closedDate: Date | string;
}

export function countClosed(prs: Pick<PullRequest, "pullRequestId" | "status" | "closedDate">[], start: Date, end: Date): number {
  const seen = new Set<number>();
  for (const pr of prs) {
    const closed = new Date(pr.closedDate).getTime();
    if (pr.status === 3 && pr.closedDate &&
        Number.isFinite(closed) && closed >= start.getTime() && closed <= end.getTime()) {
      seen.add(pr.pullRequestId);
    }
  }
  return seen.size;
}

export function closedTrend(prs: Pick<PullRequest, "pullRequestId" | "status" | "closedDate">[], end: Date, days: LookbackDays) {
  const day = 24 * 60 * 60 * 1000;
  const bucketCount = days <= 60 ? Math.floor(days / 7) : Math.ceil(days / 14);
  const start = end.getTime() - days * day;
  const baseDays = Math.floor(days / bucketCount);
  const extraDays = days % bucketCount;
  let boundary = start;
  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const bucketStart = boundary;
    boundary += (baseDays + (index < extraDays ? 1 : 0)) * day;
    return { start: new Date(bucketStart), end: new Date(boundary), count: 0 };
  });
  const seen = new Set<number>();
  for (const pr of prs) {
    const closed = new Date(pr.closedDate).getTime();
    if (pr.status !== 3 || !pr.closedDate || !Number.isFinite(closed) ||
        closed < start || closed > end.getTime() || seen.has(pr.pullRequestId)) continue;
    const bucket = buckets.find((item, index) =>
      closed >= item.start.getTime() && (closed < item.end.getTime() || index === buckets.length - 1));
    if (bucket) {
      bucket.count++;
      seen.add(pr.pullRequestId);
    }
  }
  return buckets;
}

export function summarize(prs: PullRequest[], start: Date, end: Date) {
  const seen = new Set<number>();
  let total = 0;
  let count = 0;
  for (const pr of prs) {
    const created = new Date(pr.creationDate).getTime();
    const closed = new Date(pr.closedDate).getTime();
    if (pr.status !== 3 || seen.has(pr.pullRequestId) ||
        !pr.creationDate || !pr.closedDate ||
        !Number.isFinite(created) || !Number.isFinite(closed) ||
        closed < start.getTime() || closed > end.getTime() || closed < created) {
      continue;
    }
    seen.add(pr.pullRequestId);
    total += closed - created;
    count++;
  }
  return { count, averageMilliseconds: count ? total / count : 0 };
}

export function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.round(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const seconds = totalSeconds % 60;
  return `${days} Days ${hours} Hours ${minutes} Minutes ${String(seconds).padStart(2, "0")} Seconds`;
}

export async function fetchPages<T>(fetchPage: (skip: number, top: number) => Promise<T[]>): Promise<T[]> {
  const pageSize = 100;
  const results: T[] = [];
  for (let skip = 0; ; skip += pageSize) {
    const page = await fetchPage(skip, pageSize);
    results.push(...page);
    if (page.length < pageSize) return results;
  }
}
