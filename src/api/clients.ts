import { request } from './http'
import type { Paginated } from './types'

export interface ClientBrief {
  id: number
  name: string
  status: number
}

export function listClients(perPage = 200) {
  return request.get<Paginated<ClientBrief>>('/clients', { per_page: perPage })
}
