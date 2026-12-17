# Complete MongoDB Schema Design
## Multi-Tenant SaaS School Management System (Mongoose ES6+)

All collections include `timestamps: true` (`createdAt`, `updatedAt`).  
All **school-owned** collections include `tenantId: { type: ObjectId, ref: 'Tenant', required: true, index: true }` enforced via `tenantScopePlugin`, plus `isDeleted / deletedAt` soft-deletion where appropriate (never soft-deleting or silently mutating immutable financial/biometric ledger records).

---

## 1. Platform-Level Collections (No `tenantId` or Platform-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **tenants** | `name`, `subdomain`, `customDomain`, `customDomainVerified`, `status` (`trial`/`active`/`suspended`/`deactivated`), `email`, `phone`, `address`, `logoUrl`, `branding` (`primaryColor`, `accentColor`), `currentSubscriptionId` (ref `Subscription`), `limitsSnapshot` (`maxStudents`, `maxStaff`, `maxStorageBytes`), `registeredAt` | `{ subdomain: 1 }` unique; `{ customDomain: 1 }` unique sparse; `{ status: 1 }` |
| **subscriptionPlans** | `code` (`starter`/`standard`/`professional`/`enterprise`), `name`, `description`, `monthlyPrice`, `annualPrice`, `currency`, `maxStudents`, `maxStaff`, `storageAllowanceBytes`, `trialDays`, `enabledModules` (`[String]`), `featureFlags` (`Object`), `isActive`, `sortOrder` | `{ code: 1 }` unique |
| **subscriptions** | `tenantId` (ref `Tenant`), `planId` (ref `SubscriptionPlan`), `billingCycle` (`monthly`/`annual`), `status` (`trialing`/`active`/`past_due`/`grace_period`/`expired`/`cancelled`/`suspended`), `startDate`, `endDate`, `trialEndsAt`, `gracePeriodEndsAt`, `autoRenew`, `amount`, `currency` | `{ tenantId: 1, status: 1 }`; `{ endDate: 1 }` |
| **platformUsers** | `name`, `email`, `passwordHash`, `role` (`super_admin`/`platform_support`), `isActive`, `tokenVersion`, `lastLoginAt` | `{ email: 1 }` unique |
| **platformPayments** | `tenantId`, `subscriptionId`, `invoiceNumber`, `amount`, `currency`, `paymentMethod`, `transactionRef`, `status` (`pending`/`paid`/`failed`/`refunded`), `paidAt`, `billingPeriodStart`, `billingPeriodEnd`, `notes` | `{ invoiceNumber: 1 }` unique; `{ tenantId: 1, createdAt: -1 }` |
| **platformSettings** | `key`, `value` (`Mixed`), `category`, `updatedBy` (ref `PlatformUser`) | `{ key: 1 }` unique |
| **platformAuditLogs** | `actorId` (ref `PlatformUser`), `action`, `targetType`, `targetId`, `tenantId`, `metadata` (`Mixed`), `ipAddress`, `userAgent` | `{ createdAt: -1 }`; `{ tenantId: 1, createdAt: -1 }` |

---

