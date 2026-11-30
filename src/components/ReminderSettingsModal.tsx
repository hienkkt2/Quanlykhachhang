import { Bell, Check, Cloud, LogOut, Volume2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { WorkspacePreference } from '../types';
import { playReminderChime } from '../utils/dateAndCurrency';

interface Props {
  open: boolean;
  preference: WorkspacePreference | null;
  cloudUserEmail: string | null;
  connectingCloud: boolean;
  onConnectCloud: () => Promise<void>;
  onDisconnectCloud: () => Promise<void>;
  onClose: () => void;
  onSave: (patch: {
    usdToVndRate: number;
    reminderLeadMinutes: number;
    browserNotificationsEnabled: boolean;
    soundEnabled: boolean;
  }) => Promise<void>;
}

export function ReminderSettingsModal({
  open,
  preference,
  cloudUserEmail,
  connectingCloud,
  onConnectCloud,
  onDisconnectCloud,
  onClose,
  onSave,
}: Props) {
  const [usdToVndRate, setUsdToVndRate] = useState(preference?.usdToVndRate ?? 25400);
  const [reminderLeadMinutes, setReminderLeadMinutes] = useState(
    preference?.reminderLeadMinutes ?? 120
  );
  const [browserNotificationsEnabled, setBrowserNotificationsEnabled] = useState(
    preference?.browserNotificationsEnabled ?? false
  );
  const [soundEnabled, setSoundEnabled] = useState(preference?.soundEnabled ?? true);
  const [permissionState, setPermissionState] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsdToVndRate(preference?.usdToVndRate ?? 25400);
    setReminderLeadMinutes(preference?.reminderLeadMinutes ?? 120);
    setBrowserNotificationsEnabled(preference?.browserNotificationsEnabled ?? false);
    setSoundEnabled(preference?.soundEnabled ?? true);
    setPermissionState(
      typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
    );
  }, [open, preference]);

  if (!open) return null;

  const handleRequestBrowserPermission = async () => {
    if (typeof Notification === 'undefined') {
      setPermissionState('unsupported');
      return;
    }
    const result = await Notification.requestPermission();
    setPermissionState(result);
    if (result === 'granted') {
      setBrowserNotificationsEnabled(true);
      new Notification('PulseDesk — Nhắc lịch tự động đã bật', {
        body: 'Bạn sẽ nhận thông báo khi đến hạn đăng bài Social hoặc Hosting/Tên miền còn ≤ 7 ngày.',
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        usdToVndRate: Number(usdToVndRate) || 25400,
        reminderLeadMinutes: Number(reminderLeadMinutes) || 120,
        browserNotificationsEnabled,
        soundEnabled,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
          <h2 className="text-base font-semibold text-slate-900">
            Cài đặt &amp; Nhắc lịch tự động
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Nhắc trước giờ đăng bài Social
            </label>
            <select
              value={reminderLeadMinutes}
              onChange={(e) => setReminderLeadMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value={15}>Trước 15 phút</option>
              <option value={60}>Trước 1 giờ</option>
              <option value={120}>Trước 2 giờ (Khuyên dùng)</option>
              <option value={360}>Trước 6 giờ</option>
              <option value={1440}>Trước 24 giờ (1 ngày)</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Hệ thống tự động quét lịch đăng bài hàng tuần mỗi 30 giây và đưa vào danh sách nhắc ưu tiên.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800">Thông báo trình duyệt (Push)</p>
                <p className="text-xs text-slate-500">
                  Trạng thái quyền:{' '}
                  <span className="font-mono">
                    {permissionState === 'granted'
                      ? 'Đã cấp quyền'
                      : permissionState === 'denied'
                      ? 'Bị chặn trong trình duyệt'
                      : permissionState === 'unsupported'
                      ? 'Không hỗ trợ'
                      : 'Chưa cấp quyền'}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {permissionState !== 'granted' && permissionState !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={handleRequestBrowserPermission}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    Cấp quyền
                  </button>
                )}
                <input
                  type="checkbox"
                  checked={browserNotificationsEnabled}
                  onChange={(e) => setBrowserNotificationsEnabled(e.target.checked)}
                  className="w-4 h-4 accent-blue-700 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800">Âm thanh chuông nhắc nhẹ</p>
                <p className="text-xs text-slate-500">
                  Phát âm thanh ngắn khi có bài đăng sắp đến giờ hẹn.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={playReminderChime}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Thử âm
                </button>
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => setSoundEnabled(e.target.checked)}
                  className="w-4 h-4 accent-blue-700 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Tỷ giá quy đổi USD → VND (báo cáo doanh thu)
            </label>
            <input
              type="number"
              min={1000}
              max={1000000}
              step={50}
              value={usdToVndRate}
              onChange={(e) => setUsdToVndRate(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          {/* Cross-Device Auto-Save Account Section */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <p className="text-sm font-medium text-slate-800">
              Xem chung dữ liệu giữa Máy tính &amp; Điện thoại
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Mọi thông tin bạn nhập đều <strong>tự động lưu ngay lập tức</strong>. Để máy tính và điện thoại tự động dùng chung dữ liệu mà không cần bấm đồng bộ thủ công, hãy liên kết cùng 1 tài khoản Google ở cả 2 thiết bị.
            </p>

            {cloudUserEmail ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-800">
                    Đang tự động lưu &amp; cập nhật qua Google
                  </p>
                  <p className="text-xs text-emerald-700 truncate">{cloudUserEmail}</p>
                </div>
                <button
                  type="button"
                  onClick={onDisconnectCloud}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Ngắt liên kết
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={connectingCloud}
                onClick={onConnectCloud}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                {connectingCloud
                  ? 'Đang liên kết...'
                  : 'Liên kết Google (tự động đồng bộ PC & Điện thoại)'}
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
