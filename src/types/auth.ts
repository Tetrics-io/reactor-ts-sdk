export interface NonceRequest {
  wallet_address: string
}

export interface NonceResponse {
  nonce: string
  message: string
  expires_in: number
}

export interface LoginRequestBody {
  wallet_address: string
  nonce: string
  signature: string
}

export interface ApiKeyMaterial {
  key_id: string
  secret: string
  role: string
  rate_limit: number
  permissions: string[]
  created_at: string
}

export interface LoginResponseBody {
  jwt: string
  api_key: ApiKeyMaterial
}

export interface CreateApiKeyRequest {
  label?: string
  role?: string
  permissions?: string[]
  rate_limit?: number
}

export interface ApiKeyRecord {
  key_id: string
  label: string
  role: string
  rate_limit: number
  permissions: string[]
  created_at: string
  last_used?: string | null
  is_active: boolean
}

export interface ApiKeyListResponse {
  keys: ApiKeyRecord[]
}
