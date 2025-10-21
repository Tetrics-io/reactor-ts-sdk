import type { Address } from 'viem'

export type SupportedChain = 'ethereum' | 'hyperliquid'
export type ChainLabel = 'Ethereum' | 'Hyperliquid' | string

export type ExecutionMode = 'atomic' | 'sequential'

export interface ActionStep {
  chain: SupportedChain | ChainLabel
  protocol: string
  method: string
  params: Record<string, unknown>
  value?: string
  recipient?: string
  skip_on_failure?: boolean
}

export interface ActionOutcome {
  protocol: string
  method: string
  chain: string
  success: boolean
  tx_hash?: string | null
  gas_used?: string | null
  gas_price?: string | null
  gas_cost?: string | null
  output_amount?: string | null
  error?: string | null
  execution_order: number
}

export interface FeeTransfer {
  chain: string
  asset: string
  amount: string
  tx_hash?: string | null
  success: boolean
  error?: string | null
}

export interface GasCompensationRecord {
  relayer_address: string
  total_gas_used: string
  gas_price: string
  compensation_amount: string
  tx_hash?: string | null
  success: boolean
  error?: string | null
}

export interface FeeSummary {
  total_fees_collected: Record<string, string>
  fee_transactions: FeeTransfer[]
  collection_success: boolean
  error?: string | null
  gas_compensation?: GasCompensationRecord | null
}

export interface ExecutionReceipt {
  execution_id?: string | null
  user_address?: string | null
  success: boolean
  total_gas_used: string
  total_gas_cost?: string | null
  action_results?: ActionOutcome[]
  execution_time_ms: number
  error?: string | null
  fee_collection?: FeeSummary | null
  strategy_results?: ActionOutcome[]
}

export interface ValidationReport {
  valid: boolean
  errors: string[]
  warnings: string[]
  total_steps: number
  estimated_total_gas: string
}

export interface ProtocolDescriptor {
  name: string
  chain: ChainLabel
  version: string
  description: string
  supported_methods: string[]
  contract_address: Address
  requires_approval: boolean
}

export interface ProtocolIndex {
  protocols: ProtocolDescriptor[]
  protocols_by_chain: Record<string, string[]>
  total_protocols: number
}

export interface RegistryStatistics {
  total_adapters: number
  chains_supported: number
  protocols_by_chain: Record<string, number>
}

export interface DiscoveryOverview {
  total_protocols_discovered: number
  total_protocols_enabled: number
  protocols_by_chain: Record<string, string[]>
  health_status: Record<string, boolean>
  discovery_stats: RegistryStatistics
  last_config_reload?: number | null
}

export interface AssetBreakdown {
  native_token: string
  tokens: Record<string, string>
}

export interface BalanceSnapshot {
  account: string
  balances_by_chain: Record<string, AssetBreakdown>
}

export interface HealthOverview {
  status: string
  service: string
  version: string
  chains_supported: string[]
  protocols_discovered: number
  discovery_service_status: string
  adapter_health: Record<string, boolean>
}

export interface TypedDataField {
  name: string
  type: string
}

export interface ServerTypedDataDomain {
  name: string
  version: string
  chainId?: number | string
  chain_id?: number | string
  verifyingContract?: Address
  verifying_contract?: Address
}

export interface ServerTypedData {
  types: Record<string, TypedDataField[]>
  primaryType?: string
  primary_type?: string
  domain: ServerTypedDataDomain
  message: Record<string, unknown>
}

export interface PermitSignaturePayload {
  typed_data: ServerTypedData
  execution_preview: string
  gas_estimate: number
  gas_savings_estimate: number
}

export interface NormalizedTypedData {
  domain: { name: string; version: string; chainId: number; verifyingContract: Address }
  types: Record<string, { name: string; type: string }[]>
  primaryType: string
  message: Record<string, unknown>
}

export interface PreparedPermitData extends PermitSignaturePayload {
  normalizedTypedData: NormalizedTypedData
  requiresPermit: boolean
}

// Signer abstraction to hide complexity
export type SignerFunction = (typedData: NormalizedTypedData) => Promise<`0x${string}`>
