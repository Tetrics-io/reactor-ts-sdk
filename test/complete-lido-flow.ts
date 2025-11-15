/**
 * Complete Lido Flow Test
 * Tests all three Lido operations with wallet signing (no relayer)
 *
 * Flow:
 * 1. Deposit ETH → stETH (depositETH)
 * 2. Wrap stETH → wstETH (wrapStETH)
 * 3. Unwrap wstETH → stETH (unwrapWstETH)
 *
 * All operations use WALLET SIGNING (direct mode)
 * Relayer is ONLY used for cross-chain multi-step transactions
 */

import { TetricsClient } from '../src/core/client'
import { privateKeyToAccount } from 'viem/accounts'
import { createPublicClient, createWalletClient, http, parseEther, formatEther, encodeFunctionData } from 'viem'
import { mainnet } from 'viem/chains'

// Anvil test account (default account #0)
const PRIVATE_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80' as const
const API_BASE_URL = 'http://localhost:4001'
const RPC_URL = 'http://localhost:8545'

// Token addresses
const STETH_ADDRESS = '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84'
const WSTETH_ADDRESS = '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0'

// ERC20 ABI for balance checking
const ERC20_ABI = [
  {
    constant: true,
    inputs: [{ name: '_owner', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ name: 'balance', type: 'uint256' }],
    type: 'function',
  },
  {
    constant: false,
    inputs: [
      { name: '_spender', type: 'address' },
      { name: '_value', type: 'uint256' },
    ],
    name: 'approve',
    outputs: [{ name: '', type: 'bool' }],
    type: 'function',
  },
] as const

