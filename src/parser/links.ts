/**
 * Link parser for Obsidian wiki-style links
 * Supports: [[note]], [[note|alias]], [[note#heading]], [[note#^block]], ![[embed]]
 */

export interface ObsidianLink {
  /** Original matched text */
  raw: string;
  /** Whether this is an embed (![[...]]) */
  isEmbed: boolean;
  /** Target note name (without extension) */
  target: string;
  /** Heading reference (after #) */
  heading?: string;
  /** Block ID reference (after #^) */
  blockId?: string;
  /** Display alias (after |) */
  alias?: string;
  /** Position in the original content */
  position: {
    start: number;
    end: number;
  };
  /** Line number (1-indexed) */
  line: number;
}

/**
 * Regular expression for WikiLinks
 * Matches: [[note]], [[note|alias]], [[note#heading]], [[note#^blockId]]
 *
 * Groups:
 * 1: Embed marker (! or empty)
 * 2: Target note name
 * 3: Heading (after #, before ^ or |)
 * 4: Block ID (after ^)
 * 5: Alias (after |)
 */
const WIKILINK_REGEX =
  /(!?)\[\[([^\]|#^\n]+)(?:#([^\]|^\n]+))?(?:\^([^\]|\n]+))?(?:\|([^\]\n]+))?\]\]/g;

/**
 * Regular expression for Markdown-style links
 * Matches: [text](path)
 * Only matches internal links (not http/https)
 */
const MARKDOWN_LINK_REGEX = /\[([^\]]+)\]\((?!https?:\/\/)([^)]+)\)/g;

/**
 * Parse all Obsidian-style links from content
 *
 * @param content - Markdown content to parse
 * @returns Array of parsed links
 *
 * @example
 * ```typescript
 * const links = parseLinks("See [[note]] and [[other|display]]");
 * // links[0].target = "note"
 * // links[1].target = "other", links[1].alias = "display"
 * ```
 */
export function parseLinks(content: string): ObsidianLink[] {
  const links: ObsidianLink[] = [];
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

  // Parse WikiLinks
  let match: RegExpExecArray | null;
  WIKILINK_REGEX.lastIndex = 0;

  while ((match = WIKILINK_REGEX.exec(content)) !== null) {
    const [raw, embed, target, heading, blockId, alias] = match;

    if (target) {
      links.push({
        raw: raw!,
        isEmbed: embed === '!',
        target: target.trim(),
        heading: heading?.trim(),
        blockId: blockId?.trim(),
        alias: alias?.trim(),
        position: {
          start: match.index,
          end: match.index + raw!.length,
        },
        line: getLineNumber(match.index),
      });
    }
  }

  // Parse Markdown-style internal links
  MARKDOWN_LINK_REGEX.lastIndex = 0;

  while ((match = MARKDOWN_LINK_REGEX.exec(content)) !== null) {
    const [raw, text, href] = match;

    if (href && text) {
      // Remove .md extension if present
      const target = decodeURIComponent(href.replace(/\.md$/, ''));

      links.push({
        raw: raw!,
        isEmbed: false,
        target,
        alias: text,
        position: {
          start: match.index,
          end: match.index + raw!.length,
        },
        line: getLineNumber(match.index),
      });
    }
  }

  // Sort by position
  links.sort((a, b) => a.position.start - b.position.start);

  return links;
}

/**
 * Extract unique link targets from content
 *
 * @param content - Markdown content
 * @returns Array of unique target note names
 */
export function extractLinkTargets(content: string): string[] {
  const links = parseLinks(content);
  const targets = new Set<string>();

  for (const link of links) {
    targets.add(link.target);
  }

  return Array.from(targets);
}

/**
 * Check if content contains a link to a specific note
 *
 * @param content - Markdown content
 * @param targetNote - Note name to search for
 * @returns true if content links to the target
 */
export function hasLinkTo(content: string, targetNote: string): boolean {
  const links = parseLinks(content);
  const normalizedTarget = targetNote.toLowerCase().replace(/\.md$/, '');

  return links.some((link) => link.target.toLowerCase() === normalizedTarget);
}

/**
 * Find all links to a specific note with context
 *
 * @param content - Markdown content
 * @param targetNote - Note name to search for
 * @param contextLength - Number of characters around the link
 * @returns Links with surrounding context
 */
export function findLinksTo(
  content: string,
  targetNote: string,
  contextLength = 50
): Array<{
  link: ObsidianLink;
  context: string;
}> {
  const links = parseLinks(content);
  const normalizedTarget = targetNote.toLowerCase().replace(/\.md$/, '');

  return links
    .filter((link) => link.target.toLowerCase() === normalizedTarget)
    .map((link) => {
      const start = Math.max(0, link.position.start - contextLength);
      const end = Math.min(content.length, link.position.end + contextLength);
      const context = content.slice(start, end).trim();

      return { link, context };
    });
}

/**
 * Replace a link target with a new target
 *
 * @param content - Original content
 * @param oldTarget - Current target note name
 * @param newTarget - New target note name
 * @returns Updated content
 */
export function replaceLinks(content: string, oldTarget: string, newTarget: string): string {
  const normalizedOld = oldTarget.toLowerCase().replace(/\.md$/, '');
  let result = content;
  let offset = 0;

  const links = parseLinks(content);

  for (const link of links) {
    if (link.target.toLowerCase() === normalizedOld) {
      // Build new link
      let newLink = link.isEmbed ? '![[' : '[[';
      newLink += newTarget;
      if (link.heading) {
        newLink += '#' + link.heading;
      }
      if (link.blockId) {
        newLink += '^' + link.blockId;
      }
      if (link.alias) {
        newLink += '|' + link.alias;
      }
      newLink += ']]';

      // Replace in result
      const adjustedStart = link.position.start + offset;
      const adjustedEnd = link.position.end + offset;
      result = result.slice(0, adjustedStart) + newLink + result.slice(adjustedEnd);

      // Update offset
      offset += newLink.length - link.raw.length;
    }
  }

  return result;
}
