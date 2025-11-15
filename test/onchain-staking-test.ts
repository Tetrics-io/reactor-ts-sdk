/**
 * On-Chain Staking Test Script
 * Tests the TypeScript SDK with real transactions against Anvil mainnet fork
 *
 * Prerequisites:
 * 1. Anvil mainnet fork running on http://localhost:8545
 * 2. API server running on http://localhost:4001
 * 3. Deployed contracts on mainnet fork
 */

import { TetricsClient } from '../src/core/client'
import { privateKeyToAccount } from 'viem/accounts'
import { createPublicClient, http, parseEther, formatEther } from 'viem'
import { mainnet } from 'viem/chains'

// Anvil test account (default account #0)
const PRIVATE_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80' as const
const API_BASE_URL = 'http://localhost:4001'
const RPC_URL = 'http://localhost:8545'

// Lido stETH contract address
const STETH_ADDRESS = '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84'

// ERC20 ABI for balance checking
const ERC20_ABI = [
  {
    constant: true,
    inputs: [{ name: '_owner', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ name: 'balance', type: 'uint256' }],
    type: 'function',
  },
] as const

async function main() {
  console.log('🚀 Starting On-Chain Staking Test')
  console.log('=' .repeat(80))

  // 1. Setup account and client
  const account = privateKeyToAccount(PRIVATE_KEY)
  const userAddress = account.address
  console.log(`\n📋 Test Account: ${userAddress}`)

  // Create Viem client for direct RPC calls
  const publicClient = createPublicClient({
    chain: mainnet,
    transport: http(RPC_URL),
  })

  // Check ETH balance
  const ethBalance = await publicClient.getBalance({ address: userAddress })
  console.log(`💰 ETH Balance: ${formatEther(ethBalance)} ETH`)

  // 2. Initialize Tetrics SDK Client
  console.log(`\n🔧 Initializing Tetrics SDK Client...`)
  const client = new TetricsClient({
    baseUrl: API_BASE_URL,
  })

  // 3. Test API Health
  console.log(`\n🏥 Testing API Health...`)
  const health = await client.getHealth()
  console.log(`✅ API Status: ${health.status}`)
  console.log(`   Version: ${health.version}`)
  console.log(`   Protocols Discovered: ${health.protocols_discovered}`)
  console.log(`   Chains: ${health.chains_supported.join(', ')}`)

  // 4. List Available Staking Protocols
  console.log(`\n📋 Fetching Staking Protocols...`)
  const protocols = await client.listStakingProtocols()
  console.log(`✅ Found ${protocols.execution_profiles.length} staking protocols:`)
  protocols.execution_profiles.forEach((protocol) => {
    console.log(`   - ${protocol.name} (${protocol.chain}): ${protocol.description || 'N/A'}`)
  })

  // 5. Test Lido Staking with Preview
  console.log(`\n🔍 Testing Lido Staking Preview...`)
  const stakingAmount = '0.1' // 0.1 ETH

  try {
    const preview = await client.previewStakingAction('lido', {
      amount: stakingAmount,
      asset: 'ETH',
      user_address: userAddress,
    })
    console.log(`✅ Preview successful:`)
    console.log(`   Input: ${stakingAmount} ETH`)
    console.log(`   Estimated Output: ${preview.estimated_output || 'N/A'}`)
    console.log(`   Protocol: ${preview.protocol}`)
  } catch (error: any) {
    console.log(`⚠️  Preview failed: ${error.message}`)
  }

  // 6. Check current stETH balance before staking
  console.log(`\n💰 Checking stETH balance before staking...`)
  const stethBalanceBefore = await publicClient.readContract({
    address: STETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [userAddress],
  }) as bigint
  console.log(`   stETH Balance Before: ${formatEther(stethBalanceBefore)} stETH`)

  // 7. Execute Real Staking Transaction (Wallet Signing - No Relayer)
  console.log(`\n🚀 Executing Real Staking Transaction with Wallet Signing...`)
  console.log(`   Staking ${stakingAmount} ETH to Lido...`)
  console.log(`   Mode: User wallet signs and broadcasts (no relayer)`)

  try {
    // Create wallet signer function
    const walletSigner = async (txData: any) => {
      console.log(`\n🔐 Signing transaction with user wallet...`)

      // Sign the transaction with the user's private key
      const signature = await account.signTransaction(txData)
      console.log(`   ✅ Transaction signed`)

      return signature as `0x${string}`
    }

    // Execute staking with wallet signing
    const broadcastResult = await client.executeStakingWithWallet(
      'lido',
      {
        amount: stakingAmount,
        asset: 'ETH',
        user_address: userAddress,
      },
      walletSigner
    )

    console.log(`\n✅ Transaction Broadcast Successful!`)
    console.log(`   Mode: ${broadcastResult.mode}`)
    console.log(`   Transaction Hash: ${broadcastResult.tx_hash}`)

    // Wait for transaction confirmation
    console.log(`\n⏳ Waiting for transaction confirmation...`)
    const txReceipt = await publicClient.waitForTransactionReceipt({
      hash: broadcastResult.tx_hash as `0x${string}`,
      timeout: 30000,
    })
    console.log(`✅ Transaction confirmed in block ${txReceipt.blockNumber}`)
    console.log(`   Gas Used: ${txReceipt.gasUsed}`)
    console.log(`   Status: ${txReceipt.status === 'success' ? '✅ Success' : '❌ Failed'}`)

    // Check stETH balance after staking
    console.log(`\n💰 Checking stETH balance after staking...`)
    const stethBalanceAfter = await publicClient.readContract({
      address: STETH_ADDRESS,
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [userAddress],
    }) as bigint
    console.log(`   stETH Balance After: ${formatEther(stethBalanceAfter)} stETH`)

    const stethReceived = stethBalanceAfter - stethBalanceBefore
    console.log(`   stETH Received: ${formatEther(stethReceived)} stETH`)

    if (stethReceived > 0n) {
      console.log(`\n✅ On-Chain State Verification: SUCCESS`)
      console.log(`   The transaction successfully minted stETH tokens!`)
    } else {
      console.log(`\n⚠️  Warning: No stETH tokens detected. Balance unchanged.`)
    }

  } catch (error: any) {
    console.error(`\n❌ Transaction Failed:`)
    console.error(`   Error: ${error.message}`)
    if (error.response) {
      console.error(`   Response: ${JSON.stringify(error.response, null, 2)}`)
    }
    throw error
  }

  // 8. Test SDK Balance Fetching
  console.log(`\n💰 Testing SDK Balance Fetching...`)
  try {
    const balances = await client.getBalances(userAddress)
    console.log(`✅ Balances retrieved:`)
    console.log(`   Account: ${balances.account}`)
    if (balances.ethereum) {
      console.log(`   Ethereum:`)
      balances.ethereum.forEach((asset: any) => {
        console.log(`      ${asset.symbol}: ${asset.balance} (${asset.balance_formatted || 'N/A'})`)
      })
    }
  } catch (error: any) {
    console.log(`⚠️  Balance fetch failed: ${error.message}`)
  }

  // 9. Test Metrics Fetching
  console.log(`\n📊 Testing Staking Metrics...`)
  try {
    const metrics = await client.getStakingMetrics('lido', { chain: 'ethereum' })
    console.log(`✅ Lido Metrics:`)
    console.log(`   APY: ${metrics.apy || 'N/A'}`)
    console.log(`   TVL: ${metrics.tvl || 'N/A'}`)
    console.log(`   Total Staked: ${metrics.total_staked || 'N/A'}`)
  } catch (error: any) {
    console.log(`⚠️  Metrics fetch failed: ${error.message}`)
  }

  console.log('\n' + '='.repeat(80))
  console.log('✅ On-Chain Staking Test Complete!')
  console.log('=' .repeat(80))
}

// Run the test
main()
  .then(() => {
    console.log('\n✅ Test script completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Test script failed:', error)
    process.exit(1)
  })