## 2. Authentication & Authorization Collections

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **users** | `firstName`, `lastName`, `email`, `phone`, `passwordHash`, `avatarUrl`, `isEmailVerified`, `isActive`, `tokenVersion`, `lastLoginAt` | `{ email: 1 }` unique sparse; `{ phone: 1 }` sparse |
| **schoolMemberships** | `tenantId`, `userId` (ref `User`), `status` (`active`/`invited`/`suspended`), `isDefault`, `joinedAt`, `invitedBy` | `{ tenantId: 1, userId: 1 }` unique; `{ userId: 1, status: 1 }` |
| **roles** | `tenantId`, `name`, `slug`, `description`, `isSystem` (Boolean), `isActive` | `{ tenantId: 1, slug: 1 }` unique |
| **permissions** | `code` (`students:view`, `fees:approve`, etc.), `module`, `action` (`view`/`create`/`update`/`delete`/`export`/`approve`/`manage`), `description` | `{ code: 1 }` unique (global catalog) |
| **rolePermissions** *(embedded or ref on `roles`)* | `roleId` (ref `Role`), `permissionCodes` (`[String]`) — stored cleanly on `Role.permissions: [String]` with validation against `permissions` catalog | Indexed via `roles` |
| **userRoles** | `tenantId`, `userId` (ref `User`), `roleId` (ref `Role`), `assignedBy` | `{ tenantId: 1, userId: 1, roleId: 1 }` unique |
| **refreshTokens** | `userId`, `userModel` (`User`/`PlatformUser`), `tenantId` (nullable for platform), `tokenHash`, `familyId`, `expiresAt`, `revokedAt`, `replacedByTokenHash`, `ipAddress`, `userAgent` | `{ tokenHash: 1 }` unique; `{ familyId: 1 }`; TTL `{ expiresAt: 1 }` |
| **passwordResetTokens** | `userId`, `userModel`, `tenantId` (nullable), `tokenHash`, `expiresAt`, `usedAt` | `{ tokenHash: 1 }` unique; TTL `{ expiresAt: 1 }` |
| **loginAttempts** | `identifier` (email/phone), `tenantId` (nullable), `ipAddress`, `success` (Boolean), `reason`, `attemptedAt` | `{ identifier: 1, attemptedAt: -1 }`; TTL `{ attemptedAt: 1 }` (30d) |

---

## 3. School & Academic Management Collections (Tenant-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **schoolSettings** | `tenantId`, `schoolName`, `affiliationNumber`, `board`, `phone`, `email`, `website`, `address`, `city`, `state`, `pinCode`, `logoFileId`, `timezone`, `currency`, `dateFormat`, `attendanceSettings`, `notificationPreferences`, `idCardTemplateConfig`, `reportCardConfig` | `{ tenantId: 1 }` unique |
| **academicSessions** | `tenantId`, `name` (`2026-2027`), `startDate`, `endDate`, `isCurrent`, `status` (`upcoming`/`active`/`archived`) | `{ tenantId: 1, name: 1 }` unique |
| **classes** | `tenantId`, `name` (`Nursery`, `LKG`, `Class 1`..`Class 8`), `code`, `levelOrder` (`0..10`), `isActive` | `{ tenantId: 1, code: 1 }` unique; `{ tenantId: 1, levelOrder: 1 }` |
| **sections** | `tenantId`, `classId` (ref `Class`), `name` (`A`, `B`), `capacity`, `classTeacherId` (ref `Employee`), `isActive` | `{ tenantId: 1, classId: 1, name: 1 }` unique |
| **subjects** | `tenantId`, `name`, `code`, `type` (`core`/`elective`/`activity`), `isActive` | `{ tenantId: 1, code: 1 }` unique |
| **classSubjects** | `tenantId`, `academicSessionId`, `classId`, `subjectId`, `maxMarks`, `passMarks`, `periodsPerWeek` | `{ tenantId: 1, academicSessionId: 1, classId: 1, subjectId: 1 }` unique |
| **periods** | `tenantId`, `name` (`Period 1`, `Lunch Break`), `startTime` (`HH:mm`), `endTime` (`HH:mm`), `order`, `isBreak` | `{ tenantId: 1, order: 1 }` unique |
| **timetables** | `tenantId`, `academicSessionId`, `classId`, `sectionId`, `dayOfWeek` (`1..7`), `periodId`, `subjectId`, `teacherId` (ref `Employee`), `room` | `{ tenantId: 1, academicSessionId: 1, classId: 1, sectionId: 1, dayOfWeek: 1, periodId: 1 }` unique; `{ tenantId: 1, academicSessionId: 1, teacherId: 1, dayOfWeek: 1, periodId: 1 }` unique sparse |
| **holidays** | `tenantId`, `academicSessionId`, `title`, `startDate`, `endDate`, `type` (`public`/`school`/`vacation`), `description` | `{ tenantId: 1, academicSessionId: 1, startDate: 1 }` |

