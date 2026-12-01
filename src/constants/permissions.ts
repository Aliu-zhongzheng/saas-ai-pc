// MUST stay in sync with app/Support/Permissions.php on the backend.
// WARNING: backend tenant_members.permissions overlay is NOT returned by /auth/me,
// so the frontend may hide buttons that the user actually can use. Accept this for v1.

import type { Role } from '@/api/types'

export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  owner: ['*'],
  admin: [
    'tenant.view',
    'member.manage',
    'client.view',
    'client.manage',
    'document.view',
    'document.review',
    'document.manage',
    'ai.run',
    'export.run',
    'kb.view',
    'kb.manage',
    'kb.query',
    'usage.view',
  ],
  accountant: [
    'tenant.view',
    'client.view',
    'client.manage',
    'document.view',
    'document.review',
    'document.manage',
    'ai.run',
    'export.run',
    'kb.view',
    'kb.manage',
    'kb.query',
    'usage.view',
  ],
  reviewer: [
    'tenant.view',
    'client.view',
    'document.view',
    'document.review',
    'kb.view',
    'kb.query',
  ],
  viewer: ['tenant.view', 'client.view', 'document.view', 'kb.view'],
}

let _currentRole: Role = 'viewer'

export function setCurrentRole(role: Role) {
  _currentRole = role
}

export function can(point: string): boolean {
  const perms = ROLE_PERMISSIONS[_currentRole] ?? []
  if (perms.includes('*')) return true
  return perms.includes(point)
}
