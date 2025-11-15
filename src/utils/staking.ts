import { parseUnits } from 'viem'

import type {
  NormalizedStakingActionPayload,
  StakingActionPayload,
} from '../types'

const AMOUNT_KEY_REGEX = /amount/i

export const toWei = (amount: string | number, decimals: number = 18): string => {
  const value = typeof amount === 'number' ? amount.toString() : amount.trim()
  if (!value) {
    throw new Error('Amount must be provided')
  }
  return parseUnits(value, decimals).toString()
}

export interface NormalizeStakingOptions {
  decimals?: number
  defaultMethod?: string
  autoFillAmountFields?: boolean
}

export const normalizeStakingPayload = (
  payload: StakingActionPayload,
  options: NormalizeStakingOptions = {},
): NormalizedStakingActionPayload => {
  const {
    isAmountWei,
    decimals: payloadDecimals,
    extra_params,
    method: payloadMethod,
    ...rest
  } = payload

  const decimals = options.decimals ?? payloadDecimals ?? 18
  const amountWei = isAmountWei ? rest.amount : toWei(rest.amount, decimals)
  const method = payloadMethod ?? options.defaultMethod

  const normalizedExtraParams: Record<string, unknown> = extra_params
    ? { ...extra_params }
    : {}

  if (!isAmountWei) {
    for (const [key, value] of Object.entries(normalizedExtraParams)) {
      if (
        typeof value === 'string' &&
        AMOUNT_KEY_REGEX.test(key) &&
        key.toLowerCase() !== 'amount_wei'
      ) {
        normalizedExtraParams[key] = toWei(value, decimals)
      } else if (typeof value === 'number' && AMOUNT_KEY_REGEX.test(key)) {
        normalizedExtraParams[key] = toWei(value, decimals)
      }
    }
  }

  if (options.autoFillAmountFields !== false) {
    if (
      method &&
      method.toLowerCase().includes('wrap') &&
      normalizedExtraParams.stETHAmount === undefined
    ) {
      normalizedExtraParams.stETHAmount = amountWei
    }

    if (
      method &&
      method.toLowerCase().includes('unwrap') &&
      normalizedExtraParams.wstETHAmount === undefined
    ) {
      normalizedExtraParams.wstETHAmount = amountWei
    }
  }

  const normalized: NormalizedStakingActionPayload = {
    ...rest,
    amount: amountWei,
    method,
  }

  if (Object.keys(normalizedExtraParams).length > 0) {
    normalized.extra_params = normalizedExtraParams
  }

  return normalized
}
