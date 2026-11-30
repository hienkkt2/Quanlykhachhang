import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Server,
  SlidersHorizontal,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { ReminderSettingsModal } from './components/ReminderSettingsModal';
import { RevenueView } from './components/RevenueView';
import { SocialClientsView } from './components/SocialClientsView';
import { TasksView } from './components/TasksView';
import { WebServicesView } from './components/WebServicesView';
import { auth, googleProvider } from './firebase';
import {
  createRevenueEntry,
  createSocialClient,
  createWebService,
  createWorkTask,
  deleteRevenueEntry,
  deleteSocialClient,
  deleteWebService,
  deleteWorkTask,
  ensureWorkspacePreference,
  generateMonthlySocialInvoices,
  markRevenuePaid,
  markWeeklyPostDone,
  migrateLocalDataToFirestore,
  renewWebService,
  seedStarterData,
  subscribeCollectionByOwner,
  subscribeWorkspacePreference,
  updateRevenueEntry,
  updateSocialClient,
  updateSocialPaymentStatus,
  updateSocialPrompts,
  updateWebService,
  updateWorkspacePreference,
  updateWorkTask,
  updateWorkTaskProgress,
} from './services/firestoreService';
import {
  clearLocalWorkspaceData,
  createLocalRevenueEntry,
  createLocalSocialClient,
  createLocalWebService,
  createLocalWorkTask,
  deleteLocalRevenueEntry,
  deleteLocalSocialClient,
  deleteLocalWebService,
  deleteLocalWorkTask,
  generateLocalMonthlySocialInvoices,
  loadLocalAllData,
  markLocalRevenuePaid,
  markLocalWeeklyPostDone,
  renewLocalWebService,
  saveLocalWorkspacePreference,
  seedLocalStarterData,
  updateLocalRevenueEntry,
  updateLocalSocialClient,
  updateLocalSocialPayment,
  updateLocalSocialPrompts,
  updateLocalWebService,
  updateLocalWorkTask,
  updateLocalWorkTaskProgress,
} from './services/localStoreService';
import {
  NavSection,
  RevenueEntry,
  SocialClient,
  WebService,
  WorkspacePreference,
  WorkTask,
} from './types';
import {
  diffDaysFromToday,
  diffMinutesUntilDateTime,
  playReminderChime,
} from './utils/dateAndCurrency';

const NAV_ITEMS: { id: NavSection; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'web', label: 'Hosting & Tên miền', shortLabel: 'Hosting / Web', icon: Server },
  { id: 'social', label: 'Khách Social quốc tế', shortLabel: 'Social', icon: Globe },
  { id: 'tasks', label: 'Tiến độ công việc', shortLabel: 'Tiến độ', icon: ClipboardCheck },
  { id: 'revenue', label: 'Doanh thu định kỳ', shortLabel: 'Doanh thu', icon: Wallet },
];

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Tổng quan vận hành',
  web: 'Khách hàng Website, Hosting & Tên miền',
  social: 'Khách hàng Facebook Fanpage & Instagram quốc tế',
  tasks: 'Theo dõi tiến độ công việc',
  revenue: 'Doanh thu định kỳ & Công nợ',
};

interface ActiveAutoAlert {
  id: string;
  title: string;
  subtitle: string;
}

function DashboardApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [syncingAuth, setSyncingAuth] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Initialize immediately from local storage so there is zero login barrier
  const initialLocal = useMemo(() => loadLocalAllData(), []);
  const [preference, setPreference] = useState<WorkspacePreference | null>(initialLocal.preference);
  const [webServices, setWebServices] = useState<WebService[]>(initialLocal.webServices);
  const [socialClients, setSocialClients] = useState<SocialClient[]>(initialLocal.socialClients);
  const [tasks, setTasks] = useState<WorkTask[]>(initialLocal.tasks);
  const [revenueEntries, setRevenueEntries] = useState<RevenueEntry[]>(initialLocal.revenueEntries);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [renewTarget, setRenewTarget] = useState<WebService | null>(null);
  const [dismissedAlerts, setDismissedAlerts] = useState<Record<string, boolean>>({});
  const notifiedKeysRef = useRef<Set<string>>(new Set());
  const migratingRef = useRef(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);
    });
    return unsub;
  }, []);

  // Load either Firestore (when user enabled PC <-> Phone Cloud Sync) or Local Storage
  useEffect(() => {
    if (!authChecked) return;

    if (!user) {
      const local = loadLocalAllData();
      setPreference(local.preference);
      setWebServices(local.webServices);
      setSocialClients(local.socialClients);
      setTasks(local.tasks);
      setRevenueEntries(local.revenueEntries);
      setDataLoading(false);
      return;
    }

    let cancelled = false;
    setDataLoading(true);
    setSyncError(null);

    let unsubPref: (() => void) | undefined;
    let unsubWeb: (() => void) | undefined;
    let unsubSocial: (() => void) | undefined;
    let unsubTasks: (() => void) | undefined;
    let unsubRev: (() => void) | undefined;

    const initCloudSync = async () => {
      try {
        await ensureWorkspacePreference(user.uid);

        const localSnapshot = loadLocalAllData();
        const localCount =
          localSnapshot.webServices.length +
          localSnapshot.socialClients.length +
          localSnapshot.tasks.length +
          localSnapshot.revenueEntries.length;

        if (localCount > 0 && !migratingRef.current) {
          migratingRef.current = true;
          try {
            const migratedCount = await migrateLocalDataToFirestore(user.uid, localSnapshot);
            clearLocalWorkspaceData();
            if (!cancelled && migratedCount > 0) {
              setSyncNotice(
                `Đã tự động lưu & đồng bộ ${migratedCount} mục từ thiết bị này lên Cloud. Mở app trên điện thoại và bật Đồng bộ cùng tài khoản Google để xem chung dữ liệu.`
              );
            }
          } finally {
            migratingRef.current = false;
          }
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setSyncError('Đồng bộ dữ liệu lên Cloud gặp lỗi tạm thời. Vui lòng thử tải lại.');
        }
      }

      if (cancelled) return;

      let loadedCount = 0;
      const markLoaded = () => {
        loadedCount += 1;
        if (loadedCount >= 4 && !cancelled) setDataLoading(false);
      };

      unsubPref = subscribeWorkspacePreference(user.uid, (pref) => {
        setPreference(pref);
      });
      unsubWeb = subscribeCollectionByOwner<WebService>('webServices', user.uid, (rows) => {
        setWebServices(rows);
        markLoaded();
      });
      unsubSocial = subscribeCollectionByOwner<SocialClient>(
        'socialClients',
        user.uid,
        (rows) => {
          setSocialClients(rows);
          markLoaded();
        }
      );
      unsubTasks = subscribeCollectionByOwner<WorkTask>('workTasks', user.uid, (rows) => {
        setTasks(rows);
        markLoaded();
      });
      unsubRev = subscribeCollectionByOwner<RevenueEntry>(
        'revenueEntries',
        user.uid,
        (rows) => {
          setRevenueEntries(rows);
          markLoaded();
        }
      );
    };

    initCloudSync();

    return () => {
      cancelled = true;
      unsubPref?.();
      unsubWeb?.();
      unsubSocial?.();
      unsubTasks?.();
      unsubRev?.();
    };
  }, [user, authChecked]);

  const usdToVndRate = preference?.usdToVndRate ?? 25400;
  const reminderLeadMinutes = preference?.reminderLeadMinutes ?? 120;

  const urgentWebCount = useMemo(
    () =>
      webServices.filter(
        (w) => w.status !== 'suspended' && diffDaysFromToday(w.expiryDate) <= 7
      ).length,
    [webServices]
  );

  const dueSocialAlerts = useMemo<ActiveAutoAlert[]>(() => {
    return socialClients
      .filter((c) => c.status === 'active' && c.autoRemind)
      .map((c) => ({
        client: c,
        minsLeft: diffMinutesUntilDateTime(c.nextPostDate, c.scheduleTime),
      }))
      .filter(({ minsLeft }) => minsLeft <= reminderLeadMinutes && minsLeft >= -1440)
      .map(({ client, minsLeft }) => ({
        id: `social_${client.id}_${client.nextPostDate}`,
        title:
          minsLeft <= 0
            ? `Đến giờ đăng bài: ${client.clientName}`
            : `Sắp đến lịch đăng (${minsLeft} phút nữa): ${client.clientName}`,
        subtitle: `${client.facebookPageName || client.instagramHandle || 'Social'} · Lịch ${client.scheduleTime} (${client.country})`,
      }));
  }, [socialClients, reminderLeadMinutes]);

  // Real-time automated reminder scheduler (runs every 30 seconds)
  useEffect(() => {
    const checkAndNotify = () => {
      const lead = preference?.reminderLeadMinutes ?? 120;
      const allowPush =
        Boolean(preference?.browserNotificationsEnabled) &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted';
      const allowSound = preference?.soundEnabled ?? true;

      let firedThisTick = false;

      for (const c of socialClients) {
        if (c.status !== 'active' || !c.autoRemind) continue;
        const minsLeft = diffMinutesUntilDateTime(c.nextPostDate, c.scheduleTime);
        if (minsLeft <= lead && minsLeft >= -1440) {
          const storageKey = `pulsedesk_social_${c.id}_${c.nextPostDate}`;
          if (!notifiedKeysRef.current.has(storageKey) && !localStorage.getItem(storageKey)) {
            notifiedKeysRef.current.add(storageKey);
            localStorage.setItem(storageKey, '1');
            firedThisTick = true;

            if (allowPush) {
              new Notification(`Nhắc lịch đăng bài: ${c.clientName}`, {
                body: `${c.facebookPageName || c.instagramHandle || 'Page'} · Lịch ${c.scheduleTime} (${c.country})`,
              });
            }
          }
        }
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      for (const w of webServices) {
        if (w.status === 'suspended') continue;
        const daysLeft = diffDaysFromToday(w.expiryDate);
        if (daysLeft <= 7) {
          const storageKey = `pulsedesk_web_${w.id}_${todayStr}`;
          if (!notifiedKeysRef.current.has(storageKey) && !localStorage.getItem(storageKey)) {
            notifiedKeysRef.current.add(storageKey);
            localStorage.setItem(storageKey, '1');
            if (allowPush) {
              new Notification(`Cảnh báo gia hạn: ${w.domainName}`, {
                body:
                  daysLeft < 0
                    ? `Đã quá hạn ${Math.abs(daysLeft)} ngày (${w.clientName})`
                    : `Còn ${daysLeft} ngày hết hạn (${w.packageName})`,
              });
            }
          }
        }
      }

      if (firedThisTick && allowSound) {
        playReminderChime();
      }
    };

    checkAndNotify();
    const timer = window.setInterval(checkAndNotify, 30000);
    return () => window.clearInterval(timer);
  }, [socialClients, webServices, preference]);

  const handleConnectCloud = async () => {
    setSyncingAuth(true);
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-blocked') {
        setSyncError(
          'Trình duyệt đang chặn cửa sổ Google (Popup). Hãy cho phép mở Popup cho trang này rồi bấm lại.'
        );
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setSyncError('Chưa kết nối được Google để đồng bộ giữa các thiết bị. Vui lòng thử lại.');
      }
    } finally {
      setSyncingAuth(false);
    }
  };

  const visibleAutoAlerts = dueSocialAlerts.filter((a) => !dismissedAlerts[a.id]);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (248px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[248px] bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-14 sm:h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              PulseDesk
            </span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Đóng menu"
              className="p-2 text-slate-400 hover:text-slate-700 lg:hidden cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const badgeCount =
                item.id === 'web'
                  ? urgentWebCount
                  : item.id === 'social'
                  ? dueSocialAlerts.length
                  : 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badgeCount > 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums shrink-0 ${
                        item.id === 'web'
                          ? 'text-amber-700 font-semibold'
                          : 'text-blue-700 font-semibold'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: subtle account status only, zero manual sync prompts */}
        <div className="p-4 border-t border-slate-200 space-y-2">
          {user ? (
            <>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 truncate">
                  {user.displayName || 'Tài khoản Google'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                Ngắt liên kết Google
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={syncingAuth}
              onClick={handleConnectCloud}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-slate-500" />
              {syncingAuth ? 'Đang kết nối...' : 'Liên kết Google (PC ↔ ĐT)'}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Mở menu"
              className="p-2 -ml-1 text-slate-600 hover:text-slate-900 lg:hidden cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-lg font-semibold text-slate-900 truncate">
              {SECTION_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="hidden sm:inline">Cài đặt &amp; Nhắc lịch</span>
              <span className="sm:hidden">Cài đặt</span>
            </button>
          </div>
        </header>

        {/* Mobile Quick-Tab Strip (normal flow, zero fixed height overhead) */}
        <nav
          aria-label="Điều hướng nhanh trên điện thoại"
          className="lg:hidden bg-white border-b border-slate-200 px-2 overflow-x-auto"
        >
          <div className="flex items-center gap-1 min-w-max">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const badgeCount =
                item.id === 'web'
                  ? urgentWebCount
                  : item.id === 'social'
                  ? dueSocialAlerts.length
                  : 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-blue-700 text-blue-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.shortLabel}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        item.id === 'web' ? 'text-amber-700' : 'text-blue-700'
                      }`}
                    >
                      ({badgeCount})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Migration / Error Toast Banners (only shown right after a migration or error) */}
        {syncNotice && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 sm:px-6 lg:px-8 py-2.5">
            <div className="max-w-[1320px] mx-auto flex items-start sm:items-center justify-between gap-3 text-xs text-emerald-900">
              <div className="flex items-start sm:items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
                <span>{syncNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                aria-label="Đóng thông báo đồng bộ"
                className="text-emerald-700 hover:text-emerald-950 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {syncError && (
          <div className="bg-red-50 border-b border-red-200 px-4 sm:px-6 lg:px-8 py-2.5">
            <div className="max-w-[1320px] mx-auto flex items-center justify-between gap-3 text-xs text-red-900">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                aria-label="Đóng thông báo lỗi"
                className="text-red-700 hover:text-red-950 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Clear notice when unlinked: explains why PC & Phone don't share local browser data until linked once */}
        {authChecked && !user && (
          <div className="bg-amber-50/80 border-b border-amber-200 px-4 sm:px-6 lg:px-8 py-2.5">
            <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
              <div className="flex items-start sm:items-center gap-2 min-w-0">
                <Cloud className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Dữ liệu hiện chỉ lưu trên riêng trình duyệt này (điện thoại sẽ không thấy nếu chưa liên kết). Kết nối Google 1 lần trên cả máy tính và điện thoại để tự động lưu chung.
                </span>
              </div>
              <button
                type="button"
                disabled={syncingAuth}
                onClick={handleConnectCloud}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                {syncingAuth ? 'Đang kết nối...' : 'Kết nối Google (1 lần)'}
              </button>
            </div>
          </div>
        )}

        {/* Live Automated Reminder Banner */}
        {visibleAutoAlerts.length > 0 && (
          <div className="bg-blue-50/90 border-b border-blue-200 px-4 sm:px-6 lg:px-8 py-2.5">
            <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs text-blue-950 min-w-0">
                <BellRing className="w-4 h-4 text-blue-700 shrink-0" />
                <div className="truncate">
                  <strong className="font-semibold">{visibleAutoAlerts[0].title}</strong>
                  <span className="text-blue-800 ml-2">{visibleAutoAlerts[0].subtitle}</span>
                  {visibleAutoAlerts.length > 1 && (
                    <span className="text-blue-700 ml-2 font-mono">
                      (+{visibleAutoAlerts.length - 1} lịch khác)
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('social')}
                  className="text-xs font-medium text-blue-800 underline underline-offset-4 hover:text-blue-950 whitespace-nowrap cursor-pointer"
                >
                  Xử lý ngay
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDismissedAlerts((prev) => ({
                      ...prev,
                      [visibleAutoAlerts[0].id]: true,
                    }))
                  }
                  aria-label="Ẩn nhắc nhở"
                  className="text-blue-700 hover:text-blue-950 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="max-w-[1320px] mx-auto">
            {dataLoading ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
                    />
                  ))}
                </div>
                <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
              </div>
            ) : (
              <>
                {activeTab === 'overview' && (
                  <OverviewView
                    webServices={webServices}
                    socialClients={socialClients}
                    tasks={tasks}
                    revenueEntries={revenueEntries}
                    usdToVndRate={usdToVndRate}
                    reminderLeadMinutes={reminderLeadMinutes}
                    onNavigate={setActiveTab}
                    onQuickRenewWeb={(s) => {
                      setRenewTarget(s);
                      setActiveTab('web');
                    }}
                    onMarkSocialPosted={async (client) => {
                      if (user) {
                        await markWeeklyPostDone(client);
                      } else {
                        setSocialClients(markLocalWeeklyPostDone(client));
                      }
                    }}
                    onUpdateSocialPrompts={async (clientId, contentPrompts) => {
                      if (user) {
                        await updateSocialPrompts(clientId, contentPrompts);
                      } else {
                        setSocialClients(updateLocalSocialPrompts(clientId, contentPrompts));
                      }
                    }}
                    onSeedData={async () => {
                      setSeeding(true);
                      try {
                        if (user) {
                          await seedStarterData(user.uid);
                        } else {
                          const seeded = seedLocalStarterData();
                          setWebServices(seeded.webServices);
                          setSocialClients(seeded.socialClients);
                          setTasks(seeded.tasks);
                          setRevenueEntries(seeded.revenueEntries);
                        }
                      } finally {
                        setSeeding(false);
                      }
                    }}
                    seeding={seeding}
                  />
                )}

                {activeTab === 'web' && (
                  <WebServicesView
                    services={webServices}
                    onCreate={async (input) => {
                      if (user) {
                        await createWebService(user.uid, input);
                      } else {
                        setWebServices(createLocalWebService(input));
                      }
                    }}
                    onUpdate={async (id, input) => {
                      if (user) {
                        await updateWebService(id, input);
                      } else {
                        setWebServices(updateLocalWebService(id, input));
                      }
                    }}
                    onRenew={async (service, months, logRev, payStatus) => {
                      if (user) {
                        await renewWebService(user.uid, service, months, logRev, payStatus);
                      } else {
                        const res = renewLocalWebService(service, months, logRev, payStatus);
                        setWebServices(res.webServices);
                        setRevenueEntries(res.revenueEntries);
                      }
                    }}
                    onDelete={async (id) => {
                      if (user) {
                        await deleteWebService(id);
                      } else {
                        setWebServices(deleteLocalWebService(id));
                      }
                    }}
                    renewTarget={renewTarget}
                    onClearRenewTarget={() => setRenewTarget(null)}
                  />
                )}

                {activeTab === 'social' && (
                  <SocialClientsView
                    clients={socialClients}
                    usdToVndRate={usdToVndRate}
                    onCreate={async (input) => {
                      if (user) {
                        await createSocialClient(user.uid, input);
                      } else {
                        setSocialClients(createLocalSocialClient(input));
                      }
                    }}
                    onUpdate={async (id, input) => {
                      if (user) {
                        await updateSocialClient(id, input);
                      } else {
                        setSocialClients(updateLocalSocialClient(id, input));
                      }
                    }}
                    onUpdatePrompts={async (clientId, contentPrompts) => {
                      if (user) {
                        await updateSocialPrompts(clientId, contentPrompts);
                      } else {
                        setSocialClients(updateLocalSocialPrompts(clientId, contentPrompts));
                      }
                    }}
                    onMarkPosted={async (client) => {
                      if (user) {
                        await markWeeklyPostDone(client);
                      } else {
                        setSocialClients(markLocalWeeklyPostDone(client));
                      }
                    }}
                    onUpdatePayment={async (id, status) => {
                      if (user) {
                        await updateSocialPaymentStatus(id, status);
                      } else {
                        setSocialClients(updateLocalSocialPayment(id, status));
                      }
                    }}
                    onDelete={async (id) => {
                      if (user) {
                        await deleteSocialClient(id);
                      } else {
                        setSocialClients(deleteLocalSocialClient(id));
                      }
                    }}
                  />
                )}

                {activeTab === 'tasks' && (
                  <TasksView
                    tasks={tasks}
                    webServices={webServices}
                    socialClients={socialClients}
                    onCreate={async (input) => {
                      if (user) {
                        await createWorkTask(user.uid, input);
                      } else {
                        setTasks(createLocalWorkTask(input));
                      }
                    }}
                    onUpdate={async (id, input) => {
                      if (user) {
                        await updateWorkTask(id, input);
                      } else {
                        setTasks(updateLocalWorkTask(id, input));
                      }
                    }}
                    onUpdateProgress={async (id, status, pct) => {
                      if (user) {
                        await updateWorkTaskProgress(id, status, pct);
                      } else {
                        setTasks(updateLocalWorkTaskProgress(id, status, pct));
                      }
                    }}
                    onDelete={async (id) => {
                      if (user) {
                        await deleteWorkTask(id);
                      } else {
                        setTasks(deleteLocalWorkTask(id));
                      }
                    }}
                  />
                )}

                {activeTab === 'revenue' && (
                  <RevenueView
                    entries={revenueEntries}
                    socialClients={socialClients}
                    webServices={webServices}
                    usdToVndRate={usdToVndRate}
                    onCreate={async (input) => {
                      if (user) {
                        await createRevenueEntry(user.uid, input);
                      } else {
                        setRevenueEntries(createLocalRevenueEntry(input));
                      }
                    }}
                    onUpdate={async (id, input) => {
                      if (user) {
                        await updateRevenueEntry(id, input);
                      } else {
                        setRevenueEntries(updateLocalRevenueEntry(id, input));
                      }
                    }}
                    onMarkPaid={async (id, status) => {
                      if (user) {
                        await markRevenuePaid(id, status);
                      } else {
                        setRevenueEntries(markLocalRevenuePaid(id, status));
                      }
                    }}
                    onDelete={async (id) => {
                      if (user) {
                        await deleteRevenueEntry(id);
                      } else {
                        setRevenueEntries(deleteLocalRevenueEntry(id));
                      }
                    }}
                    onGenerateMonthlyInvoices={async (month) => {
                      if (user) {
                        return generateMonthlySocialInvoices(
                          user.uid,
                          socialClients,
                          revenueEntries,
                          month
                        );
                      }
                      const res = generateLocalMonthlySocialInvoices(
                        socialClients,
                        revenueEntries,
                        month
                      );
                      setRevenueEntries(res.revenueEntries);
                      return res.createdCount;
                    }}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Settings Modal */}
      <ReminderSettingsModal
        open={settingsOpen}
        preference={preference}
        cloudUserEmail={user?.email ?? null}
        connectingCloud={syncingAuth}
        onConnectCloud={handleConnectCloud}
        onDisconnectCloud={async () => {
          await signOut(auth);
        }}
        onClose={() => setSettingsOpen(false)}
        onSave={async (patch) => {
          if (user) {
            await updateWorkspacePreference(user.uid, patch);
          } else {
            setPreference(saveLocalWorkspacePreference(patch));
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
