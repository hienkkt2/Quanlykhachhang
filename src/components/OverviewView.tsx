import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { useState } from 'react';
import {
  ContentPromptItem,
  DAY_OF_WEEK_VI,
  NavSection,
  ORDERED_DAYS_MON_SUN,
  RevenueEntry,
  SERVICE_PACKAGE_LABEL,
  SocialClient,
  WebService,
  WorkTask,
} from '../types';
import {
  convertToVnd,
  diffDaysFromToday,
  diffMinutesUntilDateTime,
  formatCurrency,
  formatDateVi,
  formatMonthVi,
  getClientLocalTime,
  getCurrentMonthIso,
  getRecentMonthsList,
} from '../utils/dateAndCurrency';
import { PagePromptsModal } from './PagePromptsModal';

interface Props {
  webServices: WebService[];
  socialClients: SocialClient[];
  tasks: WorkTask[];
  revenueEntries: RevenueEntry[];
  usdToVndRate: number;
  reminderLeadMinutes: number;
  onNavigate: (tab: NavSection) => void;
  onQuickRenewWeb: (service: WebService) => void;
  onMarkSocialPosted: (client: SocialClient) => Promise<void>;
  onUpdateSocialPrompts: (clientId: string, contentPrompts: ContentPromptItem[]) => Promise<void>;
  onSeedData: () => Promise<void>;
  seeding: boolean;
}

