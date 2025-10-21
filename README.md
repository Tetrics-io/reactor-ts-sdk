# Tetrics SDK ( UNDER DEVELOPMENT )

> **Unified Margin DeFi Execution**
>
> The official TypeScript SDK for Tetrics Protocol - Execute complex multi-chain
> DeFi workflows with unified margin and enterprise-grade reliability. Developer
> experience comparable to Infura and Alchemy.

[![npm version](https://img.shields.io/npm/v/@tetrics/sdk.svg)](https://www.npmjs.com/package/@tetrics/sdk)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL%203.0-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue)](https://www.typescriptlang.org/)

## ✨ Features

- 🔐 **Simplified Authentication** - One-line API key or wallet authentication
- 🔄 **Automatic Retries** - Built-in exponential backoff and rate limit
  handling
- 🎯 **Type-Safe** - Full TypeScript support with IntelliSense
- 🌊 **Multi-Chain** - Execute unified margin positions across Ethereum and
  Hyperliquid
- 📝 **8 Protocols** - Lido, Morpho, wstETH, Across, HyperLend, Felix,
  HyperBeat, HYPE Staking
- ⚡ **Permit2 Support** - Gasless approvals handled automatically
- 🛡️ **Production Ready** - Comprehensive error handling and recovery
- 📚 **Extensive Docs** - 30+ pages of guides, examples, and API reference

## Installation

```bash
npm install @tetrics/sdk viem
# or
pnpm add @tetrics/sdk viem
# or
yarn add @tetrics/sdk viem
```

## Quick Start

### 1. Get an API Key

Visit [Tetrics Dashboard](https://app.tetrics.io) to create an API key, or
authenticate with your wallet:

```typescript
import { TetricsClient } from "@tetrics/sdk";
import { privateKeyToAccount } from "viem/accounts";

const account = privateKeyToAccount("0x...");

// Authenticate with wallet (auto-creates API key)
const client = await TetricsClient.authenticateWithWallet(
  account.address,
  async (message) => account.signMessage({ message }),
);
```

### 2. Execute Your First Workflow

```typescript
import { TetricsClient } from "@tetrics/sdk";

// Initialize with API key (simplest way!)
const client = TetricsClient.fromApiKey(
  process.env.TETRICS_API_KEY_ID!,
  process.env.TETRICS_API_SECRET!,
);

// Define your execution plan
const actions = [{
  chain: "ethereum",
  protocol: "lido",
  method: "deposit",
  params: { amount: "1000000000000000000" }, // 1 ETH
  value: "1000000000000000000",
}];

// Execute!
const receipt = await client.executePlanDirect({
  name: "Stake ETH on Lido",
  steps: actions,
  executionMode: "atomic",
});

console.log(`Success! Tx: ${receipt.action_results?.[0]?.tx_hash}`);
```

That's it! 🎉 Check out the
[Quick Start Guide](./docs/getting-started/quick-start.md) or visit
[tetrics.gitbook.io/x](https://tetrics.gitbook.io/x/) for complete
documentation.

## What's New in v0.2.0

### 🚀 Production-Ready Features

**Before (v0.1.0):**

```typescript
// Complex 3-step authentication
const client = new TetricsClient({ baseUrl: API_URL });
const { nonce, message } = await client.requestNonce(address);
const signature = await signMessage(message);
const { jwt, api_key } = await client.login({
  wallet_address: address,
  nonce,
  signature,
});
// ...more setup
```

**After (v0.2.0):**

```typescript
// One line!
const client = TetricsClient.fromApiKey(keyId, secret);
```

### ✨ New Features

- **Simplified Authentication**: `fromApiKey()` and `authenticateWithWallet()`
  static methods
- **Automatic Retries**: Exponential backoff with configurable behavior
- **Enhanced Error Types**: `RateLimitError`, `ValidationError`,
  `ExecutionError`, `AuthenticationError`, `TimeoutError`
- **SDK Versioning**: User-Agent header includes SDK version
- **Comprehensive Docs**: 30+ pages covering everything from quick start to
  production deployment

See [CHANGELOG.md](./CHANGELOG.md) for full details.

## Core Features

### Authentication

```typescript
// Option 1: API Key (Production)
const client = TetricsClient.fromApiKey("key_abc", "secret_xyz");

// Option 2: Wallet Auth (Development)
const client = await TetricsClient.authenticateWithWallet(
  address,
  async (msg) => signMessage(msg),
);

// Option 3: Custom (Advanced)
const client = new TetricsClient({
  bearerToken: jwt,
  apiKeyId: keyId,
  apiSecret: secret,
});
```

### Workflow Execution

```typescript
// Validate execution plan before running
const validation = await client.validatePlan(actions);
if (!validation.valid) {
  console.error("Errors:", validation.errors);
}

// Execute workflow
const receipt = await client.executePlanDirect({
  name: "My Workflow",
  steps: actions,
  executionMode: "atomic", // or 'sequential'
});

// Check result
if (receipt.success) {
  console.log("Success!", receipt.execution_id);
} else {
  console.error("Failed:", receipt.error);
}
```

### Error Handling

```typescript
import {
  TetricsRateLimitError,
  TetricsValidationError,
  TetricsExecutionError
} from '@tetrics/sdk'

try {
  await client.executePlanDirect({...})
} catch (error) {
  if (error instanceof TetricsRateLimitError) {
    console.log(`Rate limited! Retry after ${error.retryAfter}s`)
  } else if (error instanceof TetricsValidationError) {
    console.error('Validation failed:', error.errors)
  } else if (error instanceof TetricsExecutionError) {
    console.log('Recovery tip:', error.recoverySuggestion)
  }
}
```

### Configuration

```typescript
const client = TetricsClient.fromApiKey(keyId, secret, {
  baseUrl: "https://api.tetrics.io",
  timeout: 60000, // 60s timeout
  maxRetries: 5, // 5 retry attempts
  retryDelay: 2000, // 2s initial delay
});
```

## Supported Protocols

| Protocol         | Chain       | Category | Methods                                   |
| ---------------- | ----------- | -------- | ----------------------------------------- |
| **Lido**         | Ethereum    | Staking  | deposit                                   |
| **wstETH**       | Ethereum    | Wrapping | wrap, unwrap                              |
| **Morpho**       | Ethereum    | Lending  | supply, borrow, repay, withdraw           |
| **Across**       | Ethereum    | Bridging | deposit                                   |
| **HYPE Staking** | Hyperliquid | Staking  | stake, unstake                            |
| **HyperLend**    | Hyperliquid | Lending  | supply, borrow, repay, withdraw           |
| **Felix**        | Hyperliquid | CDP      | openCdp, deposit, withdraw, borrow, repay |
| **HyperBeat**    | Hyperliquid | Vault    | deposit, withdraw, swap                   |

See [Protocol Documentation](./docs/protocols/overview.md) for details.

## Documentation

📚 **[Complete Documentation](https://tetrics.gitbook.io/x/)** - Full protocol
documentation

### Quick Links

- [Quick Start Guide](./docs/getting-started/quick-start.md) - Get started in 5
  minutes
- [Authentication](./docs/getting-started/authentication.md) - Auth setup and
  management
- [Next.js Integration](./docs/integration-guides/nextjs.md) - Complete Next.js
  example
- [Unified Margin Examples](./docs/examples/unified-margin.md) - 10+ real-world
  examples
- [Supported Protocols](./docs/protocols/overview.md) - All 8 protocols
- [Full API Reference](https://tetrics.gitbook.io/x/) - Complete API docs

## Examples

### Stake and Wrap ETH

```typescript
const actions = [
  // 1. Stake ETH on Lido
  {
    chain: "ethereum",
    protocol: "lido",
    method: "deposit",
    params: { amount: "1000000000000000000" },
    value: "1000000000000000000",
  },
  // 2. Wrap stETH to wstETH
  {
    chain: "ethereum",
    protocol: "wsteth",
    method: "wrap",
    params: { stETHAmount: "1000000000000000000" },
  },
];

const receipt = await client.executePlanDirect({
  name: "Stake and Wrap",
  steps: actions,
  executionMode: "atomic",
});
```

### Cross-Chain Unified Margin

```typescript
const crossChain = [
  // Bridge ETH to Hyperliquid
  {
    chain: "ethereum",
    protocol: "across",
    method: "deposit",
    params: {
      destinationChainId: "999",
      amount: "1000000000000000000",
      recipient: "0x...",
    },
    value: "1000000000000000000",
  },
  // Supply to HyperLend - unified margin position
  {
    chain: "hyperliquid",
    protocol: "hyperlend",
    method: "supply",
    params: {
      asset: "0x...",
      amount: "1000000000000000000",
    },
  },
];
```

See [Unified Margin Examples](./docs/examples/unified-margin.md) for more.

## Development

```bash
# Build
pnpm build

# Type check
pnpm typecheck

# Lint
pnpm lint

# Test
pnpm test

# Integration tests (requires API running)
TETRICS_SDK_INTEGRATION=1 pnpm test:integration
```

## Support

- 📖 [Documentation](https://tetrics.gitbook.io/x/)
- 🐛 [Report Issues](https://github.com/Tetrics-io/Executor/issues)
- 📧 [Email Support](mailto:support@tetrics.io)

## License

AGPL-3.0-only - see [LICENSE](./LICENSE) for details.

This project is licensed under AGPL-3.0-only. Key requirements:

- Source code must be made available when distributed
- Modifications must be released under the same license
- Network use triggers distribution requirements (SaaS applications must provide
  source)

---

**Built with ❤️ by the Tetrics team**
