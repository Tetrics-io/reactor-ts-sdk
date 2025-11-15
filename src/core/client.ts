import type { Address } from 'viem'
import { formatUnits } from 'viem'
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
  type StakingProtocolsResponse,
  type StakingActionPayload,
  type StakingPreviewResponse,
  type StakingMetricsResponse,
  type StakingExecutionResponse,
  type StakingBroadcastResponse,
  type ProtocolMetadataResponse,
  type BorrowPosition,
  type MarginPositionsResponse,
  type MarginSummaryResponse,
  type MarginHealthResponse,
  type MarginHistoryResponse,
  type HealthSnapshot,
  type AdjustCollateralParams,
  type RepayBorrowParams,
  type ClosePositionParams,
  type OraclePriceQuery,
  type OraclePriceResponse,
  type MarginTransactionReceipt,
  type MarginPositionsQueryOptions,
  type MarginHistoryQueryOptions,
  type HealthHistoryQueryOptions,
  type RealPositionsResponse,
  type RealHealthResponse,
  type RealSyncResponse,
  type RealSyncRequest,
  type MarketAnalyticsOverview,
  type MarketAnalyticsQuery,
  type MarketHistoryResult,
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
  listStakingProtocols as listStakingProtocolsRequest,
  previewStakingAction as previewStakingActionRequest,
  executeStakingAction as executeStakingActionRequest,
  executeStakingWithWallet as executeStakingWithWalletRequest,
  fetchStakingMetrics,
} from '../resources/staking'
import {
  requestLoginNonce,
  performWalletLogin,
  createApiKey as createServerApiKey,
  listApiKeys as listServerApiKeys,
  revokeApiKey as revokeServerApiKey,
} from '../resources/auth'
import {
  fetchMarginPositions,
  fetchActiveMarginPositions,
  fetchMarginSummary,
  fetchMarginHealth,
  fetchMarginHistory,
  fetchHealthHistory,
  adjustCollateral as adjustCollateralRequest,
  repayBorrow as repayBorrowRequest,
  closePosition as closePositionRequest,
  syncMarginPositions,
  fetchOraclePrice,
  fetchOraclePrices,
  validateBorrowAmount,
  fetchRealMarginPositions,
  fetchRealMarginHealth,
  syncRealMarginPositions,
  fetchMarketAnalytics,
  fetchProtocolMarketAnalytics,
  fetchMarketHistoryAnalytics,
} from '../resources/margin'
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
  private readonly metadataCache: Map<string, ProtocolMetadataResponse>

  constructor(options: TetricsClientOptions = {}) {
    this.metadataCache = new Map()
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

  async listStakingProtocols(): Promise<StakingProtocolsResponse> {
    return listStakingProtocolsRequest(this.http)
  }

  async getStakingMetrics(protocol: string, options: { chain?: string } = {}): Promise<StakingMetricsResponse> {
    return fetchStakingMetrics(this.http, protocol, options.chain)
  }

  /**
   * Get protocol metadata including validation constraints
   * Results are cached to avoid repeated API calls
   */
  async getProtocolMetadata(protocol: string): Promise<ProtocolMetadataResponse> {
    // Check cache first
    if (this.metadataCache.has(protocol)) {
      return this.metadataCache.get(protocol)!
    }

    // Fetch from API
    const metadata = await this.http.request<ProtocolMetadataResponse>(`/staking/${protocol}/metadata`)

    // Cache the result
    this.metadataCache.set(protocol, metadata)

    return metadata
  }

  /**
   * Validate staking amount against protocol constraints
   * Throws an error if validation fails
   *
   * @param protocol Protocol name
   * @param method Method name (defaults to first available method)
   * @param amount Amount in wei (as string)
   * @throws Error if amount is below minimum or above maximum
   */
  async validateStakingAmount(protocol: string, method: string | undefined, amount: string): Promise<void> {
    const metadata = await this.getProtocolMetadata(protocol)

    // If method is not specified, use the first method available
    const methodName = method || Object.keys(metadata.methods)[0]

    if (!methodName || !metadata.methods[methodName]) {
      throw new Error(`Method '${methodName}' not found for protocol '${protocol}'`)
    }

    const methodInfo = metadata.methods[methodName]

    // Check minimum amount
    if (methodInfo.min_amount) {
      const minAmount = BigInt(methodInfo.min_amount)
      const amountBigInt = BigInt(amount)

      if (amountBigInt < minAmount) {
        const minFormatted = formatUnits(minAmount, metadata.decimals)
        const amountFormatted = formatUnits(amountBigInt, metadata.decimals)
        throw new Error(
          `Amount ${amountFormatted} ${metadata.asset_symbol} is below minimum ${minFormatted} ${metadata.asset_symbol} for ${protocol}.${methodName}`
        )
      }
    }

    // Check maximum amount
    if (methodInfo.max_amount) {
      const maxAmount = BigInt(methodInfo.max_amount)
      const amountBigInt = BigInt(amount)

      if (amountBigInt > maxAmount) {
        const maxFormatted = formatUnits(maxAmount, metadata.decimals)
        const amountFormatted = formatUnits(amountBigInt, metadata.decimals)
        throw new Error(
          `Amount ${amountFormatted} ${metadata.asset_symbol} exceeds maximum ${maxFormatted} ${metadata.asset_symbol} for ${protocol}.${methodName}`
        )
      }
    }
  }

  async previewStakingAction(protocol: string, payload: StakingActionPayload): Promise<StakingPreviewResponse> {
    // Validate amount before making API call (only if already in wei format)
    if (payload.isAmountWei) {
      await this.validateStakingAmount(protocol, payload.method, payload.amount)
    }
    return previewStakingActionRequest(this.http, protocol, payload)
  }

  async executeStakingAction(protocol: string, payload: StakingActionPayload): Promise<StakingExecutionResponse> {
    // Validate amount before making API call (only if already in wei format)
    if (payload.isAmountWei) {
      await this.validateStakingAmount(protocol, payload.method, payload.amount)
    }
    return executeStakingActionRequest(this.http, protocol, payload)
  }

  /**
   * Execute staking action with wallet signing (no relayer needed)
   * Handles Permit2 gasless approvals automatically
   *
   * @param protocol Protocol name (e.g., "wsteth", "lido")
   * @param payload Staking action payload
   * @param walletSigner Function to sign EIP-712 typed data or transactions
   * @returns Broadcast response from backend
   *
   * @example
   * ```typescript
   * const receipt = await client.executeStakingWithWallet(
   *   "wsteth",
   *   { stETHAmount: "1000000000000000000", user_address: "0x..." },
   *   async (data) => await wallet.signTypedData(data)
   * )
   * ```
   */
  async executeStakingWithWallet(
    protocol: string,
    payload: StakingActionPayload,
    walletSigner: (data: any) => Promise<`0x${string}`>,
  ): Promise<StakingBroadcastResponse> {
    // Validate amount before making API call (only if already in wei format)
    if (payload.isAmountWei) {
      await this.validateStakingAmount(protocol, payload.method, payload.amount)
    }
    return executeStakingWithWalletRequest(this.http, protocol, payload, walletSigner)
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

  // ==================== Margin/Borrowing Methods ====================

  /**
   * Fetch all margin positions for a user
   * @param address User wallet address
   * @param options Query options (status, chain, protocol, pagination)
   * @returns Margin positions response with pagination info
   */
  async getMarginPositions(
    address: Address | string,
    options?: MarginPositionsQueryOptions,
  ): Promise<MarginPositionsResponse> {
    return fetchMarginPositions(this.http, address, options)
  }

  /**
   * Fetch only active margin positions (convenience method)
   * @param address User wallet address
   * @returns Array of active borrow positions
   */
  async getActiveMarginPositions(address: Address | string): Promise<BorrowPosition[]> {
    return fetchActiveMarginPositions(this.http, address)
  }

  /**
   * Fetch aggregated margin summary statistics
   * @param address User wallet address
   * @returns Summary with totals and breakdowns by chain/protocol
   */
  async getMarginSummary(address: Address | string): Promise<MarginSummaryResponse> {
    return fetchMarginSummary(this.http, address)
  }

  /**
   * Fetch margin health score and risk assessment
   * @param address User wallet address
   * @returns Health factor and risk metrics
   */
  async getMarginHealth(address: Address | string): Promise<MarginHealthResponse> {
    return fetchMarginHealth(this.http, address)
  }

  /**
   * Fetch historical closed margin positions
   * @param address User wallet address
   * @param options Query options (pagination, filters, time range)
   * @returns Historical positions with final metrics
   */
  async getMarginHistory(
    address: Address | string,
    options?: MarginHistoryQueryOptions,
  ): Promise<MarginHistoryResponse> {
    return fetchMarginHistory(this.http, address, options)
  }

  /**
   * Fetch health factor history snapshots over time
   * @param address User wallet address
   * @param options Query options (time range, interval)
   * @returns Array of health snapshots
   */
  async getHealthHistory(
    address: Address | string,
    options?: HealthHistoryQueryOptions,
  ): Promise<HealthSnapshot[]> {
    return fetchHealthHistory(this.http, address, options)
  }

  /**
   * Adjust collateral for a margin position
   * @param params Adjustment parameters (add or remove collateral)
   * @returns Transaction receipt
   */
  async adjustCollateral(params: AdjustCollateralParams): Promise<MarginTransactionReceipt> {
    return adjustCollateralRequest(this.http, params)
  }

  /**
   * Repay borrowed amount for a position
   * @param params Repayment parameters
   * @returns Transaction receipt
   */
  async repayBorrow(params: RepayBorrowParams): Promise<MarginTransactionReceipt> {
    return repayBorrowRequest(this.http, params)
  }

  /**
   * Close a margin position completely (repay all debt and withdraw collateral)
   * @param params Close position parameters
   * @returns Transaction receipt
   */
  async closePosition(params: ClosePositionParams): Promise<MarginTransactionReceipt> {
    return closePositionRequest(this.http, params)
  }

  /**
   * Force sync positions from on-chain state
   * Useful when positions may be out of sync due to external interactions
   * @param address User wallet address
   * @returns Sync status
   */
  async syncPositions(address: Address | string): Promise<{
    synced: boolean
    positionsCount: number
    timestamp: string
  }> {
    return syncMarginPositions(this.http, address)
  }

  /**
   * Get oracle price for an asset with multi-oracle aggregation
   * @param query Oracle price query (asset, oracles to use, confidence)
   * @returns Aggregated price from multiple oracle sources
   */
  async getOraclePrice(query: OraclePriceQuery): Promise<OraclePriceResponse> {
    return fetchOraclePrice(this.http, query)
  }

  /**
   * Get oracle prices for multiple assets at once
   * @param assets Array of asset symbols
   * @param includeConfidence Whether to include confidence intervals
   * @returns Map of asset to price data
   */
  async getOraclePrices(
    assets: string[],
    includeConfidence = false,
  ): Promise<Record<string, OraclePriceResponse>> {
    return fetchOraclePrices(this.http, assets, includeConfidence)
  }

  /**
   * Validate a borrow amount against protocol constraints
   * Useful for checking if a borrow is valid before execution
   * @param params Validation parameters
   * @returns Validation result with calculated risk metrics
   */
  async validateBorrowAmount(params: {
    protocol: string
    collateralAmount: string
    borrowAmount: string
    collateralAsset: string
    borrowAsset: string
  }): Promise<{
    valid: boolean
    ltv: number
    healthFactor: number
    liquidationPrice: string
    errors?: string[]
  }> {
    return validateBorrowAmount(this.http, params)
  }

  // ==================== Real Margin API Methods (Match Rust Backend) ====================

  /**
   * Fetch all margin positions with account summary (REAL API)
   * This matches the actual Rust backend API at GET /api/margin/positions/:address
   * Returns complete position data with breakdowns by chain and type
   * @param address User wallet address
   * @returns Complete positions response from real API
   */
  async getRealMarginPositions(address: Address | string): Promise<RealPositionsResponse> {
    return fetchRealMarginPositions(this.http, address)
  }

  /**
   * Fetch margin health metrics with weighted calculations (REAL API)
   * This matches the actual Rust backend API at GET /api/margin/health/:address
   * Returns risk-weighted health metrics with liquidation thresholds
   * @param address User wallet address
   * @returns Health metrics from real API
   */
  async getRealMarginHealth(address: Address | string): Promise<RealHealthResponse> {
    return fetchRealMarginHealth(this.http, address)
  }

  /**
   * Trigger on-chain position synchronization (REAL API)
   * This matches the actual Rust backend API at POST /api/margin/sync/:address
   * Queries real on-chain balances and updates database
   * @param address User wallet address
   * @param request Optional protocol filter
   * @returns Sync status with updated metrics
   */
  async syncRealMarginPositions(
    address: Address | string,
    request: RealSyncRequest = { protocols: null },
  ): Promise<RealSyncResponse> {
    return syncRealMarginPositions(this.http, address, request)
  }

  async getMarketAnalytics(query?: MarketAnalyticsQuery): Promise<MarketAnalyticsOverview> {
    return fetchMarketAnalytics(this.http, query)
  }

  async getProtocolMarketAnalytics(protocol: string): Promise<MarketAnalyticsOverview> {
    return fetchProtocolMarketAnalytics(this.http, protocol)
  }

  async getMarketHistory(
    protocol: string,
    marketId: string,
    options?: { limit?: number },
  ): Promise<MarketHistoryResult> {
    return fetchMarketHistoryAnalytics(this.http, protocol, marketId, options)
  }

  // ==================== End Real Margin API Methods ====================
  // ==================== End Margin Methods ====================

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
