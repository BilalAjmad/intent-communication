import { IntentError, ErrorCodes } from "@intent/core";
import { z } from "zod";
import { OUTPUT_SCHEMAS } from "./output-schemas.js";
import { validateTool } from "./validate-tool.js";
import { getSceneTool, applyPatchTool, createObjectTool, deleteObjectTool } from "./tools/scene-tools.js";
import { getFeedbackTool, askUserTool, openStudioTool } from "./tools/interview-tools.js";
import type { MCPTool, MCPContext } from "./types.js";
import { createMCPContext } from "./context.js";

export { createMCPContext };
export type { MCPTool, MCPContext };
export { getSceneTool, applyPatchTool, createObjectTool, deleteObjectTool };
export { getFeedbackTool, askUserTool, openStudioTool };
export { validateTool };

export const MCP_TOOLS: MCPTool[] = [
  getSceneTool,
  applyPatchTool,
  createObjectTool,
  deleteObjectTool,
  getFeedbackTool,
  askUserTool,
  openStudioTool,
  validateTool,
];

export function getMCPTool(name: string): MCPTool | undefined {
  return MCP_TOOLS.find((t) => t.name === name);
}

export interface McpToolDescriptor {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/** `validate` ships a hand-written JSON Schema by design (it never parses its
 *  input; see tool-errors.test.ts) — everything else is Zod-derived. */
function isZodSchema(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { parse?: unknown }).parse === "function" &&
    typeof (value as { _def?: unknown })._def === "object"
  );
}

/**
 * tools/list descriptors for the stdio MCP transport (trd 14.3). inputSchema is
 * derived from the same Zod schemas the handlers validate against — never a
 * hand-written copy (that would drift). The one documented exception is
 * `validate` (pass-through of its hand-written schema, see isZodSchema).
 */
export const MCP_TOOL_DESCRIPTORS: McpToolDescriptor[] = MCP_TOOLS.map((tool) => ({
  name: tool.name,
  description: tool.description,
  inputSchema: (
    isZodSchema(tool.inputSchema)
      ? (z.toJSONSchema(tool.inputSchema as z.ZodType, { io: "input" }) as unknown as Record<string, unknown>)
      : tool.inputSchema
  ) as Record<string, unknown>,
}));

// Structural ZodError detection (zod is not a direct dependency of this package).
// trd 18.2: invalid input surfaces as E_SCHEMA with the issue path.
interface ZodIssueLike {
  path?: (string | number)[];
  message?: string;
}
function zodToIntentError(err: unknown): IntentError | null {
  if (err instanceof Error && err.name === "ZodError" && Array.isArray((err as { issues?: unknown }).issues)) {
    const issues = (err as unknown as { issues: ZodIssueLike[] }).issues;
    const first = issues[0];
    const where = first?.path?.length ? ` at ${first.path.join(".")}` : "";
    return new IntentError(ErrorCodes.E_SCHEMA, `Invalid input${where}: ${first?.message ?? "schema validation failed"}`, { issues });
  }
  return null;
}

// Output contracts live in output-schemas.ts (trd 14.3) — every tool payload is parsed at the MCP boundary.
export async function handleMCPRequest(
  toolName: string,
  input: unknown,
  context: MCPContext
): Promise<unknown> {
  const tool = getMCPTool(toolName);
  if (!tool) {
    throw new IntentError(ErrorCodes.E_NOT_FOUND, `Tool ${toolName} not found`);
  }
  try {
    const result = await tool.handler(input, context);
    const outputSchema = OUTPUT_SCHEMAS[tool.name];
    if (!outputSchema) return result;
    const parsed = outputSchema.safeParse(result);
    if (!parsed.success) {
      const detail = parsed.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("; ")
        .slice(0, 500);
      throw new IntentError(ErrorCodes.E_INTERNAL, `Tool ${tool.name} produced an invalid payload — ${detail}`);
    }
    return parsed.data;
  } catch (err) {
    const ze = zodToIntentError(err);
    if (ze) throw ze;
    throw err;
  }
}

export { IntentError, ErrorCodes };
