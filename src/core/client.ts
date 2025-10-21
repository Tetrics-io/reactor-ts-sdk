import type { Address } from 'viem'
import { HttpClient } from '../clients/httpClient'
import { buildCredential, type Credential } from '../clients/credentials'
import {
  type ActionStep,
  type ApiKeyListResponse,
  type ApiKeyMaterial,
  type BalanceSnapshot,
  type DiscoveryOverview,
  type ExecutionMode,
  type ExecutionReceipt,
  type HealthOverview,
  type NormalizedTypedData,
  type PreparedPermitData,
  type PermitSignaturePayload,
  type ProtocolIndex,
  type SignerFunction,
  type ValidationReport,
} from '../types'
import {
  assemblePreparedPermit,
  executeDirect,
  executeWithPermit,
  preparePermitPayload,
  signAndExecute,
  validateActionPlan,
} from '../resources/executions'
import { fetchHealth } from '../resources/health'
import { fetchProtocols, fetchDiscoveryInfo } from '../resources/protocols'
import { fetchBalances } from '../resources/balances'
import {
  requestLoginNonce,
  performWalletLogin,
  createApiKey as createServerApiKey,
  listApiKeys as listServerApiKeys,
  revokeApiKey as revokeServerApiKey,
} from '../resources/auth'
import { normalizeActionSteps } from '../utils/chain'
import { normalizeServerTypedData } from '../utils/typedData'
import type { CreateApiKeyRequest, LoginRequestBody, LoginResponseBody, NonceResponse } from '../types'
import { createTetricsWebSocket, type WebSocketFactoryOptions } from '../resources/websocket'

export interface TetricsClientOptions {
  baseUrl?: string
  fetch?: typeof fetch
  credential?: Credential
  bearerToken?: string
  apiKeyId?: string
  apiSecret?: string
  defaultHeaders?: Record<string, string>
  userAgent?: string
}

export class TetricsClient {
  private readonly http: HttpClient
  private readonly credential: Credential

  constructor(options: TetricsClientOptions = {}) {
    this.credential =
      options.credential ??
      buildCredential({
        bearerToken: options.bearerToken,
        apiKeyId: options.apiKeyId,
        apiSecret: options.apiSecret,
      })

    this.http = new HttpClient({
      baseUrl: options.baseUrl,
      fetchImpl: options.fetch,
      credential: this.credential,
      defaultHeaders: options.defaultHeaders,
      userAgent: options.userAgent ?? `@tetrics/sdk/0.2.0`,
    })
  }

  /**
   * Create a Tetrics client using API key credentials.
   * This is the simplest way to get started - just provide your API key and secret.
   *
   * @example
   * ```typescript
   * const client = TetricsClient.fromApiKey('your-key-id', 'your-secret')
   * const health = await client.getHealth()
   * ```
   */
  static fromApiKey(
    apiKeyId: string,
    apiSecret: string,
    options: Omit<TetricsClientOptions, 'apiKeyId' | 'apiSecret'> = {},
  ): TetricsClient {
    return new TetricsClient({
      ...options,
      apiKeyId,
      apiSecret,
    })
  }

  /**
   * Authenticate with wallet and create a new Tetrics client.
   * Handles the nonce request, signing, and login flow automatically.
   *
   * @example
   * ```typescript
   * import { privateKeyToAccount } from 'viem/accounts'
   *
   * const account = privateKeyToAccount('0x...')
   * const client = await TetricsClient.authenticateWithWallet(
   *   account.address,
   *   async (message) => account.signMessage({ message })
   * )
   * ```
   */
  static async authenticateWithWallet(
    walletAddress: string,
    signMessage: (message: string) => Promise<`0x${string}`>,
    options: Omit<TetricsClientOptions, 'bearerToken' | 'apiKeyId' | 'apiSecret'> = {},
  ): Promise<TetricsClient> {
    // Create temporary client for authentication
    const tempClient = new TetricsClient(options)

    // Step 1: Request nonce
    const { nonce, message } = await tempClient.requestNonce(walletAddress)

    // Step 2: Sign message
    const signature = await signMessage(message)

    // Step 3: Login and get JWT + API key
    const { jwt, api_key } = await tempClient.login({
      wallet_address: walletAddress,
      nonce,
      signature,
    })

    // Step 4: Create authenticated client with both JWT and API key
    return new TetricsClient({
      ...options,
      bearerToken: jwt,
      apiKeyId: api_key.key_id,
      apiSecret: api_key.secret,
    })
  }

  async getHealth(): Promise<HealthOverview> {
    return fetchHealth(this.http)
  }

  async getProtocols(): Promise<ProtocolIndex> {
    return fetchProtocols(this.http)
  }

  async getDiscoveryInfo(): Promise<DiscoveryOverview> {
    return fetchDiscoveryInfo(this.http)
  }

  async getBalances(account: Address | string): Promise<BalanceSnapshot> {
    return fetchBalances(this.http, account)
  }

  async validatePlan(steps: ActionStep[]): Promise<ValidationReport> {
    return validateActionPlan(this.http, steps)
  }

  async preparePermit(steps: ActionStep[], userAddress: Address | string): Promise<PreparedPermitData> {
    const response = await preparePermitPayload(this.http, steps, userAddress)
    return assemblePreparedPermit(response)
  }

  async executePlanDirect(options: {
    name: string
    steps: ActionStep[]
    userAddress?: Address | string
    executionMode?: ExecutionMode
  }): Promise<ExecutionReceipt> {
    return executeDirect(this.http, {
      name: options.name,
      steps: options.steps,
      userAddress: options.userAddress,
      executionMode: options.executionMode,
    })
  }

