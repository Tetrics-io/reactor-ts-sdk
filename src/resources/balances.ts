import type { HttpClient } from '../clients/httpClient'
import type { BalanceSnapshot } from '../types'

export const fetchBalances = (client: HttpClient, account: string): Promise<BalanceSnapshot> =>
  client.request(`/balances/${account}`)
