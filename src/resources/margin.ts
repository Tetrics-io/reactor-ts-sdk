import type { HttpClient } from '../clients/httpClient'
import type {
  BorrowPosition,
  BorrowSummary,
  BorrowHistoryItem,
  MarginHealthScore,
  HealthSnapshot,
  AdjustCollateralParams,
  RepayBorrowParams,
  ClosePositionParams,
  OraclePriceQuery,
  OraclePriceResponse,
  MarginPositionsResponse,
  MarginSummaryResponse,
  MarginHealthResponse,
  MarginHistoryResponse,
  MarginTransactionReceipt,
  MarginPositionsQueryOptions,
  MarginHistoryQueryOptions,
  HealthHistoryQueryOptions,
  RealPositionsResponse,
  RealHealthResponse,
  RealSyncResponse,
  RealSyncRequest,
  MarketAnalyticsOverview,
  MarketAnalyticsQuery,
  MarketHistoryResult,
  MarketMetricEntry,
  ProtocolMetricEntry,
} from '../types/margin'

/**
 * Fetch all margin/borrow positions for a user
 * @param client HTTP client instance
 * @param address User wallet address
 * @param options Query options (status, chain, protocol, pagination)
 * @returns List of borrow positions
 */
export const fetchMarginPositions = async (
  client: HttpClient,
  address: string,
  options?: MarginPositionsQueryOptions,
): Promise<MarginPositionsResponse> => {
  const params = new URLSearchParams()
  if (options?.status) params.append('status', options.status)
  if (options?.chain) params.append('chain', options.chain)
  if (options?.protocol) params.append('protocol', options.protocol)
  if (options?.limit) params.append('limit', options.limit.toString())
  if (options?.offset) params.append('offset', options.offset.toString())

  const queryString = params.toString()
  const path = `/margin/positions/${address}${queryString ? `?${queryString}` : ''}`

  return client.request<MarginPositionsResponse>(path)
}

/**
 * Fetch active margin positions (convenience method)
 * @param client HTTP client instance
 * @param address User wallet address
 * @returns List of active borrow positions
 */
export const fetchActiveMarginPositions = async (
  client: HttpClient,
  address: string,
): Promise<BorrowPosition[]> => {
  const response = await fetchMarginPositions(client, address, { status: 'active' })
  return response.positions
}

/**
 * Fetch margin summary statistics for a user
 * @param client HTTP client instance
 * @param address User wallet address
 * @returns Aggregated summary of all positions
 */
export const fetchMarginSummary = async (
  client: HttpClient,
  address: string,
): Promise<MarginSummaryResponse> => {
  return client.request<MarginSummaryResponse>(`/margin/summary/${address}`)
}

/**
 * Fetch margin health score and risk assessment
 * @param client HTTP client instance
 * @param address User wallet address
 * @returns Health factor and risk metrics
 */
export const fetchMarginHealth = async (
  client: HttpClient,
  address: string,
): Promise<MarginHealthResponse> => {
  return client.request<MarginHealthResponse>(`/margin/health/${address}`)
}

/**
 * Fetch historical closed positions
 * @param client HTTP client instance
 * @param address User wallet address
 * @param options Query options (pagination, filters)
 * @returns List of historical positions
 */
export const fetchMarginHistory = async (
  client: HttpClient,
  address: string,
  options?: MarginHistoryQueryOptions,
): Promise<MarginHistoryResponse> => {
  const params = new URLSearchParams()
  if (options?.limit) params.append('limit', options.limit.toString())
  if (options?.offset) params.append('offset', options.offset.toString())
  if (options?.chain) params.append('chain', options.chain)
  if (options?.protocol) params.append('protocol', options.protocol)
  if (options?.startTime) {
    const start = typeof options.startTime === 'string' ? options.startTime : options.startTime.toISOString()
    params.append('start_time', start)
  }
  if (options?.endTime) {
    const end = typeof options.endTime === 'string' ? options.endTime : options.endTime.toISOString()
    params.append('end_time', end)
  }

  const queryString = params.toString()
  const path = `/margin/history/${address}${queryString ? `?${queryString}` : ''}`

  return client.request<MarginHistoryResponse>(path)
}

