/**
 * Link tools - get links and backlinks
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { NotFoundError, errorResponse, successResponse } from '../utils/errors.js';

// Get links schema
export const getLinksInputSchema = z.object({
  name: z.string().describe('Note name or path'),
  includeEmbeds: z
    .boolean()
    .default(true)
    .describe('Include embedded links (![[...]])'),
});

export type GetLinksInput = z.infer<typeof getLinksInputSchema>;

// Get backlinks schema
export const getBacklinksInputSchema = z.object({
  name: z.string().describe('Note name or path'),
});

export type GetBacklinksInput = z.infer<typeof getBacklinksInputSchema>;

export function createGetLinksTool(vault: VaultManager) {
  return {
    name: 'get_links',
    config: {
      title: 'Get Links',
      description: 'Get all links from a note',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: {
            type: 'string',
            description: 'Note name or path',
          },
          includeEmbeds: {
            type: 'boolean',
            description: 'Include embedded links (![[...]])',
            default: true,
          },
        },
        required: ['name'],
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    handler: async (params: GetLinksInput) => {
      try {
        const validated = getLinksInputSchema.parse(params);
        const notePath = await vault.resolveNotePath(validated.name);

        if (!notePath) {
          throw new NotFoundError(`Note "${validated.name}" not found`);
        }

        const note = await vault.readNote(notePath);

        let links = note.links;
        if (!validated.includeEmbeds) {
          links = links.filter((l) => !l.isEmbed);
        }

        return successResponse({
          source: notePath,
          links: links.map((l) => ({
            target: l.target,
            alias: l.alias,
            type: l.isEmbed ? 'embed' : 'link',
            heading: l.heading,
            blockId: l.blockId,
            line: l.line,
          })),
          count: links.length,
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}

export function createGetBacklinksTool(vault: VaultManager) {
  return {
    name: 'get_backlinks',
    config: {
      title: 'Get Backlinks',
      description: 'Get all notes that link to a specific note',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: {
            type: 'string',
            description: 'Note name or path',
          },
        },
        required: ['name'],
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    handler: async (params: GetBacklinksInput) => {
      try {
        const validated = getBacklinksInputSchema.parse(params);
        const notePath = await vault.resolveNotePath(validated.name);

        if (!notePath) {
          throw new NotFoundError(`Note "${validated.name}" not found`);
        }

        const backlinks = await vault.findBacklinks(notePath);

        return successResponse({
          target: notePath,
          backlinks: backlinks.map((b) => ({
            source: b.source,
            context: b.context,
            line: b.line,
          })),
          count: backlinks.length,
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
