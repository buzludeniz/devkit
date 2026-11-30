/**
 * Installs the packages the way users get them and runs the CLI from there.
 *
 * The test suites and the CI smoke step run inside the workspace: packages
 * resolve through workspace links, the CLI runs from `packages/cli/dist`, and
 * git commands run in a repository that already has history. Bugs that only
 * show up in an installed copy passed all of it: `plugin:load` resolving from
 * devkit's own folder, `git status` failing before the first commit, quoted
 * paths, `release:changelog --version`, broken README examples and compiled
 * tests inside the tarballs.
 *
 * This script builds, packs every publishable package with `pnpm pack` (which
 * rewrites `workspace:` ranges the way a publish does), installs the tarballs
 * with npm into a temporary directory outside the repository, and runs the
 * installed `devkit` binary against fresh projects. Only the npm install uses
 * the network.
 *
 * Usage: pnpm smoke:packed [--keep]
 *   --keep  leave the temporary directory in place and print its path
 *
 * Runs on macOS and Linux.
 */
import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const keep = process.argv.includes("--keep");

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface Manifest {
  name: string;
  version: string;
  private?: boolean;
  bin?: Record<string, string>;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

/**
 * Environment for every child process. Variables that pnpm sets for the running
 * script, and git variables from an enclosing hook, would otherwise leak into
 * the npm install and the CLI under test. The developer's own git configuration
 * (default branch, commit signing, hooks) is ignored so the repositories created
 * here look the same on every machine.
 */
function childEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith("npm_") || key.startsWith("GIT_")) continue;
    env[key] = value;
  }
  return {
    ...env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "devkit smoke",
    GIT_AUTHOR_EMAIL: "smoke@example.test",
    GIT_COMMITTER_NAME: "devkit smoke",
    GIT_COMMITTER_EMAIL: "smoke@example.test",
    NO_COLOR: "1",
  };
}

const env = childEnvironment();

