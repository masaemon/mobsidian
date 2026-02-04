/**
 * Delete note tool
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { NotFoundError, errorResponse, successResponse } from '../utils/errors.js';

export const deleteNoteInputSchema = z.object({
  name: z.string().describe('Note name or path to delete'),
  confirm: z
    .boolean()
    .default(false)
    .describe('Confirmation flag (must be true to delete)'),
});

export type DeleteNoteInput = z.infer<typeof deleteNoteInputSchema>;

export function createDeleteNoteTool(vault: VaultManager) {
  return {
    name: 'delete_note',
    config: {
      title: 'Delete Note',
      description: 'Delete a note from the Obsidian vault',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: {
            type: 'string',
            description: 'Note name or path to delete',
          },
          confirm: {
            type: 'boolean',
            description: 'Confirmation flag (must be true to delete)',
            default: false,
          },
        },
        required: ['name'],
      },
    },
    handler: async (params: DeleteNoteInput) => {
      try {
        const validated = deleteNoteInputSchema.parse(params);
        const notePath = await vault.resolveNotePath(validated.name);

        if (!notePath) {
          throw new NotFoundError(`Note "${validated.name}" not found`);
        }

        if (!validated.confirm) {
          return successResponse({
            path: notePath,
            deleted: false,
            message: `Are you sure you want to delete "${notePath}"? Call again with confirm: true to proceed.`,
          });
        }

        await vault.deleteNote(notePath);

        return successResponse({
          path: notePath,
          deleted: true,
          message: 'Note deleted successfully',
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
