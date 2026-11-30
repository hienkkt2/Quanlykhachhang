import {
  Check,
  CheckCircle2,
  FilePlus2,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  PaymentStatus,
  RevenueEntry,
  RevenueSourceType,
  SocialClient,
  SocialCurrency,
  WebService,
} from '../types';
import {
  convertToVnd,
  formatCurrency,
  formatDateVi,
  formatMonthVi,
  getCurrentMonthIso,
  getTodayIso,
} from '../utils/dateAndCurrency';

interface Props {
  entries: RevenueEntry[];
  socialClients: SocialClient[];
  webServices: WebService[];
  usdToVndRate: number;
  onCreate: (input: Omit<RevenueEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, input: Omit<RevenueEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onMarkPaid: (id: string, status: PaymentStatus) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onGenerateMonthlyInvoices: (month: string) => Promise<number>;
}

const SOURCE_LABEL: Record<RevenueSourceType, string> = {
  social_monthly: 'Phí tháng Social',
  social_ads_combo: 'Combo Social + Chạy Ads',
  hosting_renewal: 'Gia hạn Hosting',
  domain_renewal: 'Gia hạn Tên miền',
  website_build: 'Thiết kế Website',
};

const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  paid: 'Đã thu',
  pending: 'Chờ thu',
  overdue: 'Quá hạn',
};

