// Margin/Borrowing types for Tetrics SDK
// These match the frontend types but are designed for API communication

export type BorrowStatus = 'active' | 'repaid' | 'liquidated'
export type Chain = 'ethereum' | 'hyperliquid' | 'arbitrum' | 'optimism'
export type LendingProtocol = 'morpho' | 'aave' | 'compound' | 'spark' | 'radiant' | 'hyperlend' | 'felix' | 'hyperbeat'

export interface CollateralAsset {
  chain: Chain
  asset: string
  amount: string // Wei format
  valueUSD: string
  utilizationRate: number
  apy?: number
}

export interface BorrowPosition {
  id: string
  protocol: LendingProtocol
  chain: Chain

  // Collateral details
  collateralAsset: string
  collateralAmount: string // Wei format
  collateralValueUSD: string
  collateralAPY: number

  // Borrowed details
  borrowedAsset: string
  borrowedAmount: string // Wei format
  borrowedValueUSD: string
  borrowAPR: number

  // Risk metrics
  ltv: number
  maxLTV: number
  healthFactor: number
  liquidationThreshold: number
  liquidationPrice: string

  // Borrowing capacity
  availableToBorrow: string // Wei format
  borrowLimit: string // Wei format

  // Accrued interest
  accruedInterest: string // Wei format
  totalDebt: string // Wei format

  // Status
  status: BorrowStatus
  createdAt: string
  updatedAt: string
  repaidAt?: string

  // Cross-chain support
  isUnifiedMargin: boolean
  crossChainCollateral?: CollateralAsset[]

  // Transactions
  transactions?: BorrowTransaction[]
}

export interface BorrowTransaction {
  id: string
  type: 'borrow' | 'repay' | 'add_collateral' | 'remove_collateral' | 'liquidation'
  chain: Chain
  txHash: string
  timestamp: string
  amount?: string // Wei format
  amountUSD?: string
  fee: string // Wei format
  status: 'pending' | 'confirmed' | 'failed'
}

export interface ChainBreakdown {
  chain: Chain
  activeBorrows: number
  collateralUSD: string
  borrowedUSD: string
  debtUSD: string
}

export interface ProtocolBreakdown {
  protocol: LendingProtocol
  activeBorrows: number
  collateralUSD: string
  borrowedUSD: string
  avgAPR: number
}

export interface BorrowSummary {
  totalBorrowsActive: number
  totalBorrowsRepaid: number
  totalCollateralUSD: string
  totalBorrowedUSD: string
  totalDebtUSD: string
  avgHealthFactor: number
  positionsAtRisk: number

  chainBreakdown: ChainBreakdown[]
  protocolBreakdown: ProtocolBreakdown[]
}

export interface BorrowHistoryItem {
  position: BorrowPosition
  finalInterest: string // Wei format
  totalRepaid: string // Wei format
  borrowDuration: number // seconds
  effectiveAPR: number
}

export interface MarginHealthScore {
  healthFactor: number
  totalCollateralUSD: string
  totalBorrowedUSD: string
  totalDebtUSD: string
  isHealthy: boolean
  riskLevel: 'safe' | 'moderate' | 'warning' | 'critical'
}

export interface HealthSnapshot {
  timestamp: string
  healthFactor: number
  totalCollateralUSD: string
  totalBorrowedUSD: string
}

// API Request types
export interface AdjustCollateralParams {
  positionId: string
  action: 'add' | 'remove'
  amount: string // Wei format
  chain?: Chain
  asset?: string
}

export interface RepayBorrowParams {
  positionId: string
  amount: string // Wei format
  repayAll?: boolean
}

export interface ClosePositionParams {
  positionId: string
}

// Oracle price types
export type OracleSource = 'redstone' | 'pyth' | 'chainlink'

export interface OraclePriceQuery {
  asset: string
  oracles?: OracleSource[]
  includeConfidence?: boolean
}

export interface OraclePriceResponse {
  asset: string
  price: string // Wei format (scaled by decimals)
  median: string
  spread: number // Percentage
  confidence: number // Percentage
  sources: {
    oracle: OracleSource
    price: string
    timestamp: string
  }[]
  timestamp: string
}

// WebSocket event types
export interface MarginPositionUpdateEvent {
  type: 'position_update'
  address: string
  position: BorrowPosition
  changes: {
    field: string
    oldValue: any
    newValue: any
  }[]
}

export interface MarginHealthWarningEvent {
  type: 'health_warning'
  address: string
  healthFactor: number
  riskLevel: 'warning' | 'critical'
  message: string
}

