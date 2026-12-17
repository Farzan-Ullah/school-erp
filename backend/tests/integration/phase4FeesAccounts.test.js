import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';

const app = createApp();

async function setupSchool(subdomain, email) {
  await provisionSchoolTenant({
    schoolName: `${subdomain} School`,
    subdomain,
    schoolEmail: `info@${subdomain}.edu`,
    planCode: 'standard',
    adminFirstName: 'Admin',
    adminEmail: email,
    adminPassword: 'Password@123'
  });
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Host', `${subdomain}.localhost:5000`)
    .send({ email, password: 'Password@123' });
  return {
    token: loginRes.body.data.accessToken,
    host: `${subdomain}.localhost:5000`
  };
}

describe('Phase 4 Fees & Basic Accounting Integrity', () => {
  it('handles fee structures, partial & idempotent payments, overpayment guard, PDF receipts, refunds, expenses, cashbook reconciliation, and cross-tenant isolation', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('sunrise', 'admin@sunrise.edu');
    const schoolB = await setupSchool('greenvalley', 'admin@greenvalley.edu');

    // 1. Setup Session, Classes, Student, Account, Fee Category, Fee Structure
    const sess = await request(app)
      .post('/api/v1/academic-sessions')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: '2026-2027', startDate: '2026-04-01', endDate: '2027-03-31', isCurrent: true });
    const sessionId = sess.body.data._id;

    const clsRes = await request(app)
      .post('/api/v1/classes/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const class1 = clsRes.body.data.find((c) => c.code === 'C1');

    const secRes = await request(app)
      .get(`/api/v1/sections?classId=${class1._id}`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const sec1A = secRes.body.data[0];

    const stuRes = await request(app)
      .post('/api/v1/students')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        admissionNumber: 'FEE-001',
        firstName: 'Aarav',
        dob: '2018-03-10',
        gender: 'male',
        currentSessionId: sessionId,
        currentClassId: class1._id,
        currentSectionId: sec1A._id
      });
    const studentId = stuRes.body.data._id;

    // Create Cash Account with 1000 opening balance
    const accRes = await request(app)
      .post('/api/v1/accounts')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: 'Main Cash Counter', accountType: 'cash', openingBalance: 1000, isDefault: true });
    expect(accRes.status).toBe(201);
    const accountId = accRes.body.data._id;

    // Fee Categories & Structure (2 installments: 2000 + 3000 = 5000, minus 500 concession = 4500 net)
    const catRes = await request(app)
      .post('/api/v1/fees/categories')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: 'Tuition Fee', code: 'TUIT', type: 'tuition' });

    const structRes = await request(app)
      .post('/api/v1/fees/structures')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        academicSessionId: sessionId,
        classId: class1._id,
        name: 'Class 1 Term Fee',
        frequency: 'quarterly',
        items: [
          { feeCategoryId: catRes.body.data._id, title: 'Term 1 Tuition', amount: 2000, dueDate: '2026-04-10' },
          { feeCategoryId: catRes.body.data._id, title: 'Term 2 Tuition', amount: 3000, dueDate: '2026-07-10' }
        ]
      });
    expect(structRes.status).toBe(201);

    const assignRes = await request(app)
      .post('/api/v1/fees/assignments')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        feeStructureId: structRes.body.data._id,
        studentIds: [studentId],
        discountAmount: 500,
        concessionReason: 'Sibling Discount'
      });
    expect(assignRes.status).toBe(201);
    expect(assignRes.body.data[0].netPayableAmount).toBe(4500);

    // Overpayment guard: paying 5000 > 4500 net balance must fail with 400
    const overpayRes = await request(app)
      .post('/api/v1/fees/payments')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        studentId,
        academicSessionId: sessionId,
        idempotencyKey: 'idem-overpay-001',
        amount: 5000,
        accountId
      });
    expect(overpayRes.status).toBe(400);

    // Partial payment #1: 2500 across Term 1 (1500 remaining after 500 disc) + Term 2 (1000 of 3000)
    const pay1Res = await request(app)
      .post('/api/v1/fees/payments')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        studentId,
        academicSessionId: sessionId,
        idempotencyKey: 'idem-pay-001',
        amount: 2500,
        paymentMethod: 'upi',
        accountId
      });
    expect(pay1Res.status).toBe(201);
    const payment1Id = pay1Res.body.data.payment._id;
    const receipt1Id = pay1Res.body.data.receipt._id;
    expect(pay1Res.body.data.allocations.length).toBe(2);

    // Idempotent replay with same idempotencyKey returns status 200 without double-crediting
    const replayRes = await request(app)
      .post('/api/v1/fees/payments')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        studentId,
        academicSessionId: sessionId,
        idempotencyKey: 'idem-pay-001',
        amount: 2500,
        paymentMethod: 'upi',
        accountId
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.idempotentReplay).toBe(true);
    expect(replayRes.body.data.receipt._id).toBe(receipt1Id);

    // Download Fee Receipt PDF
    const pdfRes = await request(app)
      .get(`/api/v1/fees/receipts/${receipt1Id}/pdf`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.toString('utf8', 0, 4)).toBe('%PDF');

    // Cross-tenant isolation: School B cannot download School A's receipt or view School A's accounts
    const crossReceipt = await request(app)
      .get(`/api/v1/fees/receipts/${receipt1Id}/pdf`)
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(crossReceipt.status).toBe(404);

    // Verify defaulters endpoint (Term 1 & Term 2 due dates in 2026-04/07 < 2026-12)
    const defRes = await request(app)
      .get('/api/v1/fees/defaulters')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(defRes.status).toBe(200);
    expect(defRes.body.data[0].totalDue).toBe(2000);

    // Refund payment1 (2500) -> restores net balance to 4500 and debits cashbook
    const refundRes = await request(app)
      .post('/api/v1/fees/refunds')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ paymentId: payment1Id, accountId, reason: 'Cheque bounced / withdrawal' });
    expect(refundRes.status).toBe(201);

    const duesAfterRefund = await request(app)
      .get(`/api/v1/fees/assignments?studentId=${studentId}`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(duesAfterRefund.body.data[0].balanceAmount).toBe(4500);
    expect(duesAfterRefund.body.data[0].status).toBe('unpaid');

    // Record Expense (800) & then Reverse Expense (800)
    const expCat = await request(app)
      .post('/api/v1/expense-categories')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: 'Utilities', code: 'UTIL' });

    const expRes = await request(app)
      .post('/api/v1/expenses')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        expenseCategoryId: expCat.body.data._id,
        accountId,
        title: 'Electricity Bill',
        amount: 800
      });
    expect(expRes.status).toBe(201);

    const revExp = await request(app)
      .post(`/api/v1/expenses/${expRes.body.data._id}/reverse`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ reason: 'Entered twice' });
    expect(revExp.status).toBe(200);
    expect(revExp.body.data.status).toBe('reversed');

    // Cashbook reconciliation: Opening 1000 + Fee 2500 - Refund 2500 - Exp 800 + Rev 800 = 1000
    const cashbookRes = await request(app)
      .get('/api/v1/cashbook')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(cashbookRes.status).toBe(200);
    expect(cashbookRes.body.meta.netBalance).toBe(1000);

    const accAfter = await request(app)
      .get('/api/v1/accounts')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(accAfter.body.data[0].currentBalance).toBe(1000);
  });
});