  async executePlanWithPermit(options: {
    name: string
    steps: ActionStep[]
    typedData: PermitSignaturePayload['typed_data']
    signature: `0x${string}`
    expectedSigner?: Address
  }): Promise<ExecutionReceipt> {
    return executeWithPermit(this.http, {
      name: options.name,
      steps: options.steps,
      typedData: options.typedData,
      signature: options.signature,
      expectedSigner: options.expectedSigner,
    })
  }

  async executePlanWithPrivateKey(options: {
    name: string
    steps: ActionStep[]
    userPrivateKey: `0x${string}`
    executionMode?: ExecutionMode
  }): Promise<ExecutionReceipt> {
    return signAndExecute(this.http, {
      name: options.name,
      steps: options.steps,
      userPrivateKey: options.userPrivateKey,
      executionMode: options.executionMode,
    })
  }

  async requestNonce(walletAddress: string): Promise<NonceResponse> {
    return requestLoginNonce(this.http, walletAddress)
  }

  async login(payload: LoginRequestBody): Promise<LoginResponseBody> {
    return performWalletLogin(this.http, payload)
  }

  async createApiKey(payload: CreateApiKeyRequest = {}): Promise<ApiKeyMaterial> {
    return createServerApiKey(this.http, payload)
  }

  async listApiKeys(): Promise<ApiKeyListResponse> {
    return listServerApiKeys(this.http)
  }

  async revokeApiKey(keyId: string): Promise<void> {
    return revokeServerApiKey(this.http, keyId)
  }

  normalizeActions(steps: ActionStep[]): ActionStep[] {
    return normalizeActionSteps(steps)
  }

  normalizeTypedData(typed: PermitSignaturePayload['typed_data']): NormalizedTypedData {
    return normalizeServerTypedData(typed)
  }

  createWebSocket(options: WebSocketFactoryOptions = {}): WebSocket {
    return createTetricsWebSocket(this.http, {
      ...options,
      credential: options.credential ?? this.credential,
    })
  }

  async request<T>(path: string, init?: RequestInit): Promise<T> {
    return this.http.request<T>(path, init)
  }

  getHttpClient(): HttpClient {
    return this.http
  }

  getCredential(): Credential {
    return this.credential
  }

  async signAndExecutePlan(
    name: string,
    steps: ActionStep[],
    userPrivateKey: `0x${string}`,
    options: { executionMode?: ExecutionMode } = {},
  ): Promise<ExecutionReceipt> {
    return this.executePlanWithPrivateKey({
      name,
      steps,
      userPrivateKey,
      executionMode: options.executionMode,
    })
  }

  /**
   * High-level execution method that hides all complexity.
   * Handles validation, permit preparation, signing, and execution in one call.
   */
  async execute(options: {
    name: string
    actions: ActionStep[]
    signer: SignerFunction
    executionMode?: ExecutionMode
  }): Promise<ExecutionReceipt> {
    // 1. Validate the action plan first
    const validation = await this.validatePlan(options.actions)
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`)
    }

    // 2. Get user address from signer (we'll need to extract this)
    // For now, we'll require the user to provide it or extract from first action
    const userAddress = await this.extractUserAddress(options.actions, options.signer)

    // 3. Prepare permit data
    const permitData = await this.preparePermit(options.actions, userAddress)

    // 4. Check if permit is required
    if (!permitData.requiresPermit) {
      return this.executePlanDirect({
        name: options.name,
        steps: options.actions,
        userAddress,
        executionMode: options.executionMode ?? 'atomic',
      })
    }

    // 5. Call user's signer function
    const signature = await options.signer(permitData.normalizedTypedData)

    // 6. Execute with signature
    return this.executePlanWithPermit({
      name: options.name,
      steps: options.actions,
      typedData: permitData.typed_data,
      signature,
      expectedSigner: userAddress,
    })
  }

  /**
   * Extract user address from actions or signer.
   * This is a helper method - in practice, the frontend should provide the address.
   */
  private async extractUserAddress(_actions: ActionStep[], _signer: SignerFunction): Promise<Address> {
    // For now, we'll need the frontend to provide the address
    // In a real implementation, we might extract it from the signer or actions
    throw new Error('User address must be provided. Use executeWithAddress() method instead.')
  }

  /**
   * Execute with explicit user address (recommended for frontend integration).
   */
  async executeWithAddress(options: {
    name: string
    actions: ActionStep[]
    userAddress: Address
    signer: SignerFunction
    executionMode?: ExecutionMode
  }): Promise<ExecutionReceipt> {
    // 1. Validate the action plan first
    const validation = await this.validatePlan(options.actions)
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`)
    }

    // 2. Prepare permit data
    const permitData = await this.preparePermit(options.actions, options.userAddress)

    // 3. Check if permit is required
    if (!permitData.requiresPermit) {
      return this.executePlanDirect({
        name: options.name,
        steps: options.actions,
        userAddress: options.userAddress,
        executionMode: options.executionMode ?? 'atomic',
      })
    }

    // 4. Call user's signer function
    const signature = await options.signer(permitData.normalizedTypedData)

    // 5. Execute with signature
    return this.executePlanWithPermit({
      name: options.name,
      steps: options.actions,
      typedData: permitData.typed_data,
      signature,
      expectedSigner: options.userAddress,
    })
  }
}

export default TetricsClient
