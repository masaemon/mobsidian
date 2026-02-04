/**
 * Tags tool - list all tags in the vault
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { errorResponse, successResponse } from '../utils/errors.js';

export const listTagsInputSchema = z.object({
  folder: z.string().optional().describe('Filter to specific folder'),
  prefix: z.string().optional().describe('Filter tags by prefix'),
  includeCount: z
    .boolean()
    .default(true)
    .describe('Include usage count for each tag'),
});

export type ListTagsInput = z.infer<typeof listTagsInputSchema>;

export function createListTagsTool(vault: VaultManager) {
  return {
    name: 'list_tags',
    config: {
      title: 'List Tags',
      description: 'List all tags in the Obsidian vault',
      inputSchema: {
        type: 'object' as const,
        properties: {
          folder: {
            type: 'string',
            description: 'Filter to specific folder',
          },
          prefix: {
            type: 'string',
            description: 'Filter tags by prefix',
          },
          includeCount: {
            type: 'boolean',
            description: 'Include usage count for each tag',
            default: true,
          },
        },
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    handler: async (params: ListTagsInput) => {
      try {
        const validated = listTagsInputSchema.parse(params);

        const tags = await vault.listTags({
          folder: validated.folder,
          prefix: validated.prefix,
        });

        return successResponse({
          tags: tags.map((t) => ({
            tag: t.tag,
            ...(validated.includeCount ? { count: t.count, notes: t.notes } : {}),
          })),
          total: tags.length,
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
