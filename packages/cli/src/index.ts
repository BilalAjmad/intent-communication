import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { resolve } from "node:path";
import type {
  createFileStoragePort,
  createFileLockPort,
  createNodeCryptoPort,
} from "@intent/adapters-node";
import { scanProject } from "./scan.js";
import { registerSetupCommand } from "./setup-command.js";
import { runMcpStdio } from "./mcp.js";
import { CLI_VERSION } from "./version.js";
import { initCommand } from "./commands/init.js";
import { doctorCommand } from "./commands/doctor.js";
import { exportCommand } from "./commands/export.js";

interface CLIContext {
  projectRoot: string;
  storage: ReturnType<typeof createFileStoragePort>;
  lockPort: ReturnType<typeof createFileLockPort>;
  crypto: ReturnType<typeof createNodeCryptoPort>;
}

export function createCLI(): Command {
  const program = new Command();

  program
    .name("intent")
    .description("Intent — browser-first SPA monorepo for closing the intent gap")
    .version(CLI_VERSION)
    .option("-p, --path <path>", "Project root path", process.cwd());

  program
    .command("init")
    .description("Initialize a new Intent project in the current directory")
    .option("--dry-run", "Print the files init would create; do not write anything")
    .action(async (options) => {
      await initCommand(resolve(program.opts()["path"] as string), {
        dryRun: options.dryRun === true,
      });
    });

  registerSetupCommand(program);

  program
    .command("mcp")
    .description("Start the MCP server on stdio (intended to be launched by an agent)")
    .action(async () => {
      try {
        await runMcpStdio(resolve(program.opts()["path"] as string));
      } catch (err) {
        // stderr is fine for agents; stdout must stay pure protocol.
        console.error(chalk.red("intent mcp failed: " + (err instanceof Error ? err.message : String(err))));
        process.exitCode = 1;
      }
    });

  program
    .command("scan")
    .description("Scan the project's design sources (tailwind, tokens, CSS, shadcn) into .intent/design-profile.json")
    .action(async () => {
      const root = resolve(program.opts()["path"] as string);
      const spinner = ora("Scanning design sources...").start();
      try {
        const { profile, writtenTo } = await scanProject(root, { writeTo: root });
        spinner.succeed(chalk.green(`Design profile written to ${writtenTo}`));
        const colorCount = Object.keys(profile.tokens.colors).length;
        const spacingCount = Object.keys(profile.tokens.spacing).length;
        const totalTokens =
          colorCount +
          Object.keys(profile.tokens.radii).length +
          Object.keys(profile.tokens.spacing).length +
          Object.keys(profile.tokens.fontFamily).length +
          Object.keys(profile.tokens.fontSize).length;
        console.log(
          chalk.dim(
            `${profile.sources.length} sources, ${totalTokens} tokens (${colorCount} colors, ${spacingCount} spacing), ${profile.unresolved.length} unresolved`,
          ),
        );
        for (const entry of profile.sources) {
          console.log(chalk.dim(`  source [${entry.confidence}] ${entry.kind}: ${entry.file}`));
        }
        if (profile.unresolved.length > 0) {
          console.log(chalk.yellow("Unresolved (not guessed, not executed):"));
          for (const entry of profile.unresolved.slice(0, 10)) {
            console.log(chalk.yellow(`  ${entry.file} → ${entry.key}: ${entry.reason}`));
          }
          if (profile.unresolved.length > 10) {
            console.log(chalk.yellow(`  … and ${profile.unresolved.length - 10} more`));
          }
        }
      } catch (err) {
        spinner.fail(chalk.red("Scan failed: " + (err instanceof Error ? err.message : String(err))));
        process.exitCode = 1;
      }
    });

  program
    .command("doctor")
    .description("Run diagnostics on the Intent project")
    .action(async () => {
      await doctorCommand(resolve(program.opts()["path"] as string));
    });

  program
    .command("export")
    .description("Export a scene to HTML or a React source folder")
    .option("-s, --scene <sceneId>", "Scene ID to export", "default")
    .option("-o, --output <path>", "Output path (file for html, directory for react)")
    .option("-f, --format <format>", "Export format (html|react)", "html")
    .action(async (options) => {
      await exportCommand(resolve(program.opts()["path"] as string), {
        scene: options.scene,
        output: options.output ? resolve(options.output) : undefined,
        format: options.format,
      });
    });

  // The Studio server (packages/studio + packages/server) moved to the
  // separate intent-design repo on 2026-12-27; keep a pointer instead of an
  // unknown-command error so agents get an actionable next step.
  program
    .command("studio")
    .description("Start the Prototype Studio (moved to the intent-design repo)")
    .option("--no-open", "Do not open the browser")
    .action(() => {
      console.error(
        chalk.red(
          "intent studio moved to the intent-design repo. Install it (npm i intent-design) and run `intent-design studio`, or set INTENT_STUDIO_ENTRY so open_studio can start it.",
        ),
      );
      process.exitCode = 1;
    });

  return program;
}

export async function runCLI(args: string[] = process.argv): Promise<void> {
  const program = createCLI();
  await program.parseAsync(args);
}

export { initCommand, doctorCommand, exportCommand };
export type { CLIContext };