---

## 4. Students & Guardians Collections (Tenant-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **students** | `tenantId`, `admissionNumber`, `firstName`, `middleName`, `lastName`, `dob`, `gender`, `bloodGroup`, `photoFileId`, `address`, `city`, `state`, `pinCode`, `admissionDate`, `currentSessionId`, `currentClassId`, `currentSectionId`, `rollNumber`, `previousSchool`, `medicalNotes`, `emergencyNotes`, `status` (`active`/`promoted`/`transferred`/`graduated`/`inactive`), `isDeleted` | `{ tenantId: 1, admissionNumber: 1 }` unique; `{ tenantId: 1, currentSessionId: 1, currentClassId: 1, currentSectionId: 1, rollNumber: 1 }` unique sparse; `{ tenantId: 1, firstName: 1, lastName: 1 }` |
| **guardians** | `tenantId`, `userId` (ref `User`, optional if portal enabled), `fatherName`, `motherName`, `primaryGuardianName`, `relationship`, `phone`, `alternatePhone`, `email`, `occupation`, `address`, `emergencyContact` | `{ tenantId: 1, phone: 1 }`; `{ tenantId: 1, userId: 1 }` sparse |
| **studentGuardians** | `tenantId`, `studentId` (ref `Student`), `guardianId` (ref `Guardian`), `relationship`, `isPrimary`, `canPickup`, `receivesNotifications` | `{ tenantId: 1, studentId: 1, guardianId: 1 }` unique; `{ tenantId: 1, guardianId: 1 }` |
| **studentDocuments** | `tenantId`, `studentId`, `documentType` (`birth_certificate`/`tc`/`aadhaar`/`photo`/`other`), `title`, `fileId` (ref `File`), `verified`, `uploadedBy` | `{ tenantId: 1, studentId: 1 }` |
| **studentPromotions** | `tenantId`, `studentId`, `fromSessionId`, `fromClassId`, `fromSectionId`, `toSessionId`, `toClassId`, `toSectionId`, `newRollNumber`, `promotionType` (`promoted`/`detained`/`graduated`), `remarks`, `promotedBy`, `promotedAt` | `{ tenantId: 1, studentId: 1, fromSessionId: 1 }` unique |
| **studentTransfers** | `tenantId`, `studentId`, `academicSessionId`, `fromClassId`, `fromSectionId`, `toClassId`, `toSectionId`, `transferType` (`internal_section`/`external_tc`), `reason`, `tcNumber`, `effectiveDate`, `processedBy` | `{ tenantId: 1, studentId: 1, effectiveDate: -1 }` |

---

## 5. Teachers & Employees Collections (Tenant-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **employees** | `tenantId`, `userId` (ref `User`, nullable), `employeeCode`, `firstName`, `lastName`, `photoFileId`, `gender`, `dob`, `phone`, `email`, `address`, `qualification`, `experienceYears`, `designation`, `department`, `staffType` (`teaching`/`non_teaching`), `joiningDate`, `salaryDetails` (`basic`, `allowances`, `deductions`, `bankAccount`), `biometricCode`, `employmentStatus` (`active`/`on_leave`/`resigned`/`terminated`), `isDeleted` | `{ tenantId: 1, employeeCode: 1 }` unique; `{ tenantId: 1, biometricCode: 1 }` unique sparse |
| **teacherAssignments** | `tenantId`, `academicSessionId`, `teacherId` (ref `Employee`), `classId`, `sectionId`, `subjectId` (nullable if class teacher only), `isClassTeacher` | `{ tenantId: 1, academicSessionId: 1, teacherId: 1, classId: 1, sectionId: 1, subjectId: 1 }` unique |
| **employeeDocuments** | `tenantId`, `employeeId`, `documentType`, `title`, `fileId` (ref `File`), `uploadedBy` | `{ tenantId: 1, employeeId: 1 }` |
| **employeeLeaves** | `tenantId`, `employeeId`, `leaveType` (`casual`/`sick`/`earned`/`unpaid`), `startDate`, `endDate`, `totalDays`, `reason`, `status` (`pending`/`approved`/`rejected`/`cancelled`), `reviewedBy`, `reviewedAt`, `reviewNote` | `{ tenantId: 1, employeeId: 1, startDate: -1 }` |
| **employeeSalaryRecords** | `tenantId`, `employeeId`, `month` (`1..12`), `year`, `grossSalary`, `deductions`, `netSalary`, `status` (`draft`/`paid`), `expenseId` (ref `Expense`), `paidAt` | `{ tenantId: 1, employeeId: 1, year: 1, month: 1 }` unique |

