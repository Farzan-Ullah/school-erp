import { TenantRepository } from '../repositories/TenantRepository.js';
import { AcademicSession } from '../modules/academics/academicSession.model.js';
import { SchoolClass } from '../modules/academics/class.model.js';
import { Section } from '../modules/academics/section.model.js';
import { Subject } from '../modules/academics/subject.model.js';
import { Period } from '../modules/academics/period.model.js';
import { Holiday } from '../modules/academics/holiday.model.js';
import { Role } from '../modules/roles/role.model.js';
import { DEFAULT_SCHOOL_ROLES } from '../modules/roles/permissionCatalog.js';
import { FeeCategory } from '../modules/fees/feeCategory.model.js';
import { Account } from '../modules/accounts/account.model.js';
import { ExpenseCategory } from '../modules/accounts/expenseCategory.model.js';
import { InventoryCategory } from '../modules/inventory/inventoryCategory.model.js';
import { GradingSystem } from '../modules/examinations/gradingSystem.model.js';
import { Employee } from '../modules/employees/employee.model.js';
import { Tenant } from '../modules/tenants/tenant.model.js';
import { Student } from '../modules/students/student.model.js';
import { Guardian } from '../modules/guardians/guardian.model.js';
import { StudentGuardian } from '../modules/guardians/studentGuardian.model.js';

export const DEFAULT_NURSERY_TO_8 = [
  { name: 'Nursery', code: 'NUR', levelOrder: 0 },
  { name: 'LKG', code: 'LKG', levelOrder: 1 },
  { name: 'UKG', code: 'UKG', levelOrder: 2 },
  { name: 'Class 1', code: 'C1', levelOrder: 3 },
  { name: 'Class 2', code: 'C2', levelOrder: 4 },
  { name: 'Class 3', code: 'C3', levelOrder: 5 },
  { name: 'Class 4', code: 'C4', levelOrder: 6 },
  { name: 'Class 5', code: 'C5', levelOrder: 7 },
  { name: 'Class 6', code: 'C6', levelOrder: 8 },
  { name: 'Class 7', code: 'C7', levelOrder: 9 },
  { name: 'Class 8', code: 'C8', levelOrder: 10 }
];

export const DEFAULT_SUBJECTS = [
  { name: 'English', code: 'ENG', type: 'core' },
  { name: 'Mathematics', code: 'MATH', type: 'core' },
  { name: 'Science', code: 'SCI', type: 'core' },
  { name: 'Social Studies', code: 'SST', type: 'core' },
  { name: 'Hindi', code: 'HIN', type: 'core' },
  { name: 'Computer Science', code: 'CS', type: 'elective' },
  { name: 'General Knowledge', code: 'GK', type: 'elective' },
  { name: 'Art & Craft', code: 'ART', type: 'activity' },
  { name: 'Physical Education', code: 'PE', type: 'activity' }
];

export const DEFAULT_PERIODS = [
  { name: 'Period 1', startTime: '08:30', endTime: '09:15', order: 1, isBreak: false },
  { name: 'Period 2', startTime: '09:15', endTime: '10:00', order: 2, isBreak: false },
  { name: 'Short Break', startTime: '10:00', endTime: '10:15', order: 3, isBreak: true },
  { name: 'Period 3', startTime: '10:15', endTime: '11:00', order: 4, isBreak: false },
  { name: 'Period 4', startTime: '11:00', endTime: '11:45', order: 5, isBreak: false },
  { name: 'Lunch Break', startTime: '11:45', endTime: '12:25', order: 6, isBreak: true },
  { name: 'Period 5', startTime: '12:25', endTime: '13:10', order: 7, isBreak: false },
  { name: 'Period 6', startTime: '13:10', endTime: '13:55', order: 8, isBreak: false }
];

