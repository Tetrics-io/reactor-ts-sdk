import type { HttpClient } from '../clients/httpClient'
import type { HealthOverview } from '../types'

export const fetchHealth = (client: HttpClient): Promise<HealthOverview> => client.request('/health')
