export class TetricsClientError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TetricsClientError'
  }
}

export class TetricsApiError<T = unknown> extends Error {
  readonly status: number
  readonly details?: T

  constructor(message: string, status: number, details?: T) {
    super(message)
    this.name = 'TetricsApiError'
    this.status = status
    this.details = details
  }
}

/**
 * Error thrown when API rate limit is exceeded.
 * Contains retry-after information when available.
 */
export class TetricsRateLimitError extends TetricsApiError {
  readonly retryAfter?: number // seconds

  constructor(message: string, retryAfter?: number) {
    super(message, 429)
    this.name = 'TetricsRateLimitError'
    this.retryAfter = retryAfter
  }
}

/**
 * Error thrown when strategy validation fails.
 * Contains detailed validation errors for debugging.
 */
export class TetricsValidationError extends TetricsApiError<{
  errors: string[]
  warnings: string[]
}> {
  get errors(): string[] {
    return this.details?.errors ?? []
  }

  get warnings(): string[] {
    return this.details?.warnings ?? []
  }

  constructor(message: string, errors: string[], warnings: string[] = []) {
    super(message, 400, { errors, warnings })
    this.name = 'TetricsValidationError'
  }
}

/**
 * Error thrown when execution fails.
 * Contains execution details and recovery suggestions.
 */
export class TetricsExecutionError extends TetricsApiError<{
  executionId?: string
  failedAction?: string
  recoverySuggestion?: string
}> {
  get executionId(): string | undefined {
    return this.details?.executionId
  }

  get failedAction(): string | undefined {
    return this.details?.failedAction
  }

  get recoverySuggestion(): string | undefined {
    return this.details?.recoverySuggestion
  }

  constructor(
    message: string,
    status: number = 422,
    details?: {
      executionId?: string
      failedAction?: string
      recoverySuggestion?: string
    },
  ) {
    super(message, status, details)
    this.name = 'TetricsExecutionError'
  }
}

/**
 * Error thrown when authentication fails.
 * Contains suggestions for resolution.
 */
export class TetricsAuthenticationError extends TetricsApiError<{ suggestion: string }> {
  get suggestion(): string {
    return this.details?.suggestion ?? 'Please check your credentials and try again.'
  }

  constructor(message: string, suggestion: string = 'Please check your credentials and try again.') {
    super(message, 401, { suggestion })
    this.name = 'TetricsAuthenticationError'
  }
}

/**
 * Error thrown when network request times out.
 * Contains information about the timeout duration.
 */
export class TetricsTimeoutError extends TetricsClientError {
  readonly timeoutMs: number

  constructor(message: string, timeoutMs: number) {
    super(message)
    this.name = 'TetricsTimeoutError'
    this.timeoutMs = timeoutMs
  }
}

export type FetchErrorShape = {
  message: string
  status: number
  details?: unknown
}
