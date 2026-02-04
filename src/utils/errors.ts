/**
 * Custom error types for mobsidian
 */

export class MobsidianError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message);
    this.name = 'MobsidianError';
  }
}

export class NotFoundError extends MobsidianError {
  constructor(
    message: string,
    public readonly suggestions?: string[]
  ) {
    super(message, 'NOT_FOUND');
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends MobsidianError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR');
    this.name = 'ValidationError';
  }
}

export class ConflictError extends MobsidianError {
  constructor(message: string) {
    super(message, 'CONFLICT');
    this.name = 'ConflictError';
  }
}

/**
 * Format error for MCP response
 */
export function formatError(error: unknown): string {
  if (error instanceof NotFoundError && error.suggestions?.length) {
    return `Error: ${error.message}. Did you mean: ${error.suggestions.join(', ')}?`;
  }

  if (error instanceof MobsidianError) {
    return `Error: ${error.message}`;
  }

  if (error instanceof Error) {
    return `Error: ${error.message}`;
  }

  return `Error: ${String(error)}`;
}

/**
 * Create an error response for MCP
 */
export function errorResponse(error: unknown): {
  content: Array<{ type: 'text'; text: string }>;
  isError: true;
} {
  return {
    content: [{ type: 'text', text: formatError(error) }],
    isError: true,
  };
}

/**
 * Create a success response for MCP
 */
export function successResponse(
  data: unknown
): {
  content: Array<{ type: 'text'; text: string }>;
} {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return {
    content: [{ type: 'text', text }],
  };
}
