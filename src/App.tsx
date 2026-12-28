import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Calculator, ClipboardCheck, FileClock, History, Home, LogOut, Settings, Users } from 'lucide-react';
import { SCHOOL_LOGO_DATA_URL } from './assets/schoolLogo';
import { AdminFormModal } from './components/AdminFormModal';
import { AbsensiView } from './components/AbsensiView';
import { BerandaView } from './components/BerandaView';
import { EmployeeFormModal } from './components/EmployeeFormModal';
import { EmployeeAccountModal } from './components/EmployeeAccountModal';
import { DraftGajiView } from './components/DraftGajiView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HasilPerhitunganView } from './components/HasilPerhitunganView';
import { HitungGajiView } from './components/HitungGajiView';
import { LoginScreen } from './components/LoginScreen';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { PegawaiView } from './components/PegawaiView';
import { PengaturanView } from './components/PengaturanView';
import { RiwayatView } from './components/RiwayatView';
import { RekapPdfView } from './components/RekapPdfView';
import { VerifySlipView } from './components/VerifySlipView';
import { VerifyRecapView } from './components/VerifyRecapView';
import { supabase } from './lib/supabase';
import { downloadMonthlyRecapPdf } from './utils/pdfExport';
import {
  addAdminUser,
  AdminInputPayload,
  createEmployeeRecipient,
  createPayrollRecord,
  deleteAdminUser,
  deleteAttendanceDateLock,
  loadAttendanceDateLocks,
  saveAttendanceDateLock,
  savePayrollRecapArchive,
  deleteEmployeeRecipient,
  deletePayrollRecord,
  EmployeeInputPayload,
  ensureInitialSetup,
  ensureSlipVerificationSynced,
  importEmployeesFromRecords,
  PayrollInputPayload,
  subscribeToAdmins,
  subscribeToEmployees,
  subscribeToMyPayrollRecords,
  subscribeToPayrollRecords,
  subscribeToSettings,
  updateAdminUser,
  updateDraftPayrollRecord,
  updateEmployeeRecipient,
  updatePayrollElectronicSignatureMeta,
  updateSchoolProfile,
  updateTariffSettings,
  verifyUserAccess,
} from './services/payrollService';
import {
  AccessRole,
  AdminUser,
  DEFAULT_SETTINGS,
  EmployeeRecipient,
  EmployeeRole,
  formatRupiah,
  getCurrentPeriodMonth,
  PayrollRecord,
  SchoolSettings,
  StaffAccessRecord,
} from './types/payroll';

type ActiveTab = 'beranda' | 'hitung' | 'pegawai' | 'draft' | 'riwayat' | 'rekap-pdf' | 'absensi' | 'pengaturan';

function readVerifyCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('verify')?.trim();
  return code ? code.toUpperCase() : null;
}

