import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import * as React from "react";
import ReactDOMServer from "react-dom/server.js";
import ts from "typescript";
import * as statistics from "../src/statistics.ts";

const source = await readFile(new URL("../src/widget.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React }
}).outputText;
const require = createRequire(import.meta.url);
const chartSource = await readFile(new URL("../src/trend-chart.tsx", import.meta.url), "utf8");
const compiledChart = ts.transpileModule(chartSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React }
}).outputText;
const chartExports = {};
const Chart = Object.assign(class {}, { register() {} });
runInThisContext(`(function (exports, require) { ${compiledChart}\n})`)(
  chartExports, name => name === "chart.js" ? new Proxy({ Chart }, { get: (target, key) => target[key] ?? {} }) : require(name)
);
const { renderToStaticMarkup } = ReactDOMServer;

function createWidget(kind, client) {
  const exports = {};
  const modules = {
    react: React,
    "azure-devops-extension-sdk": {},
    "azure-devops-extension-api/Dashboard": {
      WidgetStatusHelper: {
        Success: () => "success",
        Unconfigured: () => "unconfigured",
        Failure: () => "failure"
      }
    },
    "azure-devops-extension-api/Git": {
      PullRequestStatus: { Completed: 3 },
      PullRequestTimeRangeType: { Closed: 1 }
    },
    "azure-devops-ui/Spinner": { Spinner: () => React.createElement("span", null, "Loading") },
    "./azure": { gitClient: () => client, projectId: async () => "project" },
    "./statistics": statistics,
    "./trend-chart": chartExports,
    "azure-devops-ui/Core/core.css": {},
    "./style.css": {}
  };
  runInThisContext(`(function (exports, require) { ${compiled}\n})`)(
    exports, name => modules[name] ?? require(name)
  );
  const widget = new exports.Widget({ kind });
  widget.setState = update => Object.assign(widget.state, update);
  return widget;
}

function settings(repositoryId) {
  return { name: "Custom title", customSettings: { data: JSON.stringify({ repositoryId, days: 30 }) } };
}

test("both widgets display the current repository name below the title", async () => {
  for (const kind of ["count", "duration"]) {
    const calls = [];
    const client = {
      getRepository: async (id, project) => {
        calls.push([id, project]);
        return { name: "Repository & name" };
      },
      getPullRequests: async () => []
    };
    const widget = createWidget(kind, client);
    assert.equal(await widget.load(settings("repo-id")), "success");
    const html = renderToStaticMarkup(widget.render());
    assert.match(html, /<h2 class="widget-title" title="Custom title">Custom title<\/h2><p class="repository-name" title="Repository &amp; name">Repository &amp; name<\/p>/);
    assert.match(html, kind === "count" ? />0<\/div>/ : /No pull requests completed/);
    assert.deepEqual(calls, [["repo-id", "project"]]);
  }
});

test("duration widget displays the average and updates its legacy default title", async () => {
  const closed = new Date();
  const client = {
    getRepository: async () => ({ name: "Repository" }),
    getPullRequests: async () => [
      { pullRequestId: 1, status: 3, creationDate: new Date(closed.getTime() - 90061000), closedDate: closed },
      { pullRequestId: 2, status: 3, creationDate: new Date(closed.getTime() - 90063000), closedDate: closed }
    ]
  };
  const widget = createWidget("duration", client);
  assert.match(renderToStaticMarkup(widget.render()), /Average Pull Request Duration/);
  assert.equal(await widget.load({ ...settings("repo-id"), name: "Pull Request Duration" }), "success");
  const html = renderToStaticMarkup(widget.render());
  assert.match(html, /title="Average Pull Request Duration">Average Pull Request Duration<\/h2>/);
  assert.match(html, />1 Days 1 Hours 1 Minutes 02 Seconds<\/div>/);
  assert.match(html, /Average for 2 PRs/);
});

