import type { HttpClient } from '../clients/httpClient'
import type { Credential } from '../clients/credentials'

export interface WebSocketFactoryOptions {
  path?: string
  protocols?: string | string[]
  credential?: Credential
}

export const createTetricsWebSocket = (
  client: HttpClient,
  { path = '/ws', protocols, credential }: WebSocketFactoryOptions = {},
): WebSocket => {
  if (typeof WebSocket === 'undefined') {
    throw new Error('Global WebSocket implementation not found. Provide one via global scope.')
  }

  const base = client.resolve(path)
  const url = toWebSocketUrl(base, credential)
  return new WebSocket(url, protocols)
}

const toWebSocketUrl = (httpUrl: string, credential?: Credential): string => {
  const parsed = new URL(httpUrl)
  parsed.protocol = parsed.protocol.replace('http', 'ws')

  if (credential) {
    const headers: Record<string, string> = {}
    credential.apply(headers)
    const auth = headers.Authorization
    if (auth) {
      parsed.searchParams.set('authorization', auth)
    }
  }

  return parsed.toString()
}
