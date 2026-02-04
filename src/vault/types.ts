/**
 * Type definitions for Vault layer
 */

import type { ObsidianLink } from '../parser/links.js';
import type { TagInfo } from '../parser/tags.js';

/**
 * Options for scanning the vault
 */
export interface ScanOptions {
  /** Glob pattern for files */
  pattern?: string;
  /** Patterns to ignore */
  ignore?: string[];
  /** Specific folder to scan */
  folder?: string;
  /** Include file stats */
  includeStats?: boolean;
}

/**
 * Result of scanning a file
 */
export interface ScannedFile {
  /** Path relative to vault root */
  path: string;
  /** Absolute path on filesystem */
  absolutePath: string;
  /** File statistics */
  stats: {
    created: Date;
    modified: Date;
    size: number;
  };
}

/**
 * Parsed note data
 */
export interface NoteData {
  path: string;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
  links: ObsidianLink[];
  tags: TagInfo[];
  modified: Date;
  size: number;
}

/**
 * Backlink information
 */
export interface BacklinkInfo {
  source: string;
  context: string;
  line: number;
}

/**
 * Folder tree node
 */
export interface FolderNode {
  name: string;
  path: string;
  noteCount: number;
  children: FolderNode[];
}

/**
 * Search result item
 */
export interface SearchResult {
  path: string;
  title: string;
  snippet?: string;
  tags: string[];
  modified: Date;
  score: number;
}

/**
 * Search options
 */
export interface SearchOptions {
  query?: string;
  tags?: string[];
  folder?: string;
  frontmatter?: Record<string, string>;
  limit?: number;
}

/**
 * Note info (metadata only)
 */
export interface NoteInfo {
  path: string;
  title: string;
  created: Date;
  modified: Date;
  size: number;
  metadata: Record<string, unknown>;
  tags: string[];
  linkCount: number;
  backlinkCount: number;
}
