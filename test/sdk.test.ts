import { describe, it, expect, vi, beforeAll } from 'vitest'
import {
  TetricsClient,
  normalizeServerTypedData,
  type ServerTypedData,
  TetricsApiError,
  type ActionStep,
  type ExecutionReceipt,
} from '../src/index'
import { privateKeyToAccount } from 'viem/accounts'
import { signPermit2TypedData } from '../src/utils/permit2'

const createMockResponse = (ok: boolean, status: number, body: unknown) =>
  ({
    ok,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    headers: {
      get: (key: string) => (key.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
  }) as unknown as Response

const API_URL = process.env.TETRICS_API_URL || 'http://localhost:4001'
const RUN_INTEGRATION = process.env.TETRICS_SDK_INTEGRATION === '1'
const describeIntegration = RUN_INTEGRATION ? describe : describe.skip
const TEST_PRIVATE_KEY = (process.env.TETRICS_TEST_PRIVATE_KEY ||
  process.env.ANVIL_PRIVATE_KEY ||
  // Default Anvil key (first account) – safe fallback for local testing
  '0x59c6995e998f97a5a0044976f7d2f3f9cbe9b4a630be3b173c0f0cec7c993f39') as `0x${string}`

async function apiAvailable(endpoint: string): Promise<boolean> {
  try {
    const response = await fetch(`${endpoint}/health`)
    return response.ok
  } catch {
    return false
  }
}

describe('Tetrics SDK', () => {
  it('normalizes server typed data with mixed casing', () => {
    const typed: ServerTypedData = {
      domain: {
        name: 'Permit2',
        version: '1',
        chain_id: '0x1',
        verifying_contract: '0x0000000000000000000000000000000000000001' as const,
      },
      primary_type: 'PermitSingle',
      types: {
        PermitSingle: [{ name: 'contents', type: 'string' }],
      },
      message: { contents: 'hello' },
    }

    const normalized = normalizeServerTypedData(typed)
    expect(normalized.domain.chainId).toBe(1)
    expect(normalized.primaryType).toBe('PermitSingle')
  })

  it('uses supplied fetch implementation for health checks', async () => {
    const sampleHealth = {
      status: 'healthy',
      service: 'tetrics-api',
      version: '2.0.0',
      chains_supported: ['ethereum'],
      protocols_discovered: 3,
      discovery_service_status: 'active',
      adapter_health: { lido: true },
    }

    const mockFetch = vi.fn(async () => createMockResponse(true, 200, sampleHealth))
    const client = new TetricsClient({
      baseUrl: 'https://api.test',
      fetch: mockFetch as unknown as typeof fetch,
    })

    const result = await client.getHealth()
    expect(result).toEqual(sampleHealth)
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(mockFetch.mock.calls[0][0]).toBe('https://api.test/health')
  })

  it('throws a TetricsApiError when the API returns an error payload', async () => {
    const mockFetch = vi.fn(async () => createMockResponse(false, 400, { message: 'bad request' }))
    const client = new TetricsClient({
      baseUrl: 'https://api.test',
      fetch: mockFetch as unknown as typeof fetch,
    })

    await expect(client.getHealth()).rejects.toMatchObject({
      name: 'TetricsApiError',
      status: 400,
      message: 'bad request',
    } satisfies Partial<TetricsApiError>)
  })

  it('normalizes action chains when executing with permit data', async () => {
    const typedData: ServerTypedData = {
      domain: {
        name: 'Permit2',
        version: '1',
        chainId: '0x1',
        verifyingContract: '0x000000000022d473030f116ddee9f6b43ac78ba3' as const,
      },
      primaryType: 'PermitBatchTransferFrom',
      types: {
        TokenPermissions: [
          { name: 'token', type: 'address' },
          { name: 'amount', type: 'uint256' },
        ],
        PermitBatchTransferFrom: [
          { name: 'permitted', type: 'TokenPermissions[]' },
          { name: 'spender', type: 'address' },
          { name: 'nonce', type: 'uint256' },
          { name: 'deadline', type: 'uint256' },
        ],
      },
      message: {
        permitted: [
          {
            token: '0xae7ab96520de3a18e5e111b5eaab095312d7fe84',
            amount: '0x71afd498d0000',
          },
        ],
        spender: '0x534cde573e92d5aabf64d2edb4ddfca043ae5995',
        nonce: '0x01',
        deadline: '0x64',
      },
    }

    const normalized = normalizeServerTypedData(typedData)
    const privateKey = `0x${'11'.repeat(32)}` as `0x${string}`
    const account = privateKeyToAccount(privateKey)
    const signature = signPermit2TypedData(privateKey, {
      domain: normalized.domain,
      types: normalized.types,
      primaryType: normalized.primaryType,
      message: normalized.message,
    } as any)

    const executionResponse: ExecutionReceipt = {
      execution_id: 'exec-1',
      user_address: account.address,
      success: true,
      total_gas_used: '0x0',
      total_gas_cost: null,
      action_results: [],
      execution_time_ms: 123,
      error: null,
      fee_collection: null,
    }

    const mockFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const parsedBody = init?.body ? JSON.parse(init.body as string) : null
      expect(parsedBody.actions[0].chain).toBe('Hyperliquid')
      expect(parsedBody.user_address).toBe(account.address)
      return createMockResponse(true, 200, executionResponse)
    })

    const client = new TetricsClient({
      baseUrl: 'https://api.test',
      fetch: mockFetch as unknown as typeof fetch,
    })

    const result = await client.executePlanWithPermit({
      name: 'test-permit',
      steps: [
        {
          chain: 'hyperliquid',
          protocol: 'demo',
          method: 'doThing',
          params: {},
        },
      ],
      typedData,
      signature: signature as `0x${string}`,
      expectedSigner: account.address,
    })

    expect(result).toEqual(executionResponse)
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })
})