export function RevenueView({
  entries,
  socialClients,
  webServices,
  usdToVndRate,
  onCreate,
  onUpdate,
  onMarkPaid,
  onDelete,
  onGenerateMonthlyInvoices,
}: Props) {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthIso());
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RevenueEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [invoiceNotice, setInvoiceNotice] = useState<string | null>(null);

  // Form states
  const [clientName, setClientName] = useState('');
  const [sourceType, setSourceType] = useState<RevenueSourceType>('social_monthly');
  const [relatedId, setRelatedId] = useState('');
  const [amount, setAmount] = useState(300);
  const [currency, setCurrency] = useState<SocialCurrency>('USD');
  const [billingMonth, setBillingMonth] = useState(getCurrentMonthIso());
  const [paidDate, setPaidDate] = useState('');
  const [status, setStatus] = useState<PaymentStatus>('pending');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    return entries
      .filter((e) => {
        if (selectedMonth && e.billingMonth !== selectedMonth) return false;
        if (statusFilter !== 'all' && e.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => a.status.localeCompare(b.status));
  }, [entries, selectedMonth, statusFilter]);

  const totals = useMemo(() => {
    const monthItems = entries.filter((e) => !selectedMonth || e.billingMonth === selectedMonth);
    const paidVnd = monthItems
      .filter((e) => e.status === 'paid')
      .reduce((s, e) => s + convertToVnd(e.amount, e.currency, usdToVndRate), 0);
    const pendingVnd = monthItems
      .filter((e) => e.status === 'pending')
      .reduce((s, e) => s + convertToVnd(e.amount, e.currency, usdToVndRate), 0);
    const overdueVnd = monthItems
      .filter((e) => e.status === 'overdue')
      .reduce((s, e) => s + convertToVnd(e.amount, e.currency, usdToVndRate), 0);
    const mrrSocialVnd = socialClients
      .filter((c) => c.status === 'active')
      .reduce((s, c) => s + convertToVnd(c.monthlyFee, c.currency, usdToVndRate), 0);
    const renewalPipelineVnd = webServices
      .filter((w) => w.status !== 'suspended')
      .reduce((s, w) => s + convertToVnd(w.renewalFee, w.currency, usdToVndRate), 0);

    return { paidVnd, pendingVnd, overdueVnd, mrrSocialVnd, renewalPipelineVnd };
  }, [entries, selectedMonth, socialClients, webServices, usdToVndRate]);

  const openCreateModal = () => {
    setEditing(null);
    setClientName('');
    setSourceType('social_monthly');
    setRelatedId('');
    setAmount(300);
    setCurrency('USD');
    setBillingMonth(selectedMonth || getCurrentMonthIso());
    setPaidDate('');
    setStatus('pending');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (entry: RevenueEntry) => {
    setEditing(entry);
    setClientName(entry.clientName);
    setSourceType(entry.sourceType);
    setRelatedId(entry.relatedId);
    setAmount(entry.amount);
    setCurrency(entry.currency);
    setBillingMonth(entry.billingMonth);
    setPaidDate(entry.paidDate);
    setStatus(entry.status);
    setNotes(entry.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        clientName: clientName.trim(),
        sourceType,
        relatedId,
        amount: Number(amount) || 0,
        currency,
        billingMonth,
        paidDate: status === 'paid' ? paidDate || getTodayIso() : '',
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

  const handleGenerateInvoices = async () => {
    const month = selectedMonth || getCurrentMonthIso();
    setGenerating(true);
    setInvoiceNotice(null);
    try {
      const createdCount = await onGenerateMonthlyInvoices(month);
      setInvoiceNotice(
        createdCount > 0
          ? `Đã tạo ${createdCount} khoản thu tháng ${formatMonthVi(month)} từ danh sách khách Social.`
          : `Tất cả khách Social đang hoạt động đã có khoản thu trong ${formatMonthVi(month)}.`
      );
      setTimeout(() => setInvoiceNotice(null), 4000);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            Đã thu ({selectedMonth ? formatMonthVi(selectedMonth) : 'Tất cả'})
          </p>
          <p className="text-xl font-bold text-emerald-700 font-mono tabular-nums">
            {formatCurrency(totals.paidVnd, 'VND')}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">Chờ thu trong kỳ</p>
          <p className="text-xl font-bold text-amber-700 font-mono tabular-nums">
            {formatCurrency(totals.pendingVnd, 'VND')}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">Quá hạn thanh toán</p>
          <p className="text-xl font-bold text-red-700 font-mono tabular-nums">
            {formatCurrency(totals.overdueVnd, 'VND')}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            MRR Social + Quỹ gia hạn Web/năm
          </p>
          <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
            {formatCurrency(totals.mrrSocialVnd, 'VND')}/tháng
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            Hosting/Domain: {formatCurrency(totals.renewalPipelineVnd, 'VND')}/năm
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
          />
          {selectedMonth && (
            <button
              type="button"
              onClick={() => setSelectedMonth('')}
              className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
            >
              Xem mọi tháng
            </button>
          )}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full">
            {(['all', 'paid', 'pending', 'overdue'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'Tất cả' : PAYMENT_LABEL[st]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {socialClients.length > 0 && (
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateInvoices}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 text-blue-700" />
              {generating ? 'Đang tạo...' : 'Tạo kỳ thu tháng từ khách Social'}
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Ghi nhận doanh thu
          </button>
        </div>
      </div>

      {invoiceNotice && (
        <div className="bg-blue-50 border border-blue-200 text-blue-900 text-xs px-4 py-3 rounded-lg">
          {invoiceNotice}
        </div>
      )}

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Wallet className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 mb-1">
              Chưa có khoản doanh thu nào trong bộ lọc hiện tại
            </p>
            <p className="text-xs text-slate-500 mb-5">
              Nhấn &ldquo;Tạo kỳ thu tháng từ khách Social&rdquo; hoặc ghi nhận doanh thu gia hạn hosting/tên miền.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Thêm khoản thu
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((entry) => {
                const vndValue = convertToVnd(entry.amount, entry.currency, usdToVndRate);
                return (
                  <div key={entry.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {entry.clientName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {SOURCE_LABEL[entry.sourceType]} · {formatMonthVi(entry.billingMonth)}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          entry.status === 'paid'
                            ? 'text-emerald-700'
                            : entry.status === 'overdue'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {PAYMENT_LABEL[entry.status]}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                        {formatCurrency(entry.amount, entry.currency)}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        ≈ {formatCurrency(vndValue, 'VND')}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      {entry.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => onMarkPaid(entry.id, 'paid')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đã thu
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(entry)}
                        aria-label="Sửa"
                        className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(entry.id)}
                        aria-label="Xóa"
                        className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 border border-slate-200 rounded-lg hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
                    <th className="py-3 px-4">Khách hàng</th>
                    <th className="py-3 px-4">Nguồn thu</th>
                    <th className="py-3 px-4">Kỳ thanh toán</th>
                    <th className="py-3 px-4 text-right">Số tiền gốc</th>
                    <th className="py-3 px-4 text-right">Quy đổi VND</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((entry) => {
                    const vndValue = convertToVnd(entry.amount, entry.currency, usdToVndRate);
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-slate-900">{entry.clientName}</p>
                          {entry.notes && (
                            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">
                              {entry.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">
                          {SOURCE_LABEL[entry.sourceType]}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-700">
                          <div>{formatMonthVi(entry.billingMonth)}</div>
                          {entry.paidDate && (
                            <div className="text-slate-400">Thu ngày {formatDateVi(entry.paidDate)}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatCurrency(entry.amount, entry.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                          {formatCurrency(vndValue, 'VND')}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`text-xs font-medium ${
                              entry.status === 'paid'
                                ? 'text-emerald-700'
                                : entry.status === 'overdue'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {PAYMENT_LABEL[entry.status]}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {entry.status !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => onMarkPaid(entry.id, 'paid')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Đã thu
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(entry)}
                              aria-label="Sửa"
                              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(entry.id)}
                              aria-label="Xóa"
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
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
          </>
        )}
      </div>

      {/* Add/Edit Revenue Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Chỉnh sửa khoản doanh thu' : 'Ghi nhận doanh thu mới'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên khách hàng *
                </label>
                <input
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Tên khách hàng..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nguồn thu
                  </label>
                  <select
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value as RevenueSourceType)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="social_monthly">Phí tháng Social</option>
                    <option value="social_ads_combo">Combo Social + Chạy Ads</option>
                    <option value="hosting_renewal">Gia hạn Hosting</option>
                    <option value="domain_renewal">Gia hạn Tên miền</option>
                    <option value="website_build">Thiết kế Website</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tháng doanh thu
                  </label>
                  <input
                    type="month"
                    required
                    value={billingMonth}
                    onChange={(e) => setBillingMonth(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Số tiền *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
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
                    <option value="VND">VND</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="AUD">AUD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PaymentStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="paid">Đã thu</option>
                    <option value="pending">Chờ thu</option>
                    <option value="overdue">Quá hạn</option>
                  </select>
                </div>
                {status === 'paid' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Ngày thu tiền
                    </label>
                    <input
                      type="date"
                      value={paidDate || getTodayIso()}
                      onChange={(e) => setPaidDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                  {saving ? 'Đang lưu...' : editing ? 'Cập nhật' : 'Lưu khoản thu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
