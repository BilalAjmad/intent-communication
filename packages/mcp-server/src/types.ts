import type { StoragePort, LockPort, CryptoPort } from "@intent/core";

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: unknown;
  handler: (input: unknown, context: MCPContext) => Promise<unknown>;
}

export interface MCPContext {
  projectRoot: string;
  storage: StoragePort;
  lockPort: LockPort;
  crypto: CryptoPort;
  /** Optional event hook (e.g. the HTTP layer broadcasts patch.changed to SSE clients). */
  notify?: (event: string, payload: unknown) => void;
}