function run(file: string, args: readonly string[], cwd: string): Result {
  const result: SpawnSyncReturns<string> = spawnSync(file, args, {
    cwd,
    env,
    encoding: "utf8",
    timeout: 180_000,
  });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function describe(file: string, args: readonly string[], result: Result): string {
  return [
    `$ ${[file, ...args].join(" ")}`,
    `exit code: ${result.status}`,
    result.stdout.trim() && `stdout:\n${result.stdout.trimEnd()}`,
    result.stderr.trim() && `stderr:\n${result.stderr.trimEnd()}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Runs a setup command and throws when it fails. */
function mustRun(file: string, args: readonly string[], cwd: string): string {
  const result = run(file, args, cwd);
  if (result.status !== 0) {
    throw new Error(`setup command failed\n${describe(file, args, result)}`);
  }
  return result.stdout;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

// ---------------------------------------------------------------------------
// Check bookkeeping

let passed = 0;
let skipped = 0;
const failures: string[] = [];

function check(name: string, body: () => void): void {
  try {
    body();
    passed += 1;
    console.log(`ok    ${name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push(`${name}\n${message}`);
    console.log(`FAIL  ${name}`);
  }
}

function skip(name: string, reason: string): void {
  skipped += 1;
  console.log(`skip  ${name} (${reason})`);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// ---------------------------------------------------------------------------
// Running the installed CLI

let devkitBin = "";

interface DevkitRun extends Result {
  /** Command line and output, for failure messages. */
  context: string;
}

function devkit(args: readonly string[], cwd: string): DevkitRun {
  const result = run(devkitBin, args, cwd);
  return { ...result, context: describe("devkit", args, result) };
}

/** Runs devkit, requires exit code 0 and returns the run. */
function devkitOk(args: readonly string[], cwd: string): DevkitRun {
  const result = devkit(args, cwd);
  assert(result.status === 0, `expected exit code 0\n${result.context}`);
  return result;
}

function expectIncludes(result: DevkitRun, needle: string): void {
  assert(
    result.stdout.includes(needle),
    `expected stdout to include ${JSON.stringify(needle)}\n${result.context}`,
  );
}

function expectExcludes(result: DevkitRun, needle: string): void {
  const output = result.stdout + result.stderr;
  assert(
    !output.includes(needle),
    `expected output not to include ${JSON.stringify(needle)}\n${result.context}`,
  );
}

// ---------------------------------------------------------------------------
// Fixtures

function newRepo(dir: string): string {
  mkdirSync(dir, { recursive: true });
  mustRun("git", ["init", "--quiet", "--initial-branch=main"], dir);
  return dir;
}

function commitAll(dir: string, message: string): void {
  mustRun("git", ["add", "--all"], dir);
  mustRun("git", ["commit", "--quiet", "--allow-empty", "-m", message], dir);
}

const SAMPLE_SOURCE = `/** Returns a greeting for the given name. */
export function greet(name: string): string {
  if (name.length === 0) {
    return "Hello!";
  }
  return name === "world" ? "Hello, world!" : \`Hello, \${name}!\`;
}
`;

function pluginSource(name: string): string {
  return `export default {
  name: ${JSON.stringify(name)},
  description: "Smoke-test plugin",
  activate(context) {
    context.logger.log(\`${name} activated in \${context.cwd}\`);
  },
};
`;
}

// ---------------------------------------------------------------------------
// Documentation examples

interface Example {
  /** Why the example is not run, when it is skipped. */
  skip?: string;
  /** Prepares the project directory before the example runs. */
  setup?: (cwd: string) => void;
  /** Throws when the run's result is wrong. Exit code 0 is always required. */
  verify?: (result: DevkitRun, cwd: string) => void;
}

interface DocExamples {
  file: string;
  /** Prepares the directory the examples run in, in order. */
  prepare: (cwd: string) => void;
  examples: Record<string, Example>;
}

/**
 * Every `devkit ...` line in the bash blocks of these documents must have an
 * entry here, and every entry must still appear in its document, so an example
 * cannot be added or changed without this script running it.
 */
const documents: DocExamples[] = [
  {
    file: "README.md",
    prepare: (cwd) => {
      newRepo(cwd);
    },
    examples: {
      "devkit init --name my-app --template node-app": {
        verify: (_result, cwd) => {
          const manifest = readJson<Manifest>(join(cwd, "package.json"));
          assert(manifest.name === "my-app", `package.json name is ${manifest.name}`);
        },
      },
      "devkit template list": {
        verify: (result) => {
          expectIncludes(result, "node-app");
          expectIncludes(result, "react-app");
        },
      },
      "devkit doctor": {
        verify: (result) => expectExcludes(result, "[fail]"),
      },
      "devkit git status": {
        verify: (result) => expectIncludes(result, "Branch: main"),
      },
      "devkit analyze ./src/index.ts": {
        setup: (cwd) => writeFile(join(cwd, "src/index.ts"), SAMPLE_SOURCE),
        verify: (result) => expectIncludes(result, "Complexity score:"),
      },
      "devkit api:test https://example.com": {
        skip: "needs network access",
      },
      "devkit env:load .env --required API_URL --mask": {
        setup: (cwd) =>
          writeFile(join(cwd, ".env"), "API_URL=https://api.example.test\nTOKEN=smoke-secret\n"),
        verify: (result) => {
          expectIncludes(result, "API_URL=");
          expectExcludes(result, "smoke-secret");
          expectExcludes(result, "api.example.test");
        },
      },
      "devkit docs:generate": {
        verify: (_result, cwd) => {
          const output = join(cwd, "docs/generated/api.md");
          assert(existsSync(output), `${output} was not written`);
          assert(
            readFileSync(output, "utf8").includes("greet"),
            `${output} does not document greet`,
          );
        },
      },
      "devkit release:changelog": {
        setup: (cwd) => commitAll(cwd, "feat: scaffold my-app"),
        verify: (result) => {
          assert(result.stdout.startsWith("## Unreleased"), `wrong heading\n${result.context}`);
          expectIncludes(result, "scaffold my-app");
        },
      },
      "devkit plugin:load ./plugin.mjs --run": {
        setup: (cwd) => writeFile(join(cwd, "plugin.mjs"), pluginSource("readme-plugin")),
        verify: (result, cwd) => {
          expectIncludes(result, "Loaded plugin: readme-plugin");
          expectIncludes(result, `readme-plugin activated in ${cwd}`);
        },
      },
    },
  },
  {
    file: "docs/getting-started.md",
    // The guide runs from a source checkout; analyze points at a file in it.
    prepare: (cwd) => {
      newRepo(cwd);
      cpSync(join(repoRoot, "packages/cli/src/index.ts"), join(cwd, "packages/cli/src/index.ts"));
      commitAll(cwd, "chore: seed checkout");
    },
    examples: {
      "devkit --help": {
        verify: (result) => expectIncludes(result, "Usage: devkit"),
      },
      "devkit hello": {
        verify: (result) => expectIncludes(result, "Hello from devkit!"),
      },
      "devkit version": {
        verify: (result) =>
          assert(
            /^devkit version \d+\.\d+\.\d+/.test(result.stdout),
            `wrong output\n${result.context}`,
          ),
      },
      "devkit init --name my-service --dir my-service --template node-app": {
        verify: (_result, cwd) => {
          const manifest = readJson<Manifest>(join(cwd, "my-service/package.json"));
          assert(manifest.name === "my-service", `package.json name is ${manifest.name}`);
        },
      },
      "devkit git status": {
        verify: (result) => expectIncludes(result, "Branch: main"),
      },
      "devkit analyze packages/cli/src/index.ts": {
        verify: (result) => expectIncludes(result, "Complexity score:"),
      },
    },
  },
];

/** Returns the `devkit` command lines from the bash blocks of a Markdown file. */
function documentedCommands(markdown: string): string[] {
  const commands: string[] = [];
  let inBash = false;
  for (const line of markdown.split(/\r?\n/)) {
    const fence = /^```(\w*)/.exec(line.trim());
    if (fence) {
      inBash = !inBash && (fence[1] === "bash" || fence[1] === "sh" || fence[1] === "shell");
      continue;
    }
    const command = line.replace(/\s+#.*$/, "").trim();
    if (inBash && (command === "devkit" || command.startsWith("devkit "))) {
      commands.push(command);
    }
  }
  return commands;
}

function runDocumentExamples(doc: DocExamples, cwd: string): void {
  const documented = documentedCommands(readFileSync(join(repoRoot, doc.file), "utf8"));
  const known = Object.keys(doc.examples);

  check(`${doc.file}: every devkit example is covered by this script`, () => {
    const missing = documented.filter((command) => !known.includes(command));
    const stale = known.filter((command) => !documented.includes(command));
    assert(
      missing.length === 0 && stale.length === 0,
      [
        missing.length > 0 && `not covered here:\n  ${missing.join("\n  ")}`,
        stale.length > 0 && `no longer in ${doc.file}:\n  ${stale.join("\n  ")}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  });

  doc.prepare(cwd);

  for (const command of documented) {
    const example = doc.examples[command];
    const name = `${doc.file}: ${command}`;
    if (!example) continue;
    if (example.skip) {
      skip(name, example.skip);
      continue;
    }
    check(name, () => {
      example.setup?.(cwd);
      const result = devkitOk(command.split(/\s+/).slice(1), cwd);
      example.verify?.(result, cwd);
    });
  }
}

// ---------------------------------------------------------------------------
// Tarballs

const TEST_FILE =
  /(^|\/)(__tests__|__mocks__)\/|\.(test|spec)\.[cm]?[jt]sx?(\.map)?$|\.(test|spec)\.d\.[cm]?ts(\.map)?$/;

function checkTarball(tarball: string, expected: Manifest): void {
  const label = tarball.split("/").pop() ?? tarball;
  const entries = mustRun("tar", ["-tzf", tarball], repoRoot)
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean);

  check(`${label}: contains no test files`, () => {
    const tests = entries.filter((entry) => TEST_FILE.test(entry));
    assert(tests.length === 0, `test files in the tarball:\n  ${tests.join("\n  ")}`);
  });

  check(`${label}: has package.json and dist/index.js`, () => {
    assert(entries.includes("package/package.json"), "package/package.json missing");
    assert(entries.includes("package/dist/index.js"), "package/dist/index.js missing");
  });

  check(`${label}: dependency ranges have no workspace: protocol`, () => {
    const packed = JSON.parse(
      mustRun("tar", ["-xzOf", tarball, "package/package.json"], repoRoot),
    ) as Manifest;
    assert(
      packed.name === expected.name && packed.version === expected.version,
      `packed ${packed.name}@${packed.version}`,
    );
    const ranges = {
      ...packed.dependencies,
      ...packed.peerDependencies,
      ...packed.optionalDependencies,
    };
    const workspace = Object.entries(ranges).filter(([, range]) => range.startsWith("workspace:"));
    assert(
      workspace.length === 0,
      `workspace ranges: ${JSON.stringify(Object.fromEntries(workspace))}`,
    );
  });
}

// ---------------------------------------------------------------------------
// Main

function publishablePackages(): Array<{ dir: string; manifest: Manifest }> {
  const packagesDir = join(repoRoot, "packages");
  return readdirSync(packagesDir, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && existsSync(join(packagesDir, entry.name, "package.json")),
    )
    .map((entry) => {
      const dir = join(packagesDir, entry.name);
      return { dir, manifest: readJson<Manifest>(join(dir, "package.json")) };
    })
    .filter(({ manifest }) => manifest.private !== true);
}

function main(): void {
  if (process.platform === "win32") {
    console.error("smoke-packed runs on macOS and Linux only.");
    process.exitCode = 1;
    return;
  }

  // realpath: on macOS the temporary directory is reached through a symlink,
  // and process.cwd() in the CLI reports the resolved path.
  const root = realpathSync(mkdtempSync(join(tmpdir(), "devkit-packed-")));
  console.log(`Node ${process.version}, working in ${root}`);

  try {
    console.log("Building the packages...");
    mustRun("pnpm", ["build"], repoRoot);

    const packages = publishablePackages();
    assert(packages.length > 0, "no publishable packages under packages/");

    const tarballDir = join(root, "tarballs");
    mkdirSync(tarballDir);
    const tarballs: string[] = [];
    for (const { dir, manifest } of packages) {
      const before = new Set(readdirSync(tarballDir));
      mustRun("pnpm", ["pack", "--pack-destination", tarballDir], dir);
      const created = readdirSync(tarballDir).filter((file) => !before.has(file));
      assert(
        created.length === 1,
        `pnpm pack for ${manifest.name} produced ${created.length} files`,
      );
      const tarball = join(tarballDir, created[0]);
      console.log(`Packed ${manifest.name}@${manifest.version} -> ${created[0]}`);
      checkTarball(tarball, manifest);
      tarballs.push(tarball);
    }

    // Installed on its own, like `npm install --global`: projects below are
    // not inside this directory, so nothing resolves from devkit's folder by
    // accident.
    const installDir = join(root, "install");
    writeFile(
      join(installDir, "package.json"),
      `${JSON.stringify({ name: "devkit-smoke-install", private: true }, null, 2)}\n`,
    );
    console.log("Installing the tarballs with npm...");
    mustRun(
      "npm",
      ["install", "--no-audit", "--no-fund", "--no-package-lock", "--loglevel=error", ...tarballs],
      installDir,
    );

    const cli = packages.find(({ manifest }) => manifest.bin?.devkit);
    assert(cli, "no package declares the devkit binary");
    devkitBin = join(installDir, "node_modules/.bin/devkit");

    check("npm installed every package once, from the tarballs", () => {
      assert(existsSync(devkitBin), `${devkitBin} missing`);
      for (const { manifest } of packages) {
        const installed = readJson<Manifest>(
          join(installDir, "node_modules", manifest.name, "package.json"),
        );
        assert(
          installed.version === manifest.version,
          `${manifest.name} installed at ${installed.version}`,
        );
        const nested = join(
          installDir,
          "node_modules",
          cli.manifest.name,
          "node_modules",
          manifest.name,
        );
        assert(!existsSync(nested), `a second copy of ${manifest.name} was installed at ${nested}`);
      }
    });

    // --- Basics -----------------------------------------------------------
    check("devkit --help", () => expectIncludes(devkitOk(["--help"], root), "Usage: devkit"));
    for (const flag of ["--version", "-v"]) {
      check(`devkit ${flag} prints ${cli.manifest.version}`, () => {
        const result = devkitOk([flag], root);
        assert(result.stdout.trim() === cli.manifest.version, `wrong version\n${result.context}`);
      });
    }

    const core = packages.find(({ manifest }) => manifest.name.endsWith("/devkit-core"));
    if (core) {
      check(`${core.manifest.name} imports from the install`, () => {
        // The README's devkit-core example, in plain JavaScript.
        const source = `import { ok, err, unwrap, loadDevKitConfig } from ${JSON.stringify(core.manifest.name)};
          const value = unwrap(ok("success"));
          const config = loadDevKitConfig();
          if (value !== "success" || err("x").ok !== false || typeof config.ok !== "boolean") process.exit(1);
          console.log("core ok");`;
        const result = run(process.execPath, ["--input-type=module", "-e", source], installDir);
        assert(
          result.status === 0 && result.stdout.includes("core ok"),
          describe("node", ["-e", "<core import>"], result),
        );
      });
    }

    // --- doctor -----------------------------------------------------------
    const doctorRepo = newRepo(join(root, "doctor"));
    check("devkit doctor passes on this Node version", () => {
      const result = devkitOk(["doctor"], doctorRepo);
      expectIncludes(result, "[ok] node:");
      expectExcludes(result, "[fail]");
    });
    check("devkit doctor --json reports every check ok", () => {
      const result = devkitOk(["doctor", "--json"], doctorRepo);
      const { checks } = JSON.parse(result.stdout) as {
        checks: Array<{ name: string; ok: boolean }>;
      };
      const failed = checks.filter((entry) => !entry.ok).map((entry) => entry.name);
      assert(
        checks.length > 0 && failed.length === 0,
        `failed checks: ${failed.join(", ")}\n${result.context}`,
      );
    });

    // --- git, before the first commit, with spaces in file names ------------
    const gitRepo = newRepo(join(root, "git-fresh"));
    writeFile(join(gitRepo, "my notes.md"), "notes\n");
    writeFile(join(gitRepo, "new name.ts"), "export {};\n");
    mustRun("git", ["add", "new name.ts"], gitRepo);

    check("devkit git status before the first commit", () => {
      const result = devkitOk(["git", "status"], gitRepo);
      expectIncludes(result, "Branch: main");
      expectIncludes(result, "Staged: new name.ts");
      expectIncludes(result, "Untracked: my notes.md");
      expectExcludes(result, '"');
    });
    check("devkit git status --json before the first commit", () => {
      const result = devkitOk(["git", "status", "--json"], gitRepo);
      const status = JSON.parse(result.stdout) as Record<string, unknown>;
      const expected: Record<string, unknown> = {
        clean: false,
        branch: "main",
        staged: ["new name.ts"],
        modified: [],
        untracked: ["my notes.md"],
      };
      for (const [key, value] of Object.entries(expected)) {
        assert(
          JSON.stringify(status[key]) === JSON.stringify(value),
          `${key} is ${JSON.stringify(status[key])}, expected ${JSON.stringify(value)}\n${result.context}`,
        );
      }
    });
    check("devkit git branches before the first commit", () => {
      const result = devkitOk(["git", "branches"], gitRepo);
      assert(result.stdout.trim() === "", `expected no branches yet\n${result.context}`);
    });

    commitAll(gitRepo, "feat: first commit");
    appendFileSync(join(gitRepo, "new name.ts"), "export const changed = true;\n");
    check("devkit git status after a commit", () => {
      const result = devkitOk(["git", "status"], gitRepo);
      expectIncludes(result, "Branch: main");
      expectIncludes(result, "Modified: new name.ts");
      expectExcludes(result, '"');
    });
    check("devkit git branches after a commit", () => {
      const result = devkitOk(["git", "branches"], gitRepo);
      assert(result.stdout.trim() === "* main", `wrong branches\n${result.context}`);
    });

    // --- release:changelog --version ----------------------------------------
    const releaseRepo = newRepo(join(root, "release"));
    commitAll(releaseRepo, "feat: add widget");
    commitAll(releaseRepo, "fix: handle zero");
    commitAll(releaseRepo, "chore: tidy up");
    check("devkit release:changelog --version 9.9.9 sets the heading", () => {
      const result = devkitOk(["release:changelog", "--version", "9.9.9"], releaseRepo);
      assert(result.stdout.split("\n")[0] === "## 9.9.9", `wrong heading\n${result.context}`);
      expectIncludes(result, "### Features");
      expectIncludes(result, "- add widget");
      expectIncludes(result, "### Bug fixes");
      expectIncludes(result, "- handle zero");
      expectExcludes(result, "tidy up");
    });
    check("devkit release:changelog --version 9.9.9 --output writes the heading", () => {
      devkitOk(
        ["release:changelog", "--version", "9.9.9", "--output", "CHANGELOG.md"],
        releaseRepo,
      );
      const written = readFileSync(join(releaseRepo, "CHANGELOG.md"), "utf8");
      assert(
        written.startsWith("## 9.9.9\n"),
        `CHANGELOG.md starts with ${JSON.stringify(written.slice(0, 40))}`,
      );
    });

    // --- plugin:load of a package installed in the project ------------------
    const pluginSrc = join(root, "plugin-src");
    writeFile(
      join(pluginSrc, "package.json"),
      `${JSON.stringify({ name: "devkit-smoke-plugin", version: "1.0.0", type: "module", exports: "./index.js" }, null, 2)}\n`,
    );
    writeFile(join(pluginSrc, "index.js"), pluginSource("devkit-smoke-plugin"));
    const pluginTarballDir = join(root, "plugin-tarball");
    mkdirSync(pluginTarballDir);
    mustRun("npm", ["pack", "--silent", "--pack-destination", pluginTarballDir], pluginSrc);
    const [pluginTarball] = readdirSync(pluginTarballDir);

    const pluginProject = join(root, "plugin-project");
    writeFile(
      join(pluginProject, "package.json"),
      `${JSON.stringify({ name: "plugin-project", private: true }, null, 2)}\n`,
    );
    mustRun(
      "npm",
      [
        "install",
        "--offline",
        "--no-audit",
        "--no-fund",
        "--no-package-lock",
        "--loglevel=error",
        join(pluginTarballDir, pluginTarball),
      ],
      pluginProject,
    );

    check("devkit plugin:load <package> finds a plugin installed in the project", () => {
      const result = devkitOk(["plugin:load", "devkit-smoke-plugin", "--run"], pluginProject);
      expectIncludes(result, "Loaded plugin: devkit-smoke-plugin");
      expectIncludes(result, "Smoke-test plugin");
      expectIncludes(result, `devkit-smoke-plugin activated in ${pluginProject}`);
    });
    check("devkit plugin:load <missing package> fails", () => {
      const result = devkit(["plugin:load", "devkit-smoke-missing-plugin"], pluginProject);
      assert(result.status === 1, `expected exit code 1\n${result.context}`);
      assert(
        result.stderr.includes("devkit-smoke-missing-plugin"),
        `error does not name the plugin\n${result.context}`,
      );
    });

    // --- README and getting-started examples ----------------------------------
    for (const [index, doc] of documents.entries()) {
      runDocumentExamples(doc, join(root, `docs-${index + 1}`));
    }
  } catch (error) {
    failures.push(`setup\n${error instanceof Error ? error.message : String(error)}`);
  } finally {
    if (keep) {
      console.log(`Kept ${root}`);
    } else {
      rmSync(root, { recursive: true, force: true });
    }
  }

  console.log(`\n${passed} passed, ${failures.length} failed, ${skipped} skipped`);
  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(`\n--- FAIL ${failure}`);
    }
    process.exitCode = 1;
  }
}

main();
