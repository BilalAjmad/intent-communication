import { promises as fs } from "node:fs";
import { resolve } from "node:path";
import chalk from "chalk";
import ora from "ora";

async function doctorCommand(projectRoot: string): Promise<void> {
  const spinner = ora("Running diagnostics...").start();
  const issues: string[] = [];
  const warnings: string[] = [];

  const intentDir = resolve(projectRoot, ".intent");
  const configPath = resolve(intentDir, "config.json");
  const scenesDir = resolve(intentDir, "scenes");
  const rulesDir = resolve(intentDir, "rules");

  // Check .intent directory
  try {
    await fs.access(intentDir);
  } catch {
    issues.push(".intent directory not found — run 'intent init'");
    spinner.fail(chalk.red("Diagnostics failed"));
    printResults(issues, warnings);
    return;
  }

  // Check config
  try {
    const configContent = await fs.readFile(configPath, "utf-8");
    const config = JSON.parse(configContent);
    if (config.version !== 1) {
      warnings.push(`Config version is ${config.version}, expected 1`);
    }
  } catch {
    issues.push("config.json missing or invalid");
  }

  // Check scenes
  try {
    const scenes = await fs.readdir(scenesDir);
    if (scenes.length === 0) {
      warnings.push("No scenes found");
    }
  } catch {
    issues.push("Scenes directory not accessible");
  }

  // Check skill rules
  try {
    const rules = await fs.readdir(rulesDir);
    const required = ["intent-core.md", "tool-usage.md", "design-principles.md", "studio.md"];
    for (const req of required) {
      if (!rules.includes(req)) {
        warnings.push(`Missing skill rule: ${req}`);
      }
    }
  } catch {
    warnings.push("Skill rules directory not found — run 'intent init' to regenerate");
  }

  // Check Node.js version
  const nodeVersion = process.version;
  const versionParts = nodeVersion.slice(1).split(".");
  const major = parseInt(versionParts[0] || "0", 10);
  if (major < 20) {
    warnings.push(`Node.js ${nodeVersion} — recommend >=20`);
  }

  spinner.succeed(chalk.green("Diagnostics complete"));
  printResults(issues, warnings);
}

function printResults(issues: string[], warnings: string[]): void {
  if (issues.length > 0) {
    console.log(chalk.red("\nIssues:"));
    for (const issue of issues) console.log(chalk.red(`  ✗ ${issue}`));
  }
  if (warnings.length > 0) {
    console.log(chalk.yellow("\nWarnings:"));
    for (const warn of warnings) console.log(chalk.yellow(`  ⚠ ${warn}`));
  }
  if (issues.length === 0 && warnings.length === 0) {
    console.log(chalk.green("\nAll checks passed!"));
  }
}

export { doctorCommand };
