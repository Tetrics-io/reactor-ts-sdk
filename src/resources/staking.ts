import type { HttpClient } from '../clients/httpClient'
import type {
  NormalizedStakingActionPayload,
  StakingActionPayload,
  StakingExecutionResponse,
  StakingMetricsResponse,
  StakingPreviewResponse,
  StakingProtocolsResponse,
  StakingDirectResponse,
  StakingBroadcastResponse,
} from '../types'
import type { NormalizeStakingOptions } from '../utils'
import { normalizeStakingPayload } from '../utils'

export const listStakingProtocols = async (client: HttpClient): Promise<StakingProtocolsResponse> => {
  // API returns ProtocolIndex format, but SDK expects StakingProtocolsResponse format
  const response = await client.request<{ protocols: any[] }>('/protocols')

  // Transform to StakingProtocolsResponse format - pass through backend data
  const chains = new Set<string>()
  const protocolNames: string[] = []
  const execution_profiles = response.protocols.map((p) => {
    chains.add(p.chain)
    protocolNames.push(p.name)
    return {
      name: p.name,
      display_name: p.name.charAt(0).toUpperCase() + p.name.slice(1),
      chain: p.chain.toLowerCase(),
      description: p.description,
      methods: p.supported_methods || [],
      asset_symbol: p.asset_symbol || 'UNKNOWN', // Pass through from backend
      decimals: p.decimals || 18, // Pass through from backend
      tags: p.tags || [], // Pass through tags from backend
      category: p.category, // Pass through category from backend
      protocol_type: p.protocol_type, // Pass through protocol type from backend
    }
  })

  return {
    chains: Array.from(chains).map((c) => c.toLowerCase()),
    protocols: protocolNames,
    total: response.protocols.length,
    execution_profiles,
  }
}

export const fetchStakingMetrics = (
  client: HttpClient,
  protocol: string,
  chain?: string,
): Promise<StakingMetricsResponse> => {
  const params = new URLSearchParams()
  if (chain) params.set('chain', chain)
  return client.request(`/api/staking/${protocol}/metrics${params.size ? `?${params}` : ''}`)
}

export const previewStakingAction = (
  client: HttpClient,
  protocol: string,
  payload: StakingActionPayload,
  options: NormalizeStakingOptions = {},
): Promise<StakingPreviewResponse> =>
  client.request(`/staking/${protocol.toLowerCase()}/preview`, {
    method: 'POST',
    body: JSON.stringify(normalizeStakingPayload(payload, options)),
  })

export const executeStakingAction = (
  client: HttpClient,
  protocol: string,
  payload: StakingActionPayload,
  options: NormalizeStakingOptions = {},
): Promise<StakingExecutionResponse> => {
  const normalized = normalizeStakingPayload(payload, options)
  const requestPayload: NormalizedStakingActionPayload = {
    ...normalized,
    mode: normalized.mode ?? 'direct',
  }

  // Ensure all required fields are present for backend API
  return client.request(`/staking/${protocol.toLowerCase()}/stake`, {
    method: 'POST',
    body: JSON.stringify(requestPayload),
  })
}

/**
 * Execute staking action with wallet signing (no relayer)
 * Handles Permit2 gasless approvals automatically
 *
 * @param client HttpClient instance
 * @param protocol Protocol name (e.g., "wsteth", "lido")
 * @param payload Staking action payload
 * @param walletSigner Function to sign EIP-712 typed data or transactions
 * @returns Execution receipt with transaction hash
 */
export const executeStakingWithWallet = async (
  client: HttpClient,
  protocol: string,
  payload: StakingActionPayload,
  walletSigner: (data: any) => Promise<`0x${string}`>,
  options: NormalizeStakingOptions = {},
): Promise<StakingBroadcastResponse> => {
  const normalized = normalizeStakingPayload(payload, options)

  const prepareResponse = await client.request<StakingDirectResponse | StakingExecutionResponse>(
    `/staking/${protocol.toLowerCase()}/stake`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...normalized,
        mode: 'direct',
      }),
    },
  )

  if (prepareResponse.mode !== 'direct') {
    throw new Error('Expected direct mode response when preparing staking transaction')
  }

  const unsignedTx = prepareResponse.unsigned_transaction

  // Transform API response (snake_case) to viem format (camelCase)
  const viemTransaction = {
    to: unsignedTx.to as `0x${string}`,
    data: unsignedTx.data as `0x${string}`,
    value: BigInt(unsignedTx.value),
    chainId: unsignedTx.chain_id,
    nonce: unsignedTx.nonce ? Number(unsignedTx.nonce) : undefined,
    gas: unsignedTx.gas_estimate ? BigInt(unsignedTx.gas_estimate.toString()) : undefined,
    gasPrice: unsignedTx.gas_price ? BigInt(unsignedTx.gas_price.toString()) : undefined,
    maxFeePerGas: unsignedTx.max_fee_per_gas ? BigInt(unsignedTx.max_fee_per_gas.toString()) : undefined,
    maxPriorityFeePerGas: unsignedTx.max_priority_fee_per_gas ? BigInt(unsignedTx.max_priority_fee_per_gas.toString()) : undefined,
  }

  // Step 2: Sign the transaction
  const signature = await walletSigner(viemTransaction)

  // Step 3: Broadcast signed transaction
  const broadcastResponse = await client.request<StakingBroadcastResponse | StakingExecutionResponse>(
    `/staking/${protocol.toLowerCase()}/stake`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...normalized,
        signed_transaction: signature,
        mode: 'broadcast',
      }),
    },
  )

  if (broadcastResponse.mode !== 'broadcast') {
    throw new Error('Broadcast response did not return broadcast mode payload')
  }

  return broadcastResponse
}
