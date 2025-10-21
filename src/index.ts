export { TetricsClient, type TetricsClientOptions } from './core/client'

export * from './types'
export * from './clients/credentials'
export * from './errors/tetricsError'
export { normalizeActionSteps } from './utils/chain'
export { normalizeServerTypedData } from './utils/typedData'

// Re-export key types with simpler names for better DX
export type {
  ActionStep,
  ExecutionReceipt,
  PreparedPermitData,
  ValidationReport,
  HealthOverview,
  ProtocolIndex,
  DiscoveryOverview,
  BalanceSnapshot,
  PermitSignaturePayload,
  SignerFunction,
} from './types'
