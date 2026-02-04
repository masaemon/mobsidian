/**
 * Folders tool - list folder structure
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { errorResponse, successResponse } from '../utils/errors.js';

export const listFoldersInputSchema = z.object({
  path: z.string().default('/').describe('Starting path'),
  depth: z
    .number()
    .default(-1)
    .describe('Maximum depth (-1 for unlimited)'),
  includeNoteCount: z
    .boolean()
    .default(true)
    .describe('Include note count for each folder'),
});

export type ListFoldersInput = z.infer<typeof listFoldersInputSchema>;

export function createListFoldersTool(vault: VaultManager) {
  return {
    name: 'list_folders',
    config: {
      title: 'List Folders',
      description: 'List folder structure in the Obsidian vault',
      inputSchema: {
        type: 'object' as const,
        properties: {
          path: {
            type: 'string',
            description: 'Starting path',
            default: '/',
          },
          depth: {
            type: 'number',
            description: 'Maximum depth (-1 for unlimited)',
            default: -1,
          },
          includeNoteCount: {
            type: 'boolean',
            description: 'Include note count for each folder',
            default: true,
          },
        },
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    handler: async (params: ListFoldersInput) => {
      try {
        const validated = listFoldersInputSchema.parse(params);
        const basePath = validated.path === '/' ? '' : validated.path;

        const tree = await vault.getFolderTree(basePath, validated.depth);

        // Optionally remove note counts
        const formatNode = (
          node: typeof tree
        ): Record<string, unknown> => {
          const result: Record<string, unknown> = {
            name: node.name,
            path: node.path,
          };

          if (validated.includeNoteCount) {
            result.noteCount = node.noteCount;
          }

          if (node.children.length > 0) {
            result.children = node.children.map(formatNode);
          }

          return result;
        };

        return successResponse({
          tree: formatNode(tree),
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
