import { Check, Copy, FileText, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ContentPromptItem, SERVICE_PACKAGE_LABEL, SocialClient } from '../types';

interface Props {
  client: SocialClient | null;
  onClose: () => void;
  onSavePrompts: (clientId: string, prompts: ContentPromptItem[]) => Promise<void>;
}

export function PagePromptsModal({ client, onClose, onSavePrompts }: Props) {
  const [prompts, setPrompts] = useState<ContentPromptItem[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [editingMode, setEditingMode] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (client) {
      const initial =
        client.contentPrompts && client.contentPrompts.length > 0
          ? client.contentPrompts
          : [
              { title: 'Prompt 1 · Giới thiệu sản phẩm / dịch vụ', prompt: '' },
              { title: 'Prompt 2 · Chia sẻ giá trị / Review', prompt: '' },
              { title: 'Prompt 3 · Ưu đãi / Kêu gọi đặt lịch', prompt: '' },
            ];
      setPrompts(initial);
      setEditingMode(client.contentPrompts.length === 0);
      setCopiedIdx(null);
    }
  }, [client]);

  if (!client) return null;

  const pageName = [client.facebookPageName, client.instagramHandle].filter(Boolean).join(' · ');

  const handleCopy = async (text: string, idx: number) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Ignore clipboard fallback
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleaned = prompts
        .filter((p) => p.title.trim() || p.prompt.trim())
        .slice(0, 5)
        .map((p, i) => ({
          title: p.title.trim() || `Prompt ${i + 1}`,
          prompt: p.prompt.trim(),
        }));
      await onSavePrompts(client.id, cleaned);
      setEditingMode(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden my-8">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              Bộ Prompt Content — {client.clientName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {pageName || client.platform} · {SERVICE_PACKAGE_LABEL[client.servicePackage]}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!editingMode && (
              <button
                type="button"
                onClick={() => setEditingMode(true)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Chỉnh sửa Prompt
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {!editingMode ? (
            prompts.length === 0 ? (
              <div className="py-8 text-center">
                <FileText className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-800">
                  Page này chưa có mẫu Prompt tạo content
                </p>
                <button
                  type="button"
                  onClick={() => setEditingMode(true)}
                  className="mt-3 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  Thêm 2–3 Prompt ngay
                </button>
              </div>
            ) : (
              prompts.map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-900">
                      0{idx + 1}. {item.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.prompt, idx)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          Đã chép
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Sao chép Prompt
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {item.prompt || 'Chưa có nội dung prompt.'}
                  </p>
                </div>
              ))
            )
          ) : (
            <div className="space-y-4">
              {prompts.map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={item.title}
                      onChange={(e) => {
                        const copy = [...prompts];
                        copy[idx] = { ...copy[idx], title: e.target.value };
                        setPrompts(copy);
                      }}
                      placeholder={`Tên chủ đề Prompt ${idx + 1}...`}
                      className="flex-1 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md"
                    />
                    {prompts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPrompts(prompts.filter((_, i) => i !== idx))}
                        aria-label="Xóa prompt"
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={item.prompt}
                    onChange={(e) => {
                      const copy = [...prompts];
                      copy[idx] = { ...copy[idx], prompt: e.target.value };
                      setPrompts(copy);
                    }}
                    placeholder="Nhập câu lệnh / hướng dẫn viết bài cho dạng content này..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md leading-relaxed"
                  />
                </div>
              ))}

              {prompts.length < 5 && (
                <button
                  type="button"
                  onClick={() =>
                    setPrompts([
                      ...prompts,
                      { title: `Prompt ${prompts.length + 1}`, prompt: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm Prompt ({prompts.length}/5)
                </button>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
          {editingMode ? (
            <>
              <button
                type="button"
                onClick={() => setEditingMode(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Đang lưu...' : 'Lưu bộ Prompt'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
