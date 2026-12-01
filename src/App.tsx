import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { Calculator, History, Home, Settings, Users } from 'lucide-react';
import { SCHOOL_LOGO_DATA_URL } from './assets/schoolLogo';
import { AdminFormModal } from './components/AdminFormModal';
import { BerandaView } from './components/BerandaView';
import { EmployeeFormModal } from './components/EmployeeFormModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HasilPerhitunganView } from './components/HasilPerhitunganView';
import { HitungGajiView } from './components/HitungGajiView';
import { LoginScreen } from './components/LoginScreen';
import { PegawaiView } from './components/PegawaiView';
import { PengaturanView } from './components/PengaturanView';
import { RiwayatView } from './components/RiwayatView';
import { auth, googleProvider } from './lib/firebase';
import {
  addAdminUser,
  AdminInputPayload,
  createEmployeeRecipient,
  createPayrollRecord,
  deleteAdminUser,
  deleteEmployeeRecipient,
  deletePayrollRecord,
  EmployeeInputPayload,
  ensureInitialSetup,
  importEmployeesFromRecords,
  PayrollInputPayload,
  subscribeToAdmins,
  subscribeToEmployees,
  subscribeToPayrollRecords,
  subscribeToSettings,
  updateAdminUser,
  updateDraftPayrollRecord,
  updateEmployeeRecipient,
  updateSchoolProfile,
  updateTariffSettings,
  verifyAdminAccess,
} from './services/payrollService';
import {
  AdminUser,
  DEFAULT_SETTINGS,
  EmployeeRecipient,
  EmployeeRole,
  formatRupiah,
  getCurrentPeriodMonth,
  PayrollRecord,
  SchoolSettings,
} from './types/payroll';

type ActiveTab = 'beranda' | 'hitung' | 'pegawai' | 'riwayat' | 'pengaturan';

function GajiKuApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isVerifyingAdmin, setIsVerifyingAdmin] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [settings, setSettings] = useState<SchoolSettings>({
    ownerId: '',
    schoolName: DEFAULT_SETTINGS.schoolName,
    treasurerName: DEFAULT_SETTINGS.treasurerName,
    foundationTreasurerName: DEFAULT_SETTINGS.foundationTreasurerName,
    foundationTreasurerNiy: DEFAULT_SETTINGS.foundationTreasurerNiy,
    rateMengajar: DEFAULT_SETTINGS.rateMengajar,
    rateRapat: DEFAULT_SETTINGS.rateRapat,
    seededInitialData: false,
  });
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecipient[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [dataError, setDataError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('beranda');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<PayrollRecord | null>(null);
  const [preselectedEmployee, setPreselectedEmployee] =
    useState<EmployeeRecipient | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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
    let active = true;
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;

      if (!currentUser) {
        setUser(null);
        setIsAuthorizedAdmin(false);
        setIsVerifyingAdmin(false);
        setAuthReady(true);
        return;
      }

      setIsVerifyingAdmin(true);
      try {
        const result = await verifyAdminAccess(currentUser);
        if (!active) return;

        if (!result.authorized) {
          setIsAuthorizedAdmin(false);
          setUser(null);
          setAuthError(
            result.reason ||
              'Akses ditolak. Hanya admin terdaftar yang dapat masuk ke aplikasi.'
          );
          await signOut(auth);
        } else {
          setAuthError(null);
          setUser(currentUser);
          setIsAuthorizedAdmin(true);
        }
      } catch (err) {
        if (!active) return;
        setIsAuthorizedAdmin(false);
        setUser(null);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Gagal memverifikasi status admin.'
        );
        await signOut(auth).catch(() => undefined);
      } finally {
        if (active) {
          setIsVerifyingAdmin(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isAuthorizedAdmin) {
      setRecords([]);
      setEmployees([]);
      setAdmins([]);
      return;
    }

    let unsubSettings: (() => void) | undefined;
    let unsubRecords: (() => void) | undefined;
    let unsubEmployees: (() => void) | undefined;
    let unsubAdmins: (() => void) | undefined;
    let cancelled = false;

    const init = async () => {
      try {
        await ensureInitialSetup(user.uid, user.email, user.displayName);
        if (cancelled) return;
        unsubSettings = subscribeToSettings(
          user.uid,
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
  }, [authReady, user, isAuthorizedAdmin]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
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

  const handleSignOut = async () => {
    await signOut(auth);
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
      ? await updateDraftPayrollRecord(user.uid, draftId, payload)
      : await createPayrollRecord(user.uid, payload);
    setEditingDraft(null);
    setPreselectedEmployee(null);
    setSelectedRecordId(saved.id);
    showToast(
      payload.status === 'Lunas'
        ? 'Perhitungan gaji berhasil disimpan'
        : 'Draft perhitungan berhasil disimpan'
    );
  };

  const handleFinalizeDraft = async (record: PayrollRecord) => {
    if (!user) return;
    await updateDraftPayrollRecord(user.uid, record.id, {
      employeeName: record.employeeName,
      role: record.role,
      employmentStatus: record.employmentStatus,
      baseSalary: record.baseSalary,
      allowance: record.allowance,
      teachingHours: record.teachingHours,
      meetingHours: record.meetingHours,
      teachingRate: record.teachingRate,
      meetingRate: record.meetingRate,
      overtimePay: record.overtimePay,
      activityPay: record.activityPay,
      periodMonth: record.periodMonth,
      dateLabel: record.dateLabel,
      status: 'Lunas',
    });
  };

  const handleDeleteRecord = async (recordId: string) => {
    await deletePayrollRecord(recordId);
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
      ? await updateEmployeeRecipient(user.uid, employeeId, payload)
      : await createEmployeeRecipient(user.uid, payload);

    if (employeeModal.applyToCalculator && !employeeId) {
      setPreselectedEmployee(saved);
    }

    showToast(
      employeeId
        ? 'Data penerima gaji diperbarui'
        : `${payload.role} penerima gaji ditambahkan`
    );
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
      });
      showToast('Data admin berhasil diperbarui');
    } else {
      await addAdminUser(user.email, payload);
      showToast(`Admin ${payload.email} berhasil didaftarkan`);
    }
  };

  if (!authReady || isVerifyingAdmin) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <img
            src={SCHOOL_LOGO_DATA_URL}
            alt="Logo SIT Qudwah Sungai Rengit"
            className="w-12 h-12 rounded-full object-contain bg-white p-1 border border-[#CBD5E1]"
          />
          <p className="text-sm font-medium text-[#404752]">
            {isVerifyingAdmin
              ? 'Memverifikasi akses admin...'
              : 'Memuat GajiKu Sekolah...'}
          </p>
        </div>
      </div>
    );
  }

  if (!user || !isAuthorizedAdmin) {
    return (
      <LoginScreen
        onSignIn={() => void handleSignIn()}
        isSigningIn={isSigningIn}
        authError={authError}
      />
    );
  }

  const navItems: { id: ActiveTab; label: string; icon: typeof Home }[] = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'hitung', label: 'Hitung', icon: Calculator },
    { id: 'pegawai', label: 'Pegawai', icon: Users },
    { id: 'riwayat', label: 'Riwayat', icon: History },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0B1C30] flex flex-col md:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-[#CBD5E1] z-30">
        <div className="p-5 border-b border-[#E2E8F0] flex items-center gap-3">
          <img
            src={SCHOOL_LOGO_DATA_URL}
            alt={settings.schoolName}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-contain bg-white p-0.5 border border-[#CBD5E1] shrink-0"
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
                className="w-9 h-9 rounded-full object-contain bg-white p-0.5 border border-[#CBD5E1] shrink-0 md:hidden"
              />
              <div className="min-w-0">
                <p className="text-xs text-[#404752] truncate">
                  {settings.schoolName}
                </p>
                <p className="text-sm sm:text-base font-semibold text-[#0B1C30] truncate">
                  Selamat Datang, {settings.treasurerName}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <p className="text-[11px] text-[#005EA4] font-medium">
                Total Bulan Ini
              </p>
              <p className="text-sm font-bold text-[#005EA4] tabular-nums">
                {formatRupiah(currentMonthTotal)}
              </p>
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
                onDeleteEmployee={async (id) => {
                  await deleteEmployeeRecipient(id);
                  showToast('Penerima gaji dihapus dari daftar');
                }}
                onCalculateForEmployee={(emp) => {
                  setEditingDraft(null);
                  setPreselectedEmployee(emp);
                  setActiveTab('hitung');
                }}
                onImportFromHistory={async () => {
                  const count = await importEmployeesFromRecords(
                    user.uid,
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
            ) : activeTab === 'riwayat' ? (
              <RiwayatView
                records={records}
                settings={settings}
                onSelectRecord={(rec) => setSelectedRecordId(rec.id)}
                onNotify={showToast}
              />
            ) : (
              <PengaturanView
                settings={settings}
                admins={admins}
                userEmail={user.email}
                onSaveTariffs={async (m, r) => {
                  await updateTariffSettings(m, r);
                }}
                onSaveSchoolProfile={async (
                  schoolName,
                  treasurerName,
                  foundationTreasurerName,
                  foundationTreasurerNiy
                ) => {
                  await updateSchoolProfile(
                    schoolName,
                    treasurerName,
                    foundationTreasurerName,
                    foundationTreasurerNiy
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

      {/* Add / Edit Admin Modal */}
      <AdminFormModal
        isOpen={adminModal.isOpen}
        editingAdmin={adminModal.editingAdmin}
        onClose={() => setAdminModal({ isOpen: false, editingAdmin: null })}
        onSave={handleSaveAdmin}
      />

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
