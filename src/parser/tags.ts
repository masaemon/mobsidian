/**
 * Tag parser for Obsidian notes
 * Supports frontmatter tags and inline #tags
 */

export interface TagInfo {
  /** Tag name without # */
  tag: string;
  /** Source of the tag */
  source: 'frontmatter' | 'inline';
  /** Position in content (for inline tags) */
  position?: number;
  /** Line number (1-indexed, for inline tags) */
  line?: number;
}

/**
 * Regular expression for inline tags
 * Matches #tag but not in code blocks or URLs
 * Supports nested tags like #parent/child
 */
const INLINE_TAG_REGEX = /(?:^|[\s,;])#([a-zA-Z\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF][a-zA-Z0-9\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF_/-]*)/g;

/**
 * Parse all tags from content and metadata
 *
 * @param content - Markdown content (without frontmatter)
 * @param metadata - Parsed frontmatter metadata
 * @returns Array of parsed tags
 *
 * @example
 * ```typescript
 * const tags = parseTags("Content #idea #project/work", { tags: ['important'] });
 * // Returns tags from both sources
 * ```
 */
export function parseTags(content: string, metadata: Record<string, unknown>): TagInfo[] {
  const tags: TagInfo[] = [];

  // Parse frontmatter tags
  if (metadata.tags) {
    const fmTags = normalizeFrontmatterTags(metadata.tags);
    for (const tag of fmTags) {
      tags.push({
        tag: normalizeTagName(tag),
        source: 'frontmatter',
      });
    }
  }

  // Parse inline tags
  const inlineTags = parseInlineTags(content);
  tags.push(...inlineTags);

  return tags;
}

/**
 * Parse only inline tags from content
 *
 * @param content - Markdown content
 * @returns Array of inline tags with positions
 */
export function parseInlineTags(content: string): TagInfo[] {
  const tags: TagInfo[] = [];
  const lines = content.split('\n');

  // Build line number lookup
  const lineStarts: number[] = [0];
  for (let i = 0; i < lines.length - 1; i++) {
    lineStarts.push(lineStarts[i]! + lines[i]!.length + 1);
  }

  const getLineNumber = (position: number): number => {
    for (let i = lineStarts.length - 1; i >= 0; i--) {
      if (lineStarts[i]! <= position) {
        return i + 1;
      }
    }
    return 1;
  };

  // Skip code blocks
  const contentWithoutCode = removeCodeBlocks(content);

  let match: RegExpExecArray | null;
  INLINE_TAG_REGEX.lastIndex = 0;

  while ((match = INLINE_TAG_REGEX.exec(contentWithoutCode)) !== null) {
    const tagName = match[1];
    if (tagName) {
      tags.push({
        tag: normalizeTagName(tagName),
        source: 'inline',
        position: match.index,
        line: getLineNumber(match.index),
      });
    }
  }

  return tags;
}

/**
 * Normalize frontmatter tags to array
 * Handles: string, string[], comma-separated string
 */
function normalizeFrontmatterTags(tags: unknown): string[] {
  if (typeof tags === 'string') {
    // Could be comma-separated
    return tags.split(',').map((t) => t.trim()).filter(Boolean);
  }

  if (Array.isArray(tags)) {
    return tags
      .filter((t): t is string => typeof t === 'string')
      .map((t) => t.trim())
      .filter(Boolean);
  }

  return [];
}

/**
 * Normalize tag name (remove leading #, trim)
 */
function normalizeTagName(tag: string): string {
  return tag.replace(/^#/, '').trim();
}

/**
 * Remove code blocks from content (to avoid matching tags in code)
 */
function removeCodeBlocks(content: string): string {
  // Remove fenced code blocks
  let result = content.replace(/```[\s\S]*?```/g, (match) => ' '.repeat(match.length));
  // Remove inline code
  result = result.replace(/`[^`]+`/g, (match) => ' '.repeat(match.length));
  return result;
}

/**
 * Extract unique tag names from content and metadata
 *
 * @param content - Markdown content
 * @param metadata - Frontmatter metadata
 * @returns Array of unique tag names
 */
export function extractUniqueTags(content: string, metadata: Record<string, unknown>): string[] {
  const tags = parseTags(content, metadata);
  const uniqueTags = new Set<string>();

  for (const tag of tags) {
    uniqueTags.add(tag.tag.toLowerCase());
  }

  return Array.from(uniqueTags);
}

/**
 * Check if content has a specific tag
 *
 * @param content - Markdown content
 * @param metadata - Frontmatter metadata
 * @param targetTag - Tag to search for (without #)
 * @returns true if the tag exists
 */
export function hasTag(
  content: string,
  metadata: Record<string, unknown>,
  targetTag: string
): boolean {
  const normalizedTarget = targetTag.toLowerCase().replace(/^#/, '');
  const tags = parseTags(content, metadata);

  return tags.some((t) => t.tag.toLowerCase() === normalizedTarget);
}

/**
 * Check if content has all of the specified tags
 *
 * @param content - Markdown content
 * @param metadata - Frontmatter metadata
 * @param targetTags - Tags to search for
 * @returns true if all tags exist
 */
export function hasAllTags(
  content: string,
  metadata: Record<string, unknown>,
  targetTags: string[]
): boolean {
  const uniqueTags = extractUniqueTags(content, metadata);
  const normalizedTargets = targetTags.map((t) => t.toLowerCase().replace(/^#/, ''));

  return normalizedTargets.every((target) => uniqueTags.includes(target));
}

/**
 * Check if content has any of the specified tags
 *
 * @param content - Markdown content
 * @param metadata - Frontmatter metadata
 * @param targetTags - Tags to search for
 * @returns true if any tag exists
 */
export function hasAnyTag(
  content: string,
  metadata: Record<string, unknown>,
  targetTags: string[]
): boolean {
  const uniqueTags = extractUniqueTags(content, metadata);
  const normalizedTargets = targetTags.map((t) => t.toLowerCase().replace(/^#/, ''));

  return normalizedTargets.some((target) => uniqueTags.includes(target));
}

/**
 * Get parent tags for nested tags
 * e.g., "project/work/urgent" -> ["project", "project/work", "project/work/urgent"]
 */
export function getTagHierarchy(tag: string): string[] {
  const parts = tag.split('/');
  const hierarchy: string[] = [];

  for (let i = 0; i < parts.length; i++) {
    hierarchy.push(parts.slice(0, i + 1).join('/'));
  }

  return hierarchy;
}
