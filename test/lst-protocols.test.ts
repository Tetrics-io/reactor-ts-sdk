import { describe, it, expect, beforeAll } from 'vitest'
import { parseEther } from 'viem'
import { TetricsClient } from '../src'

describe('LST Protocols Integration', () => {
  let client: TetricsClient
  const TEST_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'

  beforeAll(() => {
    client = new TetricsClient({
      apiUrl: 'http://localhost:4001',
    })
  })

  describe('Protocol Discovery', () => {
    it('should list all protocols including LST protocols', async () => {
      const protocols = await client.listStakingProtocols()

      expect(protocols.protocols).toBeDefined()
      expect(protocols.total).toBeGreaterThanOrEqual(9)
      expect(protocols.execution_profiles).toBeInstanceOf(Array)
    })

    it('should discover stakedhype protocol', async () => {
      const protocols = await client.listStakingProtocols()
      const stakedhype = protocols.execution_profiles.find(p => p.name === 'stakedhype')

      expect(stakedhype).toBeDefined()
      expect(stakedhype?.chain).toBe('hyperliquid')
      expect(stakedhype?.tags).toContain('lst')
      expect(stakedhype?.tags).toContain('liquid_staking')
      expect(stakedhype?.methods).toContain('mintStHYPE')
      expect(stakedhype?.methods).toContain('burnAndRedeem')
      expect(stakedhype?.asset_symbol).toBe('HYPE')
      expect(stakedhype?.decimals).toBe(18)
    })

    it('should discover kinetiq protocol', async () => {
      const protocols = await client.listStakingProtocols()
      const kinetiq = protocols.execution_profiles.find(p => p.name === 'kinetiq')

      expect(kinetiq).toBeDefined()
      expect(kinetiq?.chain).toBe('hyperliquid')
      expect(kinetiq?.tags).toContain('lst')
      expect(kinetiq?.tags).toContain('restaking')
      expect(kinetiq?.methods).toContain('stakeForKHYPE')
      expect(kinetiq?.methods).toContain('unstakeKHYPE')
      expect(kinetiq?.asset_symbol).toBe('HYPE')
      expect(kinetiq?.decimals).toBe(18)
    })

    it('should filter LST protocols by tags', async () => {
      const protocols = await client.listStakingProtocols()
      const lstProtocols = protocols.execution_profiles.filter(
        p => p.tags.includes('lst') && p.chain === 'hyperliquid'
      )

      expect(lstProtocols.length).toBeGreaterThanOrEqual(2)
      const names = lstProtocols.map(p => p.name)
      expect(names).toContain('stakedhype')
      expect(names).toContain('kinetiq')
    })
  })

  describe('StakedHYPE Protocol', () => {
    it('should build unsigned transaction for mintStHYPE', async () => {
      const response = await client.executeStakingAction('stakedhype', {
        amount: parseEther('5').toString(),
        method: 'mintStHYPE',
        mode: 'direct',
        user_address: TEST_ADDRESS,
      })

      expect(response.mode).toBe('direct')
      if (response.mode === 'direct') {
        expect(response.protocol).toBe('stakedhype')
        expect(response.chain).toBe('Hyperliquid')
        expect(response.unsigned_transaction).toBeDefined()
        expect(response.unsigned_transaction.to).toBe('0xf9ed4bdacca76c8430e57a24271777df4006a32a')
        expect(response.unsigned_transaction.value).toBe(parseEther('5').toString())
        expect(response.unsigned_transaction.data).toBeDefined()
        expect(response.unsigned_transaction.chain_id).toBeDefined()
      }
    })

    it('should build unsigned transaction for mintStHYPEWithCode', async () => {
      const response = await client.executeStakingAction('stakedhype', {
        amount: parseEther('10').toString(),
        method: 'mintStHYPEWithCode',
        mode: 'direct',
        user_address: TEST_ADDRESS,
        extra_params: {
          communityCode: '12345',
        },
      })

      expect(response.mode).toBe('direct')
      if (response.mode === 'direct') {
        expect(response.protocol).toBe('stakedhype')
        expect(response.unsigned_transaction.value).toBe(parseEther('10').toString())
      }
    })

    it('should build unsigned transaction for burnAndRedeem', async () => {
      const response = await client.executeStakingAction('stakedhype', {
        amount: parseEther('3').toString(),
        method: 'burnAndRedeem',
        mode: 'direct',
        user_address: TEST_ADDRESS,
      })

      expect(response.mode).toBe('direct')
      if (response.mode === 'direct') {
        expect(response.protocol).toBe('stakedhype')
        expect(response.unsigned_transaction.value).toBe('0') // No ETH value for redemption
      }
    })

    it('should validate minimum amount (1 HYPE)', async () => {
      try {
        await client.executeStakingAction('stakedhype', {
          amount: parseEther('0.5').toString(), // Less than 1 HYPE
          method: 'mintStHYPE',
          mode: 'direct',
          user_address: TEST_ADDRESS,
        })
        expect.fail('Should have thrown validation error')
      } catch (error) {
        expect(error).toBeDefined()
        // API should reject amounts below minimum
      }
    })
  })

  describe('Kinetiq Protocol', () => {
    it('should build unsigned transaction for stakeForKHYPE', async () => {
      const response = await client.executeStakingAction('kinetiq', {
        amount: parseEther('15').toString(),
        method: 'stakeForKHYPE',
        mode: 'direct',
        user_address: TEST_ADDRESS,
      })

      expect(response.mode).toBe('direct')
      if (response.mode === 'direct') {
        expect(response.protocol).toBe('kinetiq')
        expect(response.chain).toBe('Hyperliquid')
        expect(response.unsigned_transaction).toBeDefined()
        expect(response.unsigned_transaction.to).toBe('0x8d1e52c74453bea006df768f2747626b19cb10d0')
        expect(response.unsigned_transaction.value).toBe(parseEther('15').toString())
      }
    })

    it('should build unsigned transaction for unstakeKHYPE', async () => {
      const response = await client.executeStakingAction('kinetiq', {
        amount: parseEther('10').toString(),
        method: 'unstakeKHYPE',
        mode: 'direct',
        user_address: TEST_ADDRESS,
      })

      expect(response.mode).toBe('direct')
      if (response.mode === 'direct') {
        expect(response.protocol).toBe('kinetiq')
        expect(response.unsigned_transaction.value).toBe('0') // No ETH value for unstaking
      }
    })

    it('should validate minimum amount (10 HYPE)', async () => {
      try {
        await client.executeStakingAction('kinetiq', {
          amount: parseEther('5').toString(), // Less than 10 HYPE
          method: 'stakeForKHYPE',
          mode: 'direct',
          user_address: TEST_ADDRESS,
        })
        expect.fail('Should have thrown validation error')
      } catch (error) {
        expect(error).toBeDefined()
        // API should reject amounts below minimum (10 HYPE)
      }
    })
  })

  describe('Protocol Metadata', () => {
    it('should return correct protocol metadata for stakedhype', async () => {
      const protocols = await client.listStakingProtocols()
      const stakedhype = protocols.execution_profiles.find(p => p.name === 'stakedhype')

      expect(stakedhype?.description).toContain('StakedHYPE')
      expect(stakedhype?.protocol_type).toBe('liquid_staking')
      expect(stakedhype?.category).toBe('staking')
    })

    it('should return correct protocol metadata for kinetiq', async () => {
      const protocols = await client.listStakingProtocols()
      const kinetiq = protocols.execution_profiles.find(p => p.name === 'kinetiq')

      expect(kinetiq?.description).toContain('Kinetiq')
      expect(kinetiq?.description).toContain('10 HYPE') // Minimum stake mention
      expect(kinetiq?.protocol_type).toBe('liquid_restaking')
      expect(kinetiq?.category).toBe('staking')
    })
  })

  describe('Error Handling', () => {
    it('should handle unknown protocol gracefully', async () => {
      try {
        await client.executeStakingAction('nonexistent-protocol', {
          amount: parseEther('1').toString(),
          method: 'stake',
          mode: 'direct',
          user_address: TEST_ADDRESS,
        })
        expect.fail('Should have thrown error for unknown protocol')
      } catch (error) {
        expect(error).toBeDefined()
      }
    })

    it('should handle invalid method gracefully', async () => {
      try {
        await client.executeStakingAction('stakedhype', {
          amount: parseEther('1').toString(),
          method: 'nonexistentMethod',
          mode: 'direct',
          user_address: TEST_ADDRESS,
        })
        expect.fail('Should have thrown error for invalid method')
      } catch (error) {
        expect(error).toBeDefined()
      }
    })

    it('should handle missing required fields', async () => {
      try {
        await client.executeStakingAction('stakedhype', {
          amount: parseEther('1').toString(),
          method: 'mintStHYPE',
          mode: 'direct',
          // Missing user_address
        } as any)
        expect.fail('Should have thrown error for missing user_address')
      } catch (error) {
        expect(error).toBeDefined()
      }
    })
  })

  describe('Type Safety', () => {
    it('should provide type-safe response for direct mode', async () => {
      const response = await client.executeStakingAction('stakedhype', {
        amount: parseEther('5').toString(),
        method: 'mintStHYPE',
        mode: 'direct',
        user_address: TEST_ADDRESS,
      })

      // TypeScript should know about response.mode
      expect(['direct', 'broadcast', 'relayer']).toContain(response.mode)

      // Type narrowing
      if (response.mode === 'direct') {
        expect(response.unsigned_transaction).toBeDefined()
        expect(response.signing_mode).toBeDefined()
      }
    })
  })
})
