/**
 * Move/rename note tool
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { NotFoundError, ConflictError, errorResponse, successResponse } from '../utils/errors.js';

export const moveNoteInputSchema = z.object({
  source: z.string().describe('Source note name or path'),
  destination: z.string().describe('Destination path (new name/location)'),
  updateLinks: z
    .boolean()
    .default(true)
    .describe('Update links in other notes pointing to this note'),
});

export type MoveNoteInput = z.infer<typeof moveNoteInputSchema>;

export function createMoveNoteTool(vault: VaultManager) {
  return {
    name: 'move_note',
    config: {
      title: 'Move Note',
      description: 'Move or rename a note in the Obsidian vault',
      inputSchema: {
        type: 'object' as const,
        properties: {
          source: {
            type: 'string',
            description: 'Source note name or path',
          },
          destination: {
            type: 'string',
            description: 'Destination path (new name/location)',
          },
          updateLinks: {
            type: 'boolean',
            description: 'Update links in other notes pointing to this note',
            default: true,
          },
        },
        required: ['source', 'destination'],
      },
    },
    handler: async (params: MoveNoteInput) => {
      try {
        const validated = moveNoteInputSchema.parse(params);

        // Resolve source path
        const sourcePath = await vault.resolveNotePath(validated.source);
        if (!sourcePath) {
          throw new NotFoundError(`Source note "${validated.source}" not found`);
        }

        // Ensure destination has .md extension
        const destPath = validated.destination.endsWith('.md')
          ? validated.destination
          : `${validated.destination}.md`;

        // Check if destination exists
        if (await vault.noteExists(destPath)) {
          throw new ConflictError(`Destination "${destPath}" already exists`);
        }

        // Move the note
        const updatedLinks = await vault.moveNote(
          sourcePath,
          destPath,
          validated.updateLinks
        );

        return successResponse({
          oldPath: sourcePath,
          newPath: destPath,
          updatedLinks,
          message: validated.updateLinks
            ? `Note moved and ${updatedLinks} link(s) updated`
            : 'Note moved (links not updated)',
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