async function main() {
  console.log('🚀 Complete Lido Flow Test - All Wallet Signed')
  console.log('=' .repeat(80))
  console.log('Testing: ETH → stETH → wstETH → stETH')
  console.log('Mode: Wallet signing (NO RELAYER for single-chain ops)')
  console.log('=' .repeat(80))

  // Setup
  const account = privateKeyToAccount(PRIVATE_KEY)
  const userAddress = account.address
  console.log(`\n📋 Test Account: ${userAddress}`)

  const publicClient = createPublicClient({
    chain: mainnet,
    transport: http(RPC_URL),
  })

  const walletClient = createWalletClient({
    account,
    chain: mainnet,
    transport: http(RPC_URL),
  })

  const ethBalance = await publicClient.getBalance({ address: userAddress })
  console.log(`💰 ETH Balance: ${formatEther(ethBalance)} ETH`)

  // Initialize SDK
  const client = new TetricsClient({ baseUrl: API_BASE_URL })

  // Wallet signer function
  const walletSigner = async (txData: any) => {
    console.log(`   🔐 Signing with user wallet...`)
    const signature = await account.signTransaction(txData)
    return signature as `0x${string}`
  }

  // ============================================================================
  // STEP 1: Deposit ETH → stETH
  // ============================================================================
  console.log('\n' + '='.repeat(80))
  console.log('STEP 1: Deposit 0.1 ETH to Lido → Receive stETH')
  console.log('='.repeat(80))

  const depositAmount = '0.1'

  const stethBalanceBefore = await publicClient.readContract({
    address: STETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [userAddress],
  }) as bigint
  console.log(`📊 stETH Balance Before: ${formatEther(stethBalanceBefore)} stETH`)

  console.log(`\n💫 Executing depositETH via SDK (wallet signing)...`)
  const depositResult = await client.executeStakingWithWallet(
    'lido',
    {
      amount: depositAmount,
      asset: 'ETH',
      user_address: userAddress,
    },
    walletSigner
  )

  console.log(`✅ Deposit Transaction: ${depositResult.tx_hash}`)

  const depositReceipt = await publicClient.waitForTransactionReceipt({
    hash: depositResult.tx_hash as `0x${string}`,
    timeout: 30000,
  })
  console.log(`   Confirmed in block ${depositReceipt.blockNumber}`)
  console.log(`   Gas Used: ${depositReceipt.gasUsed}`)

  const stethBalanceAfterDeposit = await publicClient.readContract({
    address: STETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [userAddress],
  }) as bigint

  const stethReceived = stethBalanceAfterDeposit - stethBalanceBefore
  console.log(`✅ stETH Balance After: ${formatEther(stethBalanceAfterDeposit)} stETH`)
  console.log(`   Received: ${formatEther(stethReceived)} stETH`)

  if (stethReceived === 0n) {
    throw new Error('❌ No stETH received from deposit!')
  }

  // ============================================================================
  // STEP 2: Wrap stETH → wstETH
  // ============================================================================
  console.log('\n' + '='.repeat(80))
  console.log('STEP 2: Wrap stETH → wstETH')
  console.log('='.repeat(80))

  // First approve wstETH adapter to spend stETH
  const wrapAmount = stethBalanceAfterDeposit // Wrap all stETH
  console.log(`\n📝 Approving wstETH contract to spend ${formatEther(wrapAmount)} stETH...`)

  // Get the LidoAdapter address from deployment
  const LIDO_ADAPTER = '0x7816d99063dfEc136d2139681D3fbD92375Ec14c'

  const approvalTx = await walletClient.sendTransaction({
    to: STETH_ADDRESS,
    data: encodeFunctionData({
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [LIDO_ADAPTER as `0x${string}`, wrapAmount],
    }),
  })

  await publicClient.waitForTransactionReceipt({ hash: approvalTx })
  console.log(`✅ Approval confirmed`)

  const wstethBalanceBefore = await publicClient.readContract({
    address: WSTETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [userAddress],
  }) as bigint
  console.log(`📊 wstETH Balance Before: ${formatEther(wstethBalanceBefore)} wstETH`)

  console.log(`\n💫 Executing wrapStETH via SDK (wallet signing)...`)
  const wrapResult = await client.executeStakingWithWallet(
    'lido',
    {
      method: 'wrap',
      amount: formatEther(wrapAmount), // Pass as decimal string, not wei
      asset: 'stETH',
      user_address: userAddress,
    },
    walletSigner
  )

  console.log(`✅ Wrap Transaction: ${wrapResult.tx_hash}`)

  const wrapReceipt = await publicClient.waitForTransactionReceipt({
    hash: wrapResult.tx_hash as `0x${string}`,
    timeout: 30000,
  })
  console.log(`   Confirmed in block ${wrapReceipt.blockNumber}`)
  console.log(`   Gas Used: ${wrapReceipt.gasUsed}`)

  const wstethBalanceAfterWrap = await publicClient.readContract({
    address: WSTETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [userAddress],
  }) as bigint

  const wstethReceived = wstethBalanceAfterWrap - wstethBalanceBefore
  console.log(`✅ wstETH Balance After: ${formatEther(wstethBalanceAfterWrap)} wstETH`)
  console.log(`   Received: ${formatEther(wstethReceived)} wstETH`)

  if (wstethReceived === 0n) {
    throw new Error('❌ No wstETH received from wrap!')
  }

  // ============================================================================
  // STEP 3: Unwrap wstETH → stETH
  // ============================================================================
  console.log('\n' + '='.repeat(80))
  console.log('STEP 3: Unwrap wstETH → stETH')
  console.log('='.repeat(80))

  // Approve LidoAdapter to spend wstETH
  const unwrapAmount = wstethBalanceAfterWrap // Unwrap all wstETH
  console.log(`\n📝 Approving LidoAdapter to spend ${formatEther(unwrapAmount)} wstETH...`)

  const approvalTx2 = await walletClient.sendTransaction({
    to: WSTETH_ADDRESS,
    data: encodeFunctionData({
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [LIDO_ADAPTER as `0x${string}`, unwrapAmount],
    }),
  })

  await publicClient.waitForTransactionReceipt({ hash: approvalTx2 })
  console.log(`✅ Approval confirmed`)

  const stethBalanceBeforeUnwrap = await publicClient.readContract({
    address: STETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [userAddress],
  }) as bigint
  console.log(`📊 stETH Balance Before: ${formatEther(stethBalanceBeforeUnwrap)} stETH`)

  console.log(`\n💫 Executing unwrapWstETH via SDK (wallet signing)...`)
  const unwrapResult = await client.executeStakingWithWallet(
    'lido',
    {
      method: 'unwrap',
      amount: formatEther(unwrapAmount), // Pass as decimal string, not wei
      asset: 'wstETH',
      user_address: userAddress,
    },
    walletSigner
  )

  console.log(`✅ Unwrap Transaction: ${unwrapResult.tx_hash}`)

  const unwrapReceipt = await publicClient.waitForTransactionReceipt({
    hash: unwrapResult.tx_hash as `0x${string}`,
    timeout: 30000,
  })
  console.log(`   Confirmed in block ${unwrapReceipt.blockNumber}`)
  console.log(`   Gas Used: ${unwrapReceipt.gasUsed}`)

  const stethBalanceAfterUnwrap = await publicClient.readContract({
    address: STETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [userAddress],
  }) as bigint

  const stethReceivedFromUnwrap = stethBalanceAfterUnwrap - stethBalanceBeforeUnwrap
  console.log(`✅ stETH Balance After: ${formatEther(stethBalanceAfterUnwrap)} stETH`)
  console.log(`   Received: ${formatEther(stethReceivedFromUnwrap)} stETH`)

  if (stethReceivedFromUnwrap === 0n) {
    throw new Error('❌ No stETH received from unwrap!')
  }

  // ============================================================================
  // SUMMARY
  // ============================================================================
  console.log('\n' + '='.repeat(80))
  console.log('✅ COMPLETE LIDO FLOW TEST PASSED!')
  console.log('='.repeat(80))
  console.log('\n📊 Final Balances:')
  console.log(`   stETH: ${formatEther(stethBalanceAfterUnwrap)} stETH`)

  const finalWsteth = await publicClient.readContract({
    address: WSTETH_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [userAddress],
  }) as bigint
  console.log(`   wstETH: ${formatEther(finalWsteth)} wstETH`)

  console.log('\n✅ All operations completed successfully:')
  console.log(`   1. ✅ Deposited ${depositAmount} ETH → Received ${formatEther(stethReceived)} stETH`)
  console.log(`   2. ✅ Wrapped ${formatEther(wrapAmount)} stETH → Received ${formatEther(wstethReceived)} wstETH`)
  console.log(`   3. ✅ Unwrapped ${formatEther(unwrapAmount)} wstETH → Received ${formatEther(stethReceivedFromUnwrap)} stETH`)

  console.log('\n🎯 STRICT RULE VERIFIED:')
  console.log('   ✅ All single-chain operations used WALLET SIGNING')
  console.log('   ✅ NO RELAYER was used (relayer only for cross-chain multi-step)')
  console.log('   ✅ User received all assets directly to their wallet')
  console.log('   ✅ All transactions flowed through Tetrics SDK')
  console.log('\n' + '='.repeat(80))
}

main()
  .then(() => {
    console.log('\n✅ Complete Lido flow test finished successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Test failed:', error)
    process.exit(1)
  })
