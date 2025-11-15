/**
 * Execution routing types and validation for Tetrics SDK
 * Enforces optimized routing as hard rules based on action count and chain detection
 */

import type { ActionStep, SupportedChain } from './shared'

/**
 * Signing modes that determine who signs and pays for gas
 * These are hard-enforced based on the action structure
 */
export type SigningMode = 'direct' | 'direct_multicall' | 'cross_chain_relayer'

/**
 * Detailed information about the execution routing decision
 */
export interface RoutingDecision {
  /**
   * The signing mode that will be used (hard rule, not negotiable)
   */
  mode: SigningMode

  /**
   * Whether the backend relayer is required
   */
  requires_relayer: boolean

  /**
   * Who pays the gas fees
   */
  gas_payer: 'user' | 'backend'

  /**
   * Whether Permit2 approvals are needed
   */
  uses_permit2: boolean

  /**
   * List of chains involved in the execution
   */
  chains: string[]

  /**
   * Total number of actions
   */
  action_count: number

  /**
   * Reason for the routing decision
   */
  reason: string
}

/**
 * Error thrown when routing validation fails
 */
export class RoutingViolationError extends Error {
  constructor(
    public readonly violation: string,
    public readonly expected: SigningMode,
    public readonly reason: string,
  ) {
    super(`Routing violation: ${violation}. Expected mode: ${expected}. Reason: ${reason}`)
    this.name = 'RoutingViolationError'
  }
}

/**
 * Determines the required signing mode based on action structure
 * These are HARD RULES that cannot be overridden
 *
 * Rules:
 * 1. Empty actions → relayer mode (edge case)
 * 2. Single action → direct mode (user signs directly)
 * 3. Multiple actions, same chain → direct_multicall (Permit2 batch, user signs once)
 * 4. Multiple actions, different chains → cross_chain_relayer (backend coordinates)
 */
export function determineSigningMode(steps: ActionStep[]): RoutingDecision {
  // Rule 1: Empty actions → relayer mode (shouldn't happen in practice)
  if (steps.length === 0) {
    return {
      mode: 'cross_chain_relayer',
      requires_relayer: true,
      gas_payer: 'backend',
      uses_permit2: false,
      chains: [],
      action_count: 0,
      reason: 'No actions provided (edge case)',
    }
  }

  // Rule 2: Single action → direct mode (user signs directly)
  if (steps.length === 1) {
    return {
      mode: 'direct',
      requires_relayer: false,
      gas_payer: 'user',
      uses_permit2: false,
      chains: [steps[0].chain],
      action_count: 1,
      reason: 'Single action - user signs and executes directly',
    }
  }

  // Rule 3 & 4: Multiple actions - check if same chain or cross-chain
  const firstChain = normalizeChain(steps[0].chain)
  const chains = steps.map((step) => normalizeChain(step.chain))
  const uniqueChains = Array.from(new Set(chains))
  const sameChain = uniqueChains.length === 1

  if (sameChain) {
    // Rule 3: Same chain → direct_multicall with Permit2
    return {
      mode: 'direct_multicall',
      requires_relayer: false,
      gas_payer: 'user',
      uses_permit2: true,
      chains: uniqueChains,
      action_count: steps.length,
      reason: `Multiple actions on same chain (${firstChain}) - user signs once via Permit2 batch`,
    }
  } else {
    // Rule 4: Different chains → cross_chain_relayer
    return {
      mode: 'cross_chain_relayer',
      requires_relayer: true,
      gas_payer: 'backend',
      uses_permit2: false,
      chains: uniqueChains,
      action_count: steps.length,
      reason: `Cross-chain execution (${uniqueChains.join(', ')}) - backend coordinates`,
    }
  }
}

/**
 * Validates that the requested execution method matches the routing decision
 * Throws RoutingViolationError if there's a mismatch
 */
export function validateRoutingCompliance(steps: ActionStep[], requestedMode?: string): RoutingDecision {
  const decision = determineSigningMode(steps)

  // If a specific mode was requested, validate it matches the rules
  if (requestedMode && requestedMode !== decision.mode) {
    throw new RoutingViolationError(
      `Requested mode '${requestedMode}' conflicts with required mode '${decision.mode}'`,
      decision.mode,
      decision.reason,
    )
  }

  return decision
}

/**
 * Normalizes chain names to lowercase for comparison
 */
function normalizeChain(chain: string): string {
  return chain.toLowerCase().trim()
}

/**
 * Type guard to check if routing decision requires user signing
 */
export function requiresUserSigning(decision: RoutingDecision): boolean {
  return decision.gas_payer === 'user'
}

/**
 * Type guard to check if routing decision requires backend relayer
 */
export function requiresBackendRelayer(decision: RoutingDecision): boolean {
  return decision.requires_relayer
}

/**
 * Get user-friendly explanation of the routing decision
 */
export function explainRoutingDecision(decision: RoutingDecision): string {
  const lines: string[] = [
    `Execution Mode: ${decision.mode}`,
    `Gas Payer: ${decision.gas_payer}`,
    `Action Count: ${decision.action_count}`,
    `Chains: ${decision.chains.join(', ')}`,
  ]

  if (decision.uses_permit2) {
    lines.push('Uses Permit2: Yes (gasless approvals)')
  }

  if (decision.requires_relayer) {
    lines.push('Relayer Required: Yes (cross-chain coordination)')
  }

  lines.push(`Reason: ${decision.reason}`)

  return lines.join('\n')
}
