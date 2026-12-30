import { test } from "node:test";
import assert from "node:assert/strict";
import { closedTrend, countClosed, fetchPages, filterTargetBranches, formatDuration, parseSettings, summarize } from "../src/statistics.ts";

test("formats durations as days, hours, minutes and rounded seconds", () => {
  assert.equal(formatDuration(0), "0 Days 0 Hours 0 Minutes 00 Seconds");
  assert.equal(formatDuration(90061000), "1 Days 1 Hours 1 Minutes 01 Seconds");
  assert.equal(formatDuration(2 * 86400000 + 23 * 3600000 + 59 * 60000 + 59500),
    "3 Days 0 Hours 0 Minutes 00 Seconds");
  assert.equal(formatDuration(599499), "0 Days 0 Hours 9 Minutes 59 Seconds");
  assert.equal(formatDuration(123 * 86400000), "123 Days 0 Hours 0 Minutes 00 Seconds");
});

test("validates saved settings and supported periods", () => {
  for (const days of [7, 30, 60, 90, 365]) {
    assert.deepEqual(parseSettings(JSON.stringify({ repositoryId: "repo", days })), { repositoryId: "repo", days });
  }
  for (const data of ["", "{", "null", '{"repositoryId":"","days":30}', '{"repositoryId":"repo","days":14}']) {
    assert.equal(parseSettings(data), undefined);
  }
  assert.deepEqual(parseSettings('{"repositoryId":"repo","days":30,"targetBranches":"main, Release/*"}'),
    { repositoryId: "repo", days: 30, targetBranches: "main, Release/*" });
  assert.equal(parseSettings('{"repositoryId":"repo","days":30,"targetBranches":42}'), undefined);
  assert.deepEqual(parseSettings('{"days":60,"targetBranches":"main"}', true),
    { repositoryId: "", days: 60, targetBranches: "main" });
  assert.equal(parseSettings('{"days":60}'), undefined);
  assert.equal(parseSettings('{"days":14}', true), undefined);
  assert.equal(parseSettings('{"days":30,"targetBranches":42}', true), undefined);
});

test("filters target branches by exact names and literal wildcard patterns", () => {
  const prs = [
    { targetRefName: "refs/heads/main" },
    { targetRefName: "refs/heads/develop" },
    { targetRefName: "refs/heads/Release/June-1" },
    { targetRefName: "refs/heads/Release/August-2" },
    { targetRefName: "refs/heads/Hotfix/June1" },
    { targetRefName: "refs/heads/ReleaseXJune-1" },
    { targetRefName: "refs/heads/release/June-1" },
    { targetRefName: "refs/heads/feature/a.b" },
    { targetRefName: "refs/heads/feature/axb" },
    {}
  ];
  assert.equal(filterTargetBranches(prs).length, prs.length);
  assert.equal(filterTargetBranches(prs, " , ").length, prs.length);
  assert.deepEqual(filterTargetBranches(prs, " main, refs/heads/develop, Release/* ").map(pr => pr.targetRefName),
    prs.slice(0, 4).map(pr => pr.targetRefName));
  assert.deepEqual(filterTargetBranches(prs, "feature/*.b").map(pr => pr.targetRefName), [prs[7].targetRefName]);
  assert.equal(filterTargetBranches(prs, "Release/*-1").length, 1);
  assert.equal(filterTargetBranches(prs, "*").length, prs.length - 1);
  assert.equal(filterTargetBranches([{ targetRefName: "abc" }], "abc*abc").length, 0);
  assert.equal(filterTargetBranches([{ targetRefName: "abXXcdYYef" }], "ab*cd*ef").length, 1);
});

