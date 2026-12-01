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
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AccessRole,
  AdminUser,
  BLUEPRINT_LIMITS,
  BOOTSTRAP_ADMIN_EMAIL,
  buildFallbackVerificationCode,
  DEFAULT_SETTINGS,
  EmployeeRecipient,
  EmployeeRole,
  EmploymentStatus,
  generateVerificationCode,
  getInitialSampleEmployees,
  getInitialSampleRecords,
  PayrollRecord,
  SchoolSettings,
  SlipStatus,
  SlipVerification,
  StaffAccessRecord,
} from '../types/payroll';

const SETTINGS_COLLECTION = 'schoolSettings';
const SHARED_SETTINGS_DOC_ID = 'default';
const PAYROLL_COLLECTION = 'payrollRecords';
const EMPLOYEES_COLLECTION = 'employees';
const ADMINS_COLLECTION = 'admins';
const STAFF_ACCESS_COLLECTION = 'staffAccess';
const SLIP_VERIFICATIONS_COLLECTION = 'slipVerifications';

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

export function sanitizeDriveLink(raw?: string | null): string {
  const trimmed = (raw ?? '').trim().slice(0, BLUEPRINT_LIMITS.DRIVE_LINK_MAX);
  if (!trimmed) return '';
  if (!trimmed.startsWith('https://')) {
    throw new Error('Link Google Drive harus diawali dengan https://');
  }
  return trimmed;
}

function sanitizeOptionalEmail(raw?: string | null): string {
  const normalized = normalizeEmail(raw);
  if (!normalized) return '';
  if (
    normalized.length > BLUEPRINT_LIMITS.EMAIL_MAX ||
    !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(normalized)
  ) {
    throw new Error('Format alamat email Google pegawai tidak valid.');
  }
  return normalized;
}

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxpsEcpoymYe4N8QTO6ASXIHWEs7Eu-40vi4es2OfNEjzbac9aQtoQEEDEZ7OQwYxsr/exec";

