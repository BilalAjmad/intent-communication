import { describe, it, expect, beforeEach } from "vitest";
import {
  createMCPContext,
  handleMCPRequest,
  getMCPTool,
  MCP_TOOLS,
} from "./index";
import { Patch } from "@intent/schema";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

describe("MCP Server", () => {
  const testDir = tmpdir() + "/.test-mcp";
  let context: ReturnType<typeof createMCPContext>;

  beforeEach(() => {
    context = createMCPContext(testDir);
  });

  describe("createMCPContext", () => {
    it("creates context with all required components", () => {
      expect(context.projectRoot).toBe(testDir);
      expect(context.storage).toBeDefined();
      expect(context.lockPort).toBeDefined();
      expect(context.crypto).toBeDefined();
    });
  });

  describe("MCP_TOOLS", () => {
    it("has 8 tools", () => {
      expect(MCP_TOOLS.length).toBe(8);
    });

    it("includes all required tools", () => {
      const names = MCP_TOOLS.map((t) => t.name);
      expect(names).toContain("get_scene");
      expect(names).toContain("apply_patch");
      expect(names).toContain("create_object");
      expect(names).toContain("delete_object");
      expect(names).toContain("get_feedback");
      expect(names).toContain("ask_user");
      expect(names).toContain("open_studio");
      expect(names).toContain("validate");
    });

    it("each tool has name, description, inputSchema, handler", () => {
      for (const tool of MCP_TOOLS) {
        expect(tool.name).toBeDefined();
        expect(tool.description).toBeDefined();
        expect(tool.inputSchema).toBeDefined();
        expect(typeof tool.handler).toBe("function");
      }
    });
  });

  describe("getMCPTool", () => {
    it("returns tool by name", () => {
      const tool = getMCPTool("get_scene");
      expect(tool).toBeDefined();
      expect(tool?.name).toBe("get_scene");
    });

    it("returns undefined for unknown tool", () => {
      const tool = getMCPTool("unknown_tool");
      expect(tool).toBeUndefined();
    });
  });

  describe("handleMCPRequest", () => {
    it("throws for unknown tool", async () => {
      await expect(handleMCPRequest("unknown", {}, context)).rejects.toThrow();
    });
  });

  describe("getSceneTool", () => {
    it("returns scene not found for missing scene", async () => {
      await expect(
        handleMCPRequest("get_scene", { objectIds: [] }, context)
      ).rejects.toThrow();
    });
  });

  describe("validateTool", () => {
    it("validates a valid scene", async () => {
      const scene = {
        version: 1,
        revision: 0,
        createdAt: "2026-11-02T22:38:00.000Z",
        updatedAt: "2026-11-02T22:38:00.000Z",
        screens: {},
        objects: {},
        screenOrder: [],
        metadata: { name: "Test", tags: [] },
      };
      const result = await handleMCPRequest("validate", { type: "scene", data: scene }, context);
      expect(result.valid).toBe(true);
    });

    it("rejects invalid scene", async () => {
      const result = await handleMCPRequest("validate", { type: "scene", data: { version: 2 } }, context);
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("validates a valid patch", async () => {
      const patch = {
        id: "o_01ARZ3NDEKTSV4RRFFQ69G5FAV",
        sceneId: "o_02ARZ3NDEKTSV4RRFFQ69G5FAV",
        baseRevision: 0,
        objectId: "o_01ARZ3NDEKTSV4RRFFQ69G5FAV",
        op: "set",
        path: "props.content",
        value: "Test",
        createdAt: "2026-11-02T22:38:00.000Z",
        status: "sent",
      };
      const result = await handleMCPRequest("validate", { type: "patch", data: patch }, context);
      expect(result.valid).toBe(true);
    });

    it("rejects invalid patch", async () => {
      const patch = {
        id: "o_01ARZ3NDEKTSV4RRFFQ69G5FAV",
        sceneId: "o_02ARZ3NDEKTSV4RRFFQ69G5FAV",
        baseRevision: 0,
        objectId: "o_01ARZ3NDEKTSV4RRFFQ69G5FAV",
        op: "invalid_op",
        path: "props.content",
        createdAt: "2026-11-02T22:38:00.000Z",
      };
      const result = await handleMCPRequest("validate", { type: "patch", data: patch }, context);
      expect(result.valid).toBe(false);
    });
  });

  describe("openStudioTool", () => {
    it("returns studio URL", async () => {
      // The real Studio server moved to the intent-design repo; run against
      // the bundled stub, which honors the same runtime.json contract.
      const prev = process.env.INTENT_STUDIO_ENTRY;
      process.env.INTENT_STUDIO_ENTRY = fileURLToPath(new URL("../fixtures/studio-stub.mjs", import.meta.url));
      try {
        const sceneId = "s_01ARZ3NDEKTSV4RRFFQ69G5FAV";
        const result = await handleMCPRequest("open_studio", { sceneId, userRequested: true }, context);
        expect(result.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#t=.+$/);
        expect(result.sessionId).toBeDefined();
        // A cold workspace install needs >23s to resolve the server; the
        // assertions are unchanged, only the wall-clock allowance is explicit.
      } finally {
        if (prev === undefined) delete process.env.INTENT_STUDIO_ENTRY;
        else process.env.INTENT_STUDIO_ENTRY = prev;
      }
    }, 120000);
  });

  describe("getFeedbackTool", () => {
    it("returns empty feedback for missing scene", async () => {
      const sceneId = "s_01ARZ3NDEKTSV4RRFFQ69G5FAV";
      // The preceding open_studio test starts a real server on testDir; do not share its interview lock.
      context = createMCPContext(testDir + "-feedback");
      const result = await handleMCPRequest("get_feedback", { sceneId }, context);
      expect(result.feedback).toEqual([]);
    }, 30000);
  });

  describe("askUserTool", () => {
    it("returns question structure", async () => {
      const result = await handleMCPRequest("ask_user", {
        questionId: "q1",
        kind: "choice",
        prompt: "Choose a layout",
        options: [
          { value: "a", label: "Option A" },
          { value: "b", label: "Option B" },
        ],
      }, context);
      expect(result.questionId).toBe("q1");
      expect(typeof result.renderedText).toBe("string");
      expect(result.renderedText).toContain("Choose a layout");
      expect(result.renderedText).toContain("Don't know, you choose");
      expect(result.renderedText).toContain("Skip");
      expect(typeof (result as { meterApplied?: { percent: number } }).meterApplied?.percent).toBe("number");
      expect((result as { delegated?: boolean }).delegated).toBe(false);
    });
  });

  describe("applyPatchTool", () => {
    it("throws not found for missing scene", async () => {
      const patch: Patch = {
        id: "o_01ARZ3NDEKTSV4RRFFQ69G5FAV",
        sceneId: "s_01ARZ3NDEKTSV4RRFFQ69G5FAV",
        baseRevision: 0,
        objectId: "o_02ARZ3NDEKTSV4RRFFQ69G5FAV",
        op: "set",
        path: "props.content",
        value: "Test",
        createdAt: "2026-11-02T22:38:00.000Z",
        status: "sent",
      };
      await expect(handleMCPRequest("apply_patch", { patch }, context)).rejects.toThrow("Scene not found");
    });
  });
});