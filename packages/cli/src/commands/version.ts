import { createRequire } from "node:module";
import { Command } from "commander";

const require = createRequire(import.meta.url);
const { version } = require("../../package.json") as { version: string };

export function versionCommand(): Command {
  return new Command("version").description("Show the devkit version").action(() => {
    console.log(`devkit version ${version}`);
  });
}
