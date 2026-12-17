export const MODULE_PERMISSIONS = [
  { module: 'dashboard', actions: ['view'] },
  { module: 'school_settings', actions: ['view', 'update', 'manage'] },
  { module: 'roles_users', actions: ['view', 'create', 'update', 'delete', 'manage'] },
  { module: 'academics', actions: ['view', 'create', 'update', 'delete', 'manage'] },
  { module: 'timetable', actions: ['view', 'create', 'update', 'delete', 'manage'] },
  { module: 'students', actions: ['view', 'create', 'update', 'delete', 'export', 'manage'] },
  { module: 'employees', actions: ['view', 'create', 'update', 'delete', 'export', 'approve', 'manage'] },
  { module: 'student_attendance', actions: ['view', 'create', 'update', 'export', 'manage'] },
  { module: 'staff_attendance', actions: ['view', 'create', 'update', 'export', 'manage'] },
  { module: 'biometrics', actions: ['view', 'create', 'update', 'delete', 'manage'] },
  { module: 'fees', actions: ['view', 'create', 'update', 'export', 'approve', 'manage'] },
  { module: 'accounts', actions: ['view', 'create', 'update', 'export', 'approve', 'manage'] },
  { module: 'inventory', actions: ['view', 'create', 'update', 'delete', 'export', 'manage'] },
  { module: 'transport', actions: ['view', 'create', 'update', 'delete', 'export', 'manage'] },
  { module: 'admissions', actions: ['view', 'create', 'update', 'delete', 'approve', 'manage'] },
  { module: 'examinations', actions: ['view', 'create', 'update', 'delete', 'export', 'approve', 'manage'] },
  { module: 'homework', actions: ['view', 'create', 'update', 'delete'] },
  { module: 'announcements', actions: ['view', 'create', 'update', 'delete', 'manage'] },
  { module: 'reports', actions: ['view', 'export'] },
  { module: 'audit_logs', actions: ['view', 'export'] },
  { module: 'parent_portal', actions: ['view'] }
];

export const ALL_PERMISSIONS = MODULE_PERMISSIONS.flatMap(({ module, actions }) =>
  actions.map((action) => ({
    code: `${module}:${action}`,
    module,
    action,
    description: `${action.toUpperCase()} permission for ${module.replace(/_/g, ' ')}`
  }))
);

export const ALL_PERMISSION_CODES = new Set(ALL_PERMISSIONS.map((p) => p.code));

export const DEFAULT_SCHOOL_ROLES = [
  {
    name: 'School Admin',
    slug: 'school_admin',
    description: 'Full administrative access to the assigned school',
    isSystem: true,
    permissions: ALL_PERMISSIONS.filter((p) => p.module !== 'parent_portal').map((p) => p.code)
  },
  {
    name: 'Accountant',
    slug: 'accountant',
    description: 'Fee collection, payments, receipts, expenses, cashbook, and financial reports',
    isSystem: true,
    permissions: [
      'dashboard:view',
      'students:view',
      'employees:view',
      'staff_attendance:view',
      'fees:view',
      'fees:create',
      'fees:update',
      'fees:export',
      'fees:approve',
      'fees:manage',
      'accounts:view',
      'accounts:create',
      'accounts:update',
      'accounts:export',
      'accounts:manage',
      'inventory:view',
      'transport:view',
      'reports:view',
      'reports:export'
    ]
  },
  {
    name: 'Teacher',
    slug: 'teacher',
    description: 'Assigned classes, student attendance, homework, and examination marks',
    isSystem: true,
    permissions: [
      'dashboard:view',
      'academics:view',
      'timetable:view',
      'students:view',
      'employees:view',
      'student_attendance:view',
      'student_attendance:create',
      'student_attendance:update',
      'staff_attendance:view',
      'examinations:view',
      'examinations:create',
      'examinations:update',
      'homework:view',
      'homework:create',
      'homework:update',
      'homework:delete',
      'announcements:view',
      'announcements:create',
      'reports:view',
      'reports:export'
    ]
  },
  {
    name: 'Receptionist',
    slug: 'receptionist',
    description: 'Admission enquiries, student registration, ID cards, and authorized fee collection',
    isSystem: true,
    permissions: [
      'dashboard:view',
      'academics:view',
      'timetable:view',
      'students:view',
      'students:create',
      'students:update',
      'students:export',
      'employees:view',
      'student_attendance:view',
      'fees:view',
      'fees:create',
      'inventory:view',
      'inventory:create',
      'inventory:update',
      'transport:view',
      'admissions:view',
      'admissions:create',
      'admissions:update',
      'examinations:view',
      'announcements:view',
      'announcements:create',
      'reports:view'
    ]
  },
  {
    name: 'Transport Manager',
    slug: 'transport_manager',
    description: 'Vehicles, drivers, routes, stops, and student transport allocations',
    isSystem: true,
    permissions: [
      'dashboard:view',
      'students:view',
      'transport:view',
      'transport:create',
      'transport:update',
      'transport:delete',
      'transport:export',
      'transport:manage',
      'reports:view',
      'reports:export'
    ]
  },
  {
    name: 'Parent / Guardian',
    slug: 'parent',
    description: 'Parent web portal access for linked children only',
    isSystem: true,
    permissions: ['parent_portal:view']
  }
];
