/**
 * Write tools - create and update notes
 */

import { z } from 'zod';
import type { VaultManager } from '../vault/index.js';
import { ConflictError, NotFoundError, errorResponse, successResponse } from '../utils/errors.js';

// Create note schema
export const createNoteInputSchema = z.object({
  name: z.string().describe('Note name or path (will create folders if needed)'),
  content: z.string().describe('Markdown content'),
  metadata: z.record(z.unknown()).optional().describe('Frontmatter metadata'),
  overwrite: z.boolean().default(false).describe('Overwrite if file exists'),
});

export type CreateNoteInput = z.infer<typeof createNoteInputSchema>;

// Update note schema
export const updateNoteInputSchema = z.object({
  name: z.string().describe('Note name or path to update'),
  content: z.string().optional().describe('New content (replaces existing)'),
  metadata: z.record(z.unknown()).optional().describe('Metadata to merge or replace'),
  appendContent: z.string().optional().describe('Content to append at the end'),
  replaceMetadata: z
    .boolean()
    .default(false)
    .describe('Replace metadata instead of merging'),
});

export type UpdateNoteInput = z.infer<typeof updateNoteInputSchema>;

export function createCreateNoteTool(vault: VaultManager) {
  return {
    name: 'create_note',
    config: {
      title: 'Create Note',
      description: 'Create a new note in the Obsidian vault',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: {
            type: 'string',
            description: 'Note name or path (will create folders if needed)',
          },
          content: {
            type: 'string',
            description: 'Markdown content',
          },
          metadata: {
            type: 'object',
            description: 'Frontmatter metadata',
          },
          overwrite: {
            type: 'boolean',
            description: 'Overwrite if file exists',
            default: false,
          },
        },
        required: ['name', 'content'],
      },
    },
    handler: async (params: CreateNoteInput) => {
      try {
        const validated = createNoteInputSchema.parse(params);

        // Ensure .md extension
        const notePath = validated.name.endsWith('.md')
          ? validated.name
          : `${validated.name}.md`;

        // Check if exists
        const exists = await vault.noteExists(notePath);
        if (exists && !validated.overwrite) {
          throw new ConflictError(
            `Note "${notePath}" already exists. Use overwrite: true to replace.`
          );
        }

        await vault.writeNote(
          notePath,
          validated.content,
          validated.metadata as Record<string, unknown> | undefined
        );

        return successResponse({
          path: notePath,
          created: !exists,
          message: exists ? 'Note overwritten' : 'Note created',
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}

export function createUpdateNoteTool(vault: VaultManager) {
  return {
    name: 'update_note',
    config: {
      title: 'Update Note',
      description: 'Update an existing note in the Obsidian vault',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: {
            type: 'string',
            description: 'Note name or path to update',
          },
          content: {
            type: 'string',
            description: 'New content (replaces existing)',
          },
          metadata: {
            type: 'object',
            description: 'Metadata to merge or replace',
          },
          appendContent: {
            type: 'string',
            description: 'Content to append at the end',
          },
          replaceMetadata: {
            type: 'boolean',
            description: 'Replace metadata instead of merging',
            default: false,
          },
        },
        required: ['name'],
      },
    },
    handler: async (params: UpdateNoteInput) => {
      try {
        const validated = updateNoteInputSchema.parse(params);
        const notePath = await vault.resolveNotePath(validated.name);

        if (!notePath) {
          throw new NotFoundError(`Note "${validated.name}" not found`);
        }

        await vault.updateNote(notePath, {
          content: validated.content,
          metadata: validated.metadata as Record<string, unknown> | undefined,
          appendContent: validated.appendContent,
          replaceMetadata: validated.replaceMetadata,
        });

        return successResponse({
          path: notePath,
          updated: true,
        });
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