test("reload clears stale names and ignores older repository responses", async () => {
  let resolveOld;
  const client = {
    getRepository: id => id === "old"
      ? new Promise(resolve => { resolveOld = resolve; })
      : Promise.resolve({ name: "New repository" }),
    getPullRequests: async () => []
  };
  const widget = createWidget("count", client);
  const oldLoad = widget.load(settings("old"));
  await Promise.resolve();
  assert.equal(await widget.reload(settings("new")), "success");
  resolveOld({ name: "Old repository" });
  await oldLoad;
  assert.match(renderToStaticMarkup(widget.render()), /New repository/);
  assert.doesNotMatch(renderToStaticMarkup(widget.render()), /Old repository/);
  assert.equal(await widget.reload({ name: "Unconfigured" }), "unconfigured");
  assert.doesNotMatch(renderToStaticMarkup(widget.render()), /repository-name/);
});

test("trend widget renders completed PRs and refreshes its chart", async () => {
  let prs = [
    { pullRequestId: 1, status: 3, closedDate: new Date() },
    { pullRequestId: 2, status: 2, closedDate: new Date() }
  ];
  const calls = [];
  const client = {
    getRepository: async () => ({ name: "Repository" }),
    getPullRequests: async (id, criteria, project, unused, skip, top) => {
      calls.push({ id, criteria, project, skip, top });
      return prs;
    }
  };
  const widget = createWidget("trend", client);
  assert.equal(await widget.load(settings("repo-id")), "success");
  let html = renderToStaticMarkup(widget.render());
  assert.match(html, /Repository/);
  assert.match(html, /aria-label="Completed pull requests by close date over the last 30 days"/);
  assert.match(html, /: 1 completed PRs/);
  assert.match(html, /<canvas/);
  assert.equal(calls[0].criteria.status, 3);
  assert.equal(calls[0].criteria.queryTimeRangeType, 1);
  assert.equal(calls[0].project, "project");
  prs = [];
  assert.equal(await widget.reload(settings("repo-id")), "success");
  html = renderToStaticMarkup(widget.render());
  assert.doesNotMatch(html, /: 1 completed PRs/);
  assert.equal(await widget.reload({ name: "Unconfigured" }), "unconfigured");
  assert.doesNotMatch(renderToStaticMarkup(widget.render()), /<canvas/);
});

test("all widgets filter and display target branches, including on reload", async () => {
  const closed = new Date();
  const prs = [
    { pullRequestId: 1, status: 3, creationDate: new Date(closed.getTime() - 86400000), closedDate: closed, targetRefName: "refs/heads/Release/June-1" },
    { pullRequestId: 2, status: 3, creationDate: new Date(closed.getTime() - 3 * 86400000), closedDate: closed, targetRefName: "refs/heads/Hotfix/June1" }
  ];
  const client = {
    getRepository: async () => ({ name: "Repository" }),
    getPullRequests: async () => prs
  };
  for (const kind of ["count", "duration", "trend"]) {
    const widget = createWidget(kind, client);
    const filteredSettings = {
      name: "Filtered",
      customSettings: { data: JSON.stringify({ repositoryId: "repo-id", days: 30, targetBranches: " main, Release/* " }) }
    };
    assert.equal(await widget.load(filteredSettings), "success");
    let html = renderToStaticMarkup(widget.render());
    assert.match(html, /Target branches: main, Release\/\*/);
    if (kind === "count") assert.equal(widget.state.count, 1);
    if (kind === "duration") {
      assert.equal(widget.state.count, 1);
      assert.equal(widget.state.averageMilliseconds, 86400000);
    }
    if (kind === "trend") assert.equal(widget.state.trend.reduce((sum, bucket) => sum + bucket.count, 0), 1);
    assert.equal(await widget.reload(settings("repo-id")), "success");
    html = renderToStaticMarkup(widget.render());
    assert.doesNotMatch(html, /Target branches:/);
    if (kind === "trend") assert.equal(widget.state.trend.reduce((sum, bucket) => sum + bucket.count, 0), 2);
    else assert.equal(widget.state.count, 2);
  }
});

test("target branch filtering includes matches from later pages", async () => {
  const closed = new Date();
  const calls = [];
  const client = {
    getRepository: async () => ({ name: "Repository" }),
    getPullRequests: async (id, criteria, project, unused, skip) => {
      calls.push(skip);
      return skip === 0
        ? Array.from({ length: 100 }, (_, i) => ({ pullRequestId: i, status: 3, closedDate: closed, targetRefName: "refs/heads/other" }))
        : [{ pullRequestId: 100, status: 3, closedDate: closed, targetRefName: "refs/heads/Release/June-1" }];
    }
  };
  const widget = createWidget("count", client);
  await widget.load({
    name: "Filtered",
    customSettings: { data: JSON.stringify({ repositoryId: "repo-id", days: 30, targetBranches: "Release/*" }) }
  });
  assert.deepEqual(calls, [0, 100]);
  assert.equal(widget.state.count, 1);
});

