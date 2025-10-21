import type { HttpClient } from '../clients/httpClient'
import type { DiscoveryOverview, ProtocolIndex } from '../types'

export const fetchProtocols = (client: HttpClient): Promise<ProtocolIndex> => client.request('/protocols')

export const fetchDiscoveryInfo = (client: HttpClient): Promise<DiscoveryOverview> =>
  client.request('/protocols/discovery')