---

## 6. Attendance & Biometrics Collections (Tenant-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **studentAttendance** | `tenantId`, `academicSessionId`, `studentId`, `classId`, `sectionId`, `date` (UTC midnight normalized), `status` (`present`/`absent`/`late`/`leave`), `remarks`, `markedBy`, `correctedBy`, `correctedAt` | `{ tenantId: 1, studentId: 1, date: 1 }` unique; `{ tenantId: 1, academicSessionId: 1, classId: 1, sectionId: 1, date: 1 }` |
| **staffAttendance** | `tenantId`, `employeeId`, `date` (UTC midnight normalized), `status` (`present`/`absent`/`half_day`/`late`/`leave`), `checkInAt`, `checkOutAt`, `workingMinutes`, `source` (`manual`/`biometric`), `remarks`, `markedBy` | `{ tenantId: 1, employeeId: 1, date: 1 }` unique |
| **biometricDevices** | `tenantId`, `name`, `manufacturer` (`zkteco`/`realtime`/`essl`/`generic_push`), `model`, `serialNumber`, `ipAddress`, `port`, `connectionMode` (`tcp`/`rest`/`push`/`local_agent`), `apiSecretHash`, `connectionStatus` (`online`/`offline`/`error`), `lastSyncAt`, `lastError`, `timezone`, `isActive` | `{ tenantId: 1, serialNumber: 1 }` unique |
| **biometricEvents** | `tenantId`, `deviceId` (ref `BiometricDevice`), `eventHash` (SHA-256 of device+code+timestamp+type), `biometricCode`, `employeeId` (nullable if unmapped), `punchTime`, `punchType` (`in`/`out`/`unknown`), `rawPayload`, `processedStatus` (`pending`/`processed`/`unmapped`/`duplicate`/`error`), `errorMessage` | `{ tenantId: 1, deviceId: 1, eventHash: 1 }` unique; `{ tenantId: 1, processedStatus: 1, punchTime: -1 }` (Immutable) |
| **attendanceSyncJobs** | `tenantId`, `deviceId`, `triggerType` (`scheduled`/`manual`/`local_agent`), `status` (`running`/`completed`/`failed`), `fetchedCount`, `insertedCount`, `duplicateCount`, `unmappedCount`, `errorMessage`, `startedAt`, `completedAt` | `{ tenantId: 1, deviceId: 1, startedAt: -1 }` |

---

