export interface PermissionModule {
  key: string
  label: string
  actions: { key: string; label: string }[]
}

export const PERMISSION_MODULES: PermissionModule[] = [
  {
    key: 'dashboard',
    label: 'Dashboard & Analytics',
    actions: [{ key: 'dashboard_view', label: 'View Dashboard' }]
  },
  {
    key: 'tours',
    label: 'Tours Management',
    actions: [
      { key: 'tours_view', label: 'View' },
      { key: 'tours_create', label: 'Create' },
      { key: 'tours_edit', label: 'Edit' },
      { key: 'tours_delete', label: 'Delete' }
    ]
  },
  {
    key: 'categories',
    label: 'Categories Management',
    actions: [
      { key: 'categories_view', label: 'View' },
      { key: 'categories_create', label: 'Create' },
      { key: 'categories_edit', label: 'Edit' },
      { key: 'categories_delete', label: 'Delete' }
    ]
  },
  {
    key: 'orders',
    label: 'Bookings & Orders',
    actions: [
      { key: 'orders_view', label: 'View' },
      { key: 'orders_edit', label: 'Confirm / Edit' },
      { key: 'orders_delete', label: 'Delete' }
    ]
  },
  {
    key: 'vouchers',
    label: 'Vouchers & Promo Codes',
    actions: [
      { key: 'vouchers_view', label: 'View' },
      { key: 'vouchers_create', label: 'Create' },
      { key: 'vouchers_edit', label: 'Edit' },
      { key: 'vouchers_delete', label: 'Delete' }
    ]
  },
  {
    key: 'roles',
    label: 'Roles & Permissions',
    actions: [
      { key: 'roles_view', label: 'View' },
      { key: 'roles_create', label: 'Create' },
      { key: 'roles_edit', label: 'Edit' },
      { key: 'roles_delete', label: 'Delete' },
      { key: 'roles_permissions', label: 'Assign Permissions' }
    ]
  },
  {
    key: 'users',
    label: 'Users & Accounts',
    actions: [
      { key: 'users_view', label: 'View' },
      { key: 'users_create', label: 'Create' },
      { key: 'users_edit', label: 'Edit' },
      { key: 'users_delete', label: 'Delete' }
    ]
  }
]

export const ALL_PERMISSION_KEYS: string[] = PERMISSION_MODULES.flatMap((m) =>
  m.actions.map((a) => a.key)
)

export const parsePermissions = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.map(String)
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed.map(String) : []
    } catch {
      return []
    }
  }
  return []
}

export const getFirstAccessibleAdminRoute = (permissions: string[]): string => {
  const routeMap: { perm: string; path: string }[] = [
    { perm: 'dashboard_view', path: '/admin/dashboard' },
    { perm: 'tours_view', path: '/admin/tours' },
    { perm: 'categories_view', path: '/admin/categories' },
    { perm: 'orders_view', path: '/admin/orders' },
    { perm: 'vouchers_view', path: '/admin/vouchers' },
    { perm: 'users_view', path: '/admin/users' },
    { perm: 'roles_view', path: '/admin/roles' }
  ]
  const found = routeMap.find((item) => permissions.includes(item.perm))
  return found ? found.path : '/admin/dashboard'
}