/**
 * Search tool - search notes by keyword, tags, and metadata
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { errorResponse, successResponse } from '../utils/errors.js';

export const searchInputSchema = z.object({
  query: z.string().optional().describe('Keyword to search in content'),
  tags: z.array(z.string()).optional().describe('Filter by tags (AND condition, without #)'),
  folder: z.string().optional().describe('Filter by folder path'),
  frontmatter: z
    .record(z.string())
    .optional()
    .describe('Filter by frontmatter fields'),
  limit: z
    .number()
    .min(1)
    .max(100)
    .default(20)
    .describe('Maximum number of results'),
});

export type SearchInput = z.infer<typeof searchInputSchema>;

export function createSearchTool(vault: VaultManager) {
  return {
    name: 'search',
    config: {
      title: 'Search Notes',
      description:
        'Search notes in the Obsidian vault by keyword, tags, folder, and frontmatter metadata',
      inputSchema: {
        type: 'object' as const,
        properties: {
          query: {
            type: 'string',
            description: 'Keyword to search in note content',
          },
          tags: {
            type: 'array',
            items: { type: 'string' },
            description: 'Filter by tags (AND condition, without #)',
          },
          folder: {
            type: 'string',
            description: 'Filter by folder path',
          },
          frontmatter: {
            type: 'object',
            additionalProperties: { type: 'string' },
            description: 'Filter by frontmatter fields (key-value pairs)',
          },
          limit: {
            type: 'number',
            description: 'Maximum number of results (default: 20, max: 100)',
            default: 20,
          },
        },
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    handler: async (params: SearchInput) => {
      try {
        const validated = searchInputSchema.parse(params);
        const results = await vault.search({
          query: validated.query,
          tags: validated.tags,
          folder: validated.folder,
          frontmatter: validated.frontmatter,
          limit: validated.limit,
        });

        return successResponse({
          results: results.map((r) => ({
            path: r.path,
            title: r.title,
            snippet: r.snippet,
            tags: r.tags,
            modified: r.modified.toISOString(),
          })),
          total: results.length,
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
