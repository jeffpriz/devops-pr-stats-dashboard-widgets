import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import * as React from "react";
import ts from "typescript";
import * as statistics from "../src/statistics.ts";

const source = await readFile(new URL("../src/configuration.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React }
}).outputText;
const require = createRequire(import.meta.url);

test("configuration loads, previews, and saves branch patterns", async () => {
  let component;
  const modules = {
    react: React,
    "react-dom": { render: element => { component = element.type; } },
    "azure-devops-extension-sdk": {},
    "azure-devops-extension-api/Dashboard": {
      ConfigurationEvent: { ConfigurationChange: "change", Args: settings => settings },
      WidgetStatusHelper: { Success: () => "success", Failure: () => "failure" },
      WidgetConfigurationSave: { Valid: settings => settings, Invalid: () => "invalid" }
    },
    "azure-devops-ui/Spinner": { Spinner: () => null },
    "./azure": {
      gitClient: () => ({ getRepositories: async () => [{ id: "repo", name: "Repository" }] }),
      projectId: async () => "project"
    },
    "./statistics": statistics,
    "azure-devops-ui/Core/core.css": {},
    "./style.css": {}
  };
  runInThisContext(`(function (exports, require, document) { ${compiled}\n})`)(
    {}, name => modules[name] ?? require(name), { getElementById: () => null }
  );
  const config = new component({});
  config.setState = update => Object.assign(config.state, update);
  const notifications = [];
  assert.equal(await config.load(
    { customSettings: { data: JSON.stringify({ repositoryId: "repo", days: 30, targetBranches: "main" }) } },
    { notify: (event, settings) => notifications.push([event, settings]) }
  ), "success");
  assert.equal(config.state.targetBranches, "main");
  const fragment = config.render().props.children;
  const input = React.Children.toArray(fragment.props.children).find(child => child.props.id === "targetBranches");
  input.props.onChange({ target: { value: "main, Release/*" } });
  assert.deepEqual(JSON.parse(notifications[0][1].data), {
    repositoryId: "repo", days: 30, targetBranches: "main, Release/*"
  });
  assert.deepEqual(JSON.parse((await config.onSave()).data), {
    repositoryId: "repo", days: 30, targetBranches: "main, Release/*"
  });
  await config.load({ customSettings: { data: '{"repositoryId":"repo","days":30}' } }, { notify() {} });
  assert.equal(config.state.targetBranches, "");
});