## 7. Fees & Basic Accounting Collections (Tenant-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **feeCategories** | `tenantId`, `name`, `code`, `type` (`admission`/`tuition`/`annual`/`exam`/`transport`/`activity`/`custom`), `description`, `isActive` | `{ tenantId: 1, code: 1 }` unique |
| **feeStructures** | `tenantId`, `academicSessionId`, `classId`, `name`, `frequency` (`monthly`/`quarterly`/`annual`/`one_time`/`custom`), `items` (`[{ feeCategoryId, amount, dueDay }]`), `totalAmount`, `isActive` | `{ tenantId: 1, academicSessionId: 1, classId: 1, name: 1 }` unique |
| **studentFeeAssignments** | `tenantId`, `academicSessionId`, `studentId`, `feeStructureId`, `grossAmount`, `discountAmount`, `concessionReason`, `netPayableAmount`, `paidAmount`, `refundedAmount`, `balanceAmount`, `status` (`unpaid`/`partial`/`paid`/`overpaid`) | `{ tenantId: 1, academicSessionId: 1, studentId: 1, feeStructureId: 1 }` unique |
| **feeInstallments** | `tenantId`, `studentFeeAssignmentId`, `studentId`, `academicSessionId`, `feeCategoryId`, `title`, `dueDate`, `amount`, `discountAmount`, `lateFeeAmount`, `paidAmount`, `balanceAmount`, `status` (`pending`/`partial`/`paid`/`waived`) | `{ tenantId: 1, studentId: 1, dueDate: 1 }`; `{ tenantId: 1, studentFeeAssignmentId: 1 }` |
| **feePayments** *(Immutable)* | `tenantId`, `studentId`, `academicSessionId`, `idempotencyKey`, `amount`, `paymentMethod` (`cash`/`upi`/`bank_transfer`/`cheque`/`online`), `referenceNumber`, `accountId` (ref `Account`), `paymentDate`, `status` (`completed`/`reversed`), `reversedByRefundId`, `collectedBy`, `remarks` | `{ tenantId: 1, idempotencyKey: 1 }` unique; `{ tenantId: 1, studentId: 1, paymentDate: -1 }` |
| **paymentAllocations** *(Immutable)* | `tenantId`, `paymentId` (ref `FeePayment`), `installmentId` (ref `FeeInstallment`), `studentFeeAssignmentId`, `allocatedAmount` | `{ tenantId: 1, paymentId: 1 }`; `{ tenantId: 1, installmentId: 1 }` |
| **feeReceipts** *(Immutable)* | `tenantId`, `receiptNumber`, `paymentId` (ref `FeePayment`), `studentId`, `issuedAt`, `pdfFileId` (ref `File`), `status` (`valid`/`cancelled`) | `{ tenantId: 1, receiptNumber: 1 }` unique; `{ tenantId: 1, paymentId: 1 }` unique |
| **feeRefunds** *(Immutable)* | `tenantId`, `refundNumber`, `paymentId`, `studentId`, `amount`, `refundMethod`, `accountId`, `reason`, `approvedBy`, `processedBy`, `refundedAt` | `{ tenantId: 1, refundNumber: 1 }` unique; `{ tenantId: 1, paymentId: 1 }` |
| **accounts** | `tenantId`, `name`, `accountType` (`cash`/`bank`), `accountNumber`, `bankName`, `openingBalance`, `currentBalance`, `isDefault`, `isActive` | `{ tenantId: 1, name: 1 }` unique |
| **incomeEntries** *(Immutable)* | `tenantId`, `referenceCode`, `sourceType` (`fee_payment`/`donation`/`grant`/`other`), `sourceId`, `accountId`, `amount`, `date`, `description`, `recordedBy` | `{ tenantId: 1, date: -1 }`; `{ tenantId: 1, referenceCode: 1 }` unique |
| **expenseCategories** | `tenantId`, `name`, `code`, `description`, `isActive` | `{ tenantId: 1, code: 1 }` unique |
| **vendors** | `tenantId`, `name`, `contactPerson`, `phone`, `email`, `address`, `gstNumber`, `category`, `isActive` | `{ tenantId: 1, name: 1 }` |
| **expenses** *(Immutable + reversal)* | `tenantId`, `voucherNumber`, `expenseCategoryId`, `vendorId`, `accountId`, `title`, `amount`, `paymentMethod`, `expenseDate`, `receiptFileId`, `status` (`recorded`/`reversed`), `recordedBy`, `approvedBy` | `{ tenantId: 1, voucherNumber: 1 }` unique; `{ tenantId: 1, expenseDate: -1 }` |
| **cashbookEntries** *(Immutable)* | `tenantId`, `entryDate`, `accountId`, `entryType` (`credit`/`debit`), `category` (`fee_collection`/`fee_refund`/`income`/`expense`/`opening_adjustment`), `referenceModel`, `referenceId`, `amount`, `runningBalance`, `description`, `createdBy` | `{ tenantId: 1, accountId: 1, entryDate: -1, createdAt: -1 }` |

