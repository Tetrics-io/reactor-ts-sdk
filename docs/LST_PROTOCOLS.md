# Liquid Staking Token (LST) Protocols Integration

The Tetrics SDK now supports Hyperliquid LST protocols for unified margin with diverse collateral options.

## Supported LST Protocols

### 1. StakedHYPE (`stakedhype`)
**Liquid staking protocol for native HYPE tokens**

- **Contract**: `0xF9ED4BdAccA76c8430E57A24271777Df4006A32a`
- **Chain**: Hyperliquid
- **Native Token**: HYPE
- **Receipt Tokens**:
  - `stHYPE` (0xfFaa4a3D97fE9107Cef8a3F48c069F577Ff76cC1) - Rebasing LST
  - `wstHYPE` (0x94e8396e0869c9F2200760aF0621aFd240E1CF38) - Wrapped non-rebasing
- **Min Amount**: 1 HYPE
- **Methods**:
  - `mintStHYPE` - Stake HYPE for stHYPE
  - `mintStHYPEWithCode` - Stake with referral code
  - `burnAndRedeem` - Instant redemption (if liquidity available)
  - `requestRedemption` - Delayed redemption request

### 2. Kinetiq (`kinetiq`)
**Liquid restaking protocol for HYPE tokens**

- **Contract**: `0x8d1E52C74453Bea006df768F2747626B19CB10D0`
- **Chain**: Hyperliquid
- **Native Token**: HYPE
- **Receipt Token**: `kHYPE` (0xfD739d4e423301CE9385c1fb8850539D657C296D)
- **Min Amount**: 10 HYPE
- **Methods**:
  - `stakeForKHYPE` - Stake HYPE for kHYPE
  - `unstakeKHYPE` - Unstake kHYPE for HYPE

## Installation

```bash
npm install @tetrics/executor-sdk
# or
pnpm add @tetrics/executor-sdk
```

## Usage Examples

### Discover Available LST Protocols

```typescript
import { TetricsClient } from '@tetrics/executor-sdk'

const client = new TetricsClient({
  apiUrl: 'http://localhost:4001',
  // ... auth config
})

// List all staking protocols
const protocols = await client.staking.listProtocols()

// Filter for LST protocols on Hyperliquid
const lstProtocols = protocols.execution_profiles.filter(
  p => p.chain === 'hyperliquid' && p.tags.includes('lst')
)

console.log('Available LST protocols:', lstProtocols.map(p => p.name))
// Output: ['stakedhype', 'kinetiq']
```

### Stake HYPE with StakedHYPE

```typescript
import { parseEther } from 'viem'
import { TetricsClient } from '@tetrics/executor-sdk'

const client = new TetricsClient({ apiUrl: 'http://localhost:4001' })

// Option 1: Direct mode (build unsigned transaction for wallet signing)
const directResponse = await client.staking.execute('stakedhype', {
  amount: parseEther('5').toString(), // 5 HYPE in wei
  method: 'mintStHYPE',
  mode: 'direct',
  user_address: '0xYourAddress',
})

if (directResponse.mode === 'direct') {
  const unsignedTx = directResponse.unsigned_transaction
  // Sign with your wallet...
  const signature = await wallet.signTransaction(unsignedTx)

  // Broadcast signed transaction
  const result = await client.staking.execute('stakedhype', {
    amount: parseEther('5').toString(),
    method: 'mintStHYPE',
    mode: 'broadcast',
    signed_transaction: signature,
  })

  console.log('Transaction hash:', result.tx_hash)
}

// Option 2: Using the helper function with wallet signer
import { useWalletClient } from 'wagmi'

const { data: walletClient } = useWalletClient()

const result = await client.staking.executeWithWallet(
  'stakedhype',
  {
    amount: parseEther('5').toString(), // 5 HYPE
    method: 'mintStHYPE',
    user_address: walletClient.account.address,
  },
  async (txData) => {
    // Auto-signs with connected wallet
    return await walletClient.signTransaction(txData)
  }
)

console.log('✅ Staked 5 HYPE for stHYPE')
console.log('Transaction:', result.tx_hash)
```

### Stake with Referral Code

```typescript
const result = await client.staking.executeWithWallet(
  'stakedhype',
  {
    amount: parseEther('10').toString(),
    method: 'mintStHYPEWithCode',
    user_address: walletClient.account.address,
    extra_params: {
      communityCode: '12345' // Referral code
    }
  },
  walletSigner
)
```

### Instant Redemption (StakedHYPE)

```typescript
const stHypeAmount = parseEther('5').toString() // Amount of stHYPE to redeem

const result = await client.staking.executeWithWallet(
  'stakedhype',
  {
    amount: stHypeAmount,
    method: 'burnAndRedeem',
    user_address: walletClient.account.address,
  },
  walletSigner
)

console.log('✅ Redeemed stHYPE for HYPE')
```

### Stake with Kinetiq (min 10 HYPE)

```typescript
const result = await client.staking.executeWithWallet(
  'kinetiq',
  {
    amount: parseEther('15').toString(), // Must be >= 10 HYPE
    method: 'stakeForKHYPE',
    user_address: walletClient.account.address,
  },
  walletSigner
)

console.log('✅ Staked 15 HYPE for kHYPE')
console.log('Transaction:', result.tx_hash)
```

### Unstake Kinetiq

```typescript
const kHypeAmount = parseEther('10').toString() // Amount of kHYPE to unstake

const result = await client.staking.executeWithWallet(
  'kinetiq',
  {
    amount: kHypeAmount,
    method: 'unstakeKHYPE',
    user_address: walletClient.account.address,
  },
  walletSigner
)

console.log('✅ Unstaked kHYPE for HYPE')
```

