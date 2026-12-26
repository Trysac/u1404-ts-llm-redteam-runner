#!/usr/bin/env node
import { runCli } from "./cli.js";
import { nodeIo } from "./node-io.js";

runCli(process.argv.slice(2), nodeIo()).then((code) => {
  process.exitCode = code;
});