/**
 * Fetch health factor history snapshots
 * @param client HTTP client instance
 * @param address User wallet address
 * @param options Query options (time range, interval)
 * @returns Array of health snapshots over time
 */
export const fetchHealthHistory = async (
  client: HttpClient,
  address: string,
  options?: HealthHistoryQueryOptions,
): Promise<HealthSnapshot[]> => {
  const params = new URLSearchParams()
  if (options?.startTime) {
    const start = typeof options.startTime === 'string' ? options.startTime : options.startTime.toISOString()
    params.append('start_time', start)
  }
  if (options?.endTime) {
    const end = typeof options.endTime === 'string' ? options.endTime : options.endTime.toISOString()
    params.append('end_time', end)
  }
  if (options?.interval) params.append('interval', options.interval)

  const queryString = params.toString()
  const path = `/margin/health/${address}/history${queryString ? `?${queryString}` : ''}`

  return client.request<{ snapshots: HealthSnapshot[] }>(path).then((res) => res.snapshots)
}

const mapProtocolMetric = (metric: any): ProtocolMetricEntry => ({
  id: metric.id,
  protocol: metric.protocol,
  chain: metric.chain,
  totalSupplyUsd: metric.total_supply_usd ?? undefined,
  totalBorrowUsd: metric.total_borrow_usd ?? undefined,
  availableLiquidityUsd: metric.available_liquidity_usd ?? undefined,
  utilizationPct: metric.utilization_pct ?? undefined,
  borrowCapUtilizationPct: metric.borrow_cap_utilization_pct ?? undefined,
  collateralCoveragePct: metric.collateral_coverage_pct ?? undefined,
  staleOracleCount: metric.stale_oracle_count ?? 0,
  openIncidentCount: metric.open_incident_count ?? 0,
  riskScore: metric.risk_score ?? undefined,
  riskReasons: metric.risk_reasons ?? [],
  metadata: metric.metadata ?? {},
  updatedAt: metric.updated_at,
  createdAt: metric.created_at,
})

const toOptionalString = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'bigint') return value.toString()
  if (typeof value === 'object' && 'toString' in (value as object)) {
    try {
      return (value as { toString: () => string }).toString()
    } catch (error) {
      return undefined
    }
  }
  return undefined
}

const mapMarketMetric = (metric: any): MarketMetricEntry => {
  const metadata = (metric.metadata ?? {}) as Record<string, any>
  const totals = (metadata.totals ?? {}) as Record<string, any>

  const totalSupplyUsd =
    toOptionalString(metric.total_supply_usd) ?? toOptionalString(totals.total_supply_usd)
  const totalBorrowUsd =
    toOptionalString(metric.total_borrow_usd) ?? toOptionalString(totals.total_borrow_usd)
  const availableLiquidityUsd =
    toOptionalString(metric.available_liquidity_usd) ??
    toOptionalString(totals.available_liquidity_usd)

  return {
    id: metric.id,
    protocol: metric.protocol,
    chain: metric.chain,
    marketId: metric.market_id,
    marketName: metric.market_name ?? undefined,
    marketType: metric.market_type ?? undefined,
    baseAsset: metric.base_asset ?? undefined,
    quoteAsset: metric.quote_asset ?? undefined,
    totalSupply: toOptionalString(metric.total_supply),
    totalSupplyUsd,
    totalBorrow: toOptionalString(metric.total_borrow),
    totalBorrowUsd,
    availableLiquidity: toOptionalString(metric.available_liquidity),
    availableLiquidityUsd,
    utilizationPct: toOptionalString(metric.utilization_pct),
    supplyApy: toOptionalString(metric.supply_apy),
    borrowApy: toOptionalString(metric.borrow_apy),
    collateralFactor: toOptionalString(metric.collateral_factor),
    liquidationThreshold: toOptionalString(metric.liquidation_threshold),
    borrowCap: toOptionalString(metric.borrow_cap),
    borrowCapUtilizationPct: toOptionalString(metric.borrow_cap_utilization_pct),
    oracleSource: metric.oracle_source ?? undefined,
    oraclePrice: toOptionalString(metric.oracle_price),
    oracleConfidencePct: toOptionalString(metric.oracle_confidence_pct),
    oracleAgeSeconds: metric.oracle_age_seconds ?? undefined,
    riskScore: metric.risk_score ?? undefined,
    riskReasons: metric.risk_reasons ?? [],
    alerts: metric.alerts ?? [],
    metadata,
    updatedAt: metric.updated_at,
    createdAt: metric.created_at,
  }
}

