import { Check, Copy, Download, Link2, Upload, X } from 'lucide-react';
import { useState } from 'react';
import {
  RevenueEntry,
  SocialClient,
  WebService,
  WorkspacePreference,
  WorkTask,
} from '../types';
import {
  decodeSyncInput,
  encodeSyncCode,
  WorkspaceSyncSnapshot,
} from '../utils/syncTransfer';

interface Props {
  open: boolean;
  preference: WorkspacePreference | null;
  webServices: WebService[];
  socialClients: SocialClient[];
  tasks: WorkTask[];
  revenueEntries: RevenueEntry[];
  onClose: () => void;
  onImportSnapshot: (snapshot: WorkspaceSyncSnapshot, mode: 'replace' | 'merge') => void;
}

export function SyncTransferModal({
  open,
  preference,
  webServices,
  socialClients,
  tasks,
  revenueEntries,
  onClose,
  onImportSnapshot,
}: Props) {
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);
  const [generatedShareText, setGeneratedShareText] = useState('');
  const [importText, setImportText] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const totalCount =
    webServices.length + socialClients.length + tasks.length + revenueEntries.length;

  const buildSnapshot = (): WorkspaceSyncSnapshot => ({
    version: 1,
    exportedAt: new Date().toISOString(),
    preference: preference
      ? {
          usdToVndRate: preference.usdToVndRate,
          reminderLeadMinutes: preference.reminderLeadMinutes,
          browserNotificationsEnabled: preference.browserNotificationsEnabled,
          soundEnabled: preference.soundEnabled,
        }
      : undefined,
    webServices,
    socialClients,
    tasks,
    revenueEntries,
  });

  const handleCopySyncLink = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const code = await encodeSyncCode(buildSnapshot());
      const url = `${window.location.origin}${window.location.pathname}#sync=${encodeURIComponent(code)}`;
      setGeneratedShareText(url);
      try {
        await navigator.clipboard.writeText(url);
        setCopiedType('link');
        setStatusMessage(
          'Đã chép Link đồng bộ. Gửi link này qua Zalo/Messenger cho chính mình rồi bấm mở trên điện thoại!'
        );
        setTimeout(() => setCopiedType(null), 2500);
      } catch {
        setStatusMessage(
          'Đã tạo Link đồng bộ bên dưới — hãy chọn tất cả và chép để gửi sang điện thoại.'
        );
      }
    } catch {
      setErrorMessage('Không thể tạo link đồng bộ. Hãy dùng nút "Tải file .json".');
    } finally {
      setBusy(false);
    }
  };

  const handleCopySyncCode = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const code = await encodeSyncCode(buildSnapshot());
      setGeneratedShareText(code);
      try {
        await navigator.clipboard.writeText(code);
        setCopiedType('code');
        setStatusMessage(
          'Đã chép Mã đồng bộ. Dán mã này vào mục "Nhận dữ liệu" trên điện thoại để cập nhật toàn bộ danh sách.'
        );
        setTimeout(() => setCopiedType(null), 2500);
      } catch {
        setStatusMessage(
          'Đã tạo Mã đồng bộ bên dưới — hãy chọn tất cả và chép để dán sang điện thoại.'
        );
      }
    } catch {
      setErrorMessage('Không thể tạo mã đồng bộ. Hãy dùng nút "Tải file .json".');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadJson = () => {
    setErrorMessage(null);
    const snapshot = buildSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulsedesk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Đã tải file sao lưu dữ liệu (.json).');
  };

  const handleApplyImportText = async () => {
    if (!importText.trim()) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const snapshot = await decodeSyncInput(importText);
      onImportSnapshot(snapshot, importMode);
      setImportText('');
      const count =
        snapshot.webServices.length +
        snapshot.socialClients.length +
        snapshot.tasks.length +
        snapshot.revenueEntries.length;
      setStatusMessage(`Đã đồng bộ thành công ${count} mục vào thiết bị này.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể đọc dữ liệu đồng bộ.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const text = await file.text();
      const snapshot = await decodeSyncInput(text);
      onImportSnapshot(snapshot, importMode);
      const count =
        snapshot.webServices.length +
        snapshot.socialClients.length +
        snapshot.tasks.length +
        snapshot.revenueEntries.length;
      setStatusMessage(`Đã nạp ${count} mục từ file ${file.name}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'File sao lưu không hợp lệ.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
          <h2 className="text-base font-semibold text-slate-900">
            Đồng bộ dữ liệu Máy tính ↔ Điện thoại
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          <p className="text-xs text-slate-600 leading-relaxed">
            Mọi dữ liệu bạn nhập đều tự động lưu trên máy hiện tại (không cần đăng nhập). Hiện tại máy này đang có{' '}
            <strong className="font-mono text-slate-900">{totalCount}</strong> mục (
            {webServices.length} Web/Hosting · {socialClients.length} Social · {tasks.length} Việc ·{' '}
            {revenueEntries.length} Doanh thu).
          </p>

          {/* Step 1: Send from this device */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                1. Chuyển dữ liệu từ máy này sang thiết bị khác
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Cách nhanh nhất: Bấm <strong>Chép Link mở trên ĐT</strong>, gửi qua Zalo cho chính bạn rồi bấm mở trên điện thoại — dữ liệu tự động nạp ngay.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || totalCount === 0}
                onClick={handleCopySyncLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Đã chép Link đồng bộ
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    Chép Link mở trên ĐT
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={busy || totalCount === 0}
                onClick={handleCopySyncCode}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {copiedType === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Đã chép Mã
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Sao chép Mã
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={totalCount === 0}
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Tải file .json
              </button>
            </div>

            {generatedShareText && (
              <textarea
                readOnly
                rows={2}
                value={generatedShareText}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full px-3 py-2 text-[11px] font-mono bg-white border border-slate-300 rounded-lg text-slate-700"
              />
            )}
          </div>

          {/* Step 2: Receive on this device */}
          <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                2. Nhận dữ liệu từ máy tính vào thiết bị này
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Dán Link đồng bộ / Mã đồng bộ đã sao chép từ máy tính, hoặc chọn file <code>.json</code> đã tải.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="syncMode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="accent-blue-700"
                />
                Cập nhật giống hệt máy gửi
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="syncMode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="accent-blue-700"
                />
                Gộp thêm (giữ lại dữ liệu cũ)
              </label>
            </div>

            <textarea
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Dán Link đồng bộ hoặc Mã PDZ1:... / PD1:... vào đây"
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Chọn file .json
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                disabled={busy || !importText.trim()}
                onClick={handleApplyImportText}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Nhận dữ liệu vào máy này
              </button>
            </div>
          </div>

          {statusMessage && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              {statusMessage}
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