export interface PriceUpdateEvent {
  type: 'price_update'
  asset: string
  price: string
  priceUSD: string
  change24h: number
}

export interface LiquidationAlertEvent {
  type: 'liquidation_alert'
  address: string
  positionId: string
  healthFactor: number
  liquidationPrice: string
  currentPrice: string
}

export type MarginWebSocketEvent =
  | MarginPositionUpdateEvent
  | MarginHealthWarningEvent
  | PriceUpdateEvent
  | LiquidationAlertEvent

// ==================== Real API Response Types (Match Rust Backend) ====================

/**
 * Response from GET /api/margin/positions/:address
 * Matches PositionsResponse in api/src/routes/margin.rs
 */
export interface RealPositionsResponse {
  margin_account: {
    address: string
    total_collateral_usd: string
    total_borrowed_usd: string
    net_value_usd: string
    health_factor: string | null
    risk_level: string
    position_count: number
    weighted_collateral_usd?: string
    weighted_debt_usd?: string
  }
  positions: {
    chain: string
    protocol: string
    asset: string
    position_type: string
    balance: string
    asset_price_usd: string
    value_usd: string
    collateral_weight: string | null
    borrow_weight: string | null
    apy: string | null
    last_synced_at: string
    chain_discount?: string
    weighted_value_usd?: string
    shares?: string | null
    share_price?: string | null
    price_details?: PositionPriceDetail | null
    metadata?: Record<string, unknown>
  }[]
  positions_by_chain: Record<string, {
    chain: string
    protocol: string
    asset: string
    position_type: string
    balance: string
    asset_price_usd: string
    value_usd: string
    collateral_weight: string | null
    borrow_weight: string | null
    apy: string | null
    last_synced_at: string
    chain_discount?: string
    weighted_value_usd?: string
    shares?: string | null
    share_price?: string | null
    price_details?: PositionPriceDetail | null
    metadata?: Record<string, unknown>
  }[]>
  collateral_positions: {
    chain: string
    protocol: string
    asset: string
    position_type: string
    balance: string
    asset_price_usd: string
    value_usd: string
    collateral_weight: string | null
    borrow_weight: string | null
    apy: string | null
    last_synced_at: string
    chain_discount?: string
    weighted_value_usd?: string
    shares?: string | null
    share_price?: string | null
    price_details?: PositionPriceDetail | null
    metadata?: Record<string, unknown>
  }[]
  debt_positions: {
    chain: string
    protocol: string
    asset: string
    position_type: string
    balance: string
    asset_price_usd: string
    value_usd: string
    collateral_weight: string | null
    borrow_weight: string | null
    apy: string | null
    last_synced_at: string
    chain_discount?: string
    weighted_value_usd?: string
    shares?: string | null
    share_price?: string | null
    price_details?: PositionPriceDetail | null
    metadata?: Record<string, unknown>
  }[]
  chain_summaries?: ChainSummary[]
  protocol_summaries?: ProtocolSummary[]
  market_overview?: MarketOverview[]
  top_exposures?: ExposureSummary[]
}

/**
 * Response from GET /api/margin/health/:address
 * Matches HealthResponse in api/src/routes/margin.rs
 */
export interface RealHealthResponse {
  address: string
  health_factor: string | null
  risk_level: string
  total_collateral_usd: string
  weighted_collateral_usd: string
  total_debt_usd: string
  weighted_debt_usd: string
  liquidation_threshold_usd: string
  distance_to_liquidation_pct: string
  max_borrowable_usd: string
}

/**
 * Response from POST /api/margin/sync/:address
 * Matches SyncResponse in api/src/routes/margin.rs
 */
export interface RealSyncResponse {
  address: string
  synced_positions: number
  total_collateral_usd: string
  total_borrowed_usd: string
  message: string
  job_id?: string
  duration_ms?: number
  processed_assets?: number
  protocol_count?: number
  started_at?: string
  completed_at?: string
}

/**
 * Request body for POST /api/margin/sync/:address
 * Matches SyncRequest in api/src/routes/margin.rs
 */
export interface RealSyncRequest {
  protocols: string[] | null
}

// ==================== Legacy API Response Types (For Compatibility) ====================

// API Response types
export interface MarginPositionsResponse {
  positions: BorrowPosition[]
  totalCount: number
  page?: number
  limit?: number
}

export interface MarginSummaryResponse extends BorrowSummary {
  address: string
  lastSyncedAt: string
}

