import type { Address } from 'viem'
import type { NormalizedTypedData, ServerTypedData } from '../types'

export const normalizeServerTypedData = (typed: ServerTypedData): NormalizedTypedData => {
  const rawChainId = typed.domain.chainId ?? typed.domain.chain_id
  const chainId = normalizeChainId(rawChainId)
  const verifyingContract = normalizeAddress(
    (typed.domain.verifyingContract ?? typed.domain.verifying_contract) as Address | undefined,
  )

  const domain = {
    name: typed.domain.name,
    version: typed.domain.version,
    chainId,
    verifyingContract,
  }

  const types = Object.entries(typed.types).reduce<Record<string, { name: string; type: string }[]>>(
    (acc, [key, fields]) => {
      acc[key] = fields.map((field) => ({ name: field.name, type: field.type }))
      return acc
    },
    {},
  )

  const primaryType = typed.primaryType ?? typed.primary_type ?? 'PermitSingle'

  return {
    domain,
    types,
    primaryType,
    message: typed.message,
  }
}

const normalizeChainId = (value: unknown): number => {
  if (typeof value === 'number') {
    return value
  }
  if (typeof value === 'string') {
    if (value.startsWith('0x') || value.startsWith('0X')) {
      return parseInt(value, 16)
    }
    const parsed = Number(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return 0
}

const normalizeAddress = (value?: Address): Address => {
  if (!value) {
    return '0x0000000000000000000000000000000000000000'
  }
  return value
}