export function OverviewView({
  webServices,
  socialClients,
  tasks,
  revenueEntries,
  usdToVndRate,
  reminderLeadMinutes,
  onNavigate,
  onQuickRenewWeb,
  onMarkSocialPosted,
  onUpdateSocialPrompts,
  onSeedData,
  seeding,
}: Props) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [postingId, setPostingId] = useState<string | null>(null);
  const [promptClientId, setPromptClientId] = useState<string | null>(null);

  const isEmpty =
    webServices.length === 0 &&
    socialClients.length === 0 &&
    tasks.length === 0 &&
    revenueEntries.length === 0;

  const urgentWebServices = webServices
    .filter((s) => s.status !== 'suspended')
    .map((s) => ({ ...s, daysLeft: diffDaysFromToday(s.expiryDate) }))
    .filter((s) => s.daysLeft <= 7)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const upcomingSocialPosts = socialClients
    .filter((c) => c.status === 'active')
    .map((c) => ({
      ...c,
      daysLeft: diffDaysFromToday(c.nextPostDate),
      minutesLeft: diffMinutesUntilDateTime(c.nextPostDate, c.scheduleTime),
    }))
    .filter((c) => c.daysLeft <= 2)
    .sort((a, b) => a.minutesLeft - b.minutesLeft);

  const activeSocial = socialClients.filter((c) => c.status === 'active');
  const monthlyRecurringVnd = activeSocial.reduce(
    (sum, c) => sum + convertToVnd(c.monthlyFee, c.currency, usdToVndRate),
    0
  );
  const currentMonth = getCurrentMonthIso();
  const collectedThisMonthVnd = revenueEntries
    .filter((r) => r.billingMonth === currentMonth && r.status === 'paid')
    .reduce((sum, r) => sum + convertToVnd(r.amount, r.currency, usdToVndRate), 0);

  const doneTasks = tasks.filter((t) => t.status === 'done').length;
  const avgTaskProgress =
    tasks.length > 0
      ? Math.round(tasks.reduce((sum, t) => sum + t.progressPercent, 0) / tasks.length)
      : 0;

  const recentMonths = getRecentMonthsList(6);
  const chartData = recentMonths.map((m) => {
    const entries = revenueEntries.filter((r) => r.billingMonth === m);
    const paidVnd = entries
      .filter((r) => r.status === 'paid')
      .reduce((s, r) => s + convertToVnd(r.amount, r.currency, usdToVndRate), 0);
    const pendingVnd = entries
      .filter((r) => r.status !== 'paid')
      .reduce((s, r) => s + convertToVnd(r.amount, r.currency, usdToVndRate), 0);
    return { month: m, label: m.slice(5) + '/' + m.slice(2, 4), paidVnd, pendingVnd, total: paidVnd + pendingVnd };
  });
  const maxChartVnd = Math.max(1, ...chartData.map((d) => d.total));

  const promptModalClient = socialClients.find((c) => c.id === promptClientId) || null;

  const handleCopyReminder = async (client: SocialClient) => {
    const pageLabel = client.facebookPageName || client.instagramHandle || client.clientName;
    const text = `Hi ${client.clientName}, your weekly social post for ${pageLabel} is scheduled for ${formatDateVi(client.nextPostDate)} at ${client.scheduleTime} (${client.timezone}). Please let us know if you have any updates!`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(client.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCompletePost = async (client: SocialClient) => {
    setPostingId(client.id);
    try {
      await onMarkSocialPosted(client);
    } finally {
      setPostingId(null);
    }
  };

  if (isEmpty) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-10 text-center max-w-2xl mx-auto my-4 sm:my-8">
        <h2 className="text-xl font-semibold text-slate-900 mb-2">
          Chào mừng bạn đến với PulseDesk
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Bạn chưa có khách hàng nào. Hãy thêm khách hàng Website / Social đầu tiên hoặc nạp bộ dữ liệu mẫu để xem ngay cảnh báo gia hạn trước 7 ngày, gói Combo Đăng bài + Ads, và bộ 2–3 Prompt tạo content cho từng page.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSeedData}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${seeding ? 'animate-spin' : ''}`} />
            {seeding ? 'Đang khởi tạo...' : 'Nạp dữ liệu mẫu để trải nghiệm'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('web')}
            className="px-4 py-2.5 bg-white text-slate-700 border border-slate-200 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            Thêm khách Website thủ công
          </button>
          <button
            type="button"
            onClick={() => onNavigate('social')}
            className="px-4 py-2.5 bg-white text-slate-700 border border-slate-200 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            Thêm khách Social quốc tế
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-2">Hosting &amp; Tên miền</p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {webServices.length}
            </span>
            <span
              className={`text-xs font-medium font-mono tabular-nums ${
                urgentWebServices.length > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {urgentWebServices.length > 0
                ? `${urgentWebServices.length} sắp/quá hạn`
                : 'Tất cả an toàn'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Cảnh báo tự động trước 7 ngày hết hạn
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-2">Khách Social quốc tế</p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {activeSocial.length}
            </span>
            <span className="text-xs font-medium text-blue-700 font-mono tabular-nums">
              {activeSocial.filter((c) => c.servicePackage === 'combo_post_ads').length} Combo Ads
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {upcomingSocialPosts.length} lịch cần đăng · Có sẵn prompt từng page
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-2">
            Doanh thu định kỳ (MRR Social)
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold text-slate-900 font-mono tabular-nums truncate">
              {formatCurrency(monthlyRecurringVnd, 'VND')}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            Đã thu {formatMonthVi(currentMonth)}: {formatCurrency(collectedThisMonthVnd, 'VND')}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-2">Tiến độ công việc</p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {avgTaskProgress}%
            </span>
            <span className="text-xs font-medium text-slate-600 font-mono tabular-nums">
              {doneTasks}/{tasks.length} hoàn thành
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all duration-200"
              style={{ width: `${avgTaskProgress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Priority Action Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left: Hosting & Domain 7-Day Warnings */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Cảnh báo hết hạn Hosting &amp; Tên miền (≤ 7 ngày)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('web')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Xem tất cả
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentWebServices.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-800">
                Không có dịch vụ nào sắp hết hạn trong 7 ngày tới
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Hệ thống sẽ tự động cảnh báo tại đây ngay khi có hosting hoặc tên miền còn ≤ 7 ngày.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {urgentWebServices.map((s) => {
                const isOverdue = s.daysLeft < 0;
                return (
                  <div
                    key={s.id}
                    className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {s.domainName}
                        </span>
                        <span
                          className={`text-xs font-medium font-mono tabular-nums shrink-0 ${
                            isOverdue ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {isOverdue
                            ? `Quá hạn ${Math.abs(s.daysLeft)} ngày`
                            : s.daysLeft === 0
                            ? 'Hết hạn hôm nay'
                            : `Còn ${s.daysLeft} ngày`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {s.clientName} · {s.packageName} · Hết hạn {formatDateVi(s.expiryDate)} ·{' '}
                        <span className="font-mono tabular-nums text-slate-700">
                          {formatCurrency(s.renewalFee, s.currency)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickRenewWeb(s)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Gia hạn ngay
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Automated Weekly Post Reminder Queue */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <BellRing className="w-4 h-4 text-blue-700 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Nhắc lịch đăng bài tự động (Tuần này)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('social')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Quản lý Page
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingSocialPosts.length === 0 ? (
            <div className="p-8 text-center">
              <Clock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-800">
                Chưa có bài đăng nào đến hạn trong 48 giờ tới
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Nhắc lịch tự động đang bật (nhắc trước {reminderLeadMinutes} phút).
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingSocialPosts.map((c) => {
                const isDueNow = c.minutesLeft <= reminderLeadMinutes;
                const isOverdue = c.minutesLeft < 0;
                const pageInfo = [c.facebookPageName, c.instagramHandle].filter(Boolean).join(' · ');
                return (
                  <div
                    key={c.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {c.clientName}
                        </span>
                        <span
                          className={`text-xs font-medium font-mono tabular-nums shrink-0 ${
                            isOverdue
                              ? 'text-red-700'
                              : isDueNow
                              ? 'text-amber-700'
                              : 'text-blue-700'
                          }`}
                        >
                          {isOverdue
                            ? 'Trễ giờ hẹn'
                            : c.daysLeft === 0
                            ? `Hôm nay ${c.scheduleTime}`
                            : `Còn ${c.daysLeft} ngày (${c.scheduleTime})`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {pageInfo || c.platform} · {SERVICE_PACKAGE_LABEL[c.servicePackage]} · Giờ khách:{' '}
                        <span className="font-mono tabular-nums">
                          {getClientLocalTime(c.timezone)}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPromptClientId(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-700" />
                        Prompts ({c.contentPrompts?.length ?? 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyReminder(c)}
                        title="Sao chép mẫu nhắc khách hàng tiếng Anh"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedId === c.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                            Đã chép
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Mẫu tin
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={postingId === c.id}
                        onClick={() => handleCompletePost(c)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {postingId === c.id ? '...' : 'Đã đăng'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row: Revenue Chart + Weekly Mon-Sun Posting Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 mb-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Doanh thu định kỳ 6 tháng gần nhất (quy đổi VND)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bao gồm phí quản lý Fanpage/IG, Combo Ads và gia hạn Hosting/Tên miền
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0">
              <span>Đã thu (Xanh dương)</span>
              <span aria-hidden="true">·</span>
              <span>Chờ thu (Xám nhạt)</span>
            </div>
          </div>

          <div className="h-52 flex items-end gap-3 pt-4 border-b border-slate-200">
            {chartData.map((d) => {
              const paidPct = Math.round((d.paidVnd / maxChartVnd) * 100);
              const pendingPct = Math.round((d.pendingVnd / maxChartVnd) * 100);
              return (
                <div key={d.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full max-w-[44px] flex flex-col justify-end h-40 gap-0.5">
                    {pendingPct > 0 && (
                      <div
                        title={`Chờ thu: ${formatCurrency(d.pendingVnd, 'VND')}`}
                        className="w-full bg-slate-300 rounded-t-sm transition-all duration-200"
                        style={{ height: `${Math.max(4, pendingPct)}%` }}
                      />
                    )}
                    {paidPct > 0 && (
                      <div
                        title={`Đã thu: ${formatCurrency(d.paidVnd, 'VND')}`}
                        className="w-full bg-blue-700 rounded-t-sm transition-all duration-200"
                        style={{ height: `${Math.max(4, paidPct)}%` }}
                      />
                    )}
                    {d.total === 0 && <div className="w-full h-1 bg-slate-100 rounded-sm" />}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-3 pt-2">
            {chartData.map((d) => (
              <div key={d.month} className="flex-1 text-center">
                <p className="text-xs font-mono tabular-nums text-slate-600">{d.label}</p>
                <p className="text-[11px] font-mono tabular-nums text-slate-400 truncate">
                  {d.total > 0 ? `${Math.round(d.total / 1000000)}M` : '0'}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Phân bổ lịch đăng bài trong tuần
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Mỗi khách hàng 1 tuần/lần (Thứ 2 → Chủ nhật)
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {ORDERED_DAYS_MON_SUN.map((dayIdx) => {
              const dayClients = activeSocial.filter((c) => c.scheduleDayOfWeek === dayIdx);
              return (
                <div key={dayIdx} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-700 w-20 shrink-0">
                    {DAY_OF_WEEK_VI[dayIdx]}
                  </span>
                  <div className="flex-1 min-w-0 text-xs text-slate-600 truncate">
                    {dayClients.length === 0 ? (
                      <span className="text-slate-400">Trống</span>
                    ) : (
                      dayClients
                        .map((c) => `${c.clientName} (${c.scheduleTime})`)
                        .join(' · ')
                    )}
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                    {dayClients.length}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Quick Prompts Modal */}
      <PagePromptsModal
        client={promptModalClient}
        onClose={() => setPromptClientId(null)}
        onSavePrompts={onUpdateSocialPrompts}
      />
    </div>
  );
}
