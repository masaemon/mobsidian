#!/usr/bin/env node
/**
 * mobsidian - MCP Server for Obsidian Vault
 *
 * This is the main entry point for the mobsidian MCP server.
 * It reads the VAULT_PATH environment variable and starts the server.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';

async function main(): Promise<void> {
  // Get vault path from environment
  const vaultPath = process.env.VAULT_PATH;

  if (!vaultPath) {
    console.error('Error: VAULT_PATH environment variable is required');
    console.error('');
    console.error('Usage:');
    console.error('  VAULT_PATH=/path/to/vault mobsidian');
    console.error('');
    console.error('Or in Claude Code config:');
    console.error('  {');
    console.error('    "mcpServers": {');
    console.error('      "mobsidian": {');
    console.error('        "command": "mobsidian",');
    console.error('        "env": {');
    console.error('          "VAULT_PATH": "/path/to/your/vault"');
    console.error('        }');
    console.error('      }');
    console.error('    }');
    console.error('  }');
    process.exit(1);
  }

  try {
    // Create server and vault manager
    const { server, vault } = createServer(vaultPath);

    // Initialize vault (verify path exists)
    await vault.initialize();

    // Create stdio transport
    const transport = new StdioServerTransport();

    // Connect server to transport
    await server.connect(transport);

    // Log startup (to stderr so it doesn't interfere with MCP protocol)
    console.error(`mobsidian: Connected to vault at ${vaultPath}`);
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

// Run the server
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
