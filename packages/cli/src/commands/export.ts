import { promises as fs } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import chalk from "chalk";
import ora from "ora";
import { createFileStoragePort, findFirstRenderBaseline } from "@intent/adapters-node";
import { computeAcceptanceRate, type AppliedPatchRef, writeAtomic } from "@intent/core";
import { exportSceneToFile, exportToReact, type DesignProfileLike } from "@intent/engine";
import { BreakpointsSchema, type Breakpoints } from "@intent/schema";

/** Reads .intent/config.json `breakpoints` if present and valid; defaults otherwise. */
async function readProjectBreakpoints(projectRoot: string): Promise<Breakpoints | undefined> {
  try {
    const raw = await fs.readFile(resolve(projectRoot, ".intent", "config.json"), "utf8");
    const config: unknown = JSON.parse(raw);
    const rawBreakpoints =
      config && typeof config === "object" && "breakpoints" in config ? (config as { breakpoints: unknown }).breakpoints : undefined;
    if (rawBreakpoints === undefined) return undefined;
    const parsed = BreakpointsSchema.safeParse(rawBreakpoints);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined; // unreadable or absent config — engine defaults apply
  }
}

async function readDesignProfile(projectRoot: string): Promise<DesignProfileLike | undefined> {
  try {
    const raw = await fs.readFile(resolve(projectRoot, ".intent", "design-profile.json"), "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !("tokens" in parsed)) return undefined;
    const tokens = (parsed as { tokens: unknown }).tokens;
    if (!tokens || typeof tokens !== "object") return undefined;
    const colors = (tokens as { colors?: unknown }).colors;
    const spacing = (tokens as { spacing?: unknown }).spacing;
    const radii = (tokens as { radii?: unknown }).radii;
    if (!colors || !spacing || !radii) return undefined;
    return {
      tokens: {
        colors: colors as Record<string, string>,
        spacing: spacing as Record<string, string>,
        radii: radii as Record<string, string>,
      },
      components: (() => {
        const rawComponents = (parsed as Record<string, unknown>)["components"];
        return Array.isArray(rawComponents) ? (rawComponents as NonNullable<DesignProfileLike["components"]>) : [];
      })(),
    };
  } catch {
    return undefined; // no profile yet — Tailwind mapping stays off, CSS vars keep working
  }
}

async function printAcceptanceRate(projectRoot: string, sceneId: string, scene: { objects: Record<string, { type: string }> }): Promise<void> {
  // trd 17.2: the acceptance-rate metric is export output metadata, never embedded in the artifact.
  try {
    const baseline = await findFirstRenderBaseline(projectRoot, sceneId);
    if (!baseline) {
      console.log(chalk.dim("acceptance rate: not enough data yet — no first-render baseline in .intent/versions/"));
      return;
    }
    const nonScreen = (objects: Record<string, { type: string }>) => {
      const out: Record<string, { type: string }> = {};
      for (const [id, obj] of Object.entries(objects)) {
        if (obj.type === "screen") continue;
        out[id] = obj;
      }
      return out;
    };
    const storage = createFileStoragePort(projectRoot);
    const feedback = await storage.readFeedback(sceneId);
    const appliedPatches: AppliedPatchRef[] = feedback
      .filter((f) => f.status === "applied" && typeof f.appliedAt === "string" && (f.appliedAt as string) >= baseline.createdAt)
      .map((f) => ({ objectId: f.objectId as string | null, appliedAt: f.appliedAt }));
    const metrics = computeAcceptanceRate({
      baselineObjects: nonScreen(baseline.scene.objects as Record<string, { type: string }>),
      currentObjects: nonScreen(scene.objects),
      appliedPatches,
      baselineCapturedAt: baseline.createdAt,
    });
    if (!metrics.available) {
      console.log(chalk.dim(`acceptance rate: not enough data — ${metrics.reason ?? "unavailable"}`));
      return;
    }
    const pct = ((metrics.acceptanceRate ?? 0) * 100).toFixed(1);
    console.log(
      chalk.dim(
        `acceptance rate: ${pct}% (${metrics.unchanged}/${metrics.baselineObjectsStillPresent} baseline objects unchanged; ${metrics.removedAfterBaseline} removed, ${metrics.addedAfterBaseline} added, baseline ${baseline.createdAt})`,
      ),
    );
  } catch {
    // Metric is best-effort output metadata — never block the export on it.
    console.log(chalk.dim("acceptance rate: unavailable (see .intent/versions and feedback files)"));
  }
}
async function exportCommand(projectRoot: string, options: { scene?: string; output?: string; format?: string }): Promise<void> {
  const spinner = ora("Exporting scene...").start();
  const sceneId = options.scene || "default";
  const format = (options.format || "html").toLowerCase();

  try {
    const storage = createFileStoragePort(projectRoot);
    const scene = await storage.readScene(sceneId);

    if (!scene) {
      spinner.fail(chalk.red(`Scene '${sceneId}' not found`));
      process.exitCode = 1;
      return;
    }

    const breakpoints = await readProjectBreakpoints(projectRoot);

    if (format === "html") {
      const outputPath = options.output || resolve(projectRoot, `export-${sceneId}.html`);
      await exportSceneToFile(scene, outputPath, {
        includeStyles: true,
        includeScripts: true,
        inlineAssets: true,
        breakpoints,
      });
      spinner.succeed(chalk.green(`Exported to ${outputPath}`));
      await printAcceptanceRate(projectRoot, sceneId, scene);
      return;
    }

    if (format === "react") {
      const outDir = options.output || resolve(projectRoot, `export-${sceneId}-react`);
      const designProfile = await readDesignProfile(projectRoot);
      const files = exportToReact(scene, { breakpoints, ...(designProfile ? { designProfile } : {}) });
      let written = 0;
      for (const [relative, content] of Object.entries(files)) {
        // FileMap keys are attacker-influenced — validate before writing.
        if (!/^intent-export\/[A-Za-z0-9._\-/]+$/.test(relative) || relative.includes("..")) {
          throw new Error(`Unsafe export path: ${relative}`);
        }
        const target = resolve(outDir, relative);
        const root = resolve(outDir);
        if (target !== root && !target.startsWith(root + sep)) {
          throw new Error(`Export path escapes output directory: ${relative}`);
        }
        await fs.mkdir(dirname(target), { recursive: true });
        await writeAtomic(target, content);
        written += 1;
      }
      spinner.succeed(chalk.green(`Exported ${written} files to ${outDir}`));
      await printAcceptanceRate(projectRoot, sceneId, scene);
      return;
    }

    spinner.fail(chalk.red(`Unsupported format: ${format} (supported: html, react)`));
    process.exitCode = 1;
  } catch (err) {
    spinner.fail(chalk.red("Export failed: " + (err instanceof Error ? err.message : String(err))));
    process.exitCode = 1;
  }
}

export { exportCommand };
