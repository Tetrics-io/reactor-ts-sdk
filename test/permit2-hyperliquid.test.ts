import { describe, it, expect, beforeAll } from 'vitest'
import { privateKeyToAccount } from 'viem/accounts'
import { isAddress } from 'viem'
import { TetricsClient } from '../src/core/client'
import type { ActionStep, ExecutionReceipt } from '../src/types'
import { signPermit2TypedData } from '../src/utils/permit2'

const INTEGRATION_ENABLED = process.env.TETRICS_SDK_INTEGRATION === '1'
const _REQUIRE_PERMIT = process.env.TETRICS_REQUIRE_PERMIT === '1'
const describeIntegration = INTEGRATION_ENABLED ? describe : describe.skip

const API_URL = process.env.TETRICS_API_URL || 'http://localhost:4001'
const TEST_PRIVATE_KEY = (process.env.TEST_PRIVATE_KEY ||
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80') as `0x${string}`

const apiAvailable = async (url: string): Promise<boolean> => {
  try {
    const response = await fetch(`${url}/health`)
    return response.ok
  } catch {
    return false
  }
}

const validateOnchainReceipt = (receipt: ExecutionReceipt) => {
  expect(receipt.execution_id).toBeDefined()
  expect(receipt.execution_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  expect(receipt.success).toBe(true)
  expect(receipt.total_gas_used).toBeDefined()
  expect(typeof receipt.total_gas_used).toBe('string')
  expect(receipt.total_gas_used).toMatch(/^0x[0-9a-f]+$/i)
}

describeIntegration('Hyperliquid Permit2 SDK Integration with Onchain Receipts', () => {
  const client = new TetricsClient({ baseUrl: API_URL })
  const account = privateKeyToAccount(TEST_PRIVATE_KEY)

  beforeAll(async () => {
    const reachable = await apiAvailable(API_URL)
    if (!reachable) {
      throw new Error(`Tetrics API must be reachable at ${API_URL} for integration tests`)
    }
  })

  it('should prepare permit2 signature for Hyperliquid hype-staking', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Hyperliquid',
        protocol: 'hype-staking',
        method: 'stake',
        params: { amount: '1000000000000000000' },
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    // Verify permit2 data is returned
    expect(prepared.typed_data).toBeDefined()
    expect(prepared.typed_data.domain).toBeDefined()
    expect(prepared.typed_data.message).toBeDefined()
    expect(prepared.normalizedTypedData).toBeDefined()
    expect(prepared.requiresPermit).toBe(true)

    const domain = prepared.normalizedTypedData.domain
    expect(domain.name).toBe('Permit2')
    expect(domain.chainId).toBe(999) // Hyperliquid chain ID
    expect(isAddress(domain.verifyingContract)).toBe(true)

    console.log(`\n✅ Hyperliquid Permit2 signature prepared successfully`)
    console.log(`   Primary Type: ${prepared.normalizedTypedData.primaryType}`)
    console.log(`   Chain ID: ${domain.chainId}`)
    console.log(`   Requires Permit: ${prepared.requiresPermit}`)
  }, 60_000)

  it('should execute permit2 flow with HyperLend supply and verify onchain receipt', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Hyperliquid',
        protocol: 'hyperlend',
        method: 'supply',
        params: { asset: 'HYPE', amount: '500000000000000000' },
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    console.log(`\n🔐 Prepared Hyperliquid Permit2 Data:`)
    console.log(`   Primary Type: ${prepared.normalizedTypedData.primaryType}`)
    console.log(`   Requires Permit: ${prepared.requiresPermit}`)

    if (!prepared.requiresPermit) {
      throw new Error('Expected HyperLend supply to require Permit2 signature')
    }

    const signature = signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)

    console.log(`\n✍️  Signature generated: ${signature.substring(0, 10)}...${signature.substring(signature.length - 8)}`)

    // Execute with Permit2 signature
    const receipt = await client.executePlanWithPermit({
      name: `sdk-hyperliquid-permit2-${Date.now()}`,
      steps: actions,
      typedData: prepared.typed_data,
      signature: signature as `0x${string}`,
      expectedSigner: account.address as `0x${string}`,
    })

    console.log(`\n📤 Executed with Hyperliquid Permit2 signature`)

    console.log(`\n📋 Validating Onchain Receipt:`)
    console.log(`   Execution ID: ${receipt.execution_id}`)
    console.log(`   Success: ${receipt.success}`)
    console.log(`   Total Gas Used: ${receipt.total_gas_used}`)

    // Validate onchain receipt
    validateOnchainReceipt(receipt)

    // Verify execution metadata
    expect(receipt.user_address?.toLowerCase()).toBe(account.address.toLowerCase())

    console.log(`\n✅ Hyperliquid Permit2 flow completed successfully with valid onchain receipt`)
  }, 120_000)

  it('should handle Felix CDP operations with Permit2', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Hyperliquid',
        protocol: 'felix',
        method: 'addCollateral',
        params: { collateralAsset: 'HYPE', amount: '1000000000000000000' },
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    console.log(`\n🔐 Prepared Felix Permit2:`)
    console.log(`   Primary Type: ${prepared.normalizedTypedData.primaryType}`)
    console.log(`   Requires Permit: ${prepared.requiresPermit}`)

    if (!prepared.requiresPermit) {
      throw new Error('Expected Felix addCollateral to require Permit2 signature')
    }

    const signature = signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)

    const receipt = await client.executePlanWithPermit({
      name: `sdk-felix-permit2-${Date.now()}`,
      steps: actions,
      typedData: prepared.typed_data,
      signature: signature as `0x${string}`,
      expectedSigner: account.address as `0x${string}`,
    })

    console.log(`\n📋 Felix Execution Results:`)
    console.log(`   Success: ${receipt.success}`)
    console.log(`   Total Gas Used: ${receipt.total_gas_used}`)

    validateOnchainReceipt(receipt)

    console.log(`\n✅ Felix Permit2 execution verified`)
  }, 120_000)

  it('should handle batch Hyperliquid Permit2 transfers', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Hyperliquid',
        protocol: 'hype-staking',
        method: 'stake',
        params: { amount: '250000000000000000' },
      },
      {
        chain: 'Hyperliquid',
        protocol: 'hyperlend',
        method: 'supply',
        params: { asset: 'HYPE', amount: '250000000000000000' },
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    console.log(`\n🔐 Prepared Batch Hyperliquid Permit2:`)
    console.log(`   Primary Type: ${prepared.normalizedTypedData.primaryType}`)
    console.log(`   Requires Permit: ${prepared.requiresPermit}`)

    const signature = prepared.requiresPermit
      ? signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)
      : undefined

    let receipt: ExecutionReceipt

    if (prepared.requiresPermit) {
      receipt = await client.executePlanWithPermit({
        name: `sdk-batch-hyperliquid-permit2-${Date.now()}`,
        steps: actions,
        typedData: prepared.typed_data,
        signature: signature as `0x${string}`,
        expectedSigner: account.address as `0x${string}`,
      })
    } else {
      receipt = await client.executePlanDirect({
        name: `sdk-batch-hyperliquid-direct-${Date.now()}`,
        steps: actions,
        userAddress: account.address as `0x${string}`,
        executionMode: 'atomic',
      })
    }

    console.log(`\n📋 Batch Hyperliquid Execution Results:`)
    console.log(`   Success: ${receipt.success}`)
    console.log(`   Actions Executed: ${receipt.action_results?.length || 0}`)
    console.log(`   Total Gas Used: ${receipt.total_gas_used}`)

    validateOnchainReceipt(receipt)

    expect(receipt.action_results!.length).toBeGreaterThanOrEqual(1)

    console.log(`\n✅ Batch Hyperliquid permit2 completed successfully`)
  }, 180_000)

  it('should verify signature recovery for Hyperliquid Permit2', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Hyperliquid',
        protocol: 'hype-staking',
        method: 'stake',
        params: { amount: '500000000000000000' },
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    if (!prepared.requiresPermit) {
      console.log('⚠️  Test skipped - NoPermit returned for this action')
      return
    }

    const signature = signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)

    console.log(`\n🔍 Testing Hyperliquid Signature Recovery:`)
    console.log(`   Expected Signer: ${account.address}`)
    console.log(`   Signature: ${signature.substring(0, 20)}...`)

    const { recoverTypedDataAddress } = await import('viem')

    const recoveredAddress = await recoverTypedDataAddress({
      domain: prepared.normalizedTypedData.domain,
      types: prepared.normalizedTypedData.types,
      primaryType: prepared.normalizedTypedData.primaryType,
      message: prepared.normalizedTypedData.message,
      signature: signature as `0x${string}`,
    })

    console.log(`   Recovered Address: ${recoveredAddress}`)

    expect(recoveredAddress.toLowerCase()).toBe(account.address.toLowerCase())

    console.log(`\n✅ Hyperliquid signature recovery verified successfully`)
  }, 30_000)

  it('should handle HyperBeat vault deposit with Permit2', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Hyperliquid',
        protocol: 'hyperbeat',
        method: 'deposit',
        params: { asset: 'HYPE', amount: '500000000000000000' },
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    console.log(`\n🔐 Prepared HyperBeat Permit2:`)
    console.log(`   Requires Permit: ${prepared.requiresPermit}`)

    if (!prepared.requiresPermit) {
      throw new Error('Expected HyperBeat deposit to require Permit2 signature')
    }

    const signature = signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)

    const receipt = await client.executePlanWithPermit({
      name: `sdk-hyperbeat-permit2-${Date.now()}`,
      steps: actions,
      typedData: prepared.typed_data,
      signature: signature as `0x${string}`,
      expectedSigner: account.address as `0x${string}`,
    })

    console.log(`\n📋 HyperBeat Execution Results:`)
    console.log(`   Success: ${receipt.success}`)
    console.log(`   Total Gas Used: ${receipt.total_gas_used}`)

    validateOnchainReceipt(receipt)

    console.log(`\n✅ HyperBeat Permit2 execution verified`)
  }, 120_000)
})

