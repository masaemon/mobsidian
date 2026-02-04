/**
 * MCP Server for Obsidian Vault
 *
 * This module creates and configures the MCP server with all tools.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { VaultManager } from './vault/index.js';
import { errorResponse, successResponse, NotFoundError } from './utils/errors.js';
import { extractUniqueTags } from './parser/tags.js';

/**
 * Create and configure the MCP server
 */
export function createServer(vaultPath: string): {
  server: McpServer;
  vault: VaultManager;
} {
  const server = new McpServer({
    name: 'mobsidian',
    version: '1.0.0',
  });

  const vault = new VaultManager(vaultPath);

  // search tool
  server.tool(
    'search',
    'Search notes by keyword, tags, folder, and frontmatter',
    {
      query: z.string().optional().describe('Keyword to search in content'),
      tags: z.array(z.string()).optional().describe('Filter by tags (AND)'),
      folder: z.string().optional().describe('Filter by folder path'),
      frontmatter: z.record(z.string()).optional().describe('Filter by frontmatter'),
      limit: z.number().min(1).max(100).default(20).describe('Max results'),
    },
    async (params) => {
      try {
        const results = await vault.search({
          query: params.query,
          tags: params.tags,
          folder: params.folder,
          frontmatter: params.frontmatter,
          limit: params.limit,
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
    }
  );

  // read_note tool
  server.tool(
    'read_note',
    'Read an Obsidian note by name or path',
    {
      name: z.string().describe('Note name or path'),
      includeMetadata: z.boolean().default(true).describe('Include frontmatter'),
    },
    async (params) => {
      try {
        const notePath = await vault.resolveNotePath(params.name);
        if (!notePath) {
          const searchResults = await vault.search({ query: params.name, limit: 3 });
          throw new NotFoundError(
            `Note "${params.name}" not found`,
            searchResults.map((r) => r.title)
          );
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
        if (params.includeMetadata) {
          response.metadata = note.metadata;
        }
        return successResponse(response);
      } catch (error) {
        return errorResponse(error);
      }
    }
  );

  // create_note tool
  server.tool(
    'create_note',
    'Create a new note in the vault',
    {
      name: z.string().describe('Note name or path'),
      content: z.string().describe('Markdown content'),
      metadata: z.record(z.unknown()).optional().describe('Frontmatter'),
      overwrite: z.boolean().default(false).describe('Overwrite if exists'),
    },
    async (params) => {
      try {
        const notePath = params.name.endsWith('.md') ? params.name : `${params.name}.md`;
        const exists = await vault.noteExists(notePath);
        if (exists && !params.overwrite) {
          return errorResponse(new Error(`Note "${notePath}" exists. Use overwrite: true`));
        }
        await vault.writeNote(notePath, params.content, params.metadata as Record<string, unknown>);
        return successResponse({ path: notePath, created: !exists });
      } catch (error) {
        return errorResponse(error);
      }
    }
  );

  // update_note tool
  server.tool(
    'update_note',
    'Update an existing note',
    {
      name: z.string().describe('Note name or path'),
      content: z.string().optional().describe('New content'),
      metadata: z.record(z.unknown()).optional().describe('Metadata to merge'),
      appendContent: z.string().optional().describe('Content to append'),
      replaceMetadata: z.boolean().default(false).describe('Replace instead of merge'),
    },
    async (params) => {
      try {
        const notePath = await vault.resolveNotePath(params.name);
        if (!notePath) {
          throw new NotFoundError(`Note "${params.name}" not found`);
        }
        await vault.updateNote(notePath, {
          content: params.content,
          metadata: params.metadata as Record<string, unknown>,
          appendContent: params.appendContent,
          replaceMetadata: params.replaceMetadata,
        });
        return successResponse({ path: notePath, updated: true });
      } catch (error) {
        return errorResponse(error);
      }
    }
  );

  // delete_note tool
  server.tool(
    'delete_note',
    'Delete a note from the vault',
    {
      name: z.string().describe('Note name or path'),
      confirm: z.boolean().default(false).describe('Confirm deletion'),
    },
    async (params) => {
      try {
        const notePath = await vault.resolveNotePath(params.name);
        if (!notePath) {
          throw new NotFoundError(`Note "${params.name}" not found`);
        }
        if (!params.confirm) {
          return successResponse({
            path: notePath,
            deleted: false,
            message: `Delete "${notePath}"? Call with confirm: true`,
          });
        }
        await vault.deleteNote(notePath);
        return successResponse({ path: notePath, deleted: true });
      } catch (error) {
        return errorResponse(error);
      }
    }
  );

  // move_note tool
  server.tool(
    'move_note',
    'Move or rename a note',
    {
      source: z.string().describe('Source note'),
      destination: z.string().describe('Destination path'),
      updateLinks: z.boolean().default(true).describe('Update links in other notes'),
    },
    async (params) => {
      try {
        const sourcePath = await vault.resolveNotePath(params.source);
        if (!sourcePath) {
          throw new NotFoundError(`Source "${params.source}" not found`);
        }
        const destPath = params.destination.endsWith('.md')
          ? params.destination
          : `${params.destination}.md`;
        if (await vault.noteExists(destPath)) {
          return errorResponse(new Error(`Destination "${destPath}" exists`));
        }
        const updatedLinks = await vault.moveNote(sourcePath, destPath, params.updateLinks);
        return successResponse({ oldPath: sourcePath, newPath: destPath, updatedLinks });
      } catch (error) {
        return errorResponse(error);
      }
    }
  );

  // get_links tool
  server.tool(
    'get_links',
    'Get all links from a note',
    {
      name: z.string().describe('Note name or path'),
      includeEmbeds: z.boolean().default(true).describe('Include embeds'),
    },
    async (params) => {
      try {
        const notePath = await vault.resolveNotePath(params.name);
        if (!notePath) {
          throw new NotFoundError(`Note "${params.name}" not found`);
        }
        const note = await vault.readNote(notePath);
        let links = note.links;
        if (!params.includeEmbeds) {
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
    }
  );

  // get_backlinks tool
  server.tool(
    'get_backlinks',
    'Get notes that link to a specific note',
    {
      name: z.string().describe('Note name or path'),
    },
    async (params) => {
      try {
        const notePath = await vault.resolveNotePath(params.name);
        if (!notePath) {
          throw new NotFoundError(`Note "${params.name}" not found`);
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
    }
  );

  // list_tags tool
  server.tool(
    'list_tags',
    'List all tags in the vault',
    {
      folder: z.string().optional().describe('Filter to folder'),
      prefix: z.string().optional().describe('Filter by prefix'),
      includeCount: z.boolean().default(true).describe('Include counts'),
    },
    async (params) => {
      try {
        const tags = await vault.listTags({
          folder: params.folder,
          prefix: params.prefix,
        });
        return successResponse({
          tags: tags.map((t) => ({
            tag: t.tag,
            ...(params.includeCount ? { count: t.count, notes: t.notes } : {}),
          })),
          total: tags.length,
        });
      } catch (error) {
        return errorResponse(error);
      }
    }
  );

  // list_folders tool
  server.tool(
    'list_folders',
    'List folder structure',
    {
      path: z.string().default('/').describe('Starting path'),
      depth: z.number().default(-1).describe('Max depth (-1 unlimited)'),
      includeNoteCount: z.boolean().default(true).describe('Include note counts'),
    },
    async (params) => {
      try {
        const basePath = params.path === '/' ? '' : params.path;
        const tree = await vault.getFolderTree(basePath, params.depth);
        const formatNode = (node: typeof tree): Record<string, unknown> => {
          const result: Record<string, unknown> = { name: node.name, path: node.path };
          if (params.includeNoteCount) {
            result.noteCount = node.noteCount;
          }
          if (node.children.length > 0) {
            result.children = node.children.map(formatNode);
          }
          return result;
        };
        return successResponse({ tree: formatNode(tree) });
      } catch (error) {
        return errorResponse(error);
      }
    }
  );

  // get_note_info tool
  server.tool(
    'get_note_info',
    'Get note metadata without content',
    {
      name: z.string().describe('Note name or path'),
    },
    async (params) => {
      try {
        const notePath = await vault.resolveNotePath(params.name);
        if (!notePath) {
          throw new NotFoundError(`Note "${params.name}" not found`);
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
    }
  );

  // search_by_date tool
  server.tool(
    'search_by_date',
    'Search notes by date',
    {
      field: z.enum(['created', 'modified', 'frontmatter']).describe('Date field'),
      frontmatterKey: z.string().optional().describe('Frontmatter key'),
      from: z.string().optional().describe('Start date (ISO8601)'),
      to: z.string().optional().describe('End date (ISO8601)'),
      folder: z.string().optional().describe('Filter by folder'),
      limit: z.number().min(1).max(100).default(20).describe('Max results'),
    },
    async (params) => {
      try {
        if (params.field === 'frontmatter' && !params.frontmatterKey) {
          return errorResponse(new Error('frontmatterKey required'));
        }
        let fromDate: Date | undefined;
        let toDate: Date | undefined;
        if (params.from) {
          fromDate = new Date(params.from);
          if (isNaN(fromDate.getTime())) {
            return errorResponse(new Error(`Invalid from date: ${params.from}`));
          }
        }
        if (params.to) {
          toDate = new Date(params.to);
          if (isNaN(toDate.getTime())) {
            return errorResponse(new Error(`Invalid to date: ${params.to}`));
          }
          toDate.setHours(23, 59, 59, 999);
        }
        const results = await vault.searchByDate({
          field: params.field,
          frontmatterKey: params.frontmatterKey,
          from: fromDate,
          to: toDate,
          folder: params.folder,
          limit: params.limit,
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
    }
  );

  return { server, vault };
}