test("averages only completed PRs closed in the window, including older creations", () => {
  const start = new Date("2026-01-10T00:00:00Z");
  const end = new Date("2026-01-17T00:00:00Z");
  const prs = [
    { pullRequestId: 1, status: 3, creationDate: "2026-01-01T00:00:00Z", closedDate: "2026-01-10T00:00:00Z" },
    { pullRequestId: 2, status: 3, creationDate: "2026-01-16T00:00:00Z", closedDate: "2026-01-17T00:00:00Z" },
    { pullRequestId: 3, status: 1, creationDate: "2026-01-10", closedDate: "2026-01-11" },
    { pullRequestId: 4, status: 3, creationDate: "2026-01-01", closedDate: "2026-01-09" },
    { pullRequestId: 5, status: 3, creationDate: "2026-01-01", closedDate: "2026-01-18" },
    { pullRequestId: 6, status: 3, creationDate: "invalid", closedDate: "2026-01-11" },
    { pullRequestId: 7, status: 3, creationDate: "2026-01-12", closedDate: "2026-01-11" },
    { pullRequestId: 8, status: 3, creationDate: null, closedDate: "2026-01-11" },
    { pullRequestId: 9, status: 2, creationDate: "2026-01-01", closedDate: "2026-01-12" }
  ];
  assert.deepEqual(summarize([...prs, prs[0]], start, end), { count: 2, averageMilliseconds: 5 * 86400000 });
  assert.deepEqual(summarize([], start, end), { count: 0, averageMilliseconds: 0 });
  assert.deepEqual(summarize([prs[8]], start, end), { count: 0, averageMilliseconds: 0 });
});

test("counts distinct completed PRs by closed date only", () => {
  const start = new Date("2026-01-10T00:00:00Z");
  const end = new Date("2026-01-17T00:00:00Z");
  const prs = [
    { pullRequestId: 1, status: 3, closedDate: start },
    { pullRequestId: 2, status: 3, closedDate: end },
    { pullRequestId: 3, status: 1, closedDate: "2026-01-11" },
    { pullRequestId: 4, status: 3, closedDate: "2026-01-09T23:59:59Z" },
    { pullRequestId: 5, status: 3, closedDate: "2026-01-17T00:00:01Z" },
    { pullRequestId: 6, status: 3, closedDate: null },
    { pullRequestId: 7, status: 3, closedDate: "invalid" },
    { pullRequestId: 8, status: 3, closedDate: "2026-01-12", creationDate: null },
    { pullRequestId: 9, status: 2, closedDate: "2026-01-12" }
  ];
  assert.equal(countClosed([...prs, prs[0]], start, end), 3);
  assert.equal(countClosed([], start, end), 0);
  assert.equal(countClosed([prs[8]], start, end), 0);
});

test("trend buckets cover each supported window in segments of 7 to 14 days", () => {
  const end = new Date("2026-12-08T12:00:00Z");
  for (const days of [7, 30, 60, 90, 365]) {
    const buckets = closedTrend([], end, days);
    assert.equal(buckets[0].start.getTime(), end.getTime() - days * 86400000);
    assert.equal(buckets.at(-1).end.getTime(), end.getTime());
    for (const [index, bucket] of buckets.entries()) {
      const duration = (bucket.end - bucket.start) / 86400000;
      assert.ok(duration >= 7 && duration <= 14);
      assert.equal(bucket.count, 0);
      if (index) assert.equal(bucket.start.getTime(), buckets[index - 1].end.getTime());
    }
  }
});

test("trend counts completed PRs once at window and bucket boundaries", () => {
  const end = new Date("2026-12-08T12:00:00Z");
  const empty = closedTrend([], end, 30);
  const start = empty[0].start;
  const boundary = empty[0].end;
  const prs = [
    { pullRequestId: 1, status: 3, closedDate: start },
    { pullRequestId: 2, status: 3, closedDate: boundary },
    { pullRequestId: 3, status: 3, closedDate: end },
    { pullRequestId: 4, status: 3, closedDate: new Date(start.getTime() - 1) },
    { pullRequestId: 5, status: 3, closedDate: new Date(end.getTime() + 1) },
    { pullRequestId: 6, status: 2, closedDate: boundary },
    { pullRequestId: 7, status: 3, closedDate: null },
    { pullRequestId: 8, status: 3, closedDate: "invalid" }
  ];
  assert.deepEqual(closedTrend([...prs, prs[1]], end, 30).map(bucket => bucket.count), [1, 1, 0, 1]);
});

test("retrieves every page, including a full final page", async () => {
  const calls = [];
  const result = await fetchPages(async (skip, top) => {
    calls.push([skip, top]);
    return Array.from({ length: skip < 200 ? 100 : 0 }, (_, i) => skip + i);
  });
  assert.equal(result.length, 200);
  assert.deepEqual(calls, [[0, 100], [100, 100], [200, 100]]);
});

test("propagates page failures", async () => {
  await assert.rejects(fetchPages(async () => { throw new Error("unavailable"); }), /unavailable/);
});
