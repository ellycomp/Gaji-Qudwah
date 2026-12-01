import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AdminUser,
  BLUEPRINT_LIMITS,
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_SETTINGS,
  EmployeeRecipient,
  EmployeeRole,
  EmploymentStatus,
  getInitialSampleEmployees,
  getInitialSampleRecords,
  PayrollRecord,
  SchoolSettings,
  SlipStatus,
} from '../types/payroll';

const SETTINGS_COLLECTION = 'schoolSettings';
const SHARED_SETTINGS_DOC_ID = 'default';
const PAYROLL_COLLECTION = 'payrollRecords';
const EMPLOYEES_COLLECTION = 'employees';
const ADMINS_COLLECTION = 'admins';

export function normalizeEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

function sanitizeString(value: string, maxLength: number, fallback: string): string {
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : fallback;
}

function clampNumber(value: number, min: number, max: number): number {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(min, Math.min(max, num));
}

function sanitizePeriodMonth(periodMonth: string): string {
  if (BLUEPRINT_LIMITS.PERIOD_PATTERN.test(periodMonth)) {
    return periodMonth;
  }
  return '2026-11';
}

export async function verifyAdminAccess(user: User): Promise<{
  authorized: boolean;
  email: string;
  reason?: string;
}> {
  const email = normalizeEmail(user.email);
  if (!email || !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(email)) {
    return {
      authorized: false,
      email,
      reason: 'Akun Google Anda tidak memiliki alamat email yang valid.',
    };
  }
  if (!user.emailVerified) {
    return {
      authorized: false,
      email,
      reason: 'Email akun Google Anda belum terverifikasi.',
    };
  }
  if (email === BOOTSTRAP_ADMIN_EMAIL) {
    return { authorized: true, email };
  }

  const adminRef = doc(db, ADMINS_COLLECTION, email);
  try {
    const snap = await getDoc(adminRef);
    if (snap.exists()) {
      return { authorized: true, email };
    }
    return {
      authorized: false,
      email,
      reason: `Akses ditolak: Email ${email} belum terdaftar sebagai Admin. Hubungi administrator sekolah untuk didaftarkan.`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${ADMINS_COLLECTION}/${email}`);
  }
}

export interface PayrollInputPayload {
  employeeName: string;
  role: EmployeeRole;
  employmentStatus: EmploymentStatus;
  baseSalary: number;
  allowance: number;
  teachingHours: number;
  meetingHours: number;
  teachingRate: number;
  meetingRate: number;
  overtimePay: number;
  activityPay: number;
  periodMonth: string;
  dateLabel: string;
  status: SlipStatus;
}

function buildValidatedPayrollFields(ownerId: string, payload: PayrollInputPayload) {
  const isTetap = payload.employmentStatus === 'Tetap';

  const baseSalary = isTetap ? clampNumber(payload.baseSalary, 0, BLUEPRINT_LIMITS.MAX_COMPONENT) : 0;
  const allowance = clampNumber(payload.allowance, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);
  const teachingHours = clampNumber(payload.teachingHours, 0, BLUEPRINT_LIMITS.MAX_HOURS);
  const meetingHours = clampNumber(payload.meetingHours, 0, BLUEPRINT_LIMITS.MAX_HOURS);
  const teachingRate = clampNumber(payload.teachingRate, 0, BLUEPRINT_LIMITS.MAX_RATE);
  const meetingRate = clampNumber(payload.meetingRate, 0, BLUEPRINT_LIMITS.MAX_RATE);
  const overtimePay = clampNumber(payload.overtimePay, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);
  const activityPay = clampNumber(payload.activityPay, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);

  const totalPay = clampNumber(
    baseSalary +
      allowance +
      teachingHours * teachingRate +
      meetingHours * meetingRate +
      overtimePay +
      activityPay,
    0,
    BLUEPRINT_LIMITS.MAX_TOTAL
  );

  return {
    ownerId,
    employeeName: sanitizeString(payload.employeeName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Pegawai Sekolah'),
    role: payload.role,
    employmentStatus: payload.employmentStatus,
    baseSalary,
    allowance,
    teachingHours,
    meetingHours,
    teachingRate,
    meetingRate,
    overtimePay,
    activityPay,
    totalPay,
    periodMonth: sanitizePeriodMonth(payload.periodMonth),
    dateLabel: sanitizeString(payload.dateLabel, BLUEPRINT_LIMITS.DATE_LABEL_MAX, 'Hari Ini'),
    status: payload.status,
  };
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export async function ensureInitialSetup(
  uid: string,
  email?: string | null,
  displayName?: string | null
): Promise<void> {
  const normalized = normalizeEmail(email);
  const sharedSettingsRef = doc(db, SETTINGS_COLLECTION, SHARED_SETTINGS_DOC_ID);

  try {
    // Ensure bootstrapped admin has a visible entry in /admins
    if (normalized === BOOTSTRAP_ADMIN_EMAIL) {
      const adminRef = doc(db, ADMINS_COLLECTION, normalized);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          email: normalized,
          fullName: sanitizeString(
            displayName || DEFAULT_SETTINGS.treasurerName,
            BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX,
            DEFAULT_SETTINGS.treasurerName
          ),
          roleLabel: 'Admin Utama',
          addedByEmail: normalized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const sharedSnap = await getDoc(sharedSettingsRef);
    if (sharedSnap.exists()) return;

    // Check legacy per-user settings document to migrate seamlessly
    const legacySettingsRef = doc(db, SETTINGS_COLLECTION, uid);
    const legacySnap = await getDoc(legacySettingsRef);

    if (legacySnap.exists()) {
      const legacy = legacySnap.data() as Partial<SchoolSettings>;
      await setDoc(sharedSettingsRef, {
        ownerId: uid,
        schoolName: sanitizeString(
          legacy.schoolName || DEFAULT_SETTINGS.schoolName,
          BLUEPRINT_LIMITS.SCHOOL_NAME_MAX,
          DEFAULT_SETTINGS.schoolName
        ),
        treasurerName: sanitizeString(
          legacy.treasurerName || DEFAULT_SETTINGS.treasurerName,
          BLUEPRINT_LIMITS.TREASURER_NAME_MAX,
          DEFAULT_SETTINGS.treasurerName
        ),
        foundationTreasurerName: sanitizeString(
          legacy.foundationTreasurerName || DEFAULT_SETTINGS.foundationTreasurerName,
          BLUEPRINT_LIMITS.FOUNDATION_TREASURER_NAME_MAX,
          DEFAULT_SETTINGS.foundationTreasurerName
        ),
        foundationTreasurerNiy: sanitizeString(
          legacy.foundationTreasurerNiy || DEFAULT_SETTINGS.foundationTreasurerNiy,
          BLUEPRINT_LIMITS.NIY_MAX,
          DEFAULT_SETTINGS.foundationTreasurerNiy
        ),
        rateMengajar: clampNumber(
          legacy.rateMengajar ?? DEFAULT_SETTINGS.rateMengajar,
          0,
          BLUEPRINT_LIMITS.MAX_RATE
        ),
        rateRapat: clampNumber(
          legacy.rateRapat ?? DEFAULT_SETTINGS.rateRapat,
          0,
          BLUEPRINT_LIMITS.MAX_RATE
        ),
        seededInitialData: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const existingEmpSnap = await getDocs(
        query(collection(db, EMPLOYEES_COLLECTION), limit(1))
      );
      if (existingEmpSnap.empty) {
        const existingRecSnap = await getDocs(collection(db, PAYROLL_COLLECTION));
        const empBatch = writeBatch(db);
        if (!existingRecSnap.empty) {
          const seenNames = new Set<string>();
          existingRecSnap.docs.forEach((recDoc) => {
            const r = recDoc.data() as PayrollRecord;
            const key = (r.employeeName ?? '').trim().toLowerCase();
            if (!key || seenNames.has(key)) return;
            seenNames.add(key);
            const empRef = doc(collection(db, EMPLOYEES_COLLECTION));
            empBatch.set(empRef, {
              ownerId: uid,
              fullName: sanitizeString(r.employeeName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Pegawai Sekolah'),
              role: r.role === 'Karyawan' ? 'Karyawan' : 'Guru',
              employmentStatus: r.employmentStatus || 'Tetap',
              position: r.role === 'Karyawan' ? 'Staf Sekolah' : 'Guru',
              defaultBaseSalary: r.employmentStatus === 'Tetap' ? clampNumber(r.baseSalary, 0, BLUEPRINT_LIMITS.MAX_COMPONENT) : 0,
              defaultAllowance: clampNumber(r.allowance, 0, BLUEPRINT_LIMITS.MAX_COMPONENT),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        } else {
          getInitialSampleEmployees(uid).forEach((emp, index) => {
            const empRef = doc(collection(db, EMPLOYEES_COLLECTION), `emp_${uid.slice(0, 12)}_${index + 1}`);
            empBatch.set(empRef, {
              ...emp,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        }
        await empBatch.commit();
      }
      return;
    }

    const batch = writeBatch(db);
    const treasurerName = sanitizeString(
      displayName || DEFAULT_SETTINGS.treasurerName,
      BLUEPRINT_LIMITS.TREASURER_NAME_MAX,
      DEFAULT_SETTINGS.treasurerName
    );

    batch.set(sharedSettingsRef, {
      ownerId: uid,
      schoolName: DEFAULT_SETTINGS.schoolName,
      treasurerName,
      foundationTreasurerName: DEFAULT_SETTINGS.foundationTreasurerName,
      foundationTreasurerNiy: DEFAULT_SETTINGS.foundationTreasurerNiy,
      rateMengajar: DEFAULT_SETTINGS.rateMengajar,
      rateRapat: DEFAULT_SETTINGS.rateRapat,
      seededInitialData: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const samples = getInitialSampleRecords(uid);
    samples.forEach((item, index) => {
      const recordRef = doc(collection(db, PAYROLL_COLLECTION), `seed_${uid.slice(0, 12)}_${index + 1}`);
      batch.set(recordRef, {
        ...item,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const sampleEmployees = getInitialSampleEmployees(uid);
    sampleEmployees.forEach((emp, index) => {
      const empRef = doc(collection(db, EMPLOYEES_COLLECTION), `emp_${uid.slice(0, 12)}_${index + 1}`);
      batch.set(empRef, {
        ...emp,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${SETTINGS_COLLECTION}/${SHARED_SETTINGS_DOC_ID}`);
  }
}

