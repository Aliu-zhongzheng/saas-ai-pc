// Global auth state.
// Persists only the token to localStorage — user/member/tenant are refetched on demand.

import { defineStore } from 'pinia'
import * as authApi from '@/api/auth'
import type { Role, Tenant, TenantMember, User } from '@/api/types'
import { can as checkPerm } from '@/constants/permissions'

const TOKEN_KEY = 'pc_token'

interface AuthState {
  token: string | null
  user: User | null
  member: TenantMember | null
  tenant: Tenant | null
  tenants: Tenant[]
}

function loadToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

function saveToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    token: loadToken(),
    user: null,
    member: null,
    tenant: null,
    tenants: [],
  }),

  getters: {
    isLoggedIn: (s) => !!s.token,
    role: (s): Role | null => s.member?.role ?? null,
    can: () => checkPerm,
  },

  actions: {
    /** Persist token and update role in permission module. */
    setToken(payload: { token: string; tenant?: Tenant; user?: User }) {
      this.token = payload.token
      saveToken(payload.token)
      if (payload.tenant) this.tenant = payload.tenant
      if (payload.user) this.user = payload.user
    },

    /** POST /auth/me — fill user + member. */
    async me() {
      const data = await authApi.me()
      this.user = data.user
      this.member = data.member
      if (data.member.tenant) {
        this.tenant = data.member.tenant
      }
      // Update role for permission checks
      const { setCurrentRole } = await import('@/constants/permissions')
      setCurrentRole(data.member.role)
    },

    /** GET /auth/tenants — fill tenant list. */
    async fetchTenants() {
      this.tenants = await authApi.fetchTenants()
    },

    /** POST /auth/switch-tenant — new token, reload me, clear caches, reload page. */
    async switchTenant(id: number) {
      const payload = await authApi.switchTenant(id)
      this.setToken(payload)
      await this.me()
      this.tenants = []
      location.reload()
    },

    /** POST /auth/logout — clear everything, bounce to /login. */
    async logout() {
      try {
        await authApi.logout()
      } catch {
        // ignore — backend may be down
      }
      clearToken()
      this.token = null
      this.user = null
      this.member = null
      this.tenant = null
      this.tenants = []
      window.location.href = '/login'
    },
  },
})
