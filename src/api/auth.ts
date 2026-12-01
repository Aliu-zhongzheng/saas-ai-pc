// Authentication API endpoints.
// All calls go through `request` which already unwraps ApiEnvelope.

import { request, getDeviceId, DEVICE_TYPE, DEVICE_NAME } from './http'
import type {
  AuthTokenPayload,
  MePayload,
  Tenant,
} from './types'

interface LoginBody {
  phone: string
  password: string
  device_id: string
  device_type: string
  device_name: string
}

interface RegisterBody {
  name: string
  phone: string
  password: string
  email?: string
  company_name: string
  device_id: string
  device_type: string
  device_name: string
}

function devicePayload() {
  return {
    device_id: getDeviceId(),
    device_type: DEVICE_TYPE,
    device_name: DEVICE_NAME,
  }
}

export function login(phone: string, password: string) {
  const body: LoginBody = {
    phone,
    password,
    ...devicePayload(),
  }
  return request.post<AuthTokenPayload>('/auth/login', body)
}

export function register(data: {
  name: string
  phone: string
  password: string
  email?: string
  company_name: string
}) {
  const body: RegisterBody = {
    ...data,
    ...devicePayload(),
  }
  return request.post<AuthTokenPayload>('/auth/register', body)
}

export function logout() {
  return request.post<void>('/auth/logout')
}

export function me() {
  return request.get<MePayload>('/auth/me')
}

export function fetchTenants() {
  return request.get<Tenant[]>('/auth/tenants')
}

export function switchTenant(tenantId: number) {
  return request.post<AuthTokenPayload>('/auth/switch-tenant', {
    tenant_id: tenantId,
  })
}