export const DEFAULT_FEE_CATEGORIES = [
  { name: 'Admission Fee', code: 'ADM', type: 'admission', description: 'One-time admission & registration fee' },
  { name: 'Tuition Fee', code: 'TUIT', type: 'tuition', description: 'Regular monthly/quarterly tuition fee' },
  { name: 'Annual Fee', code: 'ANN', type: 'annual', description: 'Annual development and facility fee' },
  { name: 'Examination Fee', code: 'EXAM', type: 'exam', description: 'Term and final examination fee' },
  { name: 'Transport Fee', code: 'TRNS', type: 'transport', description: 'School bus/van transport fee' },
  { name: 'Activity Fee', code: 'ACT', type: 'activity', description: 'Sports, lab, and co-curricular activities' }
];

export const DEFAULT_ACCOUNTS = [
  { name: 'Main Cash Counter', accountType: 'cash', openingBalance: 0, currentBalance: 0, isDefault: true },
  { name: 'Primary School Bank Account', accountType: 'bank', openingBalance: 0, currentBalance: 0, isDefault: false }
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Staff Salaries', code: 'SAL', description: 'Teaching and non-teaching staff payroll' },
  { name: 'Utilities & Bills', code: 'UTIL', description: 'Electricity, water, and internet bills' },
  { name: 'Maintenance & Repairs', code: 'MAINT', description: 'Campus, classroom, and furniture upkeep' },
  { name: 'Transport & Fuel', code: 'FUEL', description: 'Bus/van fuel, servicing, and permits' },
  { name: 'Stationery & Supplies', code: 'SUPP', description: 'Office and classroom consumables' },
  { name: 'Events & Activities', code: 'EVT', description: 'Annual day, sports day, and competitions' }
];

export const DEFAULT_INVENTORY_CATEGORIES = [
  { name: 'Books', code: 'BOOKS', description: 'Textbooks and reference books' },
  { name: 'Notebooks', code: 'NBOOK', description: 'Ruled, unruled, and practical notebooks' },
  { name: 'Uniforms', code: 'UNIF', description: 'School uniforms and house T-shirts' },
  { name: 'Stationery', code: 'STAT', description: 'Pens, chalk, markers, and paper' },
  { name: 'Furniture', code: 'FURN', description: 'Desks, chairs, and cupboards' },
  { name: 'Sports Equipment', code: 'SPRT', description: 'Balls, kits, and playground gear' },
  { name: 'Computer Accessories', code: 'COMP', description: 'Keyboards, mice, and lab peripherals' }
];

export const DEFAULT_GRADING_SCALE = [
  { grade: 'A+', minPercent: 90, maxPercent: 100, gradePoint: 10, remark: 'Outstanding' },
  { grade: 'A', minPercent: 80, maxPercent: 89.99, gradePoint: 9, remark: 'Excellent' },
  { grade: 'B+', minPercent: 70, maxPercent: 79.99, gradePoint: 8, remark: 'Very Good' },
  { grade: 'B', minPercent: 60, maxPercent: 69.99, gradePoint: 7, remark: 'Good' },
  { grade: 'C', minPercent: 50, maxPercent: 59.99, gradePoint: 6, remark: 'Satisfactory' },
  { grade: 'D', minPercent: 35, maxPercent: 49.99, gradePoint: 5, remark: 'Pass' },
  { grade: 'F', minPercent: 0, maxPercent: 34.99, gradePoint: 0, remark: 'Needs Improvement' }
];

