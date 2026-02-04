/**
 * Read note tool - read a note by name or path
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { NotFoundError, errorResponse, successResponse } from '../utils/errors.js';
import { extractUniqueTags } from '../parser/tags.js';

export const readNoteInputSchema = z.object({
  name: z.string().describe('Note name or path (with or without .md extension)'),
  includeMetadata: z
    .boolean()
    .default(true)
    .describe('Include frontmatter metadata in response'),
});

export type ReadNoteInput = z.infer<typeof readNoteInputSchema>;

export function createReadNoteTool(vault: VaultManager) {
  return {
    name: 'read_note',
    config: {
      title: 'Read Note',
      description: 'Read an Obsidian note by name or path',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: {
            type: 'string',
            description: 'Note name or path (with or without .md extension)',
          },
          includeMetadata: {
            type: 'boolean',
            description: 'Include frontmatter metadata in response',
            default: true,
          },
        },
        required: ['name'],
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    handler: async (params: ReadNoteInput) => {
      try {
        const validated = readNoteInputSchema.parse(params);
        const notePath = await vault.resolveNotePath(validated.name);

        if (!notePath) {
          // Try to find suggestions
          const searchResults = await vault.search({
            query: validated.name,
            limit: 3,
          });
          const suggestions = searchResults.map((r) => r.title);

          throw new NotFoundError(`Note "${validated.name}" not found`, suggestions);
        }

        const note = await vault.readNote(notePath);

        const response: Record<string, unknown> = {
          path: note.path,
          title: note.title,
          content: note.content,
          links: note.links.map((l) => l.target),
          tags: extractUniqueTags(note.content, note.metadata),
          modified: note.modified.toISOString(),
        };

        if (validated.includeMetadata) {
          response.metadata = note.metadata;
        }

        return successResponse(response);
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
