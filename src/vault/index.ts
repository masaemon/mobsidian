/**
 * VaultManager - Main class for interacting with Obsidian vault
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import {
  scanVault,
  scanFolders,
  countNotesInFolder,
  fileExists,
  findNotesByName,
  getFileStats,
} from './scanner.js';
import {
  parseFrontmatter,
  serializeFrontmatter,
  mergeMetadata,
} from '../parser/frontmatter.js';
import { parseLinks, findLinksTo, replaceLinks } from '../parser/links.js';
import { parseTags, extractUniqueTags, hasAllTags } from '../parser/tags.js';
import type {
  ScanOptions,
  ScannedFile,
  NoteData,
  BacklinkInfo,
  FolderNode,
  SearchResult,
  SearchOptions,
  NoteInfo,
} from './types.js';

export class VaultManager {
  private vaultPath: string;
  private initialized = false;

  constructor(vaultPath: string) {
    this.vaultPath = path.resolve(vaultPath);
  }

  /**
   * Initialize the vault manager
   * Validates that the vault path exists and is a directory
   */
  async initialize(): Promise<void> {
    try {
      const stat = await fs.stat(this.vaultPath);
      if (!stat.isDirectory()) {
        throw new Error(`Vault path is not a directory: ${this.vaultPath}`);
      }
      this.initialized = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Vault path does not exist: ${this.vaultPath}`);
      }
      throw error;
    }
  }

  /**
   * Ensure the manager is initialized
   */
  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new Error('VaultManager not initialized. Call initialize() first.');
    }
  }

  /**
   * Validate a path to prevent path traversal attacks
   */
  private validatePath(relativePath: string): void {
    const normalized = path.normalize(relativePath);
    if (normalized.startsWith('..') || path.isAbsolute(normalized)) {
      throw new Error(`Invalid path: ${relativePath}`);
    }
  }

  /**
   * Get absolute path from relative vault path
   */
  private getAbsolutePath(relativePath: string): string {
    this.validatePath(relativePath);
    return path.join(this.vaultPath, relativePath);
  }

  /**
   * Resolve a note name to a path
   * Handles various formats: name, name.md, folder/name, etc.
   *
   * @param name - Note name or path
   * @returns Resolved path or null if not found
   */
  async resolveNotePath(name: string): Promise<string | null> {
    this.ensureInitialized();

    // Normalize the name
    const normalizedName = name.trim();
    if (!normalizedName) {
      return null;
    }

    // Add .md if not present
    const withExtension = normalizedName.endsWith('.md')
      ? normalizedName
      : `${normalizedName}.md`;

    // Try direct path first
    const directPath = this.getAbsolutePath(withExtension);
    if (await fileExists(directPath)) {
      return withExtension;
    }

    // Search for the file
    const matches = await findNotesByName(this.vaultPath, normalizedName);

    if (matches.length === 0) {
      return null;
    }

    if (matches.length === 1) {
      return matches[0]!;
    }

    // Multiple matches - return the one with shortest path (closest to root)
    // This mimics Obsidian's behavior
    return matches.sort((a, b) => a.length - b.length)[0]!;
  }

  /**
   * Read a note from the vault
   *
   * @param notePath - Path relative to vault root
   * @returns Parsed note data
   */
  async readNote(notePath: string): Promise<NoteData> {
    this.ensureInitialized();
    this.validatePath(notePath);

    const absolutePath = this.getAbsolutePath(notePath);
    const raw = await fs.readFile(absolutePath, 'utf-8');
    const stats = await getFileStats(absolutePath);

    const { content, metadata } = parseFrontmatter(raw);
    const links = parseLinks(content);
    const tags = parseTags(content, metadata);

    return {
      path: notePath,
      title: path.basename(notePath, '.md'),
      content,
      metadata,
      links,
      tags,
      modified: stats?.modified ?? new Date(),
      size: stats?.size ?? 0,
    };
  }

  /**
   * Write a note to the vault
   *
   * @param notePath - Path relative to vault root
   * @param content - Markdown content (without frontmatter)
   * @param metadata - Optional frontmatter metadata
   */
  async writeNote(
    notePath: string,
    content: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    this.ensureInitialized();
    this.validatePath(notePath);

    const absolutePath = this.getAbsolutePath(notePath);

    // Ensure parent directory exists
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });

    // Serialize content with frontmatter
    const fileContent = metadata ? serializeFrontmatter(content, metadata) : content;

    await fs.writeFile(absolutePath, fileContent, 'utf-8');
  }

  /**
   * Update an existing note
   *
   * @param notePath - Path relative to vault root
   * @param options - Update options
   */
  async updateNote(
    notePath: string,
    options: {
      content?: string;
      metadata?: Record<string, unknown>;
      appendContent?: string;
      replaceMetadata?: boolean;
    }
  ): Promise<void> {
    this.ensureInitialized();

    const note = await this.readNote(notePath);

    let newContent = options.content ?? note.content;
    if (options.appendContent) {
      newContent = note.content + '\n\n' + options.appendContent;
    }

    let newMetadata = note.metadata;
    if (options.metadata) {
      newMetadata = options.replaceMetadata
        ? options.metadata
        : mergeMetadata(note.metadata, options.metadata);
    }

    await this.writeNote(notePath, newContent, newMetadata);
  }

  /**
   * Delete a note from the vault
   *
   * @param notePath - Path relative to vault root
   */
  async deleteNote(notePath: string): Promise<void> {
    this.ensureInitialized();
    this.validatePath(notePath);

    const absolutePath = this.getAbsolutePath(notePath);
    await fs.unlink(absolutePath);
  }

  /**
   * Move/rename a note
   *
   * @param source - Current path
   * @param destination - New path
   * @param updateLinks - Whether to update links in other notes
   * @returns Number of links updated
   */
  async moveNote(source: string, destination: string, updateLinks = true): Promise<number> {
    this.ensureInitialized();
    this.validatePath(source);
    this.validatePath(destination);

    const srcPath = this.getAbsolutePath(source);
    const destPath = this.getAbsolutePath(destination);

    // Ensure destination directory exists
    await fs.mkdir(path.dirname(destPath), { recursive: true });

    // Move the file
    await fs.rename(srcPath, destPath);

    // Update links if requested
    if (updateLinks) {
      const oldName = path.basename(source, '.md');
      const newName = path.basename(destination, '.md');
      return await this.updateLinksToNote(oldName, newName);
    }

    return 0;
  }

  /**
   * Update all links pointing to a note
   */
  private async updateLinksToNote(oldTarget: string, newTarget: string): Promise<number> {
    let updatedCount = 0;

    const files = await scanVault(this.vaultPath);

    for (const file of files) {
      const note = await this.readNote(file.path);
      const hasLink = note.links.some(
        (link) => link.target.toLowerCase() === oldTarget.toLowerCase()
      );

      if (hasLink) {
        const raw = await fs.readFile(file.absolutePath, 'utf-8');
        const { metadata } = parseFrontmatter(raw);
        const updated = replaceLinks(note.content, oldTarget, newTarget);

        if (updated !== note.content) {
          await this.writeNote(file.path, updated, metadata);
          updatedCount++;
        }
      }
    }

    return updatedCount;
  }

  /**
   * Find all backlinks to a note
   *
   * @param targetNote - Note name or path
   * @returns Array of backlink info
   */
  async findBacklinks(targetNote: string): Promise<BacklinkInfo[]> {
    this.ensureInitialized();

    const targetName = path.basename(targetNote, '.md');
    const backlinks: BacklinkInfo[] = [];

    const files = await scanVault(this.vaultPath);

    for (const file of files) {
      // Skip the target note itself
      if (path.basename(file.path, '.md').toLowerCase() === targetName.toLowerCase()) {
        continue;
      }

      try {
        const content = await fs.readFile(file.absolutePath, 'utf-8');
        const { content: bodyContent } = parseFrontmatter(content);
        const linksTo = findLinksTo(bodyContent, targetName);

        for (const { link, context } of linksTo) {
          backlinks.push({
            source: file.path,
            context,
            line: link.line,
          });
        }
      } catch {
        // Skip files that can't be read
        continue;
      }
    }

    return backlinks;
  }

  /**
   * Scan the vault for files
   */
  async scan(options?: ScanOptions): Promise<ScannedFile[]> {
    this.ensureInitialized();
    return scanVault(this.vaultPath, options);
  }

  /**
   * Search notes in the vault
   */
  async search(options: SearchOptions): Promise<SearchResult[]> {
    this.ensureInitialized();

    const files = await scanVault(this.vaultPath, { folder: options.folder });
    const results: SearchResult[] = [];

    for (const file of files) {
      try {
        const note = await this.readNote(file.path);

        // Filter by tags
        if (options.tags && options.tags.length > 0) {
          if (!hasAllTags(note.content, note.metadata, options.tags)) {
            continue;
          }
        }

        // Filter by frontmatter
        if (options.frontmatter) {
          let match = true;
          for (const [key, value] of Object.entries(options.frontmatter)) {
            if (String(note.metadata[key]).toLowerCase() !== value.toLowerCase()) {
              match = false;
              break;
            }
          }
          if (!match) {
            continue;
          }
        }

        // Calculate score and snippet
        let score = 0;
        let snippet: string | undefined;

        if (options.query) {
          const queryLower = options.query.toLowerCase();
          const contentLower = note.content.toLowerCase();
          const titleLower = note.title.toLowerCase();

          // Title match is weighted higher
          if (titleLower.includes(queryLower)) {
            score += 10;
          }

          // Content match
          const contentIndex = contentLower.indexOf(queryLower);
          if (contentIndex !== -1) {
            score += 5;

            // Generate snippet
            const start = Math.max(0, contentIndex - 50);
            const end = Math.min(note.content.length, contentIndex + options.query.length + 50);
            snippet = (start > 0 ? '...' : '') +
              note.content.slice(start, end).trim() +
              (end < note.content.length ? '...' : '');
          }

          // No match at all
          if (score === 0) {
            continue;
          }
        } else {
          // No query, all files match with base score
          score = 1;
        }

        results.push({
          path: file.path,
          title: note.title,
          snippet,
          tags: extractUniqueTags(note.content, note.metadata),
          modified: file.stats.modified,
          score,
        });
      } catch {
        // Skip files that can't be read
        continue;
      }
    }

    // Sort by score (descending), then by modified date (descending)
    results.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return b.modified.getTime() - a.modified.getTime();
    });

    // Apply limit
    const limit = options.limit ?? 20;
    return results.slice(0, limit);
  }

  /**
   * Get folder structure as a tree
   */
  async getFolderTree(basePath = '', depth = -1): Promise<FolderNode> {
    this.ensureInitialized();

    const buildTree = async (currentPath: string, currentDepth: number): Promise<FolderNode> => {
      const name = currentPath ? path.basename(currentPath) : this.vaultPath.split(path.sep).pop() || 'vault';
      const noteCount = await countNotesInFolder(this.vaultPath, currentPath);

      const children: FolderNode[] = [];

      if (depth === -1 || currentDepth < depth) {
        const folders = await scanFolders(this.vaultPath, currentPath);

        // Get immediate children only
        const immediateChildren = folders.filter((f) => {
          const relativeToCurrent = currentPath ? f.slice(currentPath.length + 1) : f;
          return !relativeToCurrent.includes('/');
        });

        for (const folder of immediateChildren) {
          const childNode = await buildTree(folder, currentDepth + 1);
          children.push(childNode);
        }
      }

      return {
        name,
        path: currentPath || '/',
        noteCount,
        children,
      };
    };

    return buildTree(basePath, 0);
  }

  /**
   * Get note info (metadata only, no content)
   */
  async getNoteInfo(notePath: string): Promise<NoteInfo> {
    this.ensureInitialized();

    const note = await this.readNote(notePath);
    const backlinks = await this.findBacklinks(notePath);

    const stats = await getFileStats(this.getAbsolutePath(notePath));

    return {
      path: note.path,
      title: note.title,
      created: stats?.created ?? new Date(),
      modified: note.modified,
      size: note.size,
      metadata: note.metadata,
      tags: extractUniqueTags(note.content, note.metadata),
      linkCount: note.links.length,
      backlinkCount: backlinks.length,
    };
  }

  /**
   * List all tags in the vault
   */
  async listTags(options: { folder?: string; prefix?: string } = {}): Promise<
    Array<{ tag: string; count: number; notes: string[] }>
  > {
    this.ensureInitialized();

    const tagMap = new Map<string, Set<string>>();
    const files = await scanVault(this.vaultPath, { folder: options.folder });

    for (const file of files) {
      try {
        const note = await this.readNote(file.path);
        const tags = extractUniqueTags(note.content, note.metadata);

        for (const tag of tags) {
          // Filter by prefix if specified
          if (options.prefix && !tag.toLowerCase().startsWith(options.prefix.toLowerCase())) {
            continue;
          }

          if (!tagMap.has(tag)) {
            tagMap.set(tag, new Set());
          }
          tagMap.get(tag)!.add(file.path);
        }
      } catch {
        continue;
      }
    }

    // Convert to array and sort by count
    const result = Array.from(tagMap.entries()).map(([tag, notes]) => ({
      tag,
      count: notes.size,
      notes: Array.from(notes).slice(0, 10), // Limit to 10 notes per tag
    }));

    result.sort((a, b) => b.count - a.count);

    return result;
  }

  /**
   * Search notes by date
   */
  async searchByDate(options: {
    field: 'created' | 'modified' | 'frontmatter';
    frontmatterKey?: string;
    from?: Date;
    to?: Date;
    folder?: string;
    limit?: number;
  }): Promise<Array<{ path: string; title: string; date: Date; modified: Date }>> {
    this.ensureInitialized();

    const files = await scanVault(this.vaultPath, { folder: options.folder });
    const results: Array<{ path: string; title: string; date: Date; modified: Date }> = [];

    for (const file of files) {
      try {
        let date: Date;

        if (options.field === 'created') {
          date = file.stats.created;
        } else if (options.field === 'modified') {
          date = file.stats.modified;
        } else {
          // Frontmatter field
          const note = await this.readNote(file.path);
          const fieldValue = note.metadata[options.frontmatterKey!];
          if (!fieldValue) {
            continue;
          }
          date = new Date(String(fieldValue));
          if (isNaN(date.getTime())) {
            continue;
          }
        }

        // Filter by date range
        if (options.from && date < options.from) {
          continue;
        }
        if (options.to && date > options.to) {
          continue;
        }

        results.push({
          path: file.path,
          title: path.basename(file.path, '.md'),
          date,
          modified: file.stats.modified,
        });
      } catch {
        continue;
      }
    }

    // Sort by date (descending)
    results.sort((a, b) => b.date.getTime() - a.date.getTime());

    // Apply limit
    const limit = options.limit ?? 20;
    return results.slice(0, limit);
  }

  /**
   * Check if a note exists
   */
  async noteExists(name: string): Promise<boolean> {
    const resolved = await this.resolveNotePath(name);
    return resolved !== null;
  }

  /**
   * Get the vault path
   */
  getVaultPath(): string {
    return this.vaultPath;
  }
}

// Re-export types
export * from './types.js';