export const DEFAULT_TEACHERS = [
  { employeeCode: 'TCH001', firstName: 'Ananya', lastName: 'Sharma', gender: 'female', phone: '+91-9810001001', qualification: 'M.A., Montessori Dip.', experienceYears: 8, designation: 'Pre-Primary Coordinator', department: 'Pre-Primary', salaryDetails: { basic: 32000, allowances: 6000, deductions: 1500 } },
  { employeeCode: 'TCH002', firstName: 'Priya', lastName: 'Nair', gender: 'female', phone: '+91-9810001002', qualification: 'B.A., NTT', experienceYears: 5, designation: 'Nursery Teacher', department: 'Pre-Primary', salaryDetails: { basic: 26000, allowances: 4000, deductions: 1200 } },
  { employeeCode: 'TCH003', firstName: 'Meera', lastName: 'Kulkarni', gender: 'female', phone: '+91-9810001003', qualification: 'B.Ed., ECCEd', experienceYears: 6, designation: 'Kindergarten Teacher', department: 'Pre-Primary', salaryDetails: { basic: 27000, allowances: 4500, deductions: 1200 } },
  { employeeCode: 'TCH004', firstName: 'Rohan', lastName: 'Verma', gender: 'male', phone: '+91-9810001004', qualification: 'M.A., B.Ed.', experienceYears: 9, designation: 'Senior English Teacher', department: 'English', salaryDetails: { basic: 36000, allowances: 6500, deductions: 1800 } },
  { employeeCode: 'TCH005', firstName: 'Sneha', lastName: 'Iyer', gender: 'female', phone: '+91-9810001005', qualification: 'M.Sc., B.Ed.', experienceYears: 7, designation: 'Mathematics Teacher', department: 'Mathematics', salaryDetails: { basic: 35000, allowances: 6000, deductions: 1700 } },
  { employeeCode: 'TCH006', firstName: 'Vikram', lastName: 'Patel', gender: 'male', phone: '+91-9810001006', qualification: 'M.Sc., B.Ed.', experienceYears: 10, designation: 'Senior Science Teacher', department: 'Science', salaryDetails: { basic: 38000, allowances: 7000, deductions: 1900 } },
  { employeeCode: 'TCH007', firstName: 'Kavita', lastName: 'Desai', gender: 'female', phone: '+91-9810001007', qualification: 'M.A., B.Ed.', experienceYears: 6, designation: 'Hindi Teacher', department: 'Languages', salaryDetails: { basic: 31000, allowances: 5000, deductions: 1500 } },
  { employeeCode: 'TCH008', firstName: 'Arjun', lastName: 'Menon', gender: 'male', phone: '+91-9810001008', qualification: 'M.A., B.Ed.', experienceYears: 5, designation: 'Social Studies Teacher', department: 'Social Studies', salaryDetails: { basic: 32000, allowances: 5500, deductions: 1500 } },
  { employeeCode: 'TCH009', firstName: 'Divya', lastName: 'Rao', gender: 'female', phone: '+91-9810001009', qualification: 'MCA, B.Ed.', experienceYears: 4, designation: 'Computer Science Teacher', department: 'Computer Science', salaryDetails: { basic: 33000, allowances: 5500, deductions: 1600 } },
  { employeeCode: 'TCH010', firstName: 'Suresh', lastName: 'Babu', gender: 'male', phone: '+91-9810001010', qualification: 'B.P.Ed., M.P.Ed.', experienceYears: 8, designation: 'Physical Education Teacher', department: 'Sports & PE', salaryDetails: { basic: 30000, allowances: 5000, deductions: 1400 } },
  { employeeCode: 'TCH011', firstName: 'Neha', lastName: 'Gupta', gender: 'female', phone: '+91-9810001011', qualification: 'B.F.A., B.Ed.', experienceYears: 4, designation: 'Art & Craft Teacher', department: 'Co-Curricular', salaryDetails: { basic: 28000, allowances: 4500, deductions: 1300 } },
  { employeeCode: 'TCH012', firstName: 'Amit', lastName: 'Joshi', gender: 'male', phone: '+91-9810001012', qualification: 'B.Sc., B.Ed.', experienceYears: 5, designation: 'Primary Maths Teacher', department: 'Mathematics', salaryDetails: { basic: 30000, allowances: 5000, deductions: 1400 } },
  { employeeCode: 'TCH013', firstName: 'Pooja', lastName: 'Reddy', gender: 'female', phone: '+91-9810001013', qualification: 'B.A., B.Ed.', experienceYears: 3, designation: 'Primary English Teacher', department: 'English', salaryDetails: { basic: 28500, allowances: 4500, deductions: 1300 } },
  { employeeCode: 'TCH014', firstName: 'Karthik', lastName: 'Subramanian', gender: 'male', phone: '+91-9810001014', qualification: 'M.Sc., B.Ed.', experienceYears: 11, designation: 'Middle School Maths HOD', department: 'Mathematics', salaryDetails: { basic: 41000, allowances: 7500, deductions: 2100 } },
  { employeeCode: 'TCH015', firstName: 'Ritu', lastName: 'Malhotra', gender: 'female', phone: '+91-9810001015', qualification: 'M.Sc., B.Ed.', experienceYears: 7, designation: 'Primary Science Teacher', department: 'Science', salaryDetails: { basic: 32500, allowances: 5500, deductions: 1600 } },
  { employeeCode: 'TCH016', firstName: 'Manoj', lastName: 'Tiwari', gender: 'male', phone: '+91-9810001016', qualification: 'M.A., B.Ed.', experienceYears: 6, designation: 'Middle School Hindi Teacher', department: 'Languages', salaryDetails: { basic: 31500, allowances: 5200, deductions: 1500 } },
  { employeeCode: 'TCH017', firstName: 'Shruti', lastName: 'Bhattacharya', gender: 'female', phone: '+91-9810001017', qualification: 'M.A., B.Ed.', experienceYears: 9, designation: 'Middle School English Teacher', department: 'English', salaryDetails: { basic: 36500, allowances: 6500, deductions: 1800 } },
  { employeeCode: 'TCH018', firstName: 'Deepak', lastName: 'Choudhary', gender: 'male', phone: '+91-9810001018', qualification: 'M.A., B.Ed.', experienceYears: 5, designation: 'Middle School History Teacher', department: 'Social Studies', salaryDetails: { basic: 31500, allowances: 5000, deductions: 1500 } },
  { employeeCode: 'TCH019', firstName: 'Sunita', lastName: 'Kapoor', gender: 'female', phone: '+91-9810001019', qualification: 'M.A., Special Ed. B.Ed.', experienceYears: 7, designation: 'Primary Counsellor & Educator', department: 'Primary', salaryDetails: { basic: 33500, allowances: 5500, deductions: 1600 } },
  { employeeCode: 'TCH020', firstName: 'Farhan', lastName: 'Siddiqui', gender: 'male', phone: '+91-9810001020', qualification: 'M.Mus., B.Ed.', experienceYears: 4, designation: 'Music & Performing Arts Teacher', department: 'Co-Curricular', salaryDetails: { basic: 28000, allowances: 4500, deductions: 1300 } }
];

