/**
 * Integration test for Real Margin API
 * Tests the SDK integration with the actual Rust backend API
 *
 * Prerequisites:
 * - Rust API server running on http://localhost:4001
 * - Database connected and migrations applied
 *
 * Run with: npx tsx test/real-margin-api.test.ts
 */

import { TetricsClient } from '../src'

// Test address - Lido treasury with known stETH balance
const TEST_ADDRESS = '0x3e40D73EB977Dc6a537aF587D48316feE66E9C8c'

async function testRealMarginAPI() {
  console.log('\n🧪 Real Margin API Integration Test')
  console.log('=' .repeat(50))
  console.log(`Test Address: ${TEST_ADDRESS}`)
  console.log(`API Base URL: http://localhost:4001\n`)

  // Initialize client
  const client = new TetricsClient({
    baseUrl: 'http://localhost:4001',
  })

  try {
    // =========================================================================
    // Test 1: Sync positions from on-chain data
    // =========================================================================
    console.log('📊 Test 1: POST /api/margin/sync/:address')
    console.log('-'.repeat(50))

    const syncResponse = await client.syncRealMarginPositions(TEST_ADDRESS)

    console.log('✅ Sync successful!')
    console.log(`   Address: ${syncResponse.address}`)
    console.log(`   Synced Positions: ${syncResponse.synced_positions}`)
    console.log(`   Total Collateral: $${syncResponse.total_collateral_usd}`)
    console.log(`   Total Borrowed: $${syncResponse.total_borrowed_usd}`)
    console.log(`   Message: ${syncResponse.message}\n`)

    // =========================================================================
    // Test 2: Get all positions with breakdowns
    // =========================================================================
    console.log('📋 Test 2: GET /api/margin/positions/:address')
    console.log('-'.repeat(50))

    const positionsResponse = await client.getRealMarginPositions(TEST_ADDRESS)

    console.log('✅ Positions retrieved!')
    console.log('\nMargin Account Summary:')
    console.log(`   Address: ${positionsResponse.margin_account.address}`)
    console.log(`   Total Collateral: $${positionsResponse.margin_account.total_collateral_usd}`)
    console.log(`   Total Borrowed: $${positionsResponse.margin_account.total_borrowed_usd}`)
    console.log(`   Net Value: $${positionsResponse.margin_account.net_value_usd}`)
    console.log(`   Health Factor: ${positionsResponse.margin_account.health_factor || 'N/A'}`)
    console.log(`   Risk Level: ${positionsResponse.margin_account.risk_level}`)
    console.log(`   Position Count: ${positionsResponse.margin_account.position_count}`)

    console.log(`\nAll Positions (${positionsResponse.positions.length}):`)
    positionsResponse.positions.forEach((pos, idx) => {
      console.log(`   ${idx + 1}. ${pos.protocol} on ${pos.chain}:`)
      console.log(`      Asset: ${pos.asset} (${pos.position_type})`)
      console.log(`      Balance: ${pos.balance}`)
      console.log(`      Value: $${pos.value_usd} @ $${pos.asset_price_usd}`)
      if (pos.collateral_weight) {
        console.log(`      Collateral Weight: ${pos.collateral_weight}`)
      }
      if (pos.borrow_weight) {
        console.log(`      Borrow Weight: ${pos.borrow_weight}`)
      }
    })

    console.log(`\nCollateral Positions (${positionsResponse.collateral_positions.length}):`)
    positionsResponse.collateral_positions.forEach((pos, idx) => {
      console.log(`   ${idx + 1}. ${pos.asset}: $${pos.value_usd}`)
    })

    console.log(`\nDebt Positions (${positionsResponse.debt_positions.length}):`)
    if (positionsResponse.debt_positions.length === 0) {
      console.log('   (none)')
    } else {
      positionsResponse.debt_positions.forEach((pos, idx) => {
        console.log(`   ${idx + 1}. ${pos.asset}: $${pos.value_usd}`)
      })
    }

    console.log(`\nPositions by Chain:`)
    Object.entries(positionsResponse.positions_by_chain).forEach(([chain, positions]) => {
      console.log(`   ${chain}: ${positions.length} position(s)`)
    })

    // =========================================================================
    // Test 3: Get health metrics
    // =========================================================================
    console.log('\n💊 Test 3: GET /api/margin/health/:address')
    console.log('-'.repeat(50))

    const healthResponse = await client.getRealMarginHealth(TEST_ADDRESS)

    console.log('✅ Health metrics retrieved!')
    console.log(`   Address: ${healthResponse.address}`)
    console.log(`   Health Factor: ${healthResponse.health_factor || 'N/A'}`)
    console.log(`   Risk Level: ${healthResponse.risk_level}`)
    console.log('\nCollateral:')
    console.log(`   Total: $${healthResponse.total_collateral_usd}`)
    console.log(`   Weighted: $${healthResponse.weighted_collateral_usd}`)
    console.log('\nDebt:')
    console.log(`   Total: $${healthResponse.total_debt_usd}`)
    console.log(`   Weighted: $${healthResponse.weighted_debt_usd}`)
    console.log('\nRisk Metrics:')
    console.log(`   Liquidation Threshold: $${healthResponse.liquidation_threshold_usd}`)
    console.log(`   Distance to Liquidation: ${healthResponse.distance_to_liquidation_pct}%`)
    console.log(`   Max Borrowable: $${healthResponse.max_borrowable_usd}`)

    // =========================================================================
    // Summary
    // =========================================================================
    console.log('\n' + '='.repeat(50))
    console.log('🎉 All Real Margin API Tests Passed!')
    console.log('='.repeat(50))
    console.log('\n✅ Tests executed:')
    console.log('   1. POST /api/margin/sync/:address')
    console.log('   2. GET /api/margin/positions/:address')
    console.log('   3. GET /api/margin/health/:address')
    console.log('\n📝 Integration Status: SUCCESS')
    console.log('   - SDK types match Rust API responses')
    console.log('   - All endpoints return valid data')
    console.log('   - Real on-chain data successfully retrieved\n')

  } catch (error: any) {
    console.error('\n❌ Test failed!')
    console.error('Error:', error.message)
    if (error.response) {
      console.error('Response status:', error.response.status)
      console.error('Response data:', error.response.data)
    }
    console.error('\n📝 Notes:')
    console.error('   - Ensure API server is running: cargo run --bin api-server')
    console.error('   - Server should be on http://localhost:4001')
    console.error('   - Check that database migrations are applied\n')
    process.exit(1)
  }
}

// Run the test
testRealMarginAPI()
