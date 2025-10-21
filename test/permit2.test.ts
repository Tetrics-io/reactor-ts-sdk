import { describe, it, expect, beforeAll } from 'vitest'
import {
  TetricsClient,
  normalizeServerTypedData,
  type ActionStep,
  type ExecutionReceipt,
} from '../src/index'
import { privateKeyToAccount } from 'viem/accounts'
import { signPermit2TypedData } from '../src/utils/permit2'
import { isAddress, isHex } from 'viem'

const API_URL = process.env.TETRICS_API_URL || 'http://localhost:4001'
const RUN_INTEGRATION = process.env.TETRICS_SDK_INTEGRATION === '1'
const describeIntegration = RUN_INTEGRATION ? describe : describe.skip

const TEST_PRIVATE_KEY = (process.env.TETRICS_TEST_PRIVATE_KEY ||
  process.env.ANVIL_PRIVATE_KEY ||
  // Default Anvil key (first account) – safe fallback for local testing
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80') as `0x${string}`

async function apiAvailable(endpoint: string): Promise<boolean> {
  try {
    const response = await fetch(`${endpoint}/health`)
    return response.ok
  } catch {
    return false
  }
}

/**
 * Validates that an execution receipt contains real onchain data
 */
function validateOnchainReceipt(receipt: ExecutionReceipt): void {
  // Verify execution was successful
  expect(receipt.success).toBe(true)
  expect(receipt.error).toBeNull()

  // Verify user address is valid
  if (receipt.user_address) {
    expect(isAddress(receipt.user_address)).toBe(true)
  }

  // Verify action results contain onchain data
  expect(receipt.action_results).toBeDefined()
  expect(receipt.action_results!.length).toBeGreaterThan(0)

  for (const action of receipt.action_results!) {
    // Each action should have completed successfully
    expect(action.success).toBe(true)
    expect(action.error).toBeNull()

    // Verify tx_hash is a valid hex string
    if (action.tx_hash) {
      expect(isHex(action.tx_hash)).toBe(true)
      expect(action.tx_hash.length).toBeGreaterThan(2) // More than just '0x'
    }

    // Verify gas data is present and valid
    if (action.gas_used) {
      expect(action.gas_used).toBeTruthy()
      const gasUsed = BigInt(action.gas_used)
      expect(gasUsed).toBeGreaterThan(BigInt(0))
    }

    if (action.gas_price) {
      expect(action.gas_price).toBeTruthy()
      const gasPrice = BigInt(action.gas_price)
      expect(gasPrice).toBeGreaterThan(BigInt(0))
    }

    if (action.gas_cost) {
      expect(action.gas_cost).toBeTruthy()
      const gasCost = BigInt(action.gas_cost)
      expect(gasCost).toBeGreaterThan(BigInt(0))
    }
  }

  // Verify total gas used is present
  expect(receipt.total_gas_used).toBeTruthy()
  const totalGasUsed = BigInt(receipt.total_gas_used)
  expect(totalGasUsed).toBeGreaterThan(BigInt(0))

  // Verify execution time is reasonable
  expect(receipt.execution_time_ms).toBeGreaterThan(0)
  expect(receipt.execution_time_ms).toBeLessThan(300000) // Less than 5 minutes
}

describeIntegration('Permit2 SDK Integration with Onchain Receipts', () => {
  const client = new TetricsClient({ baseUrl: API_URL })
  const account = privateKeyToAccount(TEST_PRIVATE_KEY)

  beforeAll(async () => {
    const reachable = await apiAvailable(API_URL)
    if (!reachable) {
      throw new Error(`Tetrics API must be reachable at ${API_URL} for integration tests`)
    }
  })

  it('should prepare permit2 signature for single token transfer', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Ethereum',
        protocol: 'wsteth',
        method: 'wrap',
        params: { stETHAmount: '50000000000000000' },
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    // Verify permit2 data is returned
    expect(prepared.typed_data).toBeDefined()
    expect(prepared.normalizedTypedData).toBeDefined()

    // Verify domain data
    const domain = prepared.normalizedTypedData.domain
    expect(domain.name).toBe('Permit2')
    expect(domain.version).toBe('1')
    expect(domain.chainId).toBeGreaterThan(0)
    expect(isAddress(domain.verifyingContract)).toBe(true)

    // Verify primaryType
    expect(prepared.normalizedTypedData.primaryType).toBeDefined()
    expect(prepared.normalizedTypedData.primaryType).not.toBe('')

    // Verify types structure
    expect(prepared.normalizedTypedData.types).toBeDefined()
    expect(Object.keys(prepared.normalizedTypedData.types).length).toBeGreaterThan(0)

    // Verify message
    expect(prepared.normalizedTypedData.message).toBeDefined()

    console.log('✅ Permit2 signature prepared successfully')
    console.log(`   Primary Type: ${prepared.normalizedTypedData.primaryType}`)
    console.log(`   Chain ID: ${domain.chainId}`)
    console.log(`   Requires Permit: ${prepared.requiresPermit}`)
  }, 60_000)

  it('should execute permit2 flow with signature and verify onchain receipt', async () => {
    // Step 0: Deposit ETH to get stETH (non-Permit2 call)
    console.log('\n💰 Depositing ETH to get stETH...')
    const depositReceipt = await client.executePlanDirect({
      name: `sdk-lido-deposit-${Date.now()}`,
      steps: [{
        chain: 'Ethereum',
        protocol: 'lido',
        method: 'deposit',
        params: { amount: '100000000000000000' },
        value: '100000000000000000',
      }],
      userAddress: account.address,
    })
    expect(depositReceipt.success).toBe(true)
    console.log('   ✅ Received stETH')

    // Step 0.5: Approve Permit2 to spend stETH (one-time approval via direct RPC)
    console.log('\n🔓 Approving Permit2 to spend stETH...')
    const {execSync} = await import('child_process')
    execSync(
      `cast send 0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84 ` +
      `"approve(address,uint256)(bool)" ` +
      `0x000000000022D473030F116dDEE9F6B43aC78BA3 ` +
      `115792089237316195423570985008687907853269984665640564039457584007913129639935 ` +
      `--private-key ${TEST_PRIVATE_KEY} ` +
      `--rpc-url http://localhost:8545`,
      {stdio: 'inherit'}
    )
    console.log('   ✅ Permit2 approved')

    // Step 1: Now wrap stETH using Permit2
    const actions: ActionStep[] = [
      {
        chain: 'Ethereum',
        protocol: 'wsteth',
        method: 'wrap',
        params: { stETHAmount: '50000000000000000' },
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    console.log(`\n🔐 Prepared Permit2 Data:`)
    console.log(`   Primary Type: ${prepared.normalizedTypedData.primaryType}`)
    console.log(`   Requires Permit: ${prepared.requiresPermit}`)

    if (!prepared.requiresPermit) {
      throw new Error('Expected wrap flow to require Permit2 signature')
    }

    const signature = signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)

    console.log(`\n✍️  Signature generated: ${signature.substring(0, 10)}...${signature.substring(signature.length - 8)}`)

    const receipt: ExecutionReceipt = await client.executePlanWithPermit({
      name: `sdk-permit2-test-${Date.now()}`,
      steps: actions,
      typedData: prepared.typed_data,
      signature: signature as `0x${string}`,
      expectedSigner: account.address as `0x${string}`,
    })
    console.log(`\n📤 Executed with Permit2 signature`)

    // Step 4: Validate the receipt contains real onchain data
    console.log(`\n📋 Validating Onchain Receipt:`)
    console.log(`   Execution ID: ${receipt.execution_id}`)
    console.log(`   Success: ${receipt.success}`)
    console.log(`   Total Gas Used: ${receipt.total_gas_used}`)
    console.log(`   Execution Time: ${receipt.execution_time_ms}ms`)

    validateOnchainReceipt(receipt)

    // Additional verification of signature recovery on server side
    expect(receipt.user_address?.toLowerCase()).toBe(account.address.toLowerCase())

    console.log(`\n✅ Permit2 flow completed successfully with valid onchain receipt`)
  }, 120_000)

  it('should handle batch permit2 transfers with multiple tokens', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Ethereum',
        protocol: 'wsteth',
        method: 'wrap',
        params: { stETHAmount: '25000000000000000' },
      },
      {
        chain: 'Ethereum',
        protocol: 'wsteth',
        method: 'wrap',
        params: { stETHAmount: '25000000000000000' },
      },
    ]

    // Prepare batch permit
    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    console.log(`\n🔐 Prepared Batch Permit2:`)
    console.log(`   Primary Type: ${prepared.normalizedTypedData.primaryType}`)
    console.log(`   Requires Permit: ${prepared.requiresPermit}`)

    // Sign the batch permit
    const signature = prepared.requiresPermit
      ? signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)
      : undefined

    // Execute with batch permit
    let receipt: ExecutionReceipt

    if (prepared.requiresPermit) {
      receipt = await client.executePlanWithPermit({
        name: `sdk-batch-permit2-${Date.now()}`,
        steps: actions,
        typedData: prepared.typed_data,
        signature: signature as `0x${string}`,
        expectedSigner: account.address as `0x${string}`,
      })
    } else {
      receipt = await client.executePlanDirect({
        name: `sdk-batch-direct-${Date.now()}`,
        steps: actions,
        userAddress: account.address as `0x${string}`,
        executionMode: 'atomic',
      })
    }

    console.log(`\n📋 Batch Execution Results:`)
    console.log(`   Success: ${receipt.success}`)
    console.log(`   Actions Executed: ${receipt.action_results?.length || 0}`)
    console.log(`   Total Gas Used: ${receipt.total_gas_used}`)

    // Validate receipt
    validateOnchainReceipt(receipt)

    // Verify at least one action was executed (API may combine duplicate actions)
    expect(receipt.action_results!.length).toBeGreaterThanOrEqual(1)

    console.log(`\n✅ Batch permit2 completed successfully`)
  }, 180_000)

  it('should verify signature recovery matches expected signer', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Ethereum',
        protocol: 'wsteth',
        method: 'wrap',
        params: { stETHAmount: '50000000000000000' },
      },
    ]

    // Prepare permit
    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    if (!prepared.requiresPermit) {
      console.log('⚠️  Test skipped - NoPermit returned for this action')
      return
    }

    const signature = signPermit2TypedData(TEST_PRIVATE_KEY, prepared.typed_data)

    console.log(`\n🔍 Testing Signature Recovery:`)
    console.log(`   Expected Signer: ${account.address}`)
    console.log(`   Signature: ${signature.substring(0, 20)}...`)

    // Import viem recovery function
    const { recoverTypedDataAddress } = await import('viem')

    // Recover the signer address from the signature
    const recoveredAddress = await recoverTypedDataAddress({
      domain: prepared.normalizedTypedData.domain,
      types: prepared.normalizedTypedData.types,
      primaryType: prepared.normalizedTypedData.primaryType,
      message: prepared.normalizedTypedData.message,
      signature: signature as `0x${string}`,
    })

    console.log(`   Recovered Address: ${recoveredAddress}`)

    // Verify addresses match
    expect(recoveredAddress.toLowerCase()).toBe(account.address.toLowerCase())

    console.log(`\n✅ Signature recovery verified successfully`)
  }, 30_000)

  it('should handle permit2 execution with atomic mode', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Ethereum',
        protocol: 'wsteth',
        method: 'wrap',
        params: { stETHAmount: '50000000000000000' },
      },
    ]

    const receipt = await client.executePlanWithPrivateKey({
      name: `sdk-atomic-permit2-${Date.now()}`,
      steps: actions,
      userPrivateKey: TEST_PRIVATE_KEY,
      executionMode: 'atomic',
    })

    console.log(`\n⚛️  Atomic Execution Results:`)
    console.log(`   Success: ${receipt.success}`)
    console.log(`   Execution Mode: atomic`)
    console.log(`   Total Gas Used: ${receipt.total_gas_used}`)

    // Validate receipt
    validateOnchainReceipt(receipt)

    console.log(`\n✅ Atomic permit2 execution verified`)
  }, 120_000)

  it('should properly normalize typed data from server', async () => {
    const actions: ActionStep[] = [
      {
        chain: 'Ethereum',
        protocol: 'lido',
        method: 'deposit',
        params: { amount: '50000000000000000' },
        value: '50000000000000000',
      },
    ]

    const prepared = await client.preparePermit(actions, account.address as `0x${string}`)

    console.log(`\n🔄 Testing Typed Data Normalization:`)

    // Test that normalization handles both snake_case and camelCase
    const serverTypedData = prepared.typed_data

    // Test with client's normalizeTypedData method
    const normalized = client.normalizeTypedData(serverTypedData)

    // Verify normalization worked correctly
    expect(normalized.domain).toBeDefined()
    expect(normalized.domain.chainId).toBeTypeOf('number')
    expect(normalized.domain.verifyingContract).toBeDefined()
    expect(isAddress(normalized.domain.verifyingContract)).toBe(true)

    expect(normalized.primaryType).toBeDefined()
    expect(normalized.primaryType).toBeTypeOf('string')

    expect(normalized.types).toBeDefined()
    expect(typeof normalized.types).toBe('object')

    expect(normalized.message).toBeDefined()
    expect(typeof normalized.message).toBe('object')

    console.log(`   Domain Chain ID: ${normalized.domain.chainId} (type: ${typeof normalized.domain.chainId})`)
    console.log(`   Domain Verifying Contract: ${normalized.domain.verifyingContract}`)
    console.log(`   Primary Type: ${normalized.primaryType}`)

    console.log(`\n✅ Typed data normalization verified`)
  }, 30_000)
})