export async function seedDefaultSessions(tenantId) {
  const repo = new TenantRepository(AcademicSession, tenantId);
  const existing = await repo.find({}, { limit: 10 });
  if (existing.length > 0) {
    return { createdCount: 0, items: existing };
  }
  const now = new Date();
  const startYear = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const sessionName = `${startYear}-${startYear + 1}`;
  const created = await repo.create({
    name: sessionName,
    startDate: new Date(Date.UTC(startYear, 3, 1)),
    endDate: new Date(Date.UTC(startYear + 1, 2, 31)),
    isCurrent: true,
    status: 'active'
  });
  return { createdCount: 1, items: [created] };
}

export async function seedDefaultClasses(tenantId) {
  const classRepo = new TenantRepository(SchoolClass, tenantId);
  const sectionRepo = new TenantRepository(Section, tenantId);
  let createdCount = 0;

  for (const def of DEFAULT_NURSERY_TO_8) {
    const existing = await classRepo.findOne({ code: def.code });
    if (!existing) {
      const cls = await classRepo.create(def);
      await sectionRepo.create({ classId: cls._id, name: 'A', capacity: 40 });
      createdCount += 1;
    }
  }

  const items = await classRepo.find({}, { sort: { levelOrder: 1 }, limit: 100 });
  return { createdCount, items };
}

