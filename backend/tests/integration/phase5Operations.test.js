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

describe('Phase 5 School Operations (Inventory, Transport, Admissions, Timetable)', () => {
  it('manages inventory purchases, stock-out guards, low-stock alerts, and cross-tenant isolation', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('sunrise', 'admin@sunrise.edu');
    const schoolB = await setupSchool('greenvalley', 'admin@greenvalley.edu');

    const cat = await request(app)
      .post('/api/v1/inventory/categories')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: 'Stationery', code: 'STAT' });

    const sup = await request(app)
      .post('/api/v1/inventory/suppliers')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: 'Apex Paper Mart', phone: '9876500111' });

    const item = await request(app)
      .post('/api/v1/inventory/items')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        categoryId: cat.body.data._id,
        name: 'A4 Notebook Bundle',
        sku: 'NB-A4',
        unit: 'pack',
        currentStock: 2,
        minStockLevel: 5,
        unitCost: 120
      });
    expect(item.status).toBe(201);
    const itemId = item.body.data._id;

    // Purchase 10 packs -> stock becomes 12
    const poRes = await request(app)
      .post('/api/v1/inventory/purchases')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        supplierId: sup.body.data._id,
        items: [{ itemId, quantity: 10, unitCost: 115 }]
      });
    expect(poRes.status).toBe(201);
    expect(poRes.body.data.totalAmount).toBe(1150);

    // Issue 9 packs -> stock becomes 3 (triggers low stock alert <= 5)
    const issueRes = await request(app)
      .post('/api/v1/inventory/transactions')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ itemId, transactionType: 'stock_out', quantity: 9, issuedTo: 'Class 1' });
    expect(issueRes.status).toBe(201);
    expect(issueRes.body.data.newStock).toBe(3);

    // Stock-out exceeding available stock (5 > 3) -> 400
    const badIssue = await request(app)
      .post('/api/v1/inventory/transactions')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ itemId, transactionType: 'stock_out', quantity: 5 });
    expect(badIssue.status).toBe(400);

    const lowStock = await request(app)
      .get('/api/v1/inventory/low-stock')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(lowStock.body.data.length).toBe(1);

    // Cross-tenant isolation: School B sees 0 inventory items
    const schoolBItems = await request(app)
      .get('/api/v1/inventory/items')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(schoolBItems.body.data.length).toBe(0);
  });

  it('handles admissions enquiry conversion, transport capacity checks, and conflict-free timetables', async () => {
    await seedPlatformData();
    const { token, host } = await setupSchool('sunrise', 'admin@sunrise.edu');

    const sess = await request(app)
      .post('/api/v1/academic-sessions')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '2026-2027', startDate: '2026-04-01', endDate: '2027-03-31', isCurrent: true });
    const sessionId = sess.body.data._id;

    const clsRes = await request(app)
      .post('/api/v1/classes/seed-defaults')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    const class1 = clsRes.body.data.find((c) => c.code === 'C1');
    const class2 = clsRes.body.data.find((c) => c.code === 'C2');

    const sec1Res = await request(app)
      .get(`/api/v1/sections?classId=${class1._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    const sec1A = sec1Res.body.data[0];

    const sec2Res = await request(app)
      .get(`/api/v1/sections?classId=${class2._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    const sec2A = sec2Res.body.data[0];

    // 1. Admissions enquiry -> follow-up -> convert to Student
    const enqRes = await request(app)
      .post('/api/v1/admissions/enquiries')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        studentName: 'Ishaan Verma',
        interestedClassId: class1._id,
        academicSessionId: sessionId,
        parentName: 'Suresh Verma',
        phone: '9822233344',
        source: 'online'
      });
    expect(enqRes.status).toBe(201);
    const enqId = enqRes.body.data._id;

    await request(app)
      .post(`/api/v1/admissions/enquiries/${enqId}/follow-ups`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ note: 'Parent visited campus and verified birth certificate' });

    const convRes = await request(app)
      .post(`/api/v1/admissions/enquiries/${enqId}/convert`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ admissionNumber: 'ADM-ENQ-01', sectionId: sec1A._id, rollNumber: 1 });
    expect(convRes.status).toBe(201);
    const studentId = convRes.body.data.student._id;

    // Double conversion blocked (409)
    const doubleConv = await request(app)
      .post(`/api/v1/admissions/enquiries/${enqId}/convert`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ admissionNumber: 'ADM-ENQ-02', sectionId: sec1A._id });
    expect(doubleConv.status).toBe(409);

    // 2. Transport: vehicle capacity 1 -> assign student 1 OK, student 2 rejected
    const vehRes = await request(app)
      .post('/api/v1/transport/vehicles')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ registrationNumber: 'MH12AB1234', vehicleType: 'van', seatingCapacity: 1 });
    const drvRes = await request(app)
      .post('/api/v1/transport/drivers')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Ramesh Driver', phone: '9988776655', licenseNumber: 'DL-001122' });
    const routeRes = await request(app)
      .post('/api/v1/transport/routes')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ routeCode: 'R1', name: 'North Loop', vehicleId: vehRes.body.data._id, driverId: drvRes.body.data._id });
    const stopRes = await request(app)
      .post('/api/v1/transport/stops')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ routeId: routeRes.body.data._id, stopName: 'City Square', stopOrder: 1, pickupTime: '07:45', monthlyFee: 1200 });

    const tAssign = await request(app)
      .post('/api/v1/transport/assignments')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        academicSessionId: sessionId,
        studentId,
        routeId: routeRes.body.data._id,
        stopId: stopRes.body.data._id
      });
    expect(tAssign.status).toBe(201);

    const stu2 = await request(app)
      .post('/api/v1/students')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        admissionNumber: 'ADM-002',
        firstName: 'Neha',
        dob: '2018-01-01',
        gender: 'female',
        currentSessionId: sessionId,
        currentClassId: class1._id,
        currentSectionId: sec1A._id
      });
    const overCap = await request(app)
      .post('/api/v1/transport/assignments')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        academicSessionId: sessionId,
        studentId: stu2.body.data._id,
        routeId: routeRes.body.data._id,
        stopId: stopRes.body.data._id
      });
    expect(overCap.status).toBe(400);
    expect(overCap.body.error.code).toBe('VEHICLE_CAPACITY_EXCEEDED');

    // 3. Timetable conflict detection
    const period = await request(app)
      .post('/api/v1/periods')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Period 1', startTime: '08:30', endTime: '09:15', order: 1 });
    const subject = await request(app)
      .post('/api/v1/subjects')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'English', code: 'ENG' });
    const teacher = await request(app)
      .post('/api/v1/employees')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        employeeCode: 'T-01',
        firstName: 'Anita',
        gender: 'female',
        phone: '9876543000',
        designation: 'Teacher'
      });

    const slot1 = await request(app)
      .post('/api/v1/timetables')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        academicSessionId: sessionId,
        classId: class1._id,
        sectionId: sec1A._id,
        dayOfWeek: 1,
        periodId: period.body.data._id,
        subjectId: subject.body.data._id,
        teacherId: teacher.body.data._id
      });
    expect(slot1.status).toBe(201);

    // Same teacher booked in Class 2 at same day/period -> 409 TIMETABLE_TEACHER_CONFLICT
    const teacherConflict = await request(app)
      .post('/api/v1/timetables')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        academicSessionId: sessionId,
        classId: class2._id,
        sectionId: sec2A._id,
        dayOfWeek: 1,
        periodId: period.body.data._id,
        subjectId: subject.body.data._id,
        teacherId: teacher.body.data._id
      });
    expect(teacherConflict.status).toBe(409);
    expect(teacherConflict.body.error.code).toBe('TIMETABLE_TEACHER_CONFLICT');

    // Verify timetable assignment is automatically reflected in teacher profile & teacher assignments
    const empProfile = await request(app)
      .get(`/api/v1/employees/${teacher.body.data._id}/profile`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(empProfile.status).toBe(200);
    expect(empProfile.body.data.assignments.length).toBe(1);
    expect(empProfile.body.data.assignments[0].subjectId.code).toBe('ENG');
    expect(empProfile.body.data.timetableSlots.length).toBe(1);
    expect(empProfile.body.data.timetableSlots[0].periodId.name).toBe('Period 1');

    const teacherAssigns = await request(app)
      .get(`/api/v1/teachers/assignments?teacherId=${teacher.body.data._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(teacherAssigns.status).toBe(200);
    expect(teacherAssigns.body.data.length).toBe(1);

    // Update period assignment to another teacher and verify sync & conflict-free update
    const teacher2 = await request(app)
      .post('/api/v1/employees')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        employeeCode: 'T-02',
        firstName: 'Rajesh',
        gender: 'male',
        phone: '9876543001',
        designation: 'Teacher'
      });
    expect(teacher2.status).toBe(201);

    const updatedSlot = await request(app)
      .patch(`/api/v1/timetables/${slot1.body.data._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ teacherId: teacher2.body.data._id, room: 'Room 204' });
    expect(updatedSlot.status).toBe(200);
    expect(updatedSlot.body.data.room).toBe('Room 204');
    expect(updatedSlot.body.data.teacherId._id).toBe(teacher2.body.data._id);

    const t2Profile = await request(app)
      .get(`/api/v1/employees/${teacher2.body.data._id}/profile`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(t2Profile.status).toBe(200);
    expect(t2Profile.body.data.timetableSlots.length).toBe(1);
    expect(t2Profile.body.data.assignments.length).toBe(1);
  });
});