---

## 8. Inventory Collections (Tenant-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **inventoryCategories** | `tenantId`, `name`, `code`, `description`, `isActive` | `{ tenantId: 1, code: 1 }` unique |
| **inventoryItems** | `tenantId`, `categoryId`, `name`, `sku`, `unit` (`pcs`/`box`/`kg`/`set`), `currentStock`, `minStockLevel`, `unitCost`, `location`, `isActive` | `{ tenantId: 1, sku: 1 }` unique; `{ tenantId: 1, currentStock: 1 }` |
| **inventorySuppliers** | `tenantId`, `name`, `contactPerson`, `phone`, `email`, `address`, `isActive` | `{ tenantId: 1, name: 1 }` |
| **inventoryPurchases** | `tenantId`, `purchaseNumber`, `supplierId`, `purchaseDate`, `items` (`[{ itemId, quantity, unitCost, totalCost }]`), `totalAmount`, `expenseId` (optional ref), `invoiceFileId`, `createdBy` | `{ tenantId: 1, purchaseNumber: 1 }` unique |
| **inventoryTransactions** *(Immutable)* | `tenantId`, `itemId`, `transactionType` (`stock_in`/`stock_out`/`adjustment`), `quantityDelta`, `previousStock`, `newStock`, `referenceType` (`purchase`/`issue`/`manual_adjustment`), `referenceId`, `issuedTo`, `remarks`, `performedBy` | `{ tenantId: 1, itemId: 1, createdAt: -1 }` |

---

## 9. Transport Collections (Tenant-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **vehicles** | `tenantId`, `registrationNumber`, `vehicleType` (`bus`/`van`/`auto`), `model`, `seatingCapacity`, `insuranceExpiry`, `permitExpiry`, `fitnessExpiry`, `documentFileIds` (`[ObjectId]`), `status` (`active`/`maintenance`/`retired`) | `{ tenantId: 1, registrationNumber: 1 }` unique |
| **drivers** | `tenantId`, `employeeId` (optional ref), `name`, `phone`, `licenseNumber`, `licenseExpiry`, `address`, `photoFileId`, `isActive` | `{ tenantId: 1, licenseNumber: 1 }` unique |
| **transportRoutes** | `tenantId`, `routeCode`, `name`, `vehicleId`, `driverId`, `helperName`, `isActive` | `{ tenantId: 1, routeCode: 1 }` unique |
| **transportStops** | `tenantId`, `routeId`, `stopName`, `stopOrder`, `pickupTime`, `dropTime`, `monthlyFee`, `landmark` | `{ tenantId: 1, routeId: 1, stopOrder: 1 }` unique |
| **studentTransportAssignments** | `tenantId`, `academicSessionId`, `studentId`, `routeId`, `stopId`, `effectiveFrom`, `effectiveTo`, `status` (`active`/`inactive`) | `{ tenantId: 1, academicSessionId: 1, studentId: 1, status: 1 }` |
| **transportFeeStructures** | `tenantId`, `academicSessionId`, `routeId`, `stopId`, `monthlyAmount`, `feeCategoryId` | `{ tenantId: 1, academicSessionId: 1, routeId: 1, stopId: 1 }` unique |

---