describe('Permit2 Unit Tests', () => {
  it('normalizes server typed data with snake_case fields', () => {
    const serverTypedData = {
      domain: {
        name: 'Permit2',
        version: '1',
        chain_id: '0x1', // hex string
        verifying_contract: '0x000000000022D473030F116dDEE9F6B43aC78BA3' as const,
      },
      primary_type: 'PermitSingle',
      types: {
        PermitSingle: [
          { name: 'details', type: 'PermitDetails' },
          { name: 'spender', type: 'address' },
          { name: 'sigDeadline', type: 'uint256' },
        ],
        PermitDetails: [
          { name: 'token', type: 'address' },
          { name: 'amount', type: 'uint160' },
          { name: 'expiration', type: 'uint48' },
          { name: 'nonce', type: 'uint48' },
        ],
      },
      message: {
        details: {
          token: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84',
          amount: '0x71afd498d0000',
          expiration: '0x64',
          nonce: '0x01',
        },
        spender: '0x534cde573e92d5aabf64d2edb4ddfca043ae5995',
        sigDeadline: '0x64',
      },
    }

    const normalized = normalizeServerTypedData(serverTypedData)

    // Verify camelCase conversion
    expect(normalized.domain.chainId).toBe(1)
    expect(normalized.domain.verifyingContract).toBe('0x000000000022D473030F116dDEE9F6B43aC78BA3')
    expect(normalized.primaryType).toBe('PermitSingle')

    // Verify types are preserved
    expect(normalized.types.PermitSingle).toBeDefined()
    expect(normalized.types.PermitDetails).toBeDefined()

    // Verify message is preserved
    expect(normalized.message).toBeDefined()
  })

  it('handles both hex and decimal chain IDs', () => {
    const hexChainId = normalizeServerTypedData({
      domain: {
        name: 'Permit2',
        version: '1',
        chain_id: '0x1',
        verifying_contract: '0x000000000022D473030F116dDEE9F6B43aC78BA3' as const,
      },
      primary_type: 'Test',
      types: {},
      message: {},
    })

    const decimalChainId = normalizeServerTypedData({
      domain: {
        name: 'Permit2',
        version: '1',
        chainId: 1,
        verifying_contract: '0x000000000022D473030F116dDEE9F6B43aC78BA3' as const,
      },
      primary_type: 'Test',
      types: {},
      message: {},
    })

    expect(hexChainId.domain.chainId).toBe(1)
    expect(decimalChainId.domain.chainId).toBe(1)
  })
})