export async function seedDefaultSubjects(tenantId) {
  const repo = new TenantRepository(Subject, tenantId);
  let createdCount = 0;
  for (const def of DEFAULT_SUBJECTS) {
    const existing = await repo.findOne({ code: def.code });
    if (!existing) {
      await repo.create(def);
      createdCount += 1;
    }
  }
  const items = await repo.find({}, { sort: { name: 1 }, limit: 200 });
  return { createdCount, items };
}

export async function seedDefaultPeriods(tenantId) {
  const repo = new TenantRepository(Period, tenantId);
  let createdCount = 0;
  for (const def of DEFAULT_PERIODS) {
    const existing = await repo.findOne({ order: def.order });
    if (!existing) {
      await repo.create(def);
      createdCount += 1;
    }
  }
  const items = await repo.find({}, { sort: { order: 1 }, limit: 100 });
  return { createdCount, items };
}

export async function seedDefaultHolidays(tenantId) {
  const sessionRepo = new TenantRepository(AcademicSession, tenantId);
  let currentSession = await sessionRepo.findOne({ isCurrent: true });
  if (!currentSession) {
    const seeded = await seedDefaultSessions(tenantId);
    currentSession = seeded.items[0];
  }

  const holidayRepo = new TenantRepository(Holiday, tenantId);
  const existing = await holidayRepo.find({ academicSessionId: currentSession._id }, { limit: 50 });
  if (existing.length > 0) {
    return { createdCount: 0, items: existing };
  }

  const startYear = new Date(currentSession.startDate).getUTCFullYear();
  const defaults = [
    {
      academicSessionId: currentSession._id,
      title: 'Independence Day',
      startDate: new Date(Date.UTC(startYear, 7, 15)),
      endDate: new Date(Date.UTC(startYear, 7, 15)),
      type: 'public',
      description: 'National Holiday'
    },
    {
      academicSessionId: currentSession._id,
      title: 'Winter Vacation',
      startDate: new Date(Date.UTC(startYear, 11, 25)),
      endDate: new Date(Date.UTC(startYear + 1, 0, 2)),
      type: 'vacation',
      description: 'Annual winter break'
    },
    {
      academicSessionId: currentSession._id,
      title: 'Republic Day',
      startDate: new Date(Date.UTC(startYear + 1, 0, 26)),
      endDate: new Date(Date.UTC(startYear + 1, 0, 26)),
      type: 'public',
      description: 'National Holiday'
    }
  ];

  const created = await holidayRepo.create(defaults);
  return { createdCount: created.length, items: created };
}

export async function seedDefaultRoles(tenantId) {
  const repo = new TenantRepository(Role, tenantId);
  let createdCount = 0;
  for (const def of DEFAULT_SCHOOL_ROLES) {
    const existing = await repo.findOne({ slug: def.slug });
    if (!existing) {
      await repo.create(def);
      createdCount += 1;
    }
  }
  const items = await repo.find({}, { sort: { isSystem: -1, name: 1 }, limit: 100 });
  return { createdCount, items };
}

export async function seedDefaultFeeCategories(tenantId) {
  const repo = new TenantRepository(FeeCategory, tenantId);
  let createdCount = 0;
  for (const def of DEFAULT_FEE_CATEGORIES) {
    const existing = await repo.findOne({ code: def.code });
    if (!existing) {
      await repo.create(def);
      createdCount += 1;
    }
  }
  const items = await repo.find({}, { sort: { name: 1 }, limit: 100 });
  return { createdCount, items };
}

export async function seedDefaultAccounts(tenantId) {
  const repo = new TenantRepository(Account, tenantId);
  let createdCount = 0;
  for (const def of DEFAULT_ACCOUNTS) {
    const existing = await repo.findOne({ name: def.name });
    if (!existing) {
      await repo.create(def);
      createdCount += 1;
    }
  }
  const items = await repo.find({}, { sort: { isDefault: -1, name: 1 }, limit: 50 });
  return { createdCount, items };
}

