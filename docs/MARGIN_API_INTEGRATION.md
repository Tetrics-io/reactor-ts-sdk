# Margin API Integration Guide

**Date**: 2025-11-01
**Status**: ✅ Complete - SDK Integrated with Real Rust Backend API

---

## 📋 Overview

The **executor-sdk-ts** now has complete integration with the Rust backend margin trading API. This allows frontend applications to access real on-chain margin position data, health metrics, and synchronization capabilities.

### Architecture

```
Frontend (Next.js)
      ↓
executor-sdk-ts (TypeScript)
      ↓
Rust API (http://localhost:4001/api/margin/*)
      ↓
PostgreSQL Database
      ↓
On-Chain Protocols (Ethereum, Hyperliquid)
```

---

## ✅ SDK Integration Complete

### New Types Added

**Real API Response Types** (`src/types/margin.ts`):

```typescript
// Matches GET /api/margin/positions/:address
export interface RealPositionsResponse {
  margin_account: {
    address: string
    total_collateral_usd: string
    total_borrowed_usd: string
    net_value_usd: string
    health_factor: string | null
    risk_level: string
    position_count: number
  }
  positions: PositionDetail[]
  positions_by_chain: Record<string, PositionDetail[]>
  collateral_positions: PositionDetail[]
  debt_positions: PositionDetail[]
}

// Matches GET /api/margin/health/:address
export interface RealHealthResponse {
  address: string
  health_factor: string | null
  risk_level: string
  total_collateral_usd: string
  weighted_collateral_usd: string
  total_debt_usd: string
  weighted_debt_usd: string
  liquidation_threshold_usd: string
  distance_to_liquidation_pct: string
  max_borrowable_usd: string
}

// Matches POST /api/margin/sync/:address
export interface RealSyncResponse {
  address: string
  synced_positions: number
  total_collateral_usd: string
  total_borrowed_usd: string
  message: string
}
```

### New SDK Methods

**TetricsClient Methods** (`src/core/client.ts`):

```typescript
class TetricsClient {
  // Fetch all positions with account summary
  async getRealMarginPositions(address: Address | string): Promise<RealPositionsResponse>

  // Fetch health metrics with weighted calculations
  async getRealMarginHealth(address: Address | string): Promise<RealHealthResponse>

  // Trigger on-chain position synchronization
  async syncRealMarginPositions(
    address: Address | string,
    request?: RealSyncRequest
  ): Promise<RealSyncResponse>
}
```

---

## 🚀 Frontend Usage

### Installation

```bash
cd executor-sdk-ts
npm install
npm run build
```

### Basic Usage

```typescript
import { TetricsClient } from '@tetrics/sdk'

// Initialize client
const client = new TetricsClient({
  baseUrl: 'http://localhost:4001',  // API server URL
})

// Example wallet address
const userAddress = '0x3e40D73EB977Dc6a537aF587D48316feE66E9C8c'

// 1. Sync positions from on-chain
const syncResult = await client.syncRealMarginPositions(userAddress)
console.log(`Synced ${syncResult.synced_positions} positions`)
console.log(`Total Collateral: $${syncResult.total_collateral_usd}`)

// 2. Get all positions
const positions = await client.getRealMarginPositions(userAddress)
console.log('Margin Account:', positions.margin_account)
console.log('All Positions:', positions.positions)
console.log('Collateral Positions:', positions.collateral_positions)
console.log('Debt Positions:', positions.debt_positions)

// 3. Get health metrics
const health = await client.getRealMarginHealth(userAddress)
console.log(`Health Factor: ${health.health_factor}`)
console.log(`Risk Level: ${health.risk_level}`)
console.log(`Max Borrowable: $${health.max_borrowable_usd}`)
```

### React Example

```typescript
import { useState, useEffect } from 'react'
import { TetricsClient } from '@tetrics/sdk'
import type { RealPositionsResponse, RealHealthResponse } from '@tetrics/sdk'

export function MarginDashboard({ userAddress }: { userAddress: string }) {
  const [positions, setPositions] = useState<RealPositionsResponse | null>(null)
  const [health, setHealth] = useState<RealHealthResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const client = new TetricsClient({
      baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001',
    })

    async function loadData() {
      try {
        setLoading(true)

        // Sync positions first
        await client.syncRealMarginPositions(userAddress)

        // Load positions and health in parallel
        const [positionsData, healthData] = await Promise.all([
          client.getRealMarginPositions(userAddress),
          client.getRealMarginHealth(userAddress),
        ])

        setPositions(positionsData)
        setHealth(healthData)
      } catch (error) {
        console.error('Failed to load margin data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [userAddress])

  if (loading) return <div>Loading...</div>

  return (
    <div>
      <h2>Margin Account</h2>
      {positions && (
        <div>
          <p>Total Collateral: ${positions.margin_account.total_collateral_usd}</p>
          <p>Total Borrowed: ${positions.margin_account.total_borrowed_usd}</p>
          <p>Net Value: ${positions.margin_account.net_value_usd}</p>
          <p>Risk Level: {positions.margin_account.risk_level}</p>
        </div>
      )}

      <h3>Health Metrics</h3>
      {health && (
        <div>
          <p>Health Factor: {health.health_factor || 'N/A'}</p>
          <p>Risk Level: {health.risk_level}</p>
          <p>Distance to Liquidation: {health.distance_to_liquidation_pct}%</p>
          <p>Max Borrowable: ${health.max_borrowable_usd}</p>
        </div>
      )}

      <h3>Positions</h3>
      {positions?.positions.map((pos, idx) => (
        <div key={idx}>
          <h4>{pos.protocol} - {pos.asset}</h4>
          <p>Chain: {pos.chain}</p>
          <p>Type: {pos.position_type}</p>
          <p>Balance: {pos.balance}</p>
          <p>Value: ${pos.value_usd}</p>
        </div>
      ))}
    </div>
  )
}
```