### Preview Transaction (No Execution)

```typescript
const preview = await client.staking.preview('stakedhype', {
  amount: parseEther('5').toString(),
  method: 'mintStHYPE',
  user_address: '0xYourAddress',
})

console.log('Preview:')
console.log('- Asset:', preview.asset_symbol)
console.log('- Amount (wei):', preview.amount_wei)
console.log('- Estimated gas:', preview.estimated_gas)
console.log('- ETH value:', preview.value)
```

## React Hook Example

```typescript
import { useState } from 'react'
import { useWalletClient, useAccount } from 'wagmi'
import { parseEther } from 'viem'
import { useTetrisClient } from '@/hooks/useTetrisClient'

export function useStakeHYPE() {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const client = useTetrisClient()
  const { data: walletClient } = useWalletClient()
  const { address } = useAccount()

  const stakeHYPE = async (amount: string, protocol: 'stakedhype' | 'kinetiq') => {
    if (!walletClient || !address) {
      throw new Error('Wallet not connected')
    }

    setIsLoading(true)
    setError(null)

    try {
      const method = protocol === 'stakedhype' ? 'mintStHYPE' : 'stakeForKHYPE'

      const result = await client.staking.executeWithWallet(
        protocol,
        {
          amount: parseEther(amount).toString(),
          method,
          user_address: address,
        },
        async (txData) => await walletClient.signTransaction(txData)
      )

      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Staking failed'
      setError(message)
      throw err
    } finally {
      setIsLoading(false)
    }
  }

  return { stakeHYPE, isLoading, error }
}
```

## Validation & Error Handling

The SDK automatically validates:
- ✅ Minimum amounts (1 HYPE for stakedhype, 10 HYPE for kinetiq)
- ✅ Required parameters per method
- ✅ Value field for native token staking
- ✅ Gas estimation and transaction building

```typescript
try {
  const result = await client.staking.executeWithWallet('stakedhype', payload, signer)
} catch (error) {
  if (error.message.includes('minimum')) {
    console.error('Amount too low - min 1 HYPE for stakedhype')
  } else if (error.message.includes('Required field')) {
    console.error('Missing required parameter')
  } else {
    console.error('Transaction failed:', error)
  }
}
```

## Type Safety

All payloads and responses are fully typed:

```typescript
import type {
  StakingActionPayload,
  StakingExecutionResponse,
  StakingBroadcastResponse,
  StakingProtocolsResponse
} from '@tetrics/executor-sdk'

const payload: StakingActionPayload = {
  amount: parseEther('5').toString(),
  method: 'mintStHYPE', // TypeScript will validate method names
  user_address: '0x...',
  mode: 'direct', // 'direct' | 'broadcast' | 'relayer'
}

const response: StakingExecutionResponse = await client.staking.execute(
  'stakedhype',
  payload
)

// Type-safe mode checking
if (response.mode === 'broadcast') {
  console.log('TX Hash:', response.tx_hash) // ✅ TypeScript knows tx_hash exists
}
```

## Testing

```typescript
import { describe, it, expect } from 'vitest'
import { TetrisClient } from '@tetrics/executor-sdk'

describe('LST Protocol Integration', () => {
  const client = new TetrisClient({ apiUrl: 'http://localhost:4001' })

  it('should list LST protocols', async () => {
    const protocols = await client.staking.listProtocols()
    const lstProtocols = protocols.execution_profiles.filter(
      p => p.tags.includes('lst')
    )
    expect(lstProtocols.length).toBeGreaterThanOrEqual(2)
    expect(lstProtocols.map(p => p.name)).toContain('stakedhype')
    expect(lstProtocols.map(p => p.name)).toContain('kinetiq')
  })

  it('should build unsigned transaction for stakedhype', async () => {
    const response = await client.staking.execute('stakedhype', {
      amount: parseEther('5').toString(),
      method: 'mintStHYPE',
      mode: 'direct',
      user_address: TEST_ADDRESS,
    })

    expect(response.mode).toBe('direct')
    if (response.mode === 'direct') {
      expect(response.unsigned_transaction.to).toBe(
        '0xF9ED4BdAccA76c8430E57A24271777Df4006A32a'
      )
      expect(response.unsigned_transaction.value).toBe(parseEther('5').toString())
    }
  })
})
```

## Advanced: Composing LST with Other Protocols

```typescript
// Stake HYPE for stHYPE, then supply stHYPE to Felix CDP
const actions: ActionStep[] = [
  {
    chain: 'hyperliquid',
    protocol: 'stakedhype',
    method: 'mintStHYPE',
    params: {},
    value: parseEther('10').toString(),
  },
  {
    chain: 'hyperliquid',
    protocol: 'felix',
    method: 'addCollateral',
    params: {
      collateralToken: '0xfFaa4a3D97fE9107Cef8a3F48c069F577Ff76cC1', // stHYPE
      amount: parseEther('10').toString(),
    },
  }
]

// Execute as atomic strategy
const result = await client.execute({
  user_address: address,
  actions,
  mode: 'atomic',
})
```

## Resources

- **API Documentation**: http://localhost:4001/docs
- **Protocol Discovery**: `GET /protocols`
- **Staking Endpoint**: `POST /staking/:protocol/stake`
- **StakedHYPE Docs**: https://docs.stakedhype.fi
- **Kinetiq Docs**: https://kinetiq.xyz/docs

## Support

For issues or questions:
- GitHub Issues: https://github.com/tetrics/executor-sdk-ts/issues
- Discord: https://discord.gg/tetrics