const mapMarketHistory = (entry: any) => ({
  marketMetricId: entry.market_metric_id,
  snapshotTs: entry.snapshot_ts,
  totalSupply: entry.total_supply ?? undefined,
  totalBorrow: entry.total_borrow ?? undefined,
  availableLiquidity: entry.available_liquidity ?? undefined,
  utilizationPct: entry.utilization_pct ?? undefined,
  supplyApy: entry.supply_apy ?? undefined,
  borrowApy: entry.borrow_apy ?? undefined,
  borrowCapUtilizationPct: entry.borrow_cap_utilization_pct ?? undefined,
  oraclePrice: entry.oracle_price ?? undefined,
  riskScore: entry.risk_score ?? undefined,
  metadata: entry.metadata ?? {},
}) as MarketHistoryResult['history'][number]

export const fetchMarketAnalytics = async (
  client: HttpClient,
  query?: MarketAnalyticsQuery,
): Promise<MarketAnalyticsOverview> => {
  const params = new URLSearchParams()
  if (query?.protocol) params.append('protocol', query.protocol)
  if (query?.chain) params.append('chain', query.chain)
  if (query?.asset) params.append('asset', query.asset)
  if (query?.marketType) params.append('market_type', query.marketType)
  if (query?.riskMin) params.append('risk_min', query.riskMin)
  if (query?.riskMax) params.append('risk_max', query.riskMax)

  const queryString = params.toString()
  const path = `/api/margin/markets${queryString ? `?${queryString}` : ''}`

  const response = await client.request<any>(path)
  return {
    protocolMetrics: (response.protocol_metrics ?? []).map(mapProtocolMetric),
    marketMetrics: (response.market_metrics ?? []).map(mapMarketMetric),
  }
}

export const fetchProtocolMarketAnalytics = async (
  client: HttpClient,
  protocol: string,
): Promise<MarketAnalyticsOverview> => {
  const response = await client.request<any>(`/api/margin/markets/${protocol}`)
  return {
    protocolMetrics: (response.protocol_metrics ?? []).map(mapProtocolMetric),
    marketMetrics: (response.market_metrics ?? []).map(mapMarketMetric),
  }
}

export const fetchMarketHistoryAnalytics = async (
  client: HttpClient,
  protocol: string,
  marketId: string,
  options?: { limit?: number },
): Promise<MarketHistoryResult> => {
  const params = new URLSearchParams()
  params.append('market_id', marketId)
  if (options?.limit) params.append('limit', options.limit.toString())

  const response = await client.request<any>(
    `/api/margin/markets/${protocol}/history?${params.toString()}`,
  )

  return {
    marketId: response.market_id,
    history: (response.history ?? []).map(mapMarketHistory),
  }
}

/**
 * Adjust collateral for a margin position
 * @param client HTTP client instance
 * @param params Adjustment parameters
 * @returns Transaction receipt
 */
export const adjustCollateral = async (
  client: HttpClient,
  params: AdjustCollateralParams,
): Promise<MarginTransactionReceipt> => {
  return client.request<MarginTransactionReceipt>('/margin/adjust', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  })
}

/**
 * Repay borrowed amount for a position
 * @param client HTTP client instance
 * @param params Repayment parameters
 * @returns Transaction receipt
 */
export const repayBorrow = async (
  client: HttpClient,
  params: RepayBorrowParams,
): Promise<MarginTransactionReceipt> => {
  return client.request<MarginTransactionReceipt>('/margin/repay', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  })
}

/**
 * Close a margin position (repay all debt and withdraw collateral)
 * @param client HTTP client instance
 * @param params Close position parameters
 * @returns Transaction receipt
 */
