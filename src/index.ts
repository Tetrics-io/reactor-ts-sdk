export { TetricsClient, type TetricsClientOptions } from './core/client'

export * from './types'
export * from './clients/credentials'
export * from './errors/tetricsError'
export { normalizeActionSteps } from './utils/chain'
export { normalizeServerTypedData } from './utils/typedData'
export { normalizeStakingPayload, toWei } from './utils/staking'
export {
  analyzeRouting,
  validateClientRouting,
  requiresUserSigning,
  requiresBackendRelayer,
  explainRoutingDecision,
  validateSdkMethod,
} from './utils/routing'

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
  RoutingDecision,
  SigningMode,
  RoutingViolationError,
} from './types'
