import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** The version of this package, read from its own package.json. */
export const version: string = (require("../package.json") as { version: string }).version;

export class CoreError extends Error {
  constructor(
    message: string,
    public readonly code: string = "CORE_ERROR",
  ) {
    super(message);
    this.name = "CoreError";
  }
}

export * from "./config.js";
export * from "./result.js";