## 10. Additional Modules Collections (Tenant-Scoped)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **admissionEnquiries** | `tenantId`, `enquiryNumber`, `studentName`, `dob`, `gender`, `interestedClassId`, `academicSessionId`, `parentName`, `phone`, `email`, `source` (`online`/`walk_in`/`referral`), `status` (`new`/`contacted`/`visit_scheduled`/`verified`/`confirmed`/`converted`/`rejected`), `followUps` (`[{ note, nextFollowUpDate, addedBy, createdAt }]`), `convertedStudentId` | `{ tenantId: 1, enquiryNumber: 1 }` unique; `{ tenantId: 1, status: 1 }` |
| **gradingSystems** | `tenantId`, `name`, `isDefault`, `scale` (`[{ grade, minPercent, maxPercent, gradePoint, remark }]`) | `{ tenantId: 1, name: 1 }` unique |
| **examinations** | `tenantId`, `academicSessionId`, `name`, `examType` (`unit_test`/`mid_term`/`final`/`assessment`), `classId`, `gradingSystemId`, `startDate`, `endDate`, `status` (`draft`/`scheduled`/`marks_entered`/`published`) | `{ tenantId: 1, academicSessionId: 1, classId: 1, name: 1 }` unique |
| **examinationResults** | `tenantId`, `examinationId`, `studentId`, `classId`, `sectionId`, `subjectMarks` (`[{ subjectId, maxMarks, obtainedMarks, grade, isAbsent, remark }]`), `totalMaxMarks`, `totalObtainedMarks`, `percentage`, `overallGrade`, `attendancePresentDays`, `attendanceTotalDays`, `teacherComment`, `enteredBy` | `{ tenantId: 1, examinationId: 1, studentId: 1 }` unique |
| **homework** | `tenantId`, `academicSessionId`, `classId`, `sectionId`, `subjectId`, `teacherId`, `title`, `description`, `attachmentFileIds` (`[ObjectId]`), `assignedDate`, `dueDate`, `status` (`published`/`archived`) | `{ tenantId: 1, academicSessionId: 1, classId: 1, sectionId: 1, dueDate: -1 }` |
| **announcements** | `tenantId`, `title`, `body`, `category` (`general`/`holiday`/`event`/`exam`/`fee`), `audience` (`all`/`teachers`/`parents`/`specific_classes`), `targetClassIds` (`[ObjectId]`), `attachmentFileIds`, `publishAt`, `expiresAt`, `createdBy` | `{ tenantId: 1, publishAt: -1 }` |
| **notifications** | `tenantId`, `recipientUserId`, `title`, `message`, `type`, `referenceModel`, `referenceId`, `isRead`, `readAt` | `{ tenantId: 1, recipientUserId: 1, isRead: 1, createdAt: -1 }` |
| **notificationLogs** | `tenantId`, `eventType`, `channel` (`in_app`/`email`/`sms`/`whatsapp`), `recipient`, `provider`, `status` (`queued`/`sent`/`failed`), `attempts`, `errorMessage`, `sentAt` | `{ tenantId: 1, createdAt: -1 }`; `{ tenantId: 1, status: 1 }` |
| **auditLogs** *(Immutable)* | `tenantId`, `actorUserId`, `module`, `action`, `entityType`, `entityId`, `before` (`Mixed`), `after` (`Mixed`), `ipAddress`, `userAgent` | `{ tenantId: 1, createdAt: -1 }`; `{ tenantId: 1, module: 1, entityId: 1 }` |
| **importJobs** | `tenantId`, `jobType` (`students`), `sourceFileId`, `errorReportFileId`, `status` (`pending`/`validating`/`processing`/`completed`/`failed`), `totalRows`, `successRows`, `failedRows`, `columnMapping`, `createdBy`, `completedAt` | `{ tenantId: 1, createdAt: -1 }` |
| **generatedDocuments** | `tenantId`, `docType` (`id_card`/`bulk_id_cards`/`fee_receipt`/`report_card`/`report_export`), `fileId`, `referenceIds` (`[ObjectId]`), `status` (`queued`/`ready`/`failed`), `generatedBy` | `{ tenantId: 1, docType: 1, createdAt: -1 }` |
| **files** | `tenantId`, `storageProvider` (`s3`/`cloudinary`), `storageKey`, `originalName`, `mimeType`, `sizeBytes`, `module`, `visibility` (`private`), `uploadedBy` | `{ tenantId: 1, storageKey: 1 }` unique; `{ tenantId: 1, module: 1 }` |