test("all-repository count filters paginated results and skips inaccessible repositories", async () => {
  const closed = new Date();
  const calls = [];
  const client = {
    getRepositories: async project => {
      assert.equal(project, "project");
      return [{ id: "first" }, { id: "denied" }, { id: "partial" }, { id: "last" }];
    },
    getPullRequests: async (id, criteria, project, unused, skip, top) => {
      calls.push([id, skip, top]);
      assert.equal(criteria.status, 3);
      assert.equal(criteria.queryTimeRangeType, 1);
      assert.equal(project, "project");
      if (id === "denied" || (id === "partial" && skip === 100)) throw { status: 403 };
      if (id === "partial") return Array.from({ length: 100 }, (_, i) =>
        ({ pullRequestId: i, status: 3, closedDate: closed, targetRefName: "refs/heads/main" }));
      if (id === "first" && skip === 0) return Array.from({ length: 100 }, (_, i) =>
        ({ pullRequestId: i, status: 3, closedDate: closed, targetRefName: "refs/heads/other" }));
      return [
        { pullRequestId: 1, status: 3, closedDate: closed, targetRefName: "refs/heads/main" },
        { pullRequestId: 1, status: 3, closedDate: closed, targetRefName: "refs/heads/main" },
        { pullRequestId: 2, status: 2, closedDate: closed, targetRefName: "refs/heads/main" },
        { pullRequestId: 3, status: 3, closedDate: new Date(closed.getTime() - 31 * 86400000), targetRefName: "refs/heads/main" }
      ];
    }
  };
  const widget = createWidget("all-count", client);
  assert.equal(await widget.load({ name: "All", customSettings: { data: '{"days":30,"targetBranches":"main"}' } }), "success");
  assert.equal(widget.state.count, 2);
  assert.deepEqual(calls, [["first", 0, 100], ["first", 100, 100], ["denied", 0, 100],
    ["partial", 0, 100], ["partial", 100, 100], ["last", 0, 100]]);
  const html = renderToStaticMarkup(widget.render());
  assert.match(html, /Based on 2 repositories out of 4 repositories found/);
  assert.match(html, /Target branches: main/);
  assert.match(html, />2<\/div><p>PRs completed in the last 30 days/);
});

test("all-repository count handles empty projects, errors, and stale reloads", async () => {
  let resolveOld;
  let repositories = [{ id: "old" }];
  const client = {
    getRepositories: async () => repositories,
    getPullRequests: async () => new Promise(resolve => { resolveOld = resolve; })
  };
  const widget = createWidget("all-count", client);
  const config = { name: "All", customSettings: { data: '{"days":30}' } };
  const old = widget.load(config);
  while (!resolveOld) await Promise.resolve();
  repositories = [];
  assert.equal(await widget.reload(config), "success");
  resolveOld([{ pullRequestId: 1, status: 3, closedDate: new Date() }]);
  await old;
  assert.equal(widget.state.count, 0);
  assert.match(renderToStaticMarkup(widget.render()), /Based on 0 repositories out of 0 repositories found/);
  repositories = [{ id: "denied" }];
  client.getPullRequests = async () => { throw { status: 401 }; };
  assert.equal(await widget.reload(config), "success");
  assert.match(renderToStaticMarkup(widget.render()), /Based on 0 repositories out of 1 repositories found/);
  repositories = [{ id: "error" }];
  client.getPullRequests = async () => { throw { status: 500 }; };
  assert.equal(await widget.reload(config), "failure");
  assert.doesNotMatch(renderToStaticMarkup(widget.render()), /Based on/);
  client.getRepositories = async () => { throw { status: 403 }; };
  assert.equal(await widget.reload(config), "failure");
  assert.equal(await widget.reload({ name: "Unconfigured" }), "unconfigured");
});
