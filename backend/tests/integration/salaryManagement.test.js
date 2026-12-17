import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';

const app = createApp();

async function setupSchool(subdomain, email, planCode = 'standard') {
  const provisioned = await provisionSchoolTenant({
    schoolName: `${subdomain} School`,
    subdomain,
    schoolEmail: `info@${subdomain}.edu`,
    planCode,
    adminFirstName: 'Admin',
    adminEmail: email,
    adminPassword: 'Password@123'
  });
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Host', `${subdomain}.localhost:5000`)
    .send({ email, password: 'Password@123' });
  return {
    tenant: provisioned.tenant,
    token: loginRes.body.data.accessToken,
    host: `${subdomain}.localhost:5000`
  };
}

describe('Employee Salary & Payroll Management', () => {
  it('manages salary structures, idempotent monthly payroll generation, cashbook-linked salary payouts, cancellations, RBAC, and tenant isolation', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('maplewood', 'admin@maplewood.edu', 'standard');
    const schoolB = await setupSchool('pinecrest', 'admin@pinecrest.edu', 'standard');

    // Create Cash/Bank Account in School A with opening balance 200,000
    const accRes = await request(app)
      .post('/api/v1/accounts')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        name: 'School Payroll Bank',
        accountType: 'bank',
        openingBalance: 200000,
        isDefault: true
      });
    expect(accRes.status).toBe(201);
    const bankAccountId = accRes.body.data._id;

    // Register 2 employees with salaryDetails
    const emp1Res = await request(app)
      .post('/api/v1/employees')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        employeeCode: 'TCH101',
        firstName: 'Anita',
        lastName: 'Rao',
        gender: 'female',
        phone: '+91-9811111101',
        designation: 'Senior Teacher',
        staffType: 'teaching',
        salaryDetails: { basic: 30000, allowances: 5000, deductions: 2000, bankAccount: 'HDFC-1001' }
      });
    expect(emp1Res.status).toBe(201);
    const emp1Id = emp1Res.body.data._id;

    const emp2Res = await request(app)
      .post('/api/v1/employees')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        employeeCode: 'STF102',
        firstName: 'Ramesh',
        lastName: 'Verma',
        gender: 'male',
        phone: '+91-9811111102',
        designation: 'Account Clerk',
        staffType: 'non_teaching'
      });
    expect(emp2Res.status).toBe(201);
    const emp2Id = emp2Res.body.data._id;

    // Update EMP2 salary structure
    const structRes = await request(app)
      .patch(`/api/v1/employees/${emp2Id}/salary-structure`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ basic: 20000, allowances: 3000, deductions: 1000, bankAccount: 'SBI-2002' });
    expect(structRes.status).toBe(200);
    expect(structRes.body.data.salaryDetails.basic).toBe(20000);

    // Generate monthly payroll for 2026-12
    const gen1 = await request(app)
      .post('/api/v1/employees/salaries/generate')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ salaryMonth: '2026-12' });
    expect(gen1.status).toBe(201);
    expect(gen1.body.data.createdCount).toBe(2);

    // Repeat generate for same month skips already generated records
    const gen2 = await request(app)
      .post('/api/v1/employees/salaries/generate')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ salaryMonth: '2026-12' });
    expect(gen2.status).toBe(201);
    expect(gen2.body.data.createdCount).toBe(0);
    expect(gen2.body.data.skippedCount).toBe(2);

    // Manual duplicate creation for same month is rejected with 409
    const dupRes = await request(app)
      .post('/api/v1/employees/salaries')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        employeeId: emp1Id,
        salaryMonth: '2026-12',
        basic: 30000,
        allowances: 5000,
        deductions: 2000
      });
    expect(dupRes.status).toBe(409);

    // Fetch payroll register & summary
    const listRes = await request(app)
      .get('/api/v1/employees/salaries?salaryMonth=2026-12')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items.length).toBe(2);
    expect(listRes.body.data.summary.totalNet).toBe(55000); // 33,000 + 22,000

    const emp1Salary = listRes.body.data.items.find((r) => String(r.employeeId._id) === String(emp1Id));
    const emp2Salary = listRes.body.data.items.find((r) => String(r.employeeId._id) === String(emp2Id));
    expect(emp1Salary.netSalary).toBe(33000);
    expect(emp2Salary.netSalary).toBe(22000);

    // Pay EMP1 salary via Bank Account -> creates Expense + debits Account/Cashbook
    const payRes = await request(app)
      .post(`/api/v1/employees/salaries/${emp1Salary._id}/pay`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ accountId: bankAccountId, paymentMethod: 'bank_transfer', notes: 'Dec salary NEFT' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.status).toBe('paid');
    expect(payRes.body.data.voucherNumber).toMatch(/^VCH-SAL-/);
    expect(payRes.body.data.expenseId).toBeTruthy();

    // Verify Account balance & Cashbook entry
    const accountsAfter = await request(app)
      .get('/api/v1/accounts')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const bankAfter = accountsAfter.body.data.find((a) => a._id === bankAccountId);
    expect(bankAfter.currentBalance).toBe(167000); // 200,000 - 33,000

    // Double-pay guard & cancel-paid guard
    const doublePay = await request(app)
      .post(`/api/v1/employees/salaries/${emp1Salary._id}/pay`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ paymentMethod: 'cash' });
    expect(doublePay.status).toBe(409);

    const cancelPaid = await request(app)
      .post(`/api/v1/employees/salaries/${emp1Salary._id}/cancel`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ reason: 'Invalid' });
    expect(cancelPaid.status).toBe(409);

    // Cancel pending EMP2 salary, verify payment of cancelled record fails
    const cancelPending = await request(app)
      .post(`/api/v1/employees/salaries/${emp2Salary._id}/cancel`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ reason: 'Recalculating attendance' });
    expect(cancelPending.status).toBe(200);
    expect(cancelPending.body.data.status).toBe('cancelled');

    const payCancelled = await request(app)
      .post(`/api/v1/employees/salaries/${emp2Salary._id}/pay`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ paymentMethod: 'cash' });
    expect(payCancelled.status).toBe(400);

    // Verify Accounts Financial Overview endpoint aggregates balances, payroll, expenses & fees
    const overviewA = await request(app)
      .get('/api/v1/accounts/overview?salaryMonth=2026-12')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(overviewA.status).toBe(200);
    expect(overviewA.body.data.balances.totalBankBalance).toBe(167000);
    expect(overviewA.body.data.salary.summary.totalActiveStaff).toBe(2);
    expect(overviewA.body.data.salary.summary.estimatedMonthlyPayroll).toBe(55000);
    expect(overviewA.body.data.salary.summary.monthPaidAmount).toBe(33000);
    expect(overviewA.body.data.salary.staffStructures.length).toBe(2);
    expect(overviewA.body.data.expenseByCategory.length).toBeGreaterThan(0);
    expect(overviewA.body.data.monthlyTrend.length).toBe(6);

    // Cross-tenant isolation: School B cannot see or mutate School A's salary records
    const overviewB = await request(app)
      .get('/api/v1/accounts/overview?salaryMonth=2026-12')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(overviewB.status).toBe(200);
    expect(overviewB.body.data.salary.staffStructures.length).toBe(0);
    expect(overviewB.body.data.balances.totalBalance).toBe(0);

    const schoolBList = await request(app)
      .get('/api/v1/employees/salaries')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(schoolBList.status).toBe(200);
    expect(schoolBList.body.data.items.length).toBe(0);

    const schoolBCancelA = await request(app)
      .post(`/api/v1/employees/salaries/${emp1Salary._id}/cancel`)
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(schoolBCancelA.status).toBe(404);

    // RBAC check: Teacher cannot generate payroll or update salary structure
    const rolesRes = await request(app)
      .get('/api/v1/roles')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const teacherRole = rolesRes.body.data.find((r) => r.slug === 'teacher');

    await request(app)
      .post('/api/v1/users')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        firstName: 'Toby',
        lastName: 'Teacher',
        email: 'toby@maplewood.edu',
        password: 'Password@123',
        roleIds: [teacherRole._id]
      });
    const teacherLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', schoolA.host)
      .send({ email: 'toby@maplewood.edu', password: 'Password@123' });
    const teacherToken = teacherLogin.body.data.accessToken;

    const teacherGen = await request(app)
      .post('/api/v1/employees/salaries/generate')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ salaryMonth: '2026-12' });
    expect(teacherGen.status).toBe(403);

    const teacherStruct = await request(app)
      .patch(`/api/v1/employees/${emp1Id}/salary-structure`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ basic: 99999 });
    expect(teacherStruct.status).toBe(403);
  });

  it('links staff attendance to salary payroll calculations and supports full employee CRUD, profile, and ID cards', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('cedarwood', 'admin@cedarwood.edu', 'standard');
    const schoolB = await setupSchool('oakwood', 'admin@oakwood.edu', 'standard');

    // Create employee with 31,000 gross (basic 25,000 + allow 6,000, deductions 1,000) -> 1,000/day in Dec (31 days)
    const createRes = await request(app)
      .post('/api/v1/employees')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        employeeCode: 'TCH201',
        firstName: 'Neha',
        lastName: 'Kulkarni',
        gender: 'female',
        phone: '+91-9877770001',
        email: 'neha@cedarwood.edu',
        designation: 'Science Teacher',
        department: 'Science',
        staffType: 'teaching',
        salaryDetails: { basic: 25000, allowances: 6000, deductions: 1000 }
      });
    expect(createRes.status).toBe(201);
    const empId = createRes.body.data._id;

    // Mark Dec 2026 staff attendance: 1 present, 1 absent, 1 half_day => 1.5 absent-equivalent days => LOP = 1,500
    for (const entry of [
      { date: '2026-12-01', status: 'present' },
      { date: '2026-12-02', status: 'absent' },
      { date: '2026-12-03', status: 'half_day' }
    ]) {
      const attRes = await request(app)
        .post('/api/v1/staff-attendance')
        .set('Host', schoolA.host)
        .set('Authorization', `Bearer ${schoolA.token}`)
        .send({
          date: entry.date,
          records: [{ employeeId: empId, status: entry.status }]
        });
      expect(attRes.status).toBe(201);
    }

    // Generate Dec 2026 payroll -> automatically computes LOP = 1,500, total deductions = 2,500, netSalary = 28,500
    const genRes = await request(app)
      .post('/api/v1/employees/salaries/generate')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ salaryMonth: '2026-12' });
    expect(genRes.status).toBe(201);
    expect(genRes.body.data.records.length).toBe(1);
    const salaryRec = genRes.body.data.records[0];
    expect(salaryRec.attendanceSummary.presentDays).toBe(1);
    expect(salaryRec.attendanceSummary.absentDays).toBe(1);
    expect(salaryRec.attendanceSummary.halfDays).toBe(1);
    expect(salaryRec.attendanceSummary.absentEquivalentDays).toBe(1.5);
    expect(salaryRec.attendanceDeduction).toBe(1500);
    expect(salaryRec.deductions).toBe(2500);
    expect(salaryRec.netSalary).toBe(28500);

    // Mark another absent day (2026-12-04) -> automatically syncs pending payroll -> LOP becomes 2,500, net becomes 27,500
    const autoAttRes = await request(app)
      .post('/api/v1/staff-attendance')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        date: '2026-12-04',
        records: [{ employeeId: empId, status: 'absent' }]
      });
    expect(autoAttRes.status).toBe(201);
    expect(autoAttRes.body.meta.payrollSyncedCount).toBe(1);

    const autoSyncedList = await request(app)
      .get('/api/v1/employees/salaries?salaryMonth=2026-12')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(autoSyncedList.status).toBe(200);
    expect(autoSyncedList.body.data.items[0].attendanceDeduction).toBe(2500);
    expect(autoSyncedList.body.data.items[0].netSalary).toBe(27500);

    const syncRes = await request(app)
      .post('/api/v1/employees/salaries/recalculate-attendance')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ salaryMonth: '2026-12' });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.data.updatedCount).toBe(1);
    expect(syncRes.body.data.records[0].attendanceDeduction).toBe(2500);
    expect(syncRes.body.data.records[0].netSalary).toBe(27500);

    // Employee Update (PATCH /employees/:id)
    const updateRes = await request(app)
      .patch(`/api/v1/employees/${empId}`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ designation: 'Head of Science', department: 'Academics', experienceYears: 6 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.designation).toBe('Head of Science');

    // Apply & Approve Leave
    const leaveRes = await request(app)
      .post(`/api/v1/employees/${empId}/leaves`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ leaveType: 'casual', startDate: '2026-12-18', endDate: '2026-12-18', totalDays: 1, reason: 'Family event' });
    expect(leaveRes.status).toBe(201);
    const leaveId = leaveRes.body.data._id;

    const approveLeaveRes = await request(app)
      .patch(`/api/v1/employees/${empId}/leaves/${leaveId}/review`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ status: 'approved', reviewNote: 'Approved' });
    expect(approveLeaveRes.status).toBe(200);
    expect(approveLeaveRes.body.data.status).toBe('approved');

    // View Full Employee Profile
    const profileRes = await request(app)
      .get(`/api/v1/employees/${empId}/profile?salaryMonth=2026-12`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.employee.designation).toBe('Head of Science');
    expect(profileRes.body.data.leaves.length).toBe(1);
    expect(profileRes.body.data.salaries.length).toBe(1);
    expect(profileRes.body.data.attendanceSummary.absentDays).toBe(2);

    // Single & Bulk Staff ID Card PDF Generation + Cross-Tenant Isolation
    const idCardPdf = await request(app)
      .get(`/api/v1/employees/${empId}/id-card`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(idCardPdf.status).toBe(200);
    expect(idCardPdf.headers['content-type']).toContain('application/pdf');
    expect(idCardPdf.body.toString('utf8', 0, 4)).toBe('%PDF');

    const bulkPdfMeta = await request(app)
      .post('/api/v1/employees/id-cards/bulk-generate')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ template: 'modern' });
    expect(bulkPdfMeta.status).toBe(201);
    expect(bulkPdfMeta.body.data.count).toBe(1);
    expect(bulkPdfMeta.body.data.downloadUrl).toContain('/api/v1/files/signed/');

    // School B cannot access School A's employee profile or ID card
    const blockedProfile = await request(app)
      .get(`/api/v1/employees/${empId}/profile`)
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(blockedProfile.status).toBe(404);

    // Delete / Archive Employee
    const delRes = await request(app)
      .delete(`/api/v1/employees/${empId}`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(delRes.status).toBe(200);

    const afterDel = await request(app)
      .get(`/api/v1/employees/${empId}`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(afterDel.status).toBe(404);
  });
});
