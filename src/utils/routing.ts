/**
 * SDK-side routing utilities that mirror the Rust backend routing logic
 * These helpers allow the SDK to detect and validate execution routing client-side
 */

import type { ActionStep, RoutingDecision, SigningMode } from '../types'
import { RoutingViolationError } from '../types'

/**
 * SDK helper to determine routing decision before sending to backend
 * This matches the Rust backend logic exactly
 *
 * @param steps - Array of action steps to analyze
 * @returns Routing decision with mode and metadata
 */
export function analyzeRouting(steps: ActionStep[]): RoutingDecision {
  return determineSigningMode(steps)
}

/**
 * Client-side validation before calling backend
 * Prevents unnecessary API calls for invalid routing
 *
 * @param steps - Array of action steps
 * @param requestedMode - Optional mode to validate against
 * @returns Routing decision if valid
 * @throws RoutingViolationError if invalid
 */
export function validateClientRouting(
  steps: ActionStep[],
  requestedMode?: SigningMode,
): RoutingDecision {
  const decision = determineSigningMode(steps)

  if (requestedMode && requestedMode !== decision.mode) {
    throw createRoutingViolationError(decision, requestedMode)
  }

  return decision
}

/**
 * Internal implementation matching Rust backend rules
 */
function determineSigningMode(steps: ActionStep[]): RoutingDecision {
  // Rule 1: Empty actions → relayer mode (edge case)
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

  // Rule 2: Single action → direct mode
  if (steps.length === 1) {
    return {
      mode: 'direct',
      requires_relayer: false,
      gas_payer: 'user',
      uses_permit2: false,
      chains: [normalizeChain(steps[0].chain)],
      action_count: 1,
      reason: 'Single action - user signs and executes directly',
    }
  }

  // Rule 3 & 4: Multiple actions - check if same chain or cross-chain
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
      reason: `Multiple actions (${steps.length}) on same chain (${uniqueChains[0]}) - user signs once via Permit2 batch`,
    }
  } else {
    // Rule 4: Different chains → relayer
    return {
      mode: 'cross_chain_relayer',
      requires_relayer: true,
      gas_payer: 'backend',
      uses_permit2: false,
      chains: uniqueChains,
      action_count: steps.length,
      reason: `Cross-chain execution (${uniqueChains.join(', ')}) - backend coordinates across chains`,
    }
  }
}

/**
 * Normalize chain names for comparison
 */
function normalizeChain(chain: string): string {
  return chain.toLowerCase().trim()
}

/**
 * Create a routing violation error with helpful message
 */
function createRoutingViolationError(
  decision: RoutingDecision,
  requested: SigningMode,
): RoutingViolationError {
  const violation = `Requested mode '${requested}' conflicts with required mode '${decision.mode}'`

  return new RoutingViolationError(violation, decision.mode, decision.reason) as any
}

/**
 * Check if given steps require user signing
 */
export function requiresUserSigning(decision: RoutingDecision): boolean {
  return decision.gas_payer === 'user'
}

/**
 * Check if given steps require backend relayer
 */
export function requiresBackendRelayer(decision: RoutingDecision): boolean {
  return decision.requires_relayer
}

/**
 * Get user-friendly explanation of routing decision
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

/**
 * Validate that the correct SDK method is being used for the action structure
 * Throws helpful error if wrong method is used
 */
export function validateSdkMethod(
  steps: ActionStep[],
  method: 'executePlanDirect' | 'executePlanWithPermit' | 'executePlanWithPrivateKey' | 'executeStakingWithWallet',
): void {
  const decision = analyzeRouting(steps)

  // executePlanWithPrivateKey should ONLY be used for development/testing
  if (method === 'executePlanWithPrivateKey') {
    console.warn(
      `⚠️  WARNING: executePlanWithPrivateKey() sends your private key to the backend. ` +
        `This method is for DEVELOPMENT/TESTING only. ` +
        `Use executeStakingWithWallet() or executeWithAddress() for production.`,
    )
  }

  // Validate method matches routing decision
  if (method === 'executePlanDirect' && decision.requires_relayer) {
    throw new Error(
      `Cannot use executePlanDirect() for cross-chain execution. ` +
        `This strategy requires relayer mode. ` +
        `Chains involved: ${decision.chains.join(', ')}`,
    )
  }

  if (method === 'executeStakingWithWallet' && decision.mode === 'cross_chain_relayer') {
    throw new Error(
      `Cannot use executeStakingWithWallet() for cross-chain execution. ` +
        `Cross-chain strategies require backend relayer coordination. ` +
        `Chains involved: ${decision.chains.join(', ')}`,
    )
  }
}
