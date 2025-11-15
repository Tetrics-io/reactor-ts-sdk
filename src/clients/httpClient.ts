import {
  TetricsApiError,
  TetricsClientError,
  TetricsTimeoutError,
  TetricsRateLimitError,
  TetricsAuthenticationError,
} from '../errors/tetricsError'
import type { Credential } from './credentials'

type FetchFn = typeof fetch

export interface HttpClientOptions {
  baseUrl?: string
  fetchImpl?: FetchFn
  credential?: Credential
  defaultHeaders?: Record<string, string>
  userAgent?: string
  timeout?: number
  maxRetries?: number
  retryDelay?: number
}

const DEFAULT_TIMEOUT_MS = 30_000
const DEFAULT_MAX_RETRIES = 3
const DEFAULT_RETRY_DELAY_MS = 1000

export class HttpClient {
  private readonly baseUrl: string
  private readonly fetchImpl: FetchFn
  private readonly credential?: Credential
  private readonly defaultHeaders: Record<string, string>
  private readonly timeout: number
  private readonly maxRetries: number
  private readonly retryDelay: number

  constructor(options: HttpClientOptions = {}) {
    const envBase =
      (typeof process !== 'undefined' && process?.env
        ? process.env.TETRICS_API_URL ?? process.env.NEXT_PUBLIC_TETRICS_API_URL
        : undefined) || undefined

    this.baseUrl = trimTrailingSlash(options.baseUrl ?? envBase ?? 'http://localhost:4001')
    // Bind fetch to globalThis to prevent "Illegal invocation" error
    if (options.fetchImpl) {
      this.fetchImpl = options.fetchImpl
    } else if (globalThis.fetch) {
      this.fetchImpl = globalThis.fetch.bind(globalThis)
    } else {
      throw new TetricsClientError(
        'Fetch API is not available. Provide a fetch implementation via options.fetchImpl.',
      )
    }

    this.credential = options.credential
    this.defaultHeaders = {
      'Content-Type': 'application/json',
      ...(options.defaultHeaders ?? {}),
    }

    if (options.userAgent) {
      this.defaultHeaders['User-Agent'] = options.userAgent
    }

    this.timeout = options.timeout ?? DEFAULT_TIMEOUT_MS
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
    this.retryDelay = options.retryDelay ?? DEFAULT_RETRY_DELAY_MS
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let lastError: Error | undefined

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await this.executeRequest<T>(path, init)
      } catch (error) {
        lastError = error as Error

        // Don't retry on client errors (4xx) except 429 (rate limit)
        if (error instanceof TetricsApiError) {
          if (error.status >= 400 && error.status < 500 && error.status !== 429) {
            throw error
          }

          // Handle rate limiting with exponential backoff
          if (error instanceof TetricsRateLimitError) {
            const retryAfter = error.retryAfter
              ? error.retryAfter * 1000
              : this.retryDelay * Math.pow(2, attempt)

            if (attempt < this.maxRetries) {
              await this.sleep(retryAfter)
              continue
            }
          }
        }

        // Retry on network errors and server errors (5xx)
        if (attempt < this.maxRetries) {
          const delay = this.retryDelay * Math.pow(2, attempt)
          await this.sleep(delay)
          continue
        }

        // Max retries exceeded
        throw error
      }
    }

    throw lastError ?? new TetricsClientError('Request failed after retries')
  }

  private async executeRequest<T>(path: string, init: RequestInit): Promise<T> {
    const url = this.resolve(path)
    const headers = this.prepareHeaders(init.headers)

    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : undefined
    const timeoutId =
      typeof init.signal === 'undefined' && controller
        ? setTimeout(() => controller.abort(), this.timeout)
        : undefined

    try {
      const response = await this.fetchImpl(url, {
        ...init,
        headers,
        signal: controller ? controller.signal : init.signal,
      })

      const text = await response.text()

      if (!response.ok) {
        throw this.handleErrorResponse(response.status, text, response.headers)
      }

      if (!text) {
        return undefined as unknown as T
      }

      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.includes('application/json')) {
        return JSON.parse(text) as T
      }

      return text as unknown as T
    } catch (error) {
      if (error instanceof TetricsApiError) {
        throw error
      }

      if (error instanceof Error && error.name === 'AbortError') {
        throw new TetricsTimeoutError(`Request to ${url} timed out after ${this.timeout}ms`, this.timeout)
      }

      if (error instanceof Error) {
        throw new TetricsClientError(error.message)
      }

      throw new TetricsClientError(String(error))
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId)
      }
    }
  }

  private handleErrorResponse(status: number, text: string, headers: Headers): TetricsApiError {
    if (status === 429) {
      const retryAfter = headers.get('retry-after')
      const retryAfterSeconds = retryAfter ? parseInt(retryAfter, 10) : undefined
      return new TetricsRateLimitError(
        this.parseErrorMessage(text) || 'Rate limit exceeded',
        retryAfterSeconds,
      )
    }

    if (status === 401 || status === 403) {
      return new TetricsAuthenticationError(this.parseErrorMessage(text) || 'Authentication failed')
    }

    return toApiError(status, text)
  }

  private parseErrorMessage(text: string): string | null {
    try {
      const parsed = JSON.parse(text)
      return typeof parsed?.message === 'string'
        ? parsed.message
        : typeof parsed?.error === 'string'
          ? parsed.error
          : null
    } catch {
      return null
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  resolve(path: string): string {
    if (/^https?:\/\//i.test(path)) {
      return path
    }
    const normalized = path.startsWith('/') ? path : `/${path}`
    return `${this.baseUrl}${normalized}`
  }

  private prepareHeaders(headers?: HeadersInit): Record<string, string> {
    const merged: Record<string, string> = { ...this.defaultHeaders }

    if (headers) {
      if (Array.isArray(headers)) {
        for (const [key, value] of headers) {
          merged[key] = value
        }
      } else if (typeof (headers as Headers).forEach === 'function') {
        (headers as Headers).forEach((value, key) => {
          merged[key] = value
        })
      } else {
        Object.assign(merged, headers as Record<string, string>)
      }
    }

    this.credential?.apply(merged)

    return merged
  }
}

const trimTrailingSlash = (input: string): string => input.replace(/\/+$/, '')

const toApiError = (status: number, text: string): TetricsApiError => {
  if (!text) {
    return new TetricsApiError('Request failed without response body', status)
  }

  try {
    const parsed = JSON.parse(text)
    const message =
      typeof parsed?.message === 'string'
        ? parsed.message
        : typeof parsed?.error === 'string'
          ? parsed.error
          : `Request failed with status ${status}`
    return new TetricsApiError(message, status, parsed)
  } catch {
    return new TetricsApiError(text, status, text)
  }
}