export interface MarginHealthResponse extends MarginHealthScore {
  address: string
  positions: {
    positionId: string
    healthFactor: number
    isAtRisk: boolean
  }[]
}

export interface MarginHistoryResponse {
  history: BorrowHistoryItem[]
  totalCount: number
  page?: number
  limit?: number
}

// Query options
export interface MarginPositionsQueryOptions {
  status?: BorrowStatus
  chain?: Chain
  protocol?: LendingProtocol
  limit?: number
  offset?: number
}

export interface MarginHistoryQueryOptions {
  limit?: number
  offset?: number
  chain?: Chain
  protocol?: LendingProtocol
  startTime?: Date | string
  endTime?: Date | string
}

export interface HealthHistoryQueryOptions {
  startTime?: Date | string
  endTime?: Date | string
  interval?: 'hour' | 'day'
}

// Transaction response types
export interface MarginTransactionReceipt {
  txHash: string
  status: 'pending' | 'confirmed' | 'failed'
  blockNumber?: number
  gasUsed?: string
  effectiveGasPrice?: string
  timestamp?: string
  error?: string
}

export type MarketRiskLevel = 'low' | 'moderate' | 'high'

export interface MarketMetricEntry {
  id: number
  protocol: string
  chain: string
  marketId: string
  marketName?: string
  marketType?: string
  baseAsset?: string
  quoteAsset?: string
  totalSupply?: string
  totalSupplyUsd?: string
  totalBorrow?: string
  totalBorrowUsd?: string
  availableLiquidity?: string
  availableLiquidityUsd?: string
  utilizationPct?: string
  supplyApy?: string
  borrowApy?: string
  collateralFactor?: string
  liquidationThreshold?: string
  borrowCap?: string
  borrowCapUtilizationPct?: string
  oracleSource?: string
  oraclePrice?: string
  oracleConfidencePct?: string
  oracleAgeSeconds?: number
  riskScore?: MarketRiskLevel
  riskReasons: string[]
  alerts: string[]
  metadata: Record<string, any>
  updatedAt: string
  createdAt: string
}

export interface ProtocolMetricEntry {
  id: number
  protocol: string
  chain: string
  totalSupplyUsd?: string
  totalBorrowUsd?: string
  availableLiquidityUsd?: string
  utilizationPct?: string
  borrowCapUtilizationPct?: string
  collateralCoveragePct?: string
  staleOracleCount: number
  openIncidentCount: number
  riskScore?: MarketRiskLevel
  riskReasons: string[]
  metadata: Record<string, any>
  updatedAt: string
  createdAt: string
}

export interface MarketAnalyticsOverview {
  protocolMetrics: ProtocolMetricEntry[]
  marketMetrics: MarketMetricEntry[]
}

export interface MarketAnalyticsQuery {
  protocol?: string
  chain?: string
  asset?: string
  marketType?: string
  riskMin?: MarketRiskLevel
  riskMax?: MarketRiskLevel
}

export interface MarketHistoryEntry {
  marketMetricId: number
  snapshotTs: string
  totalSupply?: string
  totalBorrow?: string
  availableLiquidity?: string
  utilizationPct?: string
  supplyApy?: string
  borrowApy?: string
  borrowCapUtilizationPct?: string
  oraclePrice?: string
  riskScore?: MarketRiskLevel
  metadata: Record<string, any>
}

export interface MarketHistoryResult {
  marketId: string
  history: MarketHistoryEntry[]
}

export interface ChainSummary {
  chain: string
  position_count: number
  total_collateral_usd: string
  total_debt_usd: string
  weighted_collateral_usd: string
  weighted_debt_usd: string
}

export interface ProtocolSummary {
  protocol: string
  chains: string[]
  collateral_usd: string
  debt_usd: string
  net_exposure_usd: string
  position_count: number
}

export interface MarketOverview {
  protocol: string
  chain: string
  market: string
  component?: string | null
  asset: string
  balance: string
  value_usd: string
  rate_label?: string | null
  rate_value?: string | null
}

export interface ExposureSummary {
  protocol: string
  chain: string
  asset: string
  position_type: string
  balance: string
  value_usd: string
  weighted_value_usd: string
}

export interface PositionPriceSource {
  source: string
  price: string
  confidence: string
  timestamp: string
}

export interface PositionPriceDetail {
  price_usd: string
  median_price: string
  spread_pct: string
  confidence: string
  sources: PositionPriceSource[]
}
