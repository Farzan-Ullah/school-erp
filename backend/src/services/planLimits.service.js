import { forbidden } from '../utils/AppError.js';

export async function assertStudentQuota({ tenant, currentStudentCount, addingCount = 1 }) {
  const max = tenant?.limitsSnapshot?.maxStudents;
  if (typeof max === 'number' && currentStudentCount + addingCount > max) {
    throw forbidden(
      `Student limit (${max}) reached for your current subscription plan. Please upgrade to add more students.`,
      'PLAN_LIMIT_STUDENTS_EXCEEDED'
    );
  }
}

export async function assertStaffQuota({ tenant, currentStaffCount, addingCount = 1 }) {
  const max = tenant?.limitsSnapshot?.maxStaff;
  if (typeof max === 'number' && currentStaffCount + addingCount > max) {
    throw forbidden(
      `Staff limit (${max}) reached for your current subscription plan. Please upgrade to add more employees.`,
      'PLAN_LIMIT_STAFF_EXCEEDED'
    );
  }
}
