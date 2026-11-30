import {
  AlertTriangle,
  Check,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DEFAULT_HOSTING_PACKAGES,
  PaymentStatus,
  WebCurrency,
  WebService,
  WebServiceStatus,
  WebServiceType,
} from '../types';
import {
  addMonthsToIso,
  diffDaysFromToday,
  formatCurrency,
  formatDateVi,
  getTodayIso,
} from '../utils/dateAndCurrency';

interface Props {
  services: WebService[];
  onCreate: (input: Omit<WebService, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, input: Omit<WebService, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onRenew: (
    service: WebService,
    addMonths: number,
    logRevenue: boolean,
    paymentStatus: PaymentStatus
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  renewTarget: WebService | null;
  onClearRenewTarget: () => void;
}

type FilterMode = 'all' | 'warning_7d' | 'expired' | 'safe';

const SERVICE_TYPE_LABEL: Record<WebServiceType, string> = {
  hosting: 'Hosting',
  domain: 'Tên miền',
  combo: 'Hosting + Domain',
};

export function WebServicesView({
  services,
  onCreate,
  onUpdate,
  onRenew,
  onDelete,
  renewTarget,
  onClearRenewTarget,
}: Props) {
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WebService | null>(null);
  const [localRenewTarget, setLocalRenewTarget] = useState<WebService | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const today = getTodayIso();
  const [clientName, setClientName] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [domainName, setDomainName] = useState('');
  const [serviceType, setServiceType] = useState<WebServiceType>('combo');
  const [packageName, setPackageName] = useState(DEFAULT_HOSTING_PACKAGES[0]);
  const [registrationDate, setRegistrationDate] = useState(today);
  const [durationMonths, setDurationMonths] = useState(12);
  const [expiryDate, setExpiryDate] = useState(addMonthsToIso(today, 12));
  const [renewalFee, setRenewalFee] = useState(2500000);
  const [currency, setCurrency] = useState<WebCurrency>('VND');
  const [status, setStatus] = useState<WebServiceStatus>('active');
  const [notes, setNotes] = useState('');

  // Renew modal states
  const [renewMonths, setRenewMonths] = useState(12);
  const [logRevenue, setLogRevenue] = useState(true);
  const [renewPaymentStatus, setRenewPaymentStatus] = useState<PaymentStatus>('paid');

  const activeRenewTarget = renewTarget || localRenewTarget;

  const enriched = useMemo(() => {
    return services
      .map((s) => ({
        ...s,
        daysLeft: diffDaysFromToday(s.expiryDate),
      }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [services]);

  const counts = useMemo(() => {
    const warning7d = enriched.filter((s) => s.daysLeft >= 0 && s.daysLeft <= 7).length;
    const expired = enriched.filter((s) => s.daysLeft < 0).length;
    const safe = enriched.filter((s) => s.daysLeft > 7).length;
    return { all: enriched.length, warning7d, expired, safe };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((s) => {
      if (filterMode === 'warning_7d' && !(s.daysLeft >= 0 && s.daysLeft <= 7)) return false;
      if (filterMode === 'expired' && !(s.daysLeft < 0)) return false;
      if (filterMode === 'safe' && !(s.daysLeft > 7)) return false;
      if (!q) return true;
      return (
        s.clientName.toLowerCase().includes(q) ||
        s.domainName.toLowerCase().includes(q) ||
        s.packageName.toLowerCase().includes(q)
      );
    });
  }, [enriched, filterMode, search]);

  const openCreateModal = () => {
    setEditing(null);
    setClientName('');
    setClientContact('');
    setDomainName('');
    setServiceType('combo');
    setPackageName(DEFAULT_HOSTING_PACKAGES[0]);
    setRegistrationDate(today);
    setDurationMonths(12);
    setExpiryDate(addMonthsToIso(today, 12));
    setRenewalFee(2500000);
    setCurrency('VND');
    setStatus('active');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (s: WebService) => {
    setEditing(s);
    setClientName(s.clientName);
    setClientContact(s.clientContact);
    setDomainName(s.domainName);
    setServiceType(s.serviceType);
    setPackageName(s.packageName);
    setRegistrationDate(s.registrationDate);
    setDurationMonths(s.durationMonths);
    setExpiryDate(s.expiryDate);
    setRenewalFee(s.renewalFee);
    setCurrency(s.currency);
    setStatus(s.status);
    setNotes(s.notes);
    setModalOpen(true);
  };

  const handleRegOrDurationChange = (nextReg: string, nextMonths: number) => {
    setRegistrationDate(nextReg);
    setDurationMonths(nextMonths);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextReg) && nextMonths >= 1) {
      setExpiryDate(addMonthsToIso(nextReg, nextMonths));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !domainName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        clientName: clientName.trim(),
        clientContact: clientContact.trim(),
        domainName: domainName.trim(),
        serviceType,
        packageName: packageName.trim() || 'Gói tiêu chuẩn',
        registrationDate,
        durationMonths: Number(durationMonths) || 12,
        expiryDate,
        renewalFee: Number(renewalFee) || 0,
        currency,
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

  const handleConfirmRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRenewTarget) return;
    setSaving(true);
    try {
      await onRenew(activeRenewTarget, renewMonths, logRevenue, renewPaymentStatus);
      setLocalRenewTarget(null);
      onClearRenewTarget();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filterMode === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tất cả ({counts.all})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('warning_7d')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filterMode === 'warning_7d'
                ? 'bg-white text-amber-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cảnh báo ≤ 7 ngày ({counts.warning7d})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('expired')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filterMode === 'expired'
                ? 'bg-white text-red-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Quá hạn ({counts.expired})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('safe')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filterMode === 'safe'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Còn hạn dài ({counts.safe})
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên miền, khách hàng, gói..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm dịch vụ Web
          </button>
        </div>
      </div>

      {/* Warning Notice Banner when <= 7 day expirations exist */}
      {counts.warning7d + counts.expired > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Có <strong className="font-mono tabular-nums">{counts.warning7d}</strong> gói sắp hết hạn trong vòng 1 tuần tới và{' '}
              <strong className="font-mono tabular-nums">{counts.expired}</strong> gói đã quá hạn cần xử lý gia hạn ngay.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFilterMode('warning_7d')}
            className="text-xs font-medium text-amber-900 underline underline-offset-4 hover:text-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lọc các gói ≤ 7 ngày
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-800 mb-1">
              Không tìm thấy dịch vụ hosting hoặc tên miền phù hợp
            </p>
            <p className="text-xs text-slate-500 mb-5">
              Thêm khách hàng website mới để bắt đầu theo dõi ngày hết hạn và nhận cảnh báo trước 7 ngày.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Thêm dịch vụ đầu tiên
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((s) => {
                const isExpired = s.daysLeft < 0;
                const isWarning = s.daysLeft >= 0 && s.daysLeft <= 7;
                return (
                  <div key={s.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {s.domainName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {s.clientName}
                          {s.clientContact ? ` · ${s.clientContact}` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold font-mono tabular-nums shrink-0 ${
                          isExpired
                            ? 'text-red-700'
                            : isWarning
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {isExpired
                          ? `Quá hạn ${Math.abs(s.daysLeft)}n`
                          : isWarning
                          ? s.daysLeft === 0
                            ? 'Hết hạn hôm nay'
                            : `Còn ${s.daysLeft}n`
                          : `Còn ${s.daysLeft}n`}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <p>
                        {s.packageName} · {SERVICE_TYPE_LABEL[s.serviceType]}
                      </p>
                      <p className="font-mono tabular-nums text-slate-500">
                        {formatDateVi(s.registrationDate)} → {formatDateVi(s.expiryDate)} ({s.durationMonths} tháng)
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {formatCurrency(s.renewalFee, s.currency)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRenewMonths(s.durationMonths || 12);
                            setLogRevenue(true);
                            setRenewPaymentStatus('paid');
                            setLocalRenewTarget(s);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg active:bg-blue-100 whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Gia hạn
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          aria-label="Sửa"
                          className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(s.id)}
                          aria-label="Xóa"
                          className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 border border-slate-200 rounded-lg hover:text-red-700 hover:bg-red-50 cursor-pointer"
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
                    <th className="py-3 px-4">Khách hàng &amp; Tên miền</th>
                    <th className="py-3 px-4">Dịch vụ &amp; Gói gia hạn</th>
                    <th className="py-3 px-4">Thời hạn đăng ký</th>
                    <th className="py-3 px-4">Ngày hết hạn</th>
                    <th className="py-3 px-4">Thời hạn còn lại</th>
                    <th className="py-3 px-4 text-right">Phí gia hạn</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((s) => {
                    const isExpired = s.daysLeft < 0;
                    const isWarning = s.daysLeft >= 0 && s.daysLeft <= 7;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-slate-900">{s.domainName}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {s.clientName}
                            {s.clientContact ? ` · ${s.clientContact}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-slate-800">{s.packageName}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {SERVICE_TYPE_LABEL[s.serviceType]}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 font-mono tabular-nums">
                          <div>{formatDateVi(s.registrationDate)}</div>
                          <div className="text-slate-400">{s.durationMonths} tháng</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-800">
                          {formatDateVi(s.expiryDate)}
                        </td>
                        <td className="py-3.5 px-4">
                          {isExpired ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 font-mono tabular-nums">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              Quá hạn {Math.abs(s.daysLeft)} ngày
                            </span>
                          ) : isWarning ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 font-mono tabular-nums">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {s.daysLeft === 0 ? 'Hết hạn hôm nay' : `Cảnh báo: Còn ${s.daysLeft} ngày`}
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-emerald-700 font-mono tabular-nums">
                              Còn {s.daysLeft} ngày
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatCurrency(s.renewalFee, s.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRenewMonths(s.durationMonths || 12);
                                setLogRevenue(true);
                                setRenewPaymentStatus('paid');
                                setLocalRenewTarget(s);
                              }}
                              title="Gia hạn gói"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Gia hạn
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(s)}
                              aria-label="Sửa"
                              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(s.id)}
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
          </>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Chỉnh sửa dịch vụ Website' : 'Thêm dịch vụ Hosting / Tên miền'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tên khách hàng *
                  </label>
                  <input
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="VD: Công ty Nội thất Hoàng Gia"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Liên hệ (SĐT / Email)
                  </label>
                  <input
                    value={clientContact}
                    onChange={(e) => setClientContact(e.target.value)}
                    placeholder="VD: 0909 123 456 · client@domain.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tên miền / Website *
                  </label>
                  <input
                    required
                    value={domainName}
                    onChange={(e) => setDomainName(e.target.value)}
                    placeholder="VD: example.vn"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Loại dịch vụ
                  </label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value as WebServiceType)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="combo">Combo Hosting + Tên miền</option>
                    <option value="hosting">Gia hạn Hosting / VPS</option>
                    <option value="domain">Gia hạn Tên miền</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Gói gia hạn của tôi *
                </label>
                <input
                  required
                  list="hosting-packages"
                  value={packageName}
                  onChange={(e) => setPackageName(e.target.value)}
                  placeholder="Chọn hoặc nhập tên gói gia hạn..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <datalist id="hosting-packages">
                  {DEFAULT_HOSTING_PACKAGES.map((pkg) => (
                    <option key={pkg} value={pkg} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ngày đăng ký / Gia hạn
                  </label>
                  <input
                    type="date"
                    required
                    value={registrationDate}
                    onChange={(e) => handleRegOrDurationChange(e.target.value, durationMonths)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Thời hạn (Tháng)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    required
                    value={durationMonths}
                    onChange={(e) => handleRegOrDurationChange(registrationDate, Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ngày hết hạn
                  </label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phí gia hạn
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={renewalFee}
                    onChange={(e) => setRenewalFee(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tiền tệ
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as WebCurrency)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="VND">VND (₫)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú kỹ thuật / Thanh toán
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Thông tin nhà cung cấp, lưu ý gia hạn..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
                  {saving ? 'Đang lưu...' : editing ? 'Cập nhật' : 'Lưu dịch vụ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Renew Modal */}
      {activeRenewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Xác nhận gia hạn gói dịch vụ
              </h2>
              <button
                type="button"
                onClick={() => {
                  setLocalRenewTarget(null);
                  onClearRenewTarget();
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRenew} className="p-6 space-y-4">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                <p className="font-semibold text-slate-900 text-sm">{activeRenewTarget.domainName}</p>
                <p className="text-slate-600">
                  {activeRenewTarget.clientName} · {activeRenewTarget.packageName}
                </p>
                <p className="text-slate-500 font-mono tabular-nums">
                  Hạn hiện tại: {formatDateVi(activeRenewTarget.expiryDate)} → Phí:{' '}
                  {formatCurrency(activeRenewTarget.renewalFee, activeRenewTarget.currency)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Gia hạn thêm
                </label>
                <select
                  value={renewMonths}
                  onChange={(e) => setRenewMonths(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value={6}>+6 tháng</option>
                  <option value={12}>+12 tháng (1 năm)</option>
                  <option value={24}>+24 tháng (2 năm)</option>
                  <option value={36}>+36 tháng (3 năm)</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={logRevenue}
                  onChange={(e) => setLogRevenue(e.target.checked)}
                  className="w-4 h-4 accent-blue-700"
                />
                Tự động ghi nhận vào Doanh thu định kỳ
              </label>

              {logRevenue && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Trạng thái thanh toán
                  </label>
                  <select
                    value={renewPaymentStatus}
                    onChange={(e) => setRenewPaymentStatus(e.target.value as PaymentStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="paid">Đã thu tiền ngay</option>
                    <option value="pending">Chờ khách thanh toán</option>
                  </select>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLocalRenewTarget(null);
                    onClearRenewTarget();
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  {saving ? 'Đang gia hạn...' : 'Xác nhận gia hạn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