export async function seedDefaultExpenseCategories(tenantId) {
  const repo = new TenantRepository(ExpenseCategory, tenantId);
  let createdCount = 0;
  for (const def of DEFAULT_EXPENSE_CATEGORIES) {
    const existing = await repo.findOne({ code: def.code });
    if (!existing) {
      await repo.create(def);
      createdCount += 1;
    }
  }
  const items = await repo.find({}, { sort: { name: 1 }, limit: 100 });
  return { createdCount, items };
}

export async function seedDefaultInventoryCategories(tenantId) {
  const repo = new TenantRepository(InventoryCategory, tenantId);
  let createdCount = 0;
  for (const def of DEFAULT_INVENTORY_CATEGORIES) {
    const existing = await repo.findOne({ code: def.code });
    if (!existing) {
      await repo.create(def);
      createdCount += 1;
    }
  }
  const items = await repo.find({}, { sort: { name: 1 }, limit: 100 });
  return { createdCount, items };
}

export async function seedDefaultGradingSystems(tenantId) {
  const repo = new TenantRepository(GradingSystem, tenantId);
  const existing = await repo.findOne({ name: 'Standard School Grading Scale' });
  let createdCount = 0;
  if (!existing) {
    await repo.create({
      name: 'Standard School Grading Scale',
      isDefault: true,
      scale: DEFAULT_GRADING_SCALE
    });
    createdCount = 1;
  }
  const items = await repo.find({}, { limit: 50 });
  return { createdCount, items };
}

export async function seedDefaultTeachers(tenantOrId, targetCount = 20) {
  const tenant = tenantOrId?._id ? tenantOrId : await Tenant.findById(tenantOrId).lean();
  const tenantId = tenant?._id || tenantOrId;
  const repo = new TenantRepository(Employee, tenantId);

  const [existingTeachersCount, totalStaffCount] = await Promise.all([
    repo.countDocuments({ staffType: 'teaching', isDeleted: false }),
    repo.countDocuments({ isDeleted: false })
  ]);

  const cappedTarget = Math.max(0, Math.min(Number(targetCount) || 20, DEFAULT_TEACHERS.length));
  let needed = Math.max(0, cappedTarget - existingTeachersCount);

  const maxStaff = tenant?.limitsSnapshot?.maxStaff;
  if (typeof maxStaff === 'number') {
    needed = Math.min(needed, Math.max(0, maxStaff - totalStaffCount));
  }

  let createdCount = 0;
  if (needed > 0) {
    const emailDomain = `${tenant?.subdomain || 'school'}.edu`;
    const existingWithCodes = await repo.find(
      { employeeCode: { $in: DEFAULT_TEACHERS.map((t) => t.employeeCode) } },
      { select: 'employeeCode', limit: DEFAULT_TEACHERS.length }
    );
    const takenCodes = new Set(existingWithCodes.map((e) => e.employeeCode));

    for (const def of DEFAULT_TEACHERS) {
      if (createdCount >= needed) break;
      if (takenCodes.has(def.employeeCode)) continue;
      await repo.create({
        ...def,
        staffType: 'teaching',
        employmentStatus: 'active',
        email: `${def.employeeCode.toLowerCase()}@${emailDomain}`
      });
      takenCodes.add(def.employeeCode);
      createdCount += 1;
    }
  }

  const items = await repo.find(
    { staffType: 'teaching', isDeleted: false },
    { sort: { employeeCode: 1 }, limit: 200 }
  );
  return {
    createdCount,
    totalTeachersCount: items.length,
    items
  };
}

const STUDENT_FIRST_NAMES = [
  ['Aarav', 'male'],
  ['Ananya', 'female'],
  ['Vihaan', 'male'],
  ['Ishita', 'female'],
  ['Aditya', 'male'],
  ['Myra', 'female'],
  ['Arjun', 'male'],
  ['Saanvi', 'female'],
  ['Reyansh', 'male'],
  ['Aadhya', 'female'],
  ['Kabir', 'male'],
  ['Pari', 'female'],
  ['Atharv', 'male'],
  ['Diya', 'female'],
  ['Krish', 'male'],
  ['Navya', 'female'],
  ['Rudra', 'male'],
  ['Kiara', 'female'],
  ['Dhruv', 'male'],
  ['Meera', 'female'],
  ['Vivaan', 'male'],
  ['Rhea', 'female'],
  ['Shaurya', 'male'],
  ['Tara', 'female']
];

