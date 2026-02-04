/**
 * Frontmatter (YAML) parser for Obsidian notes
 * Uses gray-matter for YAML parsing
 */

import matter from 'gray-matter';

export interface ParsedNote {
  /** Markdown content without frontmatter */
  content: string;
  /** Frontmatter data as key-value pairs */
  metadata: Record<string, unknown>;
  /** Whether the frontmatter is empty */
  isEmpty: boolean;
  /** Raw frontmatter string (if any) */
  rawFrontmatter?: string;
}

/**
 * Parse frontmatter from raw markdown content
 *
 * @param raw - Raw markdown content (may include frontmatter)
 * @returns Parsed note with content and metadata separated
 *
 * @example
 * ```typescript
 * const result = parseFrontmatter(`---
 * tags: [a, b]
 * ---
 * # Title
 * Content here`);
 *
 * // result.content = "# Title\nContent here"
 * // result.metadata = { tags: ['a', 'b'] }
 * ```
 */
export function parseFrontmatter(raw: string): ParsedNote {
  try {
    const { content, data, matter: rawFrontmatter } = matter(raw);

    return {
      content: content.trim(),
      metadata: data as Record<string, unknown>,
      isEmpty: Object.keys(data).length === 0,
      rawFrontmatter: rawFrontmatter || undefined,
    };
  } catch (error) {
    // If parsing fails, return content as-is with empty metadata
    return {
      content: raw.trim(),
      metadata: {},
      isEmpty: true,
    };
  }
}

/**
 * Serialize content and metadata back to markdown with frontmatter
 *
 * @param content - Markdown content (without frontmatter)
 * @param metadata - Frontmatter data to include
 * @returns Complete markdown string with frontmatter
 *
 * @example
 * ```typescript
 * const result = serializeFrontmatter("# Title\nContent", { tags: ['a', 'b'] });
 * // result = "---\ntags:\n  - a\n  - b\n---\n# Title\nContent"
 * ```
 */
export function serializeFrontmatter(
  content: string,
  metadata: Record<string, unknown>
): string {
  // If no metadata, return content without frontmatter
  if (Object.keys(metadata).length === 0) {
    return content;
  }

  return matter.stringify(content, metadata);
}

/**
 * Merge new metadata with existing metadata
 *
 * @param existing - Existing metadata
 * @param updates - New metadata to merge
 * @param replace - If true, replace instead of merge
 * @returns Merged metadata
 */
export function mergeMetadata(
  existing: Record<string, unknown>,
  updates: Record<string, unknown>,
  replace = false
): Record<string, unknown> {
  if (replace) {
    return { ...updates };
  }

  // Deep merge for objects, replace for primitives and arrays
  const result: Record<string, unknown> = { ...existing };

  for (const [key, value] of Object.entries(updates)) {
    if (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value) &&
      typeof result[key] === 'object' &&
      result[key] !== null &&
      !Array.isArray(result[key])
    ) {
      // Recursively merge objects
      result[key] = mergeMetadata(
        result[key] as Record<string, unknown>,
        value as Record<string, unknown>
      );
    } else {
      // Replace value
      result[key] = value;
    }
  }

  return result;
}

/**
 * Extract specific fields from metadata
 *
 * @param metadata - Full metadata object
 * @param fields - Fields to extract
 * @returns Object with only the specified fields
 */
export function extractMetadataFields(
  metadata: Record<string, unknown>,
  fields: string[]
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const field of fields) {
    if (field in metadata) {
      result[field] = metadata[field];
    }
  }

  return result;
}
