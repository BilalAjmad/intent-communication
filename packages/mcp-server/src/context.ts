import { createFileStoragePort, createFileLockPort, createNodeCryptoPort } from "@intent/adapters-node";
import type { MCPContext } from "./types.js";

export function createMCPContext(projectRoot: string): MCPContext {
  const storage = createFileStoragePort(projectRoot);
  const lockPort = createFileLockPort(projectRoot);
  const crypto = createNodeCryptoPort();
  return { projectRoot, storage, lockPort, crypto };
}
