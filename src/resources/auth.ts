import type { HttpClient } from '../clients/httpClient'
import type {
  ApiKeyListResponse,
  ApiKeyMaterial,
  CreateApiKeyRequest,
  LoginRequestBody,
  LoginResponseBody,
  NonceResponse,
} from '../types'

export const requestLoginNonce = (client: HttpClient, walletAddress: string): Promise<NonceResponse> =>
  client.request('/auth/nonce', {
    method: 'POST',
    body: JSON.stringify({ wallet_address: walletAddress }),
  })

export const performWalletLogin = (
  client: HttpClient,
  payload: LoginRequestBody,
): Promise<LoginResponseBody> =>
  client.request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

export const createApiKey = (
  client: HttpClient,
  payload: CreateApiKeyRequest,
): Promise<ApiKeyMaterial> =>
  client.request('/auth/api-keys', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

export const listApiKeys = (client: HttpClient): Promise<ApiKeyListResponse> =>
  client.request('/auth/api-keys')

export const revokeApiKey = (client: HttpClient, keyId: string): Promise<void> =>
  client.request(`/auth/api-keys/${keyId}`, {
    method: 'DELETE',
  })
