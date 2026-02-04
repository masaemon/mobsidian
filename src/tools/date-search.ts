/**
 * Date search tool - search notes by date
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { ValidationError, errorResponse, successResponse } from '../utils/errors.js';

export const searchByDateInputSchema = z.object({
  field: z
    .enum(['created', 'modified', 'frontmatter'])
    .describe('Date field to search'),
  frontmatterKey: z
    .string()
    .optional()
    .describe('Frontmatter key (required when field is "frontmatter")'),
  from: z.string().optional().describe('Start date (ISO8601 format, e.g., "2024-01-01")'),
  to: z.string().optional().describe('End date (ISO8601 format)'),
  folder: z.string().optional().describe('Filter by folder'),
  limit: z
    .number()
    .min(1)
    .max(100)
    .default(20)
    .describe('Maximum number of results'),
});

export type SearchByDateInput = z.infer<typeof searchByDateInputSchema>;

export function createSearchByDateTool(vault: VaultManager) {
  return {
    name: 'search_by_date',
    config: {
      title: 'Search by Date',
      description: 'Search notes by creation date, modification date, or frontmatter date field',
      inputSchema: {
        type: 'object' as const,
        properties: {
          field: {
            type: 'string',
            enum: ['created', 'modified', 'frontmatter'],
            description: 'Date field to search',
          },
          frontmatterKey: {
            type: 'string',
            description: 'Frontmatter key (required when field is "frontmatter")',
          },
          from: {
            type: 'string',
            description: 'Start date (ISO8601 format, e.g., "2024-01-01")',
          },
          to: {
            type: 'string',
            description: 'End date (ISO8601 format)',
          },
          folder: {
            type: 'string',
            description: 'Filter by folder',
          },
          limit: {
            type: 'number',
            description: 'Maximum number of results (default: 20, max: 100)',
            default: 20,
          },
        },
        required: ['field'],
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    handler: async (params: SearchByDateInput) => {
      try {
        const validated = searchByDateInputSchema.parse(params);

        // Validate frontmatterKey if field is 'frontmatter'
        if (validated.field === 'frontmatter' && !validated.frontmatterKey) {
          throw new ValidationError(
            'frontmatterKey is required when field is "frontmatter"'
          );
        }

        // Parse dates
        let fromDate: Date | undefined;
        let toDate: Date | undefined;

        if (validated.from) {
          fromDate = new Date(validated.from);
          if (isNaN(fromDate.getTime())) {
            throw new ValidationError(
              `Invalid from date: "${validated.from}". Use ISO8601 format (YYYY-MM-DD).`
            );
          }
        }

        if (validated.to) {
          toDate = new Date(validated.to);
          if (isNaN(toDate.getTime())) {
            throw new ValidationError(
              `Invalid to date: "${validated.to}". Use ISO8601 format (YYYY-MM-DD).`
            );
          }
          // Set to end of day
          toDate.setHours(23, 59, 59, 999);
        }

        const results = await vault.searchByDate({
          field: validated.field,
          frontmatterKey: validated.frontmatterKey,
          from: fromDate,
          to: toDate,
          folder: validated.folder,
          limit: validated.limit,
        });

        return successResponse({
          results: results.map((r) => ({
            path: r.path,
            title: r.title,
            date: r.date.toISOString(),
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