function GajiKuApp() {
  const [verifyCode, setVerifyCode] = useState<string | null>(() =>
    readVerifyCodeFromUrl()
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isVerifyingAccess, setIsVerifyingAccess] = useState(false);
  const [accessRole, setAccessRole] = useState<AccessRole | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffAccessRecord | null>(
    null
  );
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [settings, setSettings] = useState<SchoolSettings>({
    ownerId: '',
    schoolName: DEFAULT_SETTINGS.schoolName,
    treasurerName: DEFAULT_SETTINGS.treasurerName,
    foundationTreasurerName: DEFAULT_SETTINGS.foundationTreasurerName,
    foundationTreasurerNiy: DEFAULT_SETTINGS.foundationTreasurerNiy,
    treasurerSignatureUrl: '',
    rateMengajar: DEFAULT_SETTINGS.rateMengajar,
    rateHarian: DEFAULT_SETTINGS.rateHarian,
    rateRapat: DEFAULT_SETTINGS.rateRapat,
    seededInitialData: false,
  });
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [cachedSchoolLogo, setCachedSchoolLogo] = useState<string>(() => {
    try { return window.localStorage.getItem('gajiku-school-logo') || ''; } catch { return ''; }
  });
  useEffect(() => {
    if (settings.logoDataUrl) {
      setCachedSchoolLogo(settings.logoDataUrl);
      try { window.localStorage.setItem('gajiku-school-logo', settings.logoDataUrl); } catch { /* storage quota: database remains source of truth */ }
    }
  }, [settings.logoDataUrl]);
  const [employees, setEmployees] = useState<EmployeeRecipient[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [attendanceDateLocks, setAttendanceDateLocks] = useState<import('./services/payrollService').AttendanceDateLock[]>([]);
  const [dataError, setDataError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('beranda');
  const [memberShowAttendance, setMemberShowAttendance] = useState(false);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<PayrollRecord | null>(null);
  const [preselectedEmployee, setPreselectedEmployee] =
    useState<EmployeeRecipient | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [employeeAccountTarget, setEmployeeAccountTarget] = useState<EmployeeRecipient | null>(null);

  const [employeeModal, setEmployeeModal] = useState<{
    isOpen: boolean;
    initialRole: EmployeeRole;
    editingEmployee: EmployeeRecipient | null;
    applyToCalculator: boolean;
  }>({
    isOpen: false,
    initialRole: 'Guru',
    editingEmployee: null,
    applyToCalculator: false,
  });

  const [adminModal, setAdminModal] = useState<{
    isOpen: boolean;
    editingAdmin: AdminUser | null;
  }>({
    isOpen: false,
    editingAdmin: null,
  });

  if (dataError) {
    throw dataError;
  }

  useEffect(() => {
    const handlePopState = () => {
      setVerifyCode(readVerifyCodeFromUrl());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const openVerifyPage = useCallback((code: string) => {
    const clean = code.trim().toUpperCase();
    const url = new URL(window.location.href);
    url.searchParams.set('verify', clean);
    window.history.pushState({}, '', url.toString());
    setVerifyCode(clean);
  }, []);

  const exitVerifyPage = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('verify');
    window.history.replaceState({}, '', url.toString());
    setVerifyCode(null);
  }, []);

  useEffect(() => {
    let active = true;
    const applySession = async (currentUser: User | null) => {
      if (!active) return;
      if (!currentUser) {
        setUser(null);
        setAccessRole(null);
        setStaffProfile(null);
        setIsVerifyingAccess(false);
        setAuthReady(true);
        return;
      }
      setIsVerifyingAccess(true);
      try {
        const result = await verifyUserAccess(currentUser);
        if (!active) return;
        if (!result.authorized || !result.accessRole) {
          setAccessRole(null);
          setStaffProfile(null);
          setUser(null);
          setAuthError(result.reason || 'Akses ditolak. Email belum terdaftar sebagai Admin atau Guru/Karyawan.');
          await supabase.auth.signOut();
        } else {
          setAuthError(null);
          setUser(currentUser);
          setAccessRole(result.accessRole);
          setStaffProfile(result.staffProfile ?? null);
          if (result.accessRole === 'member') setActiveTab('riwayat');
        }
      } catch (err) {
        if (!active) return;
        setAccessRole(null);
        setStaffProfile(null);
        setUser(null);
        setAuthError(err instanceof Error ? err.message : 'Gagal memverifikasi hak akses.');
        await supabase.auth.signOut().catch(() => undefined);
      } finally {
        if (active) {
          setIsVerifyingAccess(false);
          setAuthReady(true);
        }
      }
    };
    void supabase.auth.getSession().then(({ data }) => applySession(data.session?.user ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void applySession(session?.user ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user || !accessRole) {
      setRecords([]);
      setEmployees([]);
      setAdmins([]);
      setAttendanceDateLocks([]);
      return;
    }

    let unsubSettings: (() => void) | undefined;
    let unsubRecords: (() => void) | undefined;
    let unsubEmployees: (() => void) | undefined;
    let unsubAdmins: (() => void) | undefined;
    let cancelled = false;

    const init = async () => {
      try {
        try {
          const dateLocks = await loadAttendanceDateLocks();
          if (!cancelled) setAttendanceDateLocks(dateLocks);
        } catch (lockError) {
          // Kegagalan tabel pengaturan kunci tidak boleh menghentikan pemuatan aplikasi utama.
          console.warn('Pengaturan kunci tanggal belum tersedia:', lockError);
          if (!cancelled) setAttendanceDateLocks([]);
        }
        if (accessRole === 'admin') {
          await ensureInitialSetup(user.id, user.email, user.user_metadata?.full_name ?? user.user_metadata?.name);
          if (cancelled) return;
          unsubSettings = subscribeToSettings(
            user.id,
            (nextSettings) => setSettings(nextSettings),
            (err) => setDataError(err)
          );
          unsubRecords = subscribeToPayrollRecords(
            (nextRecords) => setRecords(nextRecords),
            (err) => setDataError(err)
          );
          unsubEmployees = subscribeToEmployees(
            (nextEmployees) => setEmployees(nextEmployees),
            (err) => setDataError(err)
          );
          unsubAdmins = subscribeToAdmins(
            (nextAdmins) => setAdmins(nextAdmins),
            (err) => setDataError(err)
          );
        } else if (user.email) {
          // Member (Guru / Karyawan): only subscribe to school header settings & own payroll records
          unsubSettings = subscribeToSettings(
            user.id,
            (nextSettings) => setSettings(nextSettings),
            (err) => setDataError(err)
          );
          unsubRecords = subscribeToMyPayrollRecords(
            user.email,
            (nextRecords) => setRecords(nextRecords),
            (err) => setDataError(err)
          );
        }
      } catch (err) {
        if (!cancelled) {
          setDataError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      if (unsubSettings) unsubSettings();
      if (unsubRecords) unsubRecords();
      if (unsubEmployees) unsubEmployees();
      if (unsubAdmins) unsubAdmins();
    };
  }, [authReady, user, accessRole]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleSignIn = async () => {
    setAuthError(null);

    // Google OAuth sering tidak didukung dengan baik oleh Android WebView
    // yang membungkus aplikasi (misalnya saat GajiKu dibuka dari Siskom Qudwah).
    // Jangan mulai OAuth di dalam WebView agar aplikasi induk tidak tertutup.
    const userAgent = window.navigator.userAgent;
    const isAndroidWebView =
      /Android/i.test(userAgent) &&
      (/;\s*wv\)/i.test(userAgent) || /Version\/\d+(?:\.\d+)*.*Chrome\//i.test(userAgent));

    if (isAndroidWebView) {
      setAuthError(
        'Login Google tidak dapat dijalankan dengan aman dari tampilan aplikasi ini. ' +
        'Silakan buka halaman Penggajian melalui browser Huawei/Chrome: ' +
        window.location.origin +
        ' lalu masuk dengan Google. Login email dan password tetap dapat digunakan di sini.'
      );
      return;
    }

    setIsSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
        },
      });
      if (error) throw error;
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan Google. Silakan coba lagi.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handlePasswordSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan email dan password. Periksa kembali data akun.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handlePasswordSignUp = async (email: string, password: string) => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).toString(),
        },
      });
      if (error) throw error;
      if (!data.session) {
        setAuthError('Pendaftaran berhasil. Silakan periksa email untuk konfirmasi akun sebelum masuk.');
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Pendaftaran gagal. Periksa email dan coba kembali.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSelectedRecordId(null);
    setEditingDraft(null);
    setPreselectedEmployee(null);
    setActiveTab('beranda');
  };

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedRecordId) ?? null,
    [records, selectedRecordId]
  );

  const currentMonthTotal = useMemo(() => {
    const activePeriod =
      records.length > 0 ? records[0].periodMonth : getCurrentPeriodMonth();
    return records
      .filter((r) => r.periodMonth === activePeriod)
      .reduce((sum, r) => sum + r.totalPay, 0);
  }, [records]);

  const handleNavigate = (tab: ActiveTab) => {
    setSelectedRecordId(null);
    if (tab !== 'hitung') {
      setEditingDraft(null);
      setPreselectedEmployee(null);
    }
    setActiveTab(tab);
  };

  const handleStartNewCalculation = () => {
    setSelectedRecordId(null);
    setEditingDraft(null);
    setPreselectedEmployee(null);
    setActiveTab('hitung');
  };

  const handleSubmitPayroll = async (
    payload: PayrollInputPayload,
    draftId?: string
  ) => {
    if (!user) return;
    const saved = draftId
      ? await updateDraftPayrollRecord(
          user.id,
          draftId,
          payload,
          settings,
          editingDraft?.verificationCode
        )
      : await createPayrollRecord(user.id, payload, settings);
    setEditingDraft(null);
    setPreselectedEmployee(null);
    setSelectedRecordId(saved.id);
    showToast(
      payload.status === 'Lunas'
        ? 'Perhitungan gaji & QR verifikasi disimpan'
        : 'Draft perhitungan berhasil disimpan'
    );
  };

  const handleFinalizeDraft = async (record: PayrollRecord) => {
    if (!user) return;
    await updateDraftPayrollRecord(
      user.id,
      record.id,
      {
        employeeId: record.employeeId,
        recipientEmail: record.recipientEmail,
        employeeName: record.employeeName,
        role: record.role,
        employmentStatus: record.employmentStatus,
        baseSalary: record.baseSalary,
        allowance: record.allowance,
        teachingHours: record.teachingHours,
        teachingMode: record.teachingMode ?? 'jam_pelajaran',
        teachingDays: record.teachingDays ?? 0,
        meetingHours: record.meetingHours,
        teachingRate: record.teachingRate,
        teachingDailyRate: record.teachingDailyRate ?? 0,
        meetingRate: record.meetingRate,
        overtimePay: record.overtimePay,
        activityPay: record.activityPay,
        periodMonth: record.periodMonth,
        dateLabel: record.dateLabel,
        status: 'Lunas',
        driveLink: record.driveLink,
      },
      settings,
      record.verificationCode
    );
  };

  const handleUpdateDriveLink = async (
    record: PayrollRecord,
    driveLink: string
  ) => {
    return updatePayrollElectronicSignatureMeta(record, settings, driveLink);
  };

  const handleEnsureVerificationSynced = useCallback(
    async (record: PayrollRecord) => {
      await ensureSlipVerificationSynced(record, settings);
    },
    [settings]
  );

  const handleDeleteRecord = async (
    recordId: string,
    verificationCode?: string
  ) => {
    await deletePayrollRecord(recordId, verificationCode);
    setSelectedRecordId(null);
  };

  const openAddEmployeeModal = (
    role: EmployeeRole,
    applyToCalculator = false
  ) => {
    setEmployeeModal({
      isOpen: true,
      initialRole: role,
      editingEmployee: null,
      applyToCalculator,
    });
  };

  const handleSaveEmployee = async (
    payload: EmployeeInputPayload,
    employeeId?: string
  ) => {
    if (!user) return;
    const saved = employeeId
      ? await updateEmployeeRecipient(
          user.id,
          user.email || '',
          employeeId,
          payload,
          employeeModal.editingEmployee?.email
        )
      : await createEmployeeRecipient(user.id, user.email || '', payload);

    // Perbarui tampilan lokal segera setelah Supabase mengonfirmasi penyimpanan.
    setEmployees((current) => {
      const withoutSaved = current.filter((item) => item.id !== saved.id);
      return [...withoutSaved, saved].sort((a, b) =>
        a.fullName.localeCompare(b.fullName, 'id')
      );
    });

    if (employeeModal.applyToCalculator && !employeeId) {
      setPreselectedEmployee(saved);
    }

    showToast(
      employeeId
        ? 'Data penerima gaji diperbarui'
        : `${payload.role} penerima gaji ditambahkan`
    );
  };

  const handleSaveDirectorAccount = async (email: string, password: string) => {
    const { data, error } = await supabase.functions.invoke('manage-director-account', {
      body: { email, password: password || undefined },
    });
    if (error) throw new Error(error.message || 'Edge Function pengelolaan akun Direktur gagal dijalankan.');
    if (data?.error) throw new Error(data.error);
    if (!data?.success) throw new Error('Server tidak mengonfirmasi perubahan akun Direktur.');
    if (data.requiresReLogin) {
      setAuthError('Email Direktur berhasil diubah. Silakan masuk kembali menggunakan email baru.');
      await supabase.auth.signOut();
      return;
    }
    showToast(password ? 'Email dan password Direktur berhasil diperbarui.' : 'Email Direktur berhasil diperbarui.');
  };

  const handleSaveEmployeeAccount = async (employeeId: string, email: string, password: string) => {
    const { data, error } = await supabase.functions.invoke('manage-employee-account', { body: { employeeId, email, password } });
    if (error) throw new Error(error.message || 'Edge Function gagal dijalankan.');
    if (data?.error) throw new Error(data.error);
    if (!data?.success) throw new Error('Server tidak mengonfirmasi perubahan akun.');
    setEmployees(current => current.map(item => item.id === employeeId ? { ...item, email } : item));
    showToast(data.payrollEmailSynced === false ? 'Akun diperbarui; email slip lama perlu diperiksa.' : 'Email login dan password pegawai berhasil diperbarui.');
  };

  const handleSaveAdmin = async (
    payload: AdminInputPayload,
    isEdit: boolean
  ) => {
    if (!user?.email) return;
    if (isEdit) {
      await updateAdminUser(payload.email, {
        fullName: payload.fullName,
        roleLabel: payload.roleLabel,
        signatureUrl: payload.signatureUrl,
        useAsQrSignature: payload.useAsQrSignature,
      });
      showToast('Data admin & tanda tangan diperbarui');
    } else {
      await addAdminUser(user.email, payload);
      showToast(`Admin ${payload.email} berhasil didaftarkan`);
    }
  };

  // Public QR Verification View (accessible directly via ?verify=CODE or in-app button)
  if (verifyCode?.startsWith('REKAP-')) {
    return <VerifyRecapView verificationCode={verifyCode} onExitVerify={exitVerifyPage} />;
  }

  if (verifyCode) {
    return (
      <VerifySlipView
        verificationCode={verifyCode}
        onExitVerify={exitVerifyPage}
      />
    );
  }

  if (!authReady || isVerifyingAccess) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <img
            src={settings.logoDataUrl || cachedSchoolLogo || SCHOOL_LOGO_DATA_URL}
            alt="Logo SIT Qudwah Sungai Rengit"
            className="w-12 h-12 rounded-full object-contain bg-white p-1 border border-[#CBD5E1]"
          />
          <p className="text-sm font-medium text-[#404752]">
            {isVerifyingAccess
              ? 'Memverifikasi hak akses akun...'
              : 'Memuat GajiKu Sekolah...'}
          </p>
        </div>
      </div>
    );
  }

  if (!user || !accessRole) {
    return (
      <LoginScreen
        onSignIn={() => void handleSignIn()}
        onPasswordSignIn={(email, password) => void handlePasswordSignIn(email, password)}
        onPasswordSignUp={(email, password) => void handlePasswordSignUp(email, password)}
        isSigningIn={isSigningIn}
        authError={authError}
        logoDataUrl={cachedSchoolLogo}
      />
    );
  }

  // Restricted Read-Only View for Registered Guru & Karyawan
  if (accessRole === 'member') {
    const memberName =
      staffProfile?.fullName || (user.user_metadata?.full_name ?? user.user_metadata?.name) || 'Pegawai Sekolah';
    const memberRoleLabel = staffProfile?.role || 'Pegawai';

    return (
      <div className="min-h-screen bg-[#F5F7FA] text-[#0B1C30] flex flex-col">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-[#CBD5E1] px-4 md:px-8 py-3">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={settings.logoDataUrl || cachedSchoolLogo || SCHOOL_LOGO_DATA_URL}
                alt={settings.schoolName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-contain bg-white p-0.5 border border-[#CBD5E1] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs text-[#404752] truncate">
                  {settings.schoolName} · Portal {memberRoleLabel}
                </p>
                <p className="text-sm sm:text-base font-semibold text-[#0B1C30] truncate">
                  {memberName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button type="button" onClick={() => setShowChangePassword(true)} className="inline-flex items-center min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#005EA4] hover:bg-[#EFF6FF] whitespace-nowrap">Ubah Password</button>
              <div className="hidden sm:block text-right">
                <p className="text-[11px] text-[#005EA4] font-medium">
                  Slip Bulan Aktif
                </p>
                <p className="text-sm font-bold text-[#005EA4] tabular-nums">
                  {formatRupiah(currentMonthTotal)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#BA1A1A] hover:bg-[#FFDAD6]/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <div className="max-w-5xl mx-auto w-full px-4 pt-3 flex gap-2"><button onClick={() => setMemberShowAttendance(false)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${!memberShowAttendance?'bg-[#D3E4FF] text-[#001C38]':'bg-white border'}`}>Riwayat Gaji</button><button onClick={() => setMemberShowAttendance(true)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${memberShowAttendance?'bg-[#D3E4FF] text-[#001C38]':'bg-white border'}`}>Absensi</button></div>
        <main className="flex-1 px-4 md:px-8 py-6">
          <div className="max-w-5xl mx-auto">
            {memberShowAttendance ? (
              <AbsensiView userEmail={user.email || ''} userName={memberName} isAdmin={false} isVerifier={user.email?.toLowerCase()==='yudistiraelisabakti@gmail.com'} employees={[]} dateLocks={attendanceDateLocks} />
            ) : selectedRecord ? (
              <HasilPerhitunganView
                record={selectedRecord}
                settings={settings}
                readOnlyMemberMode
                onBack={() => setSelectedRecordId(null)}
                onGoHome={() => setSelectedRecordId(null)}
                onEditDraft={() => undefined}
                onFinalizeDraft={async () => undefined}
                onOpenVerifyPage={openVerifyPage}
                onDeleteRecord={async () => undefined}
                onNotify={showToast}
              />
            ) : (
              <RiwayatView
                records={records}
                settings={settings}
                readOnlyMemberMode
                onSelectRecord={(rec) => setSelectedRecordId(rec.id)}
                onNotify={showToast}
              />
            )}
          </div>
        </main>

        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-full bg-[#213145] text-[#EAF1FF] shadow-lg text-xs sm:text-sm font-medium whitespace-nowrap"
          >
            {toastMessage}
          </div>
        )}
        {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} onSuccess={showToast} />}
      </div>
    );
  }

  const navItems: { id: ActiveTab; label: string; icon: typeof Home }[] = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'hitung', label: 'Hitung', icon: Calculator },
    { id: 'pegawai', label: 'Pegawai', icon: Users },
    { id: 'draft', label: 'Draft Gaji', icon: FileClock },
    { id: 'riwayat', label: 'Riwayat', icon: History },
    { id: 'rekap-pdf', label: 'Rekap PDF', icon: FileClock },
    { id: 'absensi', label: 'Absensi', icon: ClipboardCheck },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0B1C30] flex flex-col md:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-[#CBD5E1] z-30">
        <div className="p-5 border-b border-[#E2E8F0] flex items-center gap-3">
          <img
            src={settings.logoDataUrl || cachedSchoolLogo || SCHOOL_LOGO_DATA_URL}
            alt={settings.schoolName}
            referrerPolicy="no-referrer"
            className="w-10 h-14 object-contain bg-transparent shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs text-[#404752] truncate">
              {settings.schoolName}
            </p>
            <h1 className="text-base font-bold text-[#0B1C30] truncate">
              GajiKu Sekolah
            </h1>
          </div>
        </div>

        <nav aria-label="Navigasi Utama Desktop" className="flex-1 p-3 flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = !selectedRecord && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#D3E4FF] text-[#001C38]'
                    : 'text-[#404752] hover:bg-[#EFF4FF] hover:text-[#005EA4]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 m-3 rounded-2xl bg-[#EAF1FF] border border-[#D3E4FF]">
          <p className="text-xs text-[#005EA4] font-medium">Total Bulan Aktif</p>
          <p className="text-lg font-bold text-[#001C38] tabular-nums mt-0.5">
            {formatRupiah(currentMonthTotal)}
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-[#CBD5E1] px-4 md:px-8 py-3">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={SCHOOL_LOGO_DATA_URL}
                alt={settings.schoolName}
                referrerPolicy="no-referrer"
                className="w-9 h-12 object-contain bg-transparent shrink-0 md:hidden"
              />
              <div className="min-w-0">
                <p className="text-xs text-[#404752] truncate">
                  {settings.schoolName}
                </p>
                <p className="text-sm sm:text-base font-semibold text-[#0B1C30] truncate">
                  Selamat Datang, {user.email?.toLowerCase() === 'ellysumantri86@gmail.com' ? 'Elly Sumantri, S.Pd. (Direktur)' : (user.user_metadata?.full_name ?? user.user_metadata?.name ?? settings.treasurerName)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:block text-right">
              <p className="text-[11px] text-[#005EA4] font-medium">
                Total Bulan Ini
              </p>
              <p className="text-sm font-bold text-[#005EA4] tabular-nums">
                {formatRupiah(currentMonthTotal)}
              </p>
              </div>
              <button type="button" onClick={() => setShowChangePassword(true)} className="inline-flex items-center min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#005EA4] hover:bg-[#EFF6FF] whitespace-nowrap">Ubah Password</button>
            </div>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <main className="flex-1 px-4 md:px-8 py-5 pb-24 md:pb-10">
          <div className="max-w-5xl mx-auto">
            {selectedRecord ? (
              <HasilPerhitunganView
                record={selectedRecord}
                settings={settings}
                onBack={() => setSelectedRecordId(null)}
                onGoHome={() => handleNavigate('beranda')}
                onEditDraft={(rec) => {
                  setEditingDraft(rec);
                  setPreselectedEmployee(null);
                  setSelectedRecordId(null);
                  setActiveTab('hitung');
                }}
                onFinalizeDraft={handleFinalizeDraft}
                onUpdateDriveLink={handleUpdateDriveLink}
                onEnsureVerificationSynced={handleEnsureVerificationSynced}
                onOpenVerifyPage={openVerifyPage}
                onDeleteRecord={handleDeleteRecord}
                onNotify={showToast}
              />
            ) : activeTab === 'beranda' ? (
              <BerandaView
                records={records}
                employees={employees}
                admins={admins}
                settings={settings}
                onNavigate={handleNavigate}
                onStartNewCalculation={handleStartNewCalculation}
                onAddEmployee={(role) => openAddEmployeeModal(role, false)}
                onAddAdmin={() =>
                  setAdminModal({ isOpen: true, editingAdmin: null })
                }
                onSelectRecord={(rec) => setSelectedRecordId(rec.id)}
                onNotify={showToast}
              />
            ) : activeTab === 'hitung' ? (
              <HitungGajiView
                settings={settings}
                employees={employees}
                preselectedEmployee={preselectedEmployee}
                editingDraft={editingDraft}
                onQuickAddEmployee={(role) => openAddEmployeeModal(role, true)}
                onSubmitPayroll={handleSubmitPayroll}
                onCancelEdit={() => {
                  setEditingDraft(null);
                  setActiveTab('riwayat');
                }}
              />
            ) : activeTab === 'pegawai' ? (
              <PegawaiView
                employees={employees}
                records={records}
                onAddEmployee={(role) => openAddEmployeeModal(role, false)}
                onEditEmployee={(emp) =>
                  setEmployeeModal({
                    isOpen: true,
                    initialRole: emp.role,
                    editingEmployee: emp,
                    applyToCalculator: false,
                  })
                }
                onManageAccount={(employee) => setEmployeeAccountTarget(employee)}
                onDeleteEmployee={async (id, email) => {
                  await deleteEmployeeRecipient(id, email);
                  // Hilangkan dari tampilan segera setelah penghapusan berhasil.
                  setEmployees((current) => current.filter((item) => item.id !== id));
                  showToast('Penerima gaji dihapus dari daftar');
                }}
                onCalculateForEmployee={(emp) => {
                  setEditingDraft(null);
                  setPreselectedEmployee(emp);
                  setActiveTab('hitung');
                }}
                onImportFromHistory={async () => {
                  const count = await importEmployeesFromRecords(
                    user.id,
                    records,
                    employees
                  );
                  showToast(
                    count > 0
                      ? `${count} penerima gaji dimuat dari riwayat`
                      : 'Semua pegawai dari riwayat sudah terdaftar'
                  );
                }}
              />
            ) : activeTab === 'draft' ? (
              <DraftGajiView
                records={records}
                onSelectRecord={(rec) => setSelectedRecordId(rec.id)}
              />
            ) : activeTab === 'absensi' ? (
              <AbsensiView userEmail={user.email || ''} userName={staffProfile?.fullName || settings.treasurerName} isAdmin={true} isVerifier={true} employees={employees} dateLocks={attendanceDateLocks} />
            ) : activeTab === 'riwayat' ? (
              <RiwayatView
                records={records}
                settings={settings}
                onSelectRecord={(rec) => setSelectedRecordId(rec.id)}
                onNotify={showToast}
                onSaveMonthlyRecap={async (monthKey, monthRecords) => {
                  const pdf = await downloadMonthlyRecapPdf(monthKey, monthRecords, settings, true);
                  const totalPay = monthRecords.reduce((sum, item) => sum + item.totalPay, 0);
                  await savePayrollRecapArchive({
                    periodMonth: monthKey,
                    pdf,
                    employeeCount: monthRecords.length,
                    totalPay,
                    signatoryName: settings.foundationTreasurerName ?? settings.treasurerName ?? '',
                    signatoryNiy: settings.foundationTreasurerNiy ?? '',
                    signedAt: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
                  });
                }}
              />
            ) : activeTab === 'rekap-pdf' ? (
              <RekapPdfView onNotify={showToast} />
            ) : (
              <PengaturanView
                settings={settings}
                admins={admins}
                userEmail={user.email}
                isDirector={(user.email || '').toLowerCase() === 'ellysumantri86@gmail.com' || user.app_metadata?.is_director === true}
                onSaveDirectorAccount={handleSaveDirectorAccount}
                attendanceDateLocks={attendanceDateLocks}
                onSaveAttendanceDateLock={async (input) => {
                  await saveAttendanceDateLock(input);
                  setAttendanceDateLocks(await loadAttendanceDateLocks());
                }}
                onDeleteAttendanceDateLock={async (id) => {
                  await deleteAttendanceDateLock(id);
                  setAttendanceDateLocks(await loadAttendanceDateLocks());
                }}
                onSaveTariffs={async (m, h, r) => {
                  await updateTariffSettings(m, h, r);
                }}
                onSaveSchoolProfile={async (
                  schoolName,
                  treasurerName,
                  foundationTreasurerName,
                  foundationTreasurerNiy,
                  treasurerSignatureUrl,
                  logoDataUrl
                ) => {
                  await updateSchoolProfile(
                    schoolName,
                    treasurerName,
                    foundationTreasurerName,
                    foundationTreasurerNiy,
                    treasurerSignatureUrl,
                    records,
                    logoDataUrl
                  );
                }}
                onAddAdmin={() =>
                  setAdminModal({ isOpen: true, editingAdmin: null })
                }
                onEditAdmin={(admin) =>
                  setAdminModal({ isOpen: true, editingAdmin: admin })
                }
                onDeleteAdmin={async (email) => {
                  await deleteAdminUser(email, user.email || '');
                }}
                onSignOut={handleSignOut}
                onNotify={showToast}
              />
            )}
          </div>
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Navigasi Utama"
          className="md:hidden fixed bottom-0 left-0 right-0 z-20 bg-white/95 backdrop-blur-sm border-t border-[#CBD5E1] px-1.5 py-1"
        >
          <div className="grid grid-cols-5 gap-0.5 max-w-lg mx-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = !selectedRecord && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] py-1 rounded-xl cursor-pointer transition-colors ${
                    isActive
                      ? 'text-[#005EA4]'
                      : 'text-[#404752] hover:text-[#005EA4]'
                  }`}
                >
                  <span
                    className={`px-2.5 py-0.5 rounded-full flex items-center justify-center ${
                      isActive ? 'bg-[#D3E4FF] text-[#001C38]' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Add / Edit Guru & Karyawan Modal */}
      <EmployeeFormModal
        isOpen={employeeModal.isOpen}
        initialRole={employeeModal.initialRole}
        editingEmployee={employeeModal.editingEmployee}
        onClose={() =>
          setEmployeeModal((prev) => ({
            ...prev,
            isOpen: false,
            editingEmployee: null,
          }))
        }
        onSave={handleSaveEmployee}
      />

      <EmployeeAccountModal isOpen={Boolean(employeeAccountTarget)} employee={employeeAccountTarget} onClose={() => setEmployeeAccountTarget(null)} onSave={handleSaveEmployeeAccount} />

      {/* Add / Edit Admin Modal */}
      <AdminFormModal
        isOpen={adminModal.isOpen}
        editingAdmin={adminModal.editingAdmin}
        currentSchoolSignatureUrl={settings.treasurerSignatureUrl}
        onClose={() => setAdminModal({ isOpen: false, editingAdmin: null })}
        onSave={handleSaveAdmin}
      />

      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} onSuccess={showToast} />}

      {/* Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-full bg-[#213145] text-[#EAF1FF] shadow-lg text-xs sm:text-sm font-medium whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GajiKuApp />
    </ErrorBoundary>
  );
}