### Next.js API Route Example

```typescript
// pages/api/margin/[address].ts
import type { NextApiRequest, NextApiResponse } from 'next'
import { TetricsClient } from '@tetrics/sdk'

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const { address } = req.query

  if (!address || typeof address !== 'string') {
    return res.status(400).json({ error: 'Invalid address' })
  }

  const client = new TetricsClient({
    baseUrl: process.env.API_BASE_URL || 'http://localhost:4001',
  })

  try {
    const [positions, health] = await Promise.all([
      client.getRealMarginPositions(address),
      client.getRealMarginHealth(address),
    ])

    res.status(200).json({ positions, health })
  } catch (error) {
    console.error('Margin API error:', error)
    res.status(500).json({ error: 'Failed to fetch margin data' })
  }
}
```

---

## 🧪 Testing

### Integration Test

A comprehensive integration test is available in `test/real-margin-api.test.ts`:

```bash
# Start the API server first
cd ../api
cargo run --bin api-server

# Run the integration test
cd ../executor-sdk-ts
npx tsx test/real-margin-api.test.ts
```

**Test Coverage**:
- ✅ POST /api/margin/sync/:address - Position synchronization
- ✅ GET /api/margin/positions/:address - Position retrieval
- ✅ GET /api/margin/health/:address - Health metrics

---

## 📊 API Endpoints

### 1. Sync Positions

**POST** `/api/margin/sync/:address`

Triggers on-chain synchronization of positions for a user.

**Request Body**:
```json
{
  "protocols": null  // or ["lido", "morpho"] to filter specific protocols
}
```

**Response**:
```json
{
  "address": "0x...",
  "synced_positions": 2,
  "total_collateral_usd": "63128929.2",
  "total_borrowed_usd": "0",
  "message": "Successfully synced 2 positions for 0x..."
}
```

### 2. Get Positions

**GET** `/api/margin/positions/:address`

Returns all positions with detailed breakdowns.

**Response**:
```json
{
  "margin_account": {
    "address": "0x...",
    "total_collateral_usd": "63128929.2",
    "total_borrowed_usd": "0",
    "net_value_usd": "63128929.2",
    "health_factor": "999",
    "risk_level": "safe",
    "position_count": 2
  },
  "positions": [
    {
      "chain": "ethereum",
      "protocol": "lido",
      "asset": "stETH",
      "position_type": "collateral",
      "balance": "31564.46",
      "asset_price_usd": "2000",
      "value_usd": "63128920",
      "collateral_weight": "0.85",
      "borrow_weight": null,
      "apy": null,
      "last_synced_at": "2025-11-01T04:00:00Z"
    }
  ],
  "positions_by_chain": {
    "ethereum": [ /* positions */ ]
  },
  "collateral_positions": [ /* collateral only */ ],
  "debt_positions": [ /* debt only */ ]
}
```

### 3. Get Health

**GET** `/api/margin/health/:address`

Returns comprehensive health metrics.

**Response**:
```json
{
  "address": "0x...",
  "health_factor": "999",
  "risk_level": "safe",
  "total_collateral_usd": "63128929.2",
  "weighted_collateral_usd": "53659589.82",
  "total_debt_usd": "0",
  "weighted_debt_usd": "0",
  "liquidation_threshold_usd": "0",
  "distance_to_liquidation_pct": "999",
  "max_borrowable_usd": "35773059.88"
}
```

---

## 🔧 Configuration

### Environment Variables

```bash
# Frontend .env.local
NEXT_PUBLIC_API_URL=http://localhost:4001

# API Server .env
DATABASE_URL=postgresql://...
ETHEREUM_RPC=https://eth.llamarpc.com
HYPERLIQUID_RPC=https://api.hyperliquid.xyz/evm
PRIVATE_KEY=0x...
```

---

## 📝 Notes

### Risk Levels

- **safe**: Health factor > 2.0
- **moderate**: Health factor > 1.5
- **warning**: Health factor > 1.1
- **critical**: Health factor ≤ 1.1

### Health Calculations

- **Weighted Collateral** = `value_usd × collateral_weight × chain_discount`
- **Weighted Debt** = `value_usd × borrow_weight`
- **Health Factor** = `weighted_collateral / weighted_debt`

### Supported Protocols (Initial)

**Ethereum**:
- Lido stETH (collateral, 85% weight)
- Lido wstETH (collateral, 90% weight)

**Hyperliquid**: (Coming soon)
- HYPE staking
- HyperLend
- Felix CDP

---

## 🚀 Production Checklist

Before deploying to production:

- [ ] Update `baseUrl` to production API URL
- [ ] Configure proper authentication (API keys or JWT)
- [ ] Set up error tracking (Sentry, etc.)
- [ ] Implement proper loading states
- [ ] Add retry logic for failed requests
- [ ] Cache responses appropriately
- [ ] Monitor API rate limits
- [ ] Test with real user addresses
- [ ] Verify all supported chains and protocols

---

## 📚 Related Documentation

- [Margin Implementation Status](../../api/MARGIN_IMPLEMENTATION_STATUS.md)
- [API Server Documentation](../../api/README.md)
- [SDK API Reference](./API_REFERENCE.md)

---

**Last Updated**: 2025-11-01
**SDK Version**: 0.2.0
**API Version**: Matches Rust backend checkpoints 1-5