export function subscribeToSettings(
  uid: string,
  onData: (settings: SchoolSettings) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `${SETTINGS_COLLECTION}/${SHARED_SETTINGS_DOC_ID}`;
  const settingsRef = doc(db, SETTINGS_COLLECTION, SHARED_SETTINGS_DOC_ID);
  return onSnapshot(
    settingsRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as SchoolSettings;
        onData({
          ...data,
          foundationTreasurerName:
            data.foundationTreasurerName || DEFAULT_SETTINGS.foundationTreasurerName,
          foundationTreasurerNiy:
            data.foundationTreasurerNiy || DEFAULT_SETTINGS.foundationTreasurerNiy,
        });
      } else {
        onData({
          ownerId: uid,
          schoolName: DEFAULT_SETTINGS.schoolName,
          treasurerName: DEFAULT_SETTINGS.treasurerName,
          foundationTreasurerName: DEFAULT_SETTINGS.foundationTreasurerName,
          foundationTreasurerNiy: DEFAULT_SETTINGS.foundationTreasurerNiy,
          rateMengajar: DEFAULT_SETTINGS.rateMengajar,
          rateRapat: DEFAULT_SETTINGS.rateRapat,
          seededInitialData: false,
        });
      }
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          onError(wrapped as Error);
        }
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export function subscribeToPayrollRecords(
  onData: (records: PayrollRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = PAYROLL_COLLECTION;
  const q = collection(db, PAYROLL_COLLECTION);
  return onSnapshot(
    q,
    (snapshot) => {
      const items: PayrollRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PayrollRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const monthDiff = b.periodMonth.localeCompare(a.periodMonth);
        if (monthDiff !== 0) return monthDiff;
        const timeDiff = toMillis(b.createdAt) - toMillis(a.createdAt);
        if (timeDiff !== 0) return timeDiff;
        return b.dateLabel.localeCompare(a.dateLabel);
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError(wrapped as Error);
        }
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function updateTariffSettings(
  rateMengajar: number,
  rateRapat: number
): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${SHARED_SETTINGS_DOC_ID}`;
  const settingsRef = doc(db, SETTINGS_COLLECTION, SHARED_SETTINGS_DOC_ID);
  try {
    await updateDoc(settingsRef, {
      rateMengajar: clampNumber(rateMengajar, 0, BLUEPRINT_LIMITS.MAX_RATE),
      rateRapat: clampNumber(rateRapat, 0, BLUEPRINT_LIMITS.MAX_RATE),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSchoolProfile(
  schoolName: string,
  treasurerName: string,
  foundationTreasurerName: string,
  foundationTreasurerNiy: string
): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${SHARED_SETTINGS_DOC_ID}`;
  const settingsRef = doc(db, SETTINGS_COLLECTION, SHARED_SETTINGS_DOC_ID);
  try {
    await updateDoc(settingsRef, {
      schoolName: sanitizeString(schoolName, BLUEPRINT_LIMITS.SCHOOL_NAME_MAX, DEFAULT_SETTINGS.schoolName),
      treasurerName: sanitizeString(treasurerName, BLUEPRINT_LIMITS.TREASURER_NAME_MAX, DEFAULT_SETTINGS.treasurerName),
      foundationTreasurerName: sanitizeString(
        foundationTreasurerName,
        BLUEPRINT_LIMITS.FOUNDATION_TREASURER_NAME_MAX,
        DEFAULT_SETTINGS.foundationTreasurerName
      ),
      foundationTreasurerNiy: sanitizeString(
        foundationTreasurerNiy,
        BLUEPRINT_LIMITS.NIY_MAX,
        DEFAULT_SETTINGS.foundationTreasurerNiy
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createPayrollRecord(
  uid: string,
  payload: PayrollInputPayload
): Promise<PayrollRecord> {
  const newRef = doc(collection(db, PAYROLL_COLLECTION));
  const path = `${PAYROLL_COLLECTION}/${newRef.id}`;
  const validated = buildValidatedPayrollFields(uid, payload);

  try {
    await setDoc(newRef, {
      ...validated,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: newRef.id,
      ...validated,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDraftPayrollRecord(
  uid: string,
  recordId: string,
  payload: PayrollInputPayload
): Promise<PayrollRecord> {
  const path = `${PAYROLL_COLLECTION}/${recordId}`;
  const recordRef = doc(db, PAYROLL_COLLECTION, recordId);
  const validated = buildValidatedPayrollFields(uid, payload);

  try {
    await updateDoc(recordRef, {
      employeeName: validated.employeeName,
      role: validated.role,
      employmentStatus: validated.employmentStatus,
      baseSalary: validated.baseSalary,
      allowance: validated.allowance,
      teachingHours: validated.teachingHours,
      meetingHours: validated.meetingHours,
      teachingRate: validated.teachingRate,
      meetingRate: validated.meetingRate,
      overtimePay: validated.overtimePay,
      activityPay: validated.activityPay,
      totalPay: validated.totalPay,
      periodMonth: validated.periodMonth,
      dateLabel: validated.dateLabel,
      status: validated.status,
      updatedAt: serverTimestamp(),
    });
    return {
      id: recordId,
      ...validated,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePayrollRecord(recordId: string): Promise<void> {
  const path = `${PAYROLL_COLLECTION}/${recordId}`;
  try {
    await deleteDoc(doc(db, PAYROLL_COLLECTION, recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface EmployeeInputPayload {
  fullName: string;
  role: EmployeeRole;
  employmentStatus: EmploymentStatus;
  position?: string;
  defaultBaseSalary: number;
  defaultAllowance: number;
}

function buildValidatedEmployeeFields(ownerId: string, payload: EmployeeInputPayload) {
  const isTetap = payload.employmentStatus === 'Tetap';
  return {
    ownerId,
    fullName: sanitizeString(payload.fullName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Pegawai Sekolah'),
    role: payload.role,
    employmentStatus: payload.employmentStatus,
    position: (payload.position ?? '').trim().slice(0, BLUEPRINT_LIMITS.POSITION_MAX),
    defaultBaseSalary: isTetap ? clampNumber(payload.defaultBaseSalary, 0, BLUEPRINT_LIMITS.MAX_COMPONENT) : 0,
    defaultAllowance: clampNumber(payload.defaultAllowance, 0, BLUEPRINT_LIMITS.MAX_COMPONENT),
  };
}

export function subscribeToEmployees(
  onData: (employees: EmployeeRecipient[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = EMPLOYEES_COLLECTION;
  const q = collection(db, EMPLOYEES_COLLECTION);
  return onSnapshot(
    q,
    (snapshot) => {
      const items: EmployeeRecipient[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<EmployeeRecipient, 'id'>),
      }));
      items.sort((a, b) => {
        if (a.role !== b.role) return a.role === 'Guru' ? -1 : 1;
        return a.fullName.localeCompare(b.fullName, 'id');
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError(wrapped as Error);
        }
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function createEmployeeRecipient(
  uid: string,
  payload: EmployeeInputPayload
): Promise<EmployeeRecipient> {
  const newRef = doc(collection(db, EMPLOYEES_COLLECTION));
  const path = `${EMPLOYEES_COLLECTION}/${newRef.id}`;
  const validated = buildValidatedEmployeeFields(uid, payload);

  try {
    await setDoc(newRef, {
      ...validated,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: newRef.id,
      ...validated,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEmployeeRecipient(
  uid: string,
  employeeId: string,
  payload: EmployeeInputPayload
): Promise<EmployeeRecipient> {
  const path = `${EMPLOYEES_COLLECTION}/${employeeId}`;
  const empRef = doc(db, EMPLOYEES_COLLECTION, employeeId);
  const validated = buildValidatedEmployeeFields(uid, payload);

  try {
    await updateDoc(empRef, {
      fullName: validated.fullName,
      role: validated.role,
      employmentStatus: validated.employmentStatus,
      position: validated.position,
      defaultBaseSalary: validated.defaultBaseSalary,
      defaultAllowance: validated.defaultAllowance,
      updatedAt: serverTimestamp(),
    });
    return {
      id: employeeId,
      ...validated,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEmployeeRecipient(employeeId: string): Promise<void> {
  const path = `${EMPLOYEES_COLLECTION}/${employeeId}`;
  try {
    await deleteDoc(doc(db, EMPLOYEES_COLLECTION, employeeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importEmployeesFromRecords(
  uid: string,
  records: PayrollRecord[],
  existingEmployees: EmployeeRecipient[]
): Promise<number> {
  const existingNames = new Set(
    existingEmployees.map((e) => e.fullName.trim().toLowerCase())
  );
  const uniqueMap = new Map<string, EmployeeInputPayload>();

  records.forEach((r) => {
    const key = r.employeeName.trim().toLowerCase();
    if (!key || existingNames.has(key) || uniqueMap.has(key)) return;
    uniqueMap.set(key, {
      fullName: r.employeeName,
      role: r.role,
      employmentStatus: r.employmentStatus,
      position: r.role === 'Guru' ? 'Guru' : 'Staf Sekolah',
      defaultBaseSalary: r.baseSalary,
      defaultAllowance: r.allowance,
    });
  });

  if (uniqueMap.size === 0) return 0;

  const batch = writeBatch(db);
  uniqueMap.forEach((payload) => {
    const ref = doc(collection(db, EMPLOYEES_COLLECTION));
    const validated = buildValidatedEmployeeFields(uid, payload);
    batch.set(ref, {
      ...validated,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
    return uniqueMap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, EMPLOYEES_COLLECTION);
  }
}

export interface AdminInputPayload {
  email: string;
  fullName: string;
  roleLabel: string;
}

export function subscribeToAdmins(
  onData: (admins: AdminUser[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = ADMINS_COLLECTION;
  const q = collection(db, ADMINS_COLLECTION);
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdminUser[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AdminUser, 'id'>),
      }));
      items.sort((a, b) => {
        if (a.email === BOOTSTRAP_ADMIN_EMAIL) return -1;
        if (b.email === BOOTSTRAP_ADMIN_EMAIL) return 1;
        return a.fullName.localeCompare(b.fullName, 'id');
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError(wrapped as Error);
        }
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function addAdminUser(
  currentAdminEmail: string,
  payload: AdminInputPayload
): Promise<AdminUser> {
  const normalized = normalizeEmail(payload.email);
  if (
    !normalized ||
    normalized.length > BLUEPRINT_LIMITS.EMAIL_MAX ||
    !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(normalized)
  ) {
    throw new Error('Format alamat email Google tidak valid.');
  }

  const addedBy = normalizeEmail(currentAdminEmail);
  const fullName = sanitizeString(
    payload.fullName,
    BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX,
    'Admin Sekolah'
  );
  const roleLabel = sanitizeString(
    payload.roleLabel,
    BLUEPRINT_LIMITS.ADMIN_ROLE_MAX,
    'Admin'
  );

  const adminRef = doc(db, ADMINS_COLLECTION, normalized);
  const path = `${ADMINS_COLLECTION}/${normalized}`;

  try {
    const existing = await getDoc(adminRef);
    if (existing.exists()) {
      throw new Error(`Email ${normalized} sudah terdaftar sebagai Admin.`);
    }

    await setDoc(adminRef, {
      email: normalized,
      fullName,
      roleLabel,
      addedByEmail: addedBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: normalized,
      email: normalized,
      fullName,
      roleLabel,
      addedByEmail: addedBy,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('sudah terdaftar')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminUser(
  adminEmail: string,
  payload: Pick<AdminInputPayload, 'fullName' | 'roleLabel'>
): Promise<void> {
  const normalized = normalizeEmail(adminEmail);
  const path = `${ADMINS_COLLECTION}/${normalized}`;
  const adminRef = doc(db, ADMINS_COLLECTION, normalized);
  try {
    await updateDoc(adminRef, {
      fullName: sanitizeString(
        payload.fullName,
        BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX,
        'Admin Sekolah'
      ),
      roleLabel: sanitizeString(
        payload.roleLabel,
        BLUEPRINT_LIMITS.ADMIN_ROLE_MAX,
        'Admin'
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminUser(
  adminEmail: string,
  currentAdminEmail: string
): Promise<void> {
  const normalized = normalizeEmail(adminEmail);
  const current = normalizeEmail(currentAdminEmail);
  if (normalized === BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('Admin Utama tidak dapat dihapus.');
  }
  if (normalized === current) {
    throw new Error('Anda tidak dapat menghapus akun Anda sendiri.');
  }
  const path = `${ADMINS_COLLECTION}/${normalized}`;
  try {
    await deleteDoc(doc(db, ADMINS_COLLECTION, normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
