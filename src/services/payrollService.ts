import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_SETTINGS,
  EmployeeRole,
  EmploymentStatus,
  getInitialSampleRecords,
  PayrollRecord,
  SchoolSettings,
  SlipStatus,
} from '../types/payroll';

const SETTINGS_COLLECTION = 'schoolSettings';
const PAYROLL_COLLECTION = 'payrollRecords';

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
  const isGuru = payload.role === 'Guru';

  const baseSalary = isTetap ? clampNumber(payload.baseSalary, 0, BLUEPRINT_LIMITS.MAX_COMPONENT) : 0;
  const allowance = clampNumber(payload.allowance, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);
  const teachingHours = isGuru ? clampNumber(payload.teachingHours, 0, BLUEPRINT_LIMITS.MAX_HOURS) : 0;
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

export async function ensureInitialSetup(uid: string, displayName?: string | null): Promise<void> {
  const settingsRef = doc(db, SETTINGS_COLLECTION, uid);
  try {
    const snap = await getDoc(settingsRef);
    if (snap.exists()) return;

    const batch = writeBatch(db);
    const treasurerName = sanitizeString(
      displayName || DEFAULT_SETTINGS.treasurerName,
      BLUEPRINT_LIMITS.TREASURER_NAME_MAX,
      DEFAULT_SETTINGS.treasurerName
    );

    batch.set(settingsRef, {
      ownerId: uid,
      schoolName: DEFAULT_SETTINGS.schoolName,
      treasurerName,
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

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${SETTINGS_COLLECTION}/${uid}`);
  }
}

export function subscribeToSettings(
  uid: string,
  onData: (settings: SchoolSettings) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `${SETTINGS_COLLECTION}/${uid}`;
  const settingsRef = doc(db, SETTINGS_COLLECTION, uid);
  return onSnapshot(
    settingsRef,
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as SchoolSettings);
      } else {
        onData({
          ownerId: uid,
          schoolName: DEFAULT_SETTINGS.schoolName,
          treasurerName: DEFAULT_SETTINGS.treasurerName,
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
  uid: string,
  onData: (records: PayrollRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = PAYROLL_COLLECTION;
  const q = query(collection(db, PAYROLL_COLLECTION), where('ownerId', '==', uid));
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
  uid: string,
  rateMengajar: number,
  rateRapat: number
): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${uid}`;
  const settingsRef = doc(db, SETTINGS_COLLECTION, uid);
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
  uid: string,
  schoolName: string,
  treasurerName: string
): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${uid}`;
  const settingsRef = doc(db, SETTINGS_COLLECTION, uid);
  try {
    await updateDoc(settingsRef, {
      schoolName: sanitizeString(schoolName, BLUEPRINT_LIMITS.SCHOOL_NAME_MAX, DEFAULT_SETTINGS.schoolName),
      treasurerName: sanitizeString(treasurerName, BLUEPRINT_LIMITS.TREASURER_NAME_MAX, DEFAULT_SETTINGS.treasurerName),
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