function callAppsScript(action: string, token: string, extra: Record<string, unknown> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const callbackName = `gajiQudwahCallback_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const params = new URLSearchParams({
      action,
      token,
      ...Object.fromEntries(
        Object.entries(extra).map(([key, value]) => [
          key,
          value === null || value === undefined
            ? ''
            : typeof value === 'object'
              ? JSON.stringify(value)
              : String(value),
        ])
      ),
      callback: callbackName,
    });
    const script = document.createElement("script");
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("Tidak dapat menghubungi Google Apps Script. Periksa doGet JSONP dan URL Web App."));
    }, 20000);

    const cleanup = () => {
      window.clearTimeout(timeout);
      delete (window as any)[callbackName];
      script.remove();
    };

    (window as any)[callbackName] = (result: any) => {
      cleanup();
      if (!result || result.ok !== true) {
        reject(new Error(result?.message || "Respons Apps Script tidak valid."));
        return;
      }
      resolve(result);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error("Gagal memuat respons Google Apps Script. Periksa URL dan deployment Web App."));
    };
    script.src = `${APPS_SCRIPT_URL}?${params.toString()}`;
    document.head.appendChild(script);
  });
}

export async function verifyUserAccess(user: User): Promise<{
  authorized: boolean;
  accessRole?: AccessRole;
  email: string;
  staffProfile?: StaffAccessRecord;
  reason?: string;
}> {
  const email = normalizeEmail(user.email);
  if (!email || !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(email)) {
    return { authorized: false, email, reason: "Akun Google Anda tidak memiliki alamat email yang valid." };
  }
  if (!user.emailVerified) {
    return { authorized: false, email, reason: "Email akun Google Anda belum terverifikasi." };
  }

  try {
    const token = await user.getIdToken();
    const result = await callAppsScript("cekAkses", token);
    if (!result.allowed) {
      return {
        authorized: false,
        email,
        reason: result.message || `Akses ditolak: Email ${email} belum terdaftar.`,
      };
    }
    const isAdmin = result.userType === "ADMIN";
    return {
      authorized: true,
      accessRole: isAdmin ? "admin" : "member",
      email,
      ...(!isAdmin ? {
        staffProfile: {
          id: String(result.employeeId || ""),
          email,
          employeeId: String(result.employeeId || ""),
          fullName: String(result.fullName || ""),
          role: result.role === "Karyawan" ? "Karyawan" : "Guru",
          addedByEmail: "",
        },
      } : {}),
    };
  } catch (error) {
    return {
      authorized: false,
      email,
      reason: error instanceof Error ? error.message : "Tidak dapat menghubungi server akses Gaji Qudwah.",
    };
  }
}

export interface PayrollInputPayload {
  employeeId?: string;
  recipientEmail?: string;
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
  driveLink?: string;
}

function buildValidatedPayrollFields(
  ownerId: string,
  payload: PayrollInputPayload,
  verificationCode: string
) {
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

  const cleanEmployeeId = (payload.employeeId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);

  return {
    ownerId,
    employeeId: cleanEmployeeId,
    recipientEmail: sanitizeOptionalEmail(payload.recipientEmail),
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
    verificationCode,
    driveLink: sanitizeDriveLink(payload.driveLink),
  };
}

function buildSlipVerificationPayload(params: {
  verificationCode: string;
  slipId: string;
  employeeName: string;
  role: EmployeeRole;
  employmentStatus: EmploymentStatus;
  periodMonth: string;
  dateLabel: string;
  totalPay: number;
  status: SlipStatus;
  driveLink?: string;
  settings: SchoolSettings;
}) {
  const sigUrl = (params.settings.treasurerSignatureUrl ?? '').slice(
    0,
    BLUEPRINT_LIMITS.SIGNATURE_URL_MAX
  );
  return {
    verificationCode: params.verificationCode,
    slipId: params.slipId,
    employeeName: sanitizeString(params.employeeName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Pegawai Sekolah'),
    role: params.role,
    employmentStatus: params.employmentStatus,
    periodMonth: sanitizePeriodMonth(params.periodMonth),
    dateLabel: sanitizeString(params.dateLabel, BLUEPRINT_LIMITS.DATE_LABEL_MAX, 'Hari Ini'),
    totalPay: clampNumber(params.totalPay, 0, BLUEPRINT_LIMITS.MAX_TOTAL),
    status: params.status,
    schoolName: sanitizeString(
      params.settings.schoolName || DEFAULT_SETTINGS.schoolName,
      BLUEPRINT_LIMITS.SCHOOL_NAME_MAX,
      DEFAULT_SETTINGS.schoolName
    ),
    foundationTreasurerName: sanitizeString(
      params.settings.foundationTreasurerName || DEFAULT_SETTINGS.foundationTreasurerName,
      BLUEPRINT_LIMITS.FOUNDATION_TREASURER_NAME_MAX,
      DEFAULT_SETTINGS.foundationTreasurerName
    ),
    foundationTreasurerNiy: sanitizeString(
      params.settings.foundationTreasurerNiy || DEFAULT_SETTINGS.foundationTreasurerNiy,
      BLUEPRINT_LIMITS.NIY_MAX,
      DEFAULT_SETTINGS.foundationTreasurerNiy
    ),
    driveLink: sanitizeDriveLink(params.driveLink),
    hasManualSignature: sigUrl.length > 0,
    treasurerSignatureUrl: sigUrl,
  };
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const parsed = new Date(val).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (val instanceof Date) return val.getTime();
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
        treasurerSignatureUrl: (legacy.treasurerSignatureUrl ?? '').slice(
          0,
          BLUEPRINT_LIMITS.SIGNATURE_URL_MAX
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
              email: '',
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
              email: '',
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

    const initialSettings: SchoolSettings = {
      ownerId: uid,
      schoolName: DEFAULT_SETTINGS.schoolName,
      treasurerName,
      foundationTreasurerName: DEFAULT_SETTINGS.foundationTreasurerName,
      foundationTreasurerNiy: DEFAULT_SETTINGS.foundationTreasurerNiy,
      treasurerSignatureUrl: '',
      rateMengajar: DEFAULT_SETTINGS.rateMengajar,
      rateRapat: DEFAULT_SETTINGS.rateRapat,
      seededInitialData: true,
    };

    batch.set(sharedSettingsRef, {
      ...initialSettings,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const samples = getInitialSampleRecords(uid);
    samples.forEach((item, index) => {
      const recordRef = doc(collection(db, PAYROLL_COLLECTION), `seed_${uid.slice(0, 12)}_${index + 1}`);
      const code = item.verificationCode || buildFallbackVerificationCode(recordRef.id, item.periodMonth);
      batch.set(recordRef, {
        ...item,
        verificationCode: code,
        driveLink: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const verRef = doc(db, SLIP_VERIFICATIONS_COLLECTION, code);
      batch.set(verRef, {
        ...buildSlipVerificationPayload({
          verificationCode: code,
          slipId: recordRef.id,
          employeeName: item.employeeName,
          role: item.role,
          employmentStatus: item.employmentStatus,
          periodMonth: item.periodMonth,
          dateLabel: item.dateLabel,
          totalPay: item.totalPay,
          status: item.status,
          driveLink: '',
          settings: initialSettings,
        }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const sampleEmployees = getInitialSampleEmployees(uid);
    sampleEmployees.forEach((emp, index) => {
      const empRef = doc(collection(db, EMPLOYEES_COLLECTION), `emp_${uid.slice(0, 12)}_${index + 1}`);
      batch.set(empRef, {
        ...emp,
        email: '',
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
          treasurerSignatureUrl: data.treasurerSignatureUrl || '',
        });
      } else {
        onData({
          ownerId: uid,
          schoolName: DEFAULT_SETTINGS.schoolName,
          treasurerName: DEFAULT_SETTINGS.treasurerName,
          foundationTreasurerName: DEFAULT_SETTINGS.foundationTreasurerName,
          foundationTreasurerNiy: DEFAULT_SETTINGS.foundationTreasurerNiy,
          treasurerSignatureUrl: '',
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

function sortPayrollRecords(items: PayrollRecord[]): PayrollRecord[] {
  return items.sort((a, b) => {
    const monthDiff = b.periodMonth.localeCompare(a.periodMonth);
    if (monthDiff !== 0) return monthDiff;
    const timeDiff = toMillis(b.createdAt) - toMillis(a.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return b.dateLabel.localeCompare(a.dateLabel);
  });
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
      onData(sortPayrollRecords(items));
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

export function subscribeToMyPayrollRecords(
  email: string,
  onData: (records: PayrollRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const normalized = normalizeEmail(email);
  const path = `${PAYROLL_COLLECTION}?recipientEmail=${normalized}`;
  const q = query(
    collection(db, PAYROLL_COLLECTION),
    where('recipientEmail', '==', normalized)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: PayrollRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PayrollRecord, 'id'>),
      }));
      onData(sortPayrollRecords(items));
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
  foundationTreasurerNiy: string,
  treasurerSignatureUrl?: string,
  recordsForVerificationSync?: PayrollRecord[]
): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${SHARED_SETTINGS_DOC_ID}`;
  const settingsRef = doc(db, SETTINGS_COLLECTION, SHARED_SETTINGS_DOC_ID);
  const cleanSchoolName = sanitizeString(
    schoolName,
    BLUEPRINT_LIMITS.SCHOOL_NAME_MAX,
    DEFAULT_SETTINGS.schoolName
  );
  const cleanTreasurerName = sanitizeString(
    treasurerName,
    BLUEPRINT_LIMITS.TREASURER_NAME_MAX,
    DEFAULT_SETTINGS.treasurerName
  );
  const cleanFoundationName = sanitizeString(
    foundationTreasurerName,
    BLUEPRINT_LIMITS.FOUNDATION_TREASURER_NAME_MAX,
    DEFAULT_SETTINGS.foundationTreasurerName
  );
  const cleanFoundationNiy = sanitizeString(
    foundationTreasurerNiy,
    BLUEPRINT_LIMITS.NIY_MAX,
    DEFAULT_SETTINGS.foundationTreasurerNiy
  );
  const cleanSigUrl = (treasurerSignatureUrl ?? '').slice(
    0,
    BLUEPRINT_LIMITS.SIGNATURE_URL_MAX
  );

  try {
    await updateDoc(settingsRef, {
      schoolName: cleanSchoolName,
      treasurerName: cleanTreasurerName,
      foundationTreasurerName: cleanFoundationName,
      foundationTreasurerNiy: cleanFoundationNiy,
      treasurerSignatureUrl: cleanSigUrl,
      updatedAt: serverTimestamp(),
    });

    // Keep existing QR verification docs in sync with updated signatory / signature image
    if (recordsForVerificationSync && recordsForVerificationSync.length > 0) {
      const withCodes = recordsForVerificationSync.filter(
        (r) => r.verificationCode && BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(r.verificationCode)
      );
      if (withCodes.length > 0) {
        await Promise.all(
          withCodes.slice(0, 150).map(async (rec) => {
            const code = rec.verificationCode as string;
            const verRef = doc(db, SLIP_VERIFICATIONS_COLLECTION, code);
            const snap = await getDoc(verRef);
            if (snap.exists()) {
              await updateDoc(verRef, {
                schoolName: cleanSchoolName,
                foundationTreasurerName: cleanFoundationName,
                foundationTreasurerNiy: cleanFoundationNiy,
                hasManualSignature: cleanSigUrl.length > 0,
                treasurerSignatureUrl: cleanSigUrl,
                updatedAt: serverTimestamp(),
              });
            }
          })
        );
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createPayrollRecord(
  uid: string,
  payload: PayrollInputPayload,
  settings: SchoolSettings
): Promise<PayrollRecord> {
  const newRef = doc(collection(db, PAYROLL_COLLECTION));
  const path = `${PAYROLL_COLLECTION}/${newRef.id}`;
  const verificationCode = generateVerificationCode(payload.periodMonth);
  const validated = buildValidatedPayrollFields(uid, payload, verificationCode);

  const batch = writeBatch(db);
  batch.set(newRef, {
    ...validated,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const verRef = doc(db, SLIP_VERIFICATIONS_COLLECTION, verificationCode);
  batch.set(verRef, {
    ...buildSlipVerificationPayload({
      verificationCode,
      slipId: newRef.id,
      employeeName: validated.employeeName,
      role: validated.role,
      employmentStatus: validated.employmentStatus,
      periodMonth: validated.periodMonth,
      dateLabel: validated.dateLabel,
      totalPay: validated.totalPay,
      status: validated.status,
      driveLink: validated.driveLink,
      settings,
    }),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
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
  payload: PayrollInputPayload,
  settings: SchoolSettings,
  existingVerificationCode?: string
): Promise<PayrollRecord> {
  const path = `${PAYROLL_COLLECTION}/${recordId}`;
  const recordRef = doc(db, PAYROLL_COLLECTION, recordId);
  const verificationCode =
    existingVerificationCode &&
    BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(existingVerificationCode)
      ? existingVerificationCode
      : generateVerificationCode(payload.periodMonth);
  const validated = buildValidatedPayrollFields(uid, payload, verificationCode);

  try {
    const verRef = doc(db, SLIP_VERIFICATIONS_COLLECTION, verificationCode);
    const verSnap = await getDoc(verRef);
    const batch = writeBatch(db);

    batch.update(recordRef, {
      employeeId: validated.employeeId,
      recipientEmail: validated.recipientEmail,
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
      verificationCode: validated.verificationCode,
      driveLink: validated.driveLink,
      updatedAt: serverTimestamp(),
    });

    const verPayload = buildSlipVerificationPayload({
      verificationCode,
      slipId: recordId,
      employeeName: validated.employeeName,
      role: validated.role,
      employmentStatus: validated.employmentStatus,
      periodMonth: validated.periodMonth,
      dateLabel: validated.dateLabel,
      totalPay: validated.totalPay,
      status: validated.status,
      driveLink: validated.driveLink,
      settings,
    });

    if (verSnap.exists()) {
      batch.update(verRef, {
        employeeName: verPayload.employeeName,
        role: verPayload.role,
        employmentStatus: verPayload.employmentStatus,
        periodMonth: verPayload.periodMonth,
        dateLabel: verPayload.dateLabel,
        totalPay: verPayload.totalPay,
        status: verPayload.status,
        schoolName: verPayload.schoolName,
        foundationTreasurerName: verPayload.foundationTreasurerName,
        foundationTreasurerNiy: verPayload.foundationTreasurerNiy,
        driveLink: verPayload.driveLink,
        hasManualSignature: verPayload.hasManualSignature,
        treasurerSignatureUrl: verPayload.treasurerSignatureUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(verRef, {
        ...verPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      id: recordId,
      ...validated,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePayrollElectronicSignatureMeta(
  record: PayrollRecord,
  settings: SchoolSettings,
  driveLink: string
): Promise<string> {
  const cleanDriveLink = sanitizeDriveLink(driveLink);
  const verificationCode =
    record.verificationCode &&
    BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(record.verificationCode)
      ? record.verificationCode
      : buildFallbackVerificationCode(record.id, record.periodMonth);

  const path = `${PAYROLL_COLLECTION}/${record.id}`;
  try {
    const verRef = doc(db, SLIP_VERIFICATIONS_COLLECTION, verificationCode);
    const verSnap = await getDoc(verRef);
    const batch = writeBatch(db);

    batch.update(doc(db, PAYROLL_COLLECTION, record.id), {
      verificationCode,
      driveLink: cleanDriveLink,
      updatedAt: serverTimestamp(),
    });

    const verPayload = buildSlipVerificationPayload({
      verificationCode,
      slipId: record.id,
      employeeName: record.employeeName,
      role: record.role,
      employmentStatus: record.employmentStatus,
      periodMonth: record.periodMonth,
      dateLabel: record.dateLabel,
      totalPay: record.totalPay,
      status: record.status,
      driveLink: cleanDriveLink,
      settings,
    });

    if (verSnap.exists()) {
      batch.update(verRef, {
        employeeName: verPayload.employeeName,
        role: verPayload.role,
        employmentStatus: verPayload.employmentStatus,
        periodMonth: verPayload.periodMonth,
        dateLabel: verPayload.dateLabel,
        totalPay: verPayload.totalPay,
        status: verPayload.status,
        schoolName: verPayload.schoolName,
        foundationTreasurerName: verPayload.foundationTreasurerName,
        foundationTreasurerNiy: verPayload.foundationTreasurerNiy,
        driveLink: verPayload.driveLink,
        hasManualSignature: verPayload.hasManualSignature,
        treasurerSignatureUrl: verPayload.treasurerSignatureUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(verRef, {
        ...verPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return verificationCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ensureSlipVerificationSynced(
  record: PayrollRecord,
  settings: SchoolSettings
): Promise<string> {
  const code =
    record.verificationCode &&
    BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(record.verificationCode)
      ? record.verificationCode
      : buildFallbackVerificationCode(record.id, record.periodMonth);

  const verRef = doc(db, SLIP_VERIFICATIONS_COLLECTION, code);
  try {
    const verSnap = await getDoc(verRef);
    if (verSnap.exists() && record.verificationCode === code) {
      return code;
    }
    return await updatePayrollElectronicSignatureMeta(
      record,
      settings,
      record.driveLink ?? ''
    );
  } catch {
    return code;
  }
}

export async function getSlipVerificationByCode(
  code: string
): Promise<SlipVerification | null> {
  const cleanCode = code.trim().toUpperCase();
  if (!BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(cleanCode)) {
    return null;
  }
  const path = `${SLIP_VERIFICATIONS_COLLECTION}/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, SLIP_VERIFICATIONS_COLLECTION, cleanCode));
    if (!snap.exists()) return null;
    return snap.data() as SlipVerification;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deletePayrollRecord(
  recordId: string,
  verificationCode?: string
): Promise<void> {
  const path = `${PAYROLL_COLLECTION}/${recordId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, PAYROLL_COLLECTION, recordId));
    if (
      verificationCode &&
      BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(verificationCode)
    ) {
      batch.delete(doc(db, SLIP_VERIFICATIONS_COLLECTION, verificationCode));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface EmployeeInputPayload {
  fullName: string;
  email?: string;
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
    email: sanitizeOptionalEmail(payload.email),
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
  let active = true;

  const loadEmployees = async () => {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");

      const token = await user.getIdToken();
      const result = await callAppsScript("daftarPegawai", token);
      const items = (Array.isArray(result.data) ? result.data : []).map((row: Record<string, unknown>) => ({
        id: String(row.id ?? ""),
        ownerId: String(row.ownerId ?? ""),
        fullName: String(row.fullName ?? ""),
        email: String(row.email ?? ""),
        role: row.role === "Karyawan" ? "Karyawan" : "Guru",
        employmentStatus: row.employmentStatus === "Kontrak" ? "Kontrak" : row.employmentStatus === "Honorer" ? "Honorer" : "Tetap",
        position: String(row.position ?? ""),
        defaultBaseSalary: Number(row.defaultBaseSalary ?? 0),
        defaultAllowance: Number(row.defaultAllowance ?? 0),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })) as EmployeeRecipient[];

      items.sort((a, b) => {
        if (a.role !== b.role) return a.role === "Guru" ? -1 : 1;
        return a.fullName.localeCompare(b.fullName, "id");
      });
      if (active) onData(items);
    } catch (error) {
      if (active && onError) onError(error instanceof Error ? error : new Error(String(error)));
    }
  };

  void loadEmployees();
  return () => {
    active = false;
  };
}

async function syncRecordsEmailForEmployee(
  batch: ReturnType<typeof writeBatch>,
  employeeId: string,
  fullName: string,
  newEmail: string,
  previousEmail: string
) {
  const recSnap = await getDocs(collection(db, PAYROLL_COLLECTION));
  const targetNameKey = fullName.trim().toLowerCase();

  recSnap.docs.forEach((recDoc) => {
    const rec = recDoc.data() as PayrollRecord;
    const matchById = rec.employeeId === employeeId;
    const matchByEmail =
      previousEmail && normalizeEmail(rec.recipientEmail) === previousEmail;
    const matchByName =
      !rec.employeeId &&
      rec.employeeName.trim().toLowerCase() === targetNameKey;

    if (matchById || matchByEmail || matchByName) {
      batch.update(recDoc.ref, {
        employeeId,
        recipientEmail: newEmail,
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function createEmployeeRecipient(
  uid: string,
  adminEmail: string,
  payload: EmployeeInputPayload
): Promise<EmployeeRecipient> {
  const newRef = doc(collection(db, EMPLOYEES_COLLECTION));
  const path = `${EMPLOYEES_COLLECTION}/${newRef.id}`;
  const validated = buildValidatedEmployeeFields(uid, payload);
  const addedBy = normalizeEmail(adminEmail) || BOOTSTRAP_ADMIN_EMAIL;

  try {
    const batch = writeBatch(db);
    batch.set(newRef, {
      ...validated,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (validated.email) {
      const staffRef = doc(db, STAFF_ACCESS_COLLECTION, validated.email);
      const existingStaff = await getDoc(staffRef);
      if (existingStaff.exists()) {
        batch.update(staffRef, {
          employeeId: newRef.id,
          fullName: validated.fullName,
          role: validated.role,
          addedByEmail: addedBy,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(staffRef, {
          email: validated.email,
          employeeId: newRef.id,
          fullName: validated.fullName,
          role: validated.role,
          addedByEmail: addedBy,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await syncRecordsEmailForEmployee(batch, newRef.id, validated.fullName, validated.email, '');
    }

    await batch.commit();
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
  adminEmail: string,
  employeeId: string,
  payload: EmployeeInputPayload,
  previousEmail?: string
): Promise<EmployeeRecipient> {
  const path = `${EMPLOYEES_COLLECTION}/${employeeId}`;
  const empRef = doc(db, EMPLOYEES_COLLECTION, employeeId);
  const validated = buildValidatedEmployeeFields(uid, payload);
  const oldEmail = normalizeEmail(previousEmail);
  const addedBy = normalizeEmail(adminEmail) || BOOTSTRAP_ADMIN_EMAIL;

  try {
    const batch = writeBatch(db);
    batch.update(empRef, {
      fullName: validated.fullName,
      email: validated.email,
      role: validated.role,
      employmentStatus: validated.employmentStatus,
      position: validated.position,
      defaultBaseSalary: validated.defaultBaseSalary,
      defaultAllowance: validated.defaultAllowance,
      updatedAt: serverTimestamp(),
    });

    if (oldEmail && oldEmail !== validated.email) {
      batch.delete(doc(db, STAFF_ACCESS_COLLECTION, oldEmail));
    }

    if (validated.email) {
      const staffRef = doc(db, STAFF_ACCESS_COLLECTION, validated.email);
      const existingStaff = await getDoc(staffRef);
      if (existingStaff.exists()) {
        batch.update(staffRef, {
          employeeId,
          fullName: validated.fullName,
          role: validated.role,
          addedByEmail: addedBy,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(staffRef, {
          email: validated.email,
          employeeId,
          fullName: validated.fullName,
          role: validated.role,
          addedByEmail: addedBy,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (oldEmail !== validated.email || validated.email) {
      await syncRecordsEmailForEmployee(
        batch,
        employeeId,
        validated.fullName,
        validated.email,
        oldEmail
      );
    }

    await batch.commit();
    return {
      id: employeeId,
      ...validated,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEmployeeRecipient(
  employeeId: string,
  email?: string
): Promise<void> {
  const path = `${EMPLOYEES_COLLECTION}/${employeeId}`;
  const normalized = normalizeEmail(email);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, EMPLOYEES_COLLECTION, employeeId));
    if (normalized) {
      batch.delete(doc(db, STAFF_ACCESS_COLLECTION, normalized));
    }
    await batch.commit();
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
      email: r.recipientEmail || '',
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
  signatureUrl?: string;
  useAsQrSignature?: boolean;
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
  const signatureUrl = (payload.signatureUrl ?? '').slice(
    0,
    BLUEPRINT_LIMITS.SIGNATURE_URL_MAX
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
      signatureUrl,
      addedByEmail: addedBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (payload.useAsQrSignature && signatureUrl) {
      await updateDoc(doc(db, SETTINGS_COLLECTION, SHARED_SETTINGS_DOC_ID), {
        treasurerSignatureUrl: signatureUrl,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id: normalized,
      email: normalized,
      fullName,
      roleLabel,
      signatureUrl,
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
  payload: Pick<AdminInputPayload, 'fullName' | 'roleLabel' | 'signatureUrl' | 'useAsQrSignature'>
): Promise<void> {
  const normalized = normalizeEmail(adminEmail);
  const path = `${ADMINS_COLLECTION}/${normalized}`;
  const adminRef = doc(db, ADMINS_COLLECTION, normalized);
  const signatureUrl = (payload.signatureUrl ?? '').slice(
    0,
    BLUEPRINT_LIMITS.SIGNATURE_URL_MAX
  );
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
      signatureUrl,
      updatedAt: serverTimestamp(),
    });

    if (payload.useAsQrSignature) {
      await updateDoc(doc(db, SETTINGS_COLLECTION, SHARED_SETTINGS_DOC_ID), {
        treasurerSignatureUrl: signatureUrl,
        updatedAt: serverTimestamp(),
      });
    }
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