const STUDENT_LAST_NAMES = [
  'Sharma', 'Patel', 'Nair', 'Reddy', 'Verma', 'Kulkarni', 'Gupta', 'Iyer',
  'Menon', 'Joshi', 'Rao', 'Kapoor', 'Desai', 'Bhat', 'Malhotra', 'Mehta'
];

const BLOOD_GROUPS = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-'];

export async function seedDefaultStudents(tenantOrId, { studentsPerSection = 3, sectionNames = ['A', 'B'] } = {}) {
  const tenant = tenantOrId?._id ? tenantOrId : await Tenant.findById(tenantOrId).lean();
  const tenantId = tenant?._id || tenantOrId;

  const sessionRepo = new TenantRepository(AcademicSession, tenantId);
  let currentSession = await sessionRepo.findOne({ isCurrent: true });
  if (!currentSession) {
    const seededSession = await seedDefaultSessions(tenantId);
    currentSession = seededSession.items[0];
  }

  const classRepo = new TenantRepository(SchoolClass, tenantId);
  let classes = await classRepo.find({}, { sort: { levelOrder: 1 }, limit: 100 });
  if (classes.length === 0) {
    const seededClasses = await seedDefaultClasses(tenantId);
    classes = seededClasses.items;
  }

  const sectionRepo = new TenantRepository(Section, tenantId);
  let sectionsCreatedCount = 0;
  for (const cls of classes) {
    for (const secName of sectionNames) {
      const existingSec = await sectionRepo.findOne({ classId: cls._id, name: secName });
      if (!existingSec) {
        await sectionRepo.create({ classId: cls._id, name: secName, capacity: 40 });
        sectionsCreatedCount += 1;
      }
    }
  }

  const allSections = await sectionRepo.find({}, { sort: { name: 1 }, limit: 500 });
  const sectionsByClass = new Map();
  for (const sec of allSections) {
    const key = String(sec.classId);
    if (!sectionsByClass.has(key)) sectionsByClass.set(key, []);
    sectionsByClass.get(key).push(sec);
  }

  const studentRepo = new TenantRepository(Student, tenantId);
  const guardianRepo = new TenantRepository(Guardian, tenantId);
  const sgRepo = new TenantRepository(StudentGuardian, tenantId);

  const existingStudents = await studentRepo.find({}, { select: 'admissionNumber', limit: 5000 });
  const takenAdmissions = new Set(existingStudents.map((s) => s.admissionNumber));
  let activeTotal = await studentRepo.countDocuments({ isDeleted: false });
  const maxStudents = tenant?.limitsSnapshot?.maxStudents;

  const perSecTarget = Math.max(1, Math.min(Number(studentsPerSection) || 3, 10));
  const nowYear = new Date().getUTCFullYear();
  let createdCount = 0;
  let globalIdx = activeTotal;

  for (const cls of classes) {
    const clsSections = sectionsByClass.get(String(cls._id)) || [];
    for (const sec of clsSections) {
      const inSec = await studentRepo.find(
        {
          currentSessionId: currentSession._id,
          currentClassId: cls._id,
          currentSectionId: sec._id,
          isDeleted: false
        },
        { select: 'rollNumber', sort: { rollNumber: -1 }, limit: 200 }
      );

      let needed = Math.max(0, perSecTarget - inSec.length);
      if (typeof maxStudents === 'number') {
        needed = Math.min(needed, Math.max(0, maxStudents - activeTotal));
      }
      if (needed <= 0) continue;

      let nextRoll = inSec.reduce((max, s) => Math.max(max, Number(s.rollNumber || 0)), 0) + 1;
      let slot = inSec.length + 1;

      for (let i = 0; i < needed; i += 1) {
        let admNo = `STU-${cls.code}-${sec.name}-${String(slot).padStart(2, '0')}`.toUpperCase();
        while (takenAdmissions.has(admNo)) {
          slot += 1;
          admNo = `STU-${cls.code}-${sec.name}-${String(slot).padStart(2, '0')}`.toUpperCase();
        }
        takenAdmissions.add(admNo);

        const [firstName, gender] = STUDENT_FIRST_NAMES[globalIdx % STUDENT_FIRST_NAMES.length];
        const lastName = STUDENT_LAST_NAMES[globalIdx % STUDENT_LAST_NAMES.length];
        const ageYears = 4 + Number(cls.levelOrder || 0);
        const dob = new Date(Date.UTC(nowYear - ageYears, (globalIdx % 12), ((globalIdx % 27) + 1)));
        const bloodGroup = BLOOD_GROUPS[globalIdx % BLOOD_GROUPS.length];

        const student = await studentRepo.create({
          admissionNumber: admNo,
          firstName,
          lastName,
          dob,
          gender,
          bloodGroup,
          address: `${10 + (globalIdx % 90)} Park Avenue`,
          city: 'Bengaluru',
          state: 'Karnataka',
          pinCode: '560001',
          currentSessionId: currentSession._id,
          currentClassId: cls._id,
          currentSectionId: sec._id,
          rollNumber: nextRoll,
          status: 'active'
        });

        const phoneSuffix = String(2000 + globalIdx).padStart(4, '0');
        const guardian = await guardianRepo.create({
          fatherName: `Rajesh ${lastName}`,
          motherName: `Sunita ${lastName}`,
          primaryGuardianName: `Rajesh ${lastName}`,
          relationship: 'Father',
          phone: `+91-982000${phoneSuffix}`,
          email: `parent.${admNo.toLowerCase()}@${tenant?.subdomain || 'school'}.edu`,
          address: `${10 + (globalIdx % 90)} Park Avenue, Bengaluru`
        });

        await sgRepo.create({
          studentId: student._id,
          guardianId: guardian._id,
          relationship: 'Father',
          isPrimary: true
        });

        nextRoll += 1;
        slot += 1;
        globalIdx += 1;
        activeTotal += 1;
        createdCount += 1;
      }
    }
  }

  return {
    createdCount,
    sectionsCreatedCount,
    totalStudentsCount: activeTotal
  };
}

