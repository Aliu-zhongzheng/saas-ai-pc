// MUST stay in sync with backend App\Http\Responses\ApiResponse::class

export interface ApiEnvelope<T> {
  code: number
  message: string
  data: T
  request_id: string
  timestamp: string
}

export interface Tenant {
  id: number
  code: string
  name: string
  short_name: string | null
  status: number
  plan_code: string
  plan_expires_at: string | null
}

export interface User {
  id: number
  name: string
  phone: string
  email: string | null
  avatar: string | null
  status: number
  created_at: string
}

export type Role = 'owner' | 'admin' | 'accountant' | 'reviewer' | 'viewer'

export interface TenantMember {
  id: number
  role: Role
  status: number
  is_default: boolean
  joined_at: string
  tenant?: Tenant
}

export interface AuthTokenPayload {
  token: string
  expires_at: string | null
  tenant: Tenant
  user: User
}

export interface MePayload {
  user: User
  member: TenantMember
  current_device: unknown | null
}
