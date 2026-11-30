import {
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  FileText,
  Globe,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ContentPromptItem,
  DAY_OF_WEEK_VI,
  INTERNATIONAL_TIMEZONES,
  ORDERED_DAYS_MON_SUN,
  PaymentStatus,
  SERVICE_PACKAGE_LABEL,
  SocialClient,
  SocialCurrency,
  SocialPlatform,
  SocialServicePackage,
  SocialStatus,
} from '../types';
import {
  convertToVnd,
  diffDaysFromToday,
  formatCurrency,
  formatDateVi,
  getClientLocalTime,
  getNextDateForWeekday,
} from '../utils/dateAndCurrency';
import { PagePromptsModal } from './PagePromptsModal';

interface Props {
  clients: SocialClient[];
  usdToVndRate: number;
  onCreate: (input: Omit<SocialClient, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, input: Omit<SocialClient, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdatePrompts: (clientId: string, contentPrompts: ContentPromptItem[]) => Promise<void>;
  onMarkPosted: (client: SocialClient) => Promise<void>;
  onUpdatePayment: (clientId: string, status: PaymentStatus) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const PLATFORM_LABEL: Record<SocialPlatform, string> = {
  facebook: 'Facebook Fanpage',
  instagram: 'Instagram',
  both: 'Facebook + Instagram',
};

const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  paid: 'Đã thu',
  pending: 'Chờ thu',
  overdue: 'Quá hạn',
};

const DEFAULT_PROMPTS_TEMPLATE: ContentPromptItem[] = [
  { title: 'Prompt 1 · Giới thiệu sản phẩm / dịch vụ', prompt: '' },
  { title: 'Prompt 2 · Chia sẻ mẹo / Review khách hàng', prompt: '' },
  { title: 'Prompt 3 · Ưu đãi / Kêu gọi đặt lịch', prompt: '' },
];

export function SocialClientsView({
  clients,
  usdToVndRate,
  onCreate,
  onUpdate,
  onUpdatePrompts,
  onMarkPosted,
  onUpdatePayment,
  onDelete,
}: Props) {
  const [viewMode, setViewMode] = useState<'table' | 'weekly'>('table');
  const [platformFilter, setPlatformFilter] = useState<'all' | SocialPlatform>('all');
  const [packageFilter, setPackageFilter] = useState<'all' | SocialServicePackage>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SocialClient | null>(null);
  const [promptModalClientId, setPromptModalClientId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);

  // Form states
  const [clientName, setClientName] = useState('');
  const [country, setCountry] = useState(INTERNATIONAL_TIMEZONES[0].country);
  const [timezone, setTimezone] = useState(INTERNATIONAL_TIMEZONES[0].timezone);
  const [platform, setPlatform] = useState<SocialPlatform>('both');
  const [servicePackage, setServicePackage] = useState<SocialServicePackage>('post_only');
  const [adBudget, setAdBudget] = useState(0);
  const [facebookPageName, setFacebookPageName] = useState('');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [contentPrompts, setContentPrompts] = useState<ContentPromptItem[]>(DEFAULT_PROMPTS_TEMPLATE);
  const [scheduleDayOfWeek, setScheduleDayOfWeek] = useState(1);
  const [scheduleTime, setScheduleTime] = useState('09:00');
  const [nextPostDate, setNextPostDate] = useState(getNextDateForWeekday(1));
  const [lastPostedDate, setLastPostedDate] = useState('');
  const [monthlyFee, setMonthlyFee] = useState(300);
  const [currency, setCurrency] = useState<SocialCurrency>('USD');
  const [billingDay, setBillingDay] = useState(5);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('pending');
  const [postsCompletedThisMonth, setPostsCompletedThisMonth] = useState(0);
  const [autoRemind, setAutoRemind] = useState(true);
  const [status, setStatus] = useState<SocialStatus>('active');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients
      .filter((c) => {
        if (platformFilter !== 'all' && c.platform !== platformFilter) return false;
        if (packageFilter !== 'all' && c.servicePackage !== packageFilter) return false;
        if (!q) return true;
        return (
          c.clientName.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.facebookPageName.toLowerCase().includes(q) ||
          c.instagramHandle.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.nextPostDate.localeCompare(b.nextPostDate));
  }, [clients, platformFilter, packageFilter, search]);

  const totalMrrVnd = useMemo(
    () =>
      clients
        .filter((c) => c.status === 'active')
        .reduce((sum, c) => sum + convertToVnd(c.monthlyFee, c.currency, usdToVndRate), 0),
    [clients, usdToVndRate]
  );

  const comboCount = useMemo(
    () => clients.filter((c) => c.servicePackage === 'combo_post_ads').length,
    [clients]
  );

  const promptModalClient = useMemo(
    () => clients.find((c) => c.id === promptModalClientId) || null,
    [clients, promptModalClientId]
  );

  const openCreateModal = () => {
    setEditing(null);
    setClientName('');
    setCountry(INTERNATIONAL_TIMEZONES[0].country);
    setTimezone(INTERNATIONAL_TIMEZONES[0].timezone);
    setPlatform('both');
    setServicePackage('post_only');
    setAdBudget(0);
    setFacebookPageName('');
    setInstagramHandle('');
    setContentPrompts(DEFAULT_PROMPTS_TEMPLATE.map((p) => ({ ...p })));
    setScheduleDayOfWeek(1);
    setScheduleTime('09:00');
    setNextPostDate(getNextDateForWeekday(1));
    setLastPostedDate('');
    setMonthlyFee(300);
    setCurrency('USD');
    setBillingDay(5);
    setPaymentStatus('pending');
    setPostsCompletedThisMonth(0);
    setAutoRemind(true);
    setStatus('active');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (c: SocialClient) => {
    setEditing(c);
    setClientName(c.clientName);
    setCountry(c.country);
    setTimezone(c.timezone);
    setPlatform(c.platform);
    setServicePackage(c.servicePackage || 'post_only');
    setAdBudget(c.adBudget || 0);
    setFacebookPageName(c.facebookPageName);
    setInstagramHandle(c.instagramHandle);
    setContentPrompts(
      c.contentPrompts && c.contentPrompts.length > 0
        ? c.contentPrompts.map((p) => ({ ...p }))
        : DEFAULT_PROMPTS_TEMPLATE.map((p) => ({ ...p }))
    );
    setScheduleDayOfWeek(c.scheduleDayOfWeek);
    setScheduleTime(c.scheduleTime);
    setNextPostDate(c.nextPostDate);
    setLastPostedDate(c.lastPostedDate || '');
    setMonthlyFee(c.monthlyFee);
    setCurrency(c.currency);
    setBillingDay(c.billingDay);
    setPaymentStatus(c.paymentStatus);
    setPostsCompletedThisMonth(c.postsCompletedThisMonth);
    setAutoRemind(c.autoRemind);
    setStatus(c.status);
    setNotes(c.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    setSaving(true);
    try {
      const cleanedPrompts = contentPrompts
        .filter((p) => p.prompt.trim().length > 0)
        .slice(0, 5)
        .map((p, idx) => ({
          title: p.title.trim() || `Prompt ${idx + 1}`,
          prompt: p.prompt.trim(),
        }));

      const payload = {
        clientName: clientName.trim(),
        country: country.trim() || 'International',
        timezone: timezone.trim() || 'UTC',
        platform,
        servicePackage,
        adBudget: servicePackage === 'post_only' ? 0 : Number(adBudget) || 0,
        facebookPageName: facebookPageName.trim(),
        instagramHandle: instagramHandle.trim(),
        contentPrompts: cleanedPrompts,
        scheduleDayOfWeek: Number(scheduleDayOfWeek),
        scheduleTime,
        nextPostDate,
        lastPostedDate,
        monthlyFee: Number(monthlyFee) || 0,
        currency,
        billingDay: Number(billingDay) || 1,
        paymentStatus,
        postsCompletedThisMonth: Number(postsCompletedThisMonth) || 0,
        autoRemind,
        status,
        notes: notes.trim(),
      };
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkDone = async (c: SocialClient) => {
    setMarkingId(c.id);
    try {
      await onMarkPosted(c);
    } finally {
      setMarkingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Danh sách Page
            </button>
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'weekly'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Lịch tuần (T2–CN)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full">
            {(['all', 'post_only', 'combo_post_ads', 'ads_only'] as const).map((pkg) => (
              <button
                key={pkg}
                type="button"
                onClick={() => setPackageFilter(pkg)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  packageFilter === pkg
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {pkg === 'all'
                  ? 'Tất cả gói'
                  : pkg === 'post_only'
                  ? 'Đăng bài'
                  : pkg === 'combo_post_ads'
                  ? 'Combo Bài + Ads'
                  : 'Chạy Ads'}
              </button>
            ))}
          </div>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as 'all' | SocialPlatform)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">Mọi nền tảng</option>
            <option value="facebook">Facebook</option>
            <option value="instagram">Instagram</option>
            <option value="both">FB + IG</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên khách, page, quốc gia..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm khách Social
          </button>
        </div>
      </div>

      {/* Summary Line */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Tổng cộng <strong className="font-mono text-slate-900">{clients.length}</strong> khách hàng quốc tế
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Gói Combo Bài + Ads: <strong className="font-mono text-blue-700">{comboCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Tần suất: <strong className="text-slate-900">1 bài / tuần / page</strong>
          </span>
        </div>
        <div className="font-mono tabular-nums text-slate-800">
          Tổng phí dịch vụ (quy đổi): <strong>{formatCurrency(totalMrrVnd, 'VND')}</strong>/tháng
        </div>
      </div>

      {/* Main View */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Globe className="w-6 h-6 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800 mb-1">
            Chưa có khách hàng Social quốc tế nào phù hợp
          </p>
          <p className="text-xs text-slate-500 mb-5">
            Thêm từng Fanpage / Instagram, chọn gói Đăng bài hoặc Combo + Ads, và lưu 2–3 prompt tạo content riêng cho từng page.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm khách Social đầu tiên
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {filtered.map((c) => {
              const daysUntil = diffDaysFromToday(c.nextPostDate);
              const promptCount = c.contentPrompts?.length ?? 0;
              return (
                <div key={c.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {c.clientName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {c.country} · Giờ khách{' '}
                        <span className="font-mono tabular-nums text-slate-700">
                          {getClientLocalTime(c.timezone)}
                        </span>
                      </p>
                    </div>
                    <span className="text-sm font-bold font-mono tabular-nums text-slate-900 shrink-0">
                      {formatCurrency(c.monthlyFee, c.currency)}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <p className="font-medium text-slate-800 truncate">
                      {[c.facebookPageName, c.instagramHandle].filter(Boolean).join(' · ') ||
                        PLATFORM_LABEL[c.platform]}
                    </p>
                    <p>
                      <span
                        className={
                          c.servicePackage === 'combo_post_ads'
                            ? 'text-blue-700 font-medium'
                            : c.servicePackage === 'ads_only'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-600'
                        }
                      >
                        {SERVICE_PACKAGE_LABEL[c.servicePackage]}
                      </span>
                      {c.servicePackage !== 'post_only' && c.adBudget > 0 && (
                        <span className="font-mono tabular-nums">
                          {' '}
                          · Ads {formatCurrency(c.adBudget, c.currency)}
                        </span>
                      )}
                    </p>
                    <p className="font-mono tabular-nums">
                      {DAY_OF_WEEK_VI[c.scheduleDayOfWeek]} {c.scheduleTime} · Kế tiếp{' '}
                      <span
                        className={
                          daysUntil < 0
                            ? 'text-red-700 font-medium'
                            : daysUntil === 0
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-700'
                        }
                      >
                        {formatDateVi(c.nextPostDate)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <select
                      value={c.paymentStatus}
                      onChange={(e) => onUpdatePayment(c.id, e.target.value as PaymentStatus)}
                      className={`text-xs font-medium px-2.5 py-2 min-h-[40px] rounded-lg border bg-white cursor-pointer ${
                        c.paymentStatus === 'paid'
                          ? 'text-emerald-700 border-emerald-200'
                          : c.paymentStatus === 'overdue'
                          ? 'text-red-700 border-red-200'
                          : 'text-amber-700 border-amber-200'
                      }`}
                    >
                      <option value="paid">{PAYMENT_LABEL.paid}</option>
                      <option value="pending">{PAYMENT_LABEL.pending}</option>
                      <option value="overdue">{PAYMENT_LABEL.overdue}</option>
                    </select>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPromptModalClientId(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-700" />
                        {promptCount} Prompt
                      </button>
                      <button
                        type="button"
                        disabled={markingId === c.id}
                        onClick={() => handleMarkDone(c)}
                        className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {markingId === c.id ? '...' : 'Đã đăng'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        aria-label="Sửa"
                        className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(c.id)}
                        aria-label="Xóa"
                        className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 border border-slate-200 rounded-lg hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Khách hàng &amp; Quốc gia</th>
                  <th className="py-3 px-4">Page &amp; Gói dịch vụ</th>
                  <th className="py-3 px-4">Prompt Content</th>
                  <th className="py-3 px-4">Lịch tuần &amp; Bài kế tiếp</th>
                  <th className="py-3 px-4 text-right">Phí tháng</th>
                  <th className="py-3 px-4">Thu phí</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((c) => {
                  const daysUntil = diffDaysFromToday(c.nextPostDate);
                  const promptCount = c.contentPrompts?.length ?? 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{c.clientName}</span>
                          {c.status === 'paused' && (
                            <span className="text-xs text-slate-400">· Tạm dừng</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {c.country} · Giờ khách:{' '}
                          <span className="font-mono tabular-nums text-slate-700">
                            {getClientLocalTime(c.timezone)}
                          </span>
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-xs font-semibold text-slate-800 truncate max-w-[230px]">
                          {[c.facebookPageName, c.instagramHandle].filter(Boolean).join(' · ') ||
                            PLATFORM_LABEL[c.platform]}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span
                            className={
                              c.servicePackage === 'combo_post_ads'
                                ? 'text-blue-700 font-medium'
                                : c.servicePackage === 'ads_only'
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-600'
                            }
                          >
                            {SERVICE_PACKAGE_LABEL[c.servicePackage]}
                          </span>
                          {c.servicePackage !== 'post_only' && c.adBudget > 0 && (
                            <span className="font-mono tabular-nums">
                              {' '}
                              · Ads {formatCurrency(c.adBudget, c.currency)}
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => setPromptModalClientId(c.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-blue-700" />
                          <span className="font-mono tabular-nums">{promptCount}</span> Prompt
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="font-medium text-slate-800">
                          {DAY_OF_WEEK_VI[c.scheduleDayOfWeek]} ·{' '}
                          <span className="font-mono tabular-nums">{c.scheduleTime}</span>
                        </div>
                        <div
                          className={`font-mono tabular-nums mt-0.5 ${
                            daysUntil < 0
                              ? 'text-red-700 font-medium'
                              : daysUntil === 0
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          {formatDateVi(c.nextPostDate)} (
                          {daysUntil < 0
                            ? `Quá hạn ${Math.abs(daysUntil)}n`
                            : daysUntil === 0
                            ? 'Hôm nay'
                            : `Còn ${daysUntil}n`}
                          )
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        <div>{formatCurrency(c.monthlyFee, c.currency)}</div>
                        <div className="text-[11px] text-slate-400 font-normal">
                          Thu ngày {c.billingDay}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={c.paymentStatus}
                          onChange={(e) => onUpdatePayment(c.id, e.target.value as PaymentStatus)}
                          className={`text-xs font-medium px-2 py-1 rounded-md border bg-white cursor-pointer ${
                            c.paymentStatus === 'paid'
                              ? 'text-emerald-700 border-emerald-200'
                              : c.paymentStatus === 'overdue'
                              ? 'text-red-700 border-red-200'
                              : 'text-amber-700 border-amber-200'
                          }`}
                        >
                          <option value="paid">{PAYMENT_LABEL.paid}</option>
                          <option value="pending">{PAYMENT_LABEL.pending}</option>
                          <option value="overdue">{PAYMENT_LABEL.overdue}</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={markingId === c.id}
                            onClick={() => handleMarkDone(c)}
                            title="Đánh dấu đã đăng bài tuần này và tự chuyển lịch sang tuần sau"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {markingId === c.id ? '...' : 'Đã đăng'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            aria-label="Sửa"
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(c.id)}
                            aria-label="Xóa"
                            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Weekly Calendar Board (Mon -> Sun) */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {ORDERED_DAYS_MON_SUN.map((dayIdx) => {
            const dayClients = filtered.filter((c) => c.scheduleDayOfWeek === dayIdx);
            const isToday = new Date().getDay() === dayIdx;
            return (
              <div
                key={dayIdx}
                className={`bg-white border rounded-xl p-3.5 flex flex-col min-h-[220px] ${
                  isToday ? 'border-blue-600' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100">
                  <span className={`text-xs font-semibold ${isToday ? 'text-blue-700' : 'text-slate-900'}`}>
                    {DAY_OF_WEEK_VI[dayIdx]}
                    {isToday ? ' · Hôm nay' : ''}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {dayClients.length}
                  </span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {dayClients.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">Chưa có lịch</p>
                  ) : (
                    dayClients.map((c) => (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {c.clientName}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-blue-700 shrink-0">
                            {c.scheduleTime}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {c.facebookPageName || c.instagramHandle || PLATFORM_LABEL[c.platform]}
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {SERVICE_PACKAGE_LABEL[c.servicePackage]}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => setPromptModalClientId(c.id)}
                            className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                          >
                            {c.contentPrompts?.length ?? 0} Prompts
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkDone(c)}
                            className="text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer"
                          >
                            Đã đăng
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Page Prompts Quick View / Edit Modal */}
      <PagePromptsModal
        client={promptModalClient}
        onClose={() => setPromptModalClientId(null)}
        onSavePrompts={onUpdatePrompts}
      />

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Chỉnh sửa khách hàng Social' : 'Thêm khách hàng Social quốc tế'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tên khách hàng / Thương hiệu *
                  </label>
                  <input
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="VD: Bella Nails & Spa"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quốc gia &amp; Múi giờ khách
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => {
                      const tz = e.target.value;
                      setTimezone(tz);
                      const match = INTERNATIONAL_TIMEZONES.find((item) => item.timezone === tz);
                      if (match) setCountry(match.country);
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {INTERNATIONAL_TIMEZONES.map((tz) => (
                      <option key={tz.timezone} value={tz.timezone}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Service Package + Ads Budget */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Gói dịch vụ Social
                  </label>
                  <select
                    value={servicePackage}
                    onChange={(e) => setServicePackage(e.target.value as SocialServicePackage)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="post_only">Chỉ đăng bài định kỳ (1 tuần/lần)</option>
                    <option value="combo_post_ads">Combo Đăng bài + Chạy quảng cáo (Ads)</option>
                    <option value="ads_only">Chỉ chạy quảng cáo (Ads)</option>
                  </select>
                </div>
                {servicePackage !== 'post_only' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Ngân sách chạy Ads / tháng ({currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={adBudget}
                      onChange={(e) => setAdBudget(Number(e.target.value))}
                      placeholder="VD: 500"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nền tảng đăng bài
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="both">Facebook + Instagram</option>
                    <option value="facebook">Facebook Fanpage</option>
                    <option value="instagram">Instagram</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tên Facebook Fanpage
                  </label>
                  <input
                    value={facebookPageName}
                    onChange={(e) => setFacebookPageName(e.target.value)}
                    placeholder="VD: Bella Nails NYC"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Instagram Handle
                  </label>
                  <input
                    value={instagramHandle}
                    onChange={(e) => setInstagramHandle(e.target.value)}
                    placeholder="VD: @bellanails.nyc"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lịch cố định (1 lần/tuần)
                  </label>
                  <select
                    value={scheduleDayOfWeek}
                    onChange={(e) => {
                      const d = Number(e.target.value);
                      setScheduleDayOfWeek(d);
                      if (!editing) setNextPostDate(getNextDateForWeekday(d));
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {ORDERED_DAYS_MON_SUN.map((d) => (
                      <option key={d} value={d}>
                        Mỗi {DAY_OF_WEEK_VI[d]} hàng tuần
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Giờ hẹn đăng (HH:MM)
                  </label>
                  <input
                    type="time"
                    required
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ngày đăng kế tiếp
                  </label>
                  <input
                    type="date"
                    required
                    value={nextPostDate}
                    onChange={(e) => setNextPostDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phí dịch vụ thu theo tháng *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tiền tệ
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as SocialCurrency)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="AUD">AUD</option>
                    <option value="VND">VND</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ngày thu hàng tháng
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={billingDay}
                    onChange={(e) => setBillingDay(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* 2-3 Content Prompts per Page */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Bộ Prompt tạo Content riêng cho Page (2–3 mẫu khác nhau)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Lưu sẵn các mẫu prompt theo từng dạng bài (giới thiệu, mẹo, chạy Ads) để sao chép nhanh khi làm việc.
                    </p>
                  </div>
                  {contentPrompts.length < 5 && (
                    <button
                      type="button"
                      onClick={() =>
                        setContentPrompts([
                          ...contentPrompts,
                          { title: `Prompt ${contentPrompts.length + 1}`, prompt: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Thêm Prompt
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {contentPrompts.map((p, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          value={p.title}
                          onChange={(e) => {
                            const next = [...contentPrompts];
                            next[idx] = { ...next[idx], title: e.target.value };
                            setContentPrompts(next);
                          }}
                          placeholder={`Tiêu đề Prompt ${idx + 1}...`}
                          className="flex-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md"
                        />
                        {contentPrompts.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setContentPrompts(contentPrompts.filter((_, i) => i !== idx))
                            }
                            aria-label="Xóa prompt"
                            className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={p.prompt}
                        onChange={(e) => {
                          const next = [...contentPrompts];
                          next[idx] = { ...next[idx], prompt: e.target.value };
                          setContentPrompts(next);
                        }}
                        placeholder="Nội dung prompt tạo content cho page này..."
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRemind}
                    onChange={(e) => setAutoRemind(e.target.checked)}
                    className="w-4 h-4 accent-blue-700"
                  />
                  <BellRing className="w-4 h-4 text-blue-700" />
                  Bật nhắc lịch đăng bài tự động
                </label>

                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SocialStatus)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="active">Đang chạy</option>
                  <option value="paused">Tạm dừng</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú thêm
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Lưu ý hình ảnh, target đối tượng Ads..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {saving ? 'Đang lưu...' : editing ? 'Cập nhật' : 'Lưu khách hàng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
