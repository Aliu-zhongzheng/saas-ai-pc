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

/**
 * Pure function: given a role and a permission point, answer whether the
 * role has that permission. Reactive callers (e.g. Vue computed) should
 * use this directly with a source role rather than the module-level
 * _currentRole, which is mutated imperatively and doesn't trigger
 * Vue reactivity.
 */
export function canForRole(role: Role, point: string): boolean {
  const perms = ROLE_PERMISSIONS[role] ?? []
  return perms.includes('*') || perms.includes(point)
}

/**
 * Legacy imperative API — kept for backward compatibility.
 * Non-reactive; does NOT trigger Vue computed re-evaluation.
 * Prefer canForRole() in reactive contexts.
 */
export function can(point: string): boolean {
  return canForRole(_currentRole, point)
}
