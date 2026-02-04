/**
 * File scanner for Obsidian vault
 * Uses fast-glob for efficient file discovery
 */

import fg from 'fast-glob';
import * as fs from 'fs/promises';
import * as path from 'path';
import type { ScanOptions, ScannedFile } from './types.js';

/** Default patterns to ignore */
const DEFAULT_IGNORE = [
  '.obsidian/**',
  '.trash/**',
  '.git/**',
  'node_modules/**',
];

/**
 * Scan the vault for markdown files
 *
 * @param vaultPath - Absolute path to the vault root
 * @param options - Scan options
 * @returns Array of scanned files
 */
export async function scanVault(
  vaultPath: string,
  options: ScanOptions = {}
): Promise<ScannedFile[]> {
  const pattern = options.pattern ?? '**/*.md';
  const baseDir = options.folder ? path.join(vaultPath, options.folder) : vaultPath;

  // Verify directory exists
  try {
    const stat = await fs.stat(baseDir);
    if (!stat.isDirectory()) {
      throw new Error(`Not a directory: ${baseDir}`);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return []; // Return empty array if folder doesn't exist
    }
    throw error;
  }

  const ignorePatterns = [...DEFAULT_IGNORE, ...(options.ignore ?? [])];

  const entries = await fg(pattern, {
    cwd: baseDir,
    ignore: ignorePatterns,
    absolute: false,
    dot: false,
    onlyFiles: true,
    stats: true,
  });

  const files: ScannedFile[] = [];

  for (const entry of entries) {
    // fast-glob returns Entry objects when stats: true
    const entryPath = typeof entry === 'string' ? entry : entry.path;
    const relativePath = options.folder ? path.join(options.folder, entryPath) : entryPath;
    const absolutePath = path.join(vaultPath, relativePath);

    // Get stats if not already included
    let stats: { created: Date; modified: Date; size: number };

    if (typeof entry !== 'string' && entry.stats) {
      stats = {
        created: entry.stats.birthtime,
        modified: entry.stats.mtime,
        size: entry.stats.size,
      };
    } else {
      const fileStat = await fs.stat(absolutePath);
      stats = {
        created: fileStat.birthtime,
        modified: fileStat.mtime,
        size: fileStat.size,
      };
    }

    files.push({
      path: relativePath,
      absolutePath,
      stats,
    });
  }

  return files;
}

/**
 * Scan for folders in the vault
 *
 * @param vaultPath - Absolute path to the vault root
 * @param basePath - Relative path to start from
 * @returns Array of folder paths
 */
export async function scanFolders(vaultPath: string, basePath = ''): Promise<string[]> {
  const fullPath = basePath ? path.join(vaultPath, basePath) : vaultPath;

  const entries = await fg('**/', {
    cwd: fullPath,
    ignore: DEFAULT_IGNORE,
    onlyDirectories: true,
    deep: Infinity,
  });

  return entries.map((entry) => (basePath ? path.join(basePath, entry) : entry));
}

/**
 * Count notes in a folder (non-recursive)
 *
 * @param vaultPath - Absolute path to the vault root
 * @param folderPath - Relative path to the folder
 * @returns Number of markdown files
 */
export async function countNotesInFolder(vaultPath: string, folderPath: string): Promise<number> {
  const fullPath = path.join(vaultPath, folderPath);

  try {
    const entries = await fg('*.md', {
      cwd: fullPath,
      onlyFiles: true,
    });
    return entries.length;
  } catch {
    return 0;
  }
}

/**
 * Check if a file exists
 *
 * @param filePath - Absolute path to the file
 * @returns true if file exists
 */
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get file stats
 *
 * @param filePath - Absolute path to the file
 * @returns File stats or null if not found
 */
export async function getFileStats(
  filePath: string
): Promise<{ created: Date; modified: Date; size: number } | null> {
  try {
    const stats = await fs.stat(filePath);
    return {
      created: stats.birthtime,
      modified: stats.mtime,
      size: stats.size,
    };
  } catch {
    return null;
  }
}

/**
 * Find files matching a note name
 * Handles cases where multiple files have the same name in different folders
 *
 * @param vaultPath - Absolute path to the vault root
 * @param noteName - Note name (with or without .md extension)
 * @returns Array of matching file paths (relative to vault)
 */
export async function findNotesByName(vaultPath: string, noteName: string): Promise<string[]> {
  // Normalize the name
  const baseName = noteName.endsWith('.md') ? noteName : `${noteName}.md`;
  const nameWithoutExt = baseName.replace(/\.md$/, '');

  // First try exact path match
  const exactPath = path.join(vaultPath, baseName);
  if (await fileExists(exactPath)) {
    return [baseName];
  }

  // Search for files with matching name
  const pattern = `**/${nameWithoutExt}.md`;
  const matches = await fg(pattern, {
    cwd: vaultPath,
    ignore: DEFAULT_IGNORE,
  });

  // Also search in case the noteName includes a partial path
  if (noteName.includes('/')) {
    const partialPattern = noteName.endsWith('.md') ? `**/${noteName}` : `**/${noteName}.md`;
    const partialMatches = await fg(partialPattern, {
      cwd: vaultPath,
      ignore: DEFAULT_IGNORE,
    });

    // Merge and dedupe
    const allMatches = new Set([...matches, ...partialMatches]);
    return Array.from(allMatches);
  }

  return matches;
}