describeIntegration('Tetrics SDK Integration', () => {
  const client = new TetricsClient({ baseUrl: API_URL })
  beforeAll(async () => {
    const reachable = await apiAvailable(API_URL)
    if (!reachable) {
      throw new Error(`Tetrics API must be reachable at ${API_URL} for integration tests`)
    }
  })

  it('runs an atomic Lido flow end-to-end', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Ethereum',
        protocol: 'lido',
        method: 'deposit',
        params: { amount: '100000000000000000' },
        value: '100000000000000000',
      },
    ]

    const execution = await client.executePlanWithPrivateKey({
      name: `sdk-lido-${Date.now()}`,
      steps: actions,
      userPrivateKey: TEST_PRIVATE_KEY,
      executionMode: 'atomic',
    })

    expect(execution.success).toBe(true)
    expect(execution.action_results?.length || 0).toBeGreaterThan(0)
  }, 120_000)

  const runPermitIntegration = process.env.TETRICS_REQUIRE_PERMIT === '1'
  ;(runPermitIntegration ? it : it.skip)('executes a permit-enabled wrap flow', async () => {
    const wrapActions: ActionStep[] = [
      {
        chain: 'Ethereum',
        protocol: 'wsteth',
        method: 'wrap',
        params: { stETHAmount: '50000000000000000' },
      },
    ]

    const account = privateKeyToAccount(TEST_PRIVATE_KEY)
    const prepared = await client.preparePermit(wrapActions, account.address as `0x${string}`)
    if (!prepared.requiresPermit) {
      const fallback = await client.executePlanDirect({
        name: `sdk-wrap-fallback-${Date.now()}`,
        steps: wrapActions,
        userAddress: account.address as `0x${string}`,
        executionMode: 'atomic',
      })
      expect(fallback.success).toBe(true)
      return
    }

    const signature = signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)

    const result = await client.executePlanWithPermit({
      name: `sdk-wrap-${Date.now()}`,
      steps: wrapActions,
      typedData: prepared.typed_data,
      signature: signature as `0x${string}`,
      expectedSigner: account.address as `0x${string}`,
    })

    expect(result.success).toBe(true)
    expect(result.action_results?.length || 0).toBeGreaterThan(0)
  }, 120_000)
})
