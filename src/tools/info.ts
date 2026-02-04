/**
 * Note info tool - get metadata without content
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { NotFoundError, errorResponse, successResponse } from '../utils/errors.js';

export const getNoteInfoInputSchema = z.object({
  name: z.string().describe('Note name or path'),
});

export type GetNoteInfoInput = z.infer<typeof getNoteInfoInputSchema>;

export function createGetNoteInfoTool(vault: VaultManager) {
  return {
    name: 'get_note_info',
    config: {
      title: 'Get Note Info',
      description: 'Get note metadata without content (lightweight)',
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
    handler: async (params: GetNoteInfoInput) => {
      try {
        const validated = getNoteInfoInputSchema.parse(params);
        const notePath = await vault.resolveNotePath(validated.name);

        if (!notePath) {
          throw new NotFoundError(`Note "${validated.name}" not found`);
        }

        const info = await vault.getNoteInfo(notePath);

        return successResponse({
          path: info.path,
          title: info.title,
          created: info.created.toISOString(),
          modified: info.modified.toISOString(),
          size: info.size,
          metadata: info.metadata,
          tags: info.tags,
          linkCount: info.linkCount,
          backlinkCount: info.backlinkCount,
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