export async function seedAllSchoolDefaults(tenantOrId) {
  const tenantId = tenantOrId?._id || tenantOrId;
  const sessions = await seedDefaultSessions(tenantId);
  const classes = await seedDefaultClasses(tenantId);
  const subjects = await seedDefaultSubjects(tenantId);
  const periods = await seedDefaultPeriods(tenantId);
  const holidays = await seedDefaultHolidays(tenantId);
  const roles = await seedDefaultRoles(tenantId);
  const feeCategories = await seedDefaultFeeCategories(tenantId);
  const accounts = await seedDefaultAccounts(tenantId);
  const expenseCategories = await seedDefaultExpenseCategories(tenantId);
  const inventoryCategories = await seedDefaultInventoryCategories(tenantId);
  const gradingSystems = await seedDefaultGradingSystems(tenantId);
  const teachers = await seedDefaultTeachers(tenantOrId, 20);
  const students = await seedDefaultStudents(tenantOrId, { studentsPerSection: 3 });

  return {
    sessionsCreated: sessions.createdCount,
    classesCreated: classes.createdCount,
    subjectsCreated: subjects.createdCount,
    periodsCreated: periods.createdCount,
    holidaysCreated: holidays.createdCount,
    rolesCreated: roles.createdCount,
    feeCategoriesCreated: feeCategories.createdCount,
    accountsCreated: accounts.createdCount,
    expenseCategoriesCreated: expenseCategories.createdCount,
    inventoryCategoriesCreated: inventoryCategories.createdCount,
    gradingSystemsCreated: gradingSystems.createdCount,
    teachersCreated: teachers.createdCount,
    studentsCreated: students.createdCount
  };
}
