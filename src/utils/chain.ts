import type { ActionStep, ChainLabel, SupportedChain } from '../types'

export const normalizeChainLabel = (chain?: SupportedChain | ChainLabel): ChainLabel | undefined => {
  if (!chain) return chain
  const text = (typeof chain === 'string' ? chain : String(chain)).toLowerCase()
  if (text === 'ethereum') return 'Ethereum'
  if (text === 'hyperliquid') return 'Hyperliquid'
  return chain
}

export const normalizeActionSteps = (steps: ActionStep[]): ActionStep[] =>
  steps.map((step) => ({
    ...step,
    chain: normalizeChainLabel(step.chain) ?? step.chain,
  }))