export const closePosition = async (
  client: HttpClient,
  params: ClosePositionParams,
): Promise<MarginTransactionReceipt> => {
  return client.request<MarginTransactionReceipt>('/margin/close', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  })
}

/**
 * Force sync positions from on-chain state
 * @param client HTTP client instance
 * @param address User wallet address
 * @returns Sync status
 */
export const syncMarginPositions = async (
  client: HttpClient,
  address: string,
): Promise<{ synced: boolean; positionsCount: number; timestamp: string }> => {
  return client.request(`/margin/sync/${address}`, {
    method: 'POST',
  })
}

// ==================== Real API Functions (Match Rust Backend) ====================

/**
 * Fetch all margin positions for a user (REAL API)
 * Matches GET /api/margin/positions/:address from Rust backend
 * @param client HTTP client instance
 * @param address User wallet address
 * @returns Complete positions response with account summary and breakdowns
 */
export const fetchRealMarginPositions = async (
  client: HttpClient,
  address: string,
): Promise<RealPositionsResponse> => {
  return client.request<RealPositionsResponse>(`/api/margin/positions/${address}`)
}

/**
 * Fetch margin health metrics (REAL API)
 * Matches GET /api/margin/health/:address from Rust backend
 * @param client HTTP client instance
 * @param address User wallet address
 * @returns Health metrics with weighted collateral/debt calculations
 */
export const fetchRealMarginHealth = async (
  client: HttpClient,
  address: string,
): Promise<RealHealthResponse> => {
  return client.request<RealHealthResponse>(`/api/margin/health/${address}`)
}

/**
 * Trigger on-chain position synchronization (REAL API)
 * Matches POST /api/margin/sync/:address from Rust backend
 * @param client HTTP client instance
 * @param address User wallet address
 * @param request Sync request with optional protocol filter
 * @returns Sync response with updated metrics
 */
export const syncRealMarginPositions = async (
  client: HttpClient,
  address: string,
  request: RealSyncRequest = { protocols: null },
): Promise<RealSyncResponse> => {
  return client.request<RealSyncResponse>(`/api/margin/sync/${address}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  })
}

/**
 * Get oracle price for an asset with multi-oracle aggregation
 * @param client HTTP client instance
 * @param query Oracle price query parameters
 * @returns Aggregated price from multiple oracles
 */
export const fetchOraclePrice = async (
  client: HttpClient,
  query: OraclePriceQuery,
): Promise<OraclePriceResponse> => {
  const params = new URLSearchParams()
  if (query.oracles && query.oracles.length > 0) {
    params.append('oracles', query.oracles.join(','))
  }
  if (query.includeConfidence !== undefined) {
    params.append('include_confidence', query.includeConfidence.toString())
  }

  const queryString = params.toString()
  const path = `/oracle/price/${query.asset}${queryString ? `?${queryString}` : ''}`

  return client.request<OraclePriceResponse>(path)
}

/**
 * Get oracle prices for multiple assets at once
 * @param client HTTP client instance
 * @param assets Array of asset symbols
 * @param includeConfidence Whether to include confidence intervals
 * @returns Map of asset to price data
 */
export const fetchOraclePrices = async (
  client: HttpClient,
  assets: string[],
  includeConfidence = false,
): Promise<Record<string, OraclePriceResponse>> => {
  const params = new URLSearchParams()
  params.append('assets', assets.join(','))
  if (includeConfidence) {
    params.append('include_confidence', 'true')
  }

  return client.request<Record<string, OraclePriceResponse>>(`/oracle/prices?${params.toString()}`)
}

/**
 * Validate a borrow amount against protocol constraints
 * @param client HTTP client instance
 * @param params Validation parameters
 * @returns Validation result with calculated metrics
 */
export const validateBorrowAmount = async (
  client: HttpClient,
  params: {
    protocol: string
    collateralAmount: string
    borrowAmount: string
    collateralAsset: string
    borrowAsset: string
  },
): Promise<{
  valid: boolean
  ltv: number
  healthFactor: number
  liquidationPrice: string
  errors?: string[]
}> => {
  return client.request('/margin/validate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  })
}
