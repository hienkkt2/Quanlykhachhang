import {
  CalendarPlus,
  Check,
  ClipboardCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  SocialClient,
  TaskCategory,
  TaskPriority,
  TaskStatus,
  WebService,
  WorkTask,
} from '../types';
import { diffDaysFromToday, formatDateVi, getTodayIso } from '../utils/dateAndCurrency';

interface Props {
  tasks: WorkTask[];
  webServices: WebService[];
  socialClients: SocialClient[];
  onCreate: (input: Omit<WorkTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, input: Omit<WorkTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateProgress: (id: string, status: TaskStatus, progressPercent: number) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'Chờ làm',
  in_progress: 'Đang làm',
  review: 'Chờ duyệt',
  done: 'Hoàn thành',
};

const CATEGORY_LABEL: Record<TaskCategory, string> = {
  website: 'Thiết kế Web',
  hosting_renewal: 'Gia hạn Hosting',
  domain_renewal: 'Gia hạn Tên miền',
  social_post: 'Đăng bài Social',
  other: 'Khác',
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

export function TasksView({
  tasks,
  webServices,
  socialClients,
  onCreate,
  onUpdate,
  onUpdateProgress,
  onDelete,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WorkTask | null>(null);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>('social_post');
  const [relatedId, setRelatedId] = useState('');
  const [relatedClientName, setRelatedClientName] = useState('');
  const [dueDate, setDueDate] = useState(getTodayIso());
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [progressPercent, setProgressPercent] = useState(0);
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.relatedClientName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [tasks, statusFilter, search]);

  const summary = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const avg =
      total > 0 ? Math.round(tasks.reduce((s, t) => s + t.progressPercent, 0) / total) : 0;
    return { total, done, avg };
  }, [tasks]);

  const clientOptions = useMemo(() => {
    const list: { id: string; name: string; type: TaskCategory }[] = [];
    socialClients.forEach((c) =>
      list.push({ id: c.id, name: `${c.clientName} (Social)`, type: 'social_post' })
    );
    webServices.forEach((w) =>
      list.push({
        id: w.id,
        name: `${w.clientName} (${w.domainName})`,
        type: w.serviceType === 'domain' ? 'domain_renewal' : 'hosting_renewal',
      })
    );
    return list;
  }, [socialClients, webServices]);

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setCategory('social_post');
    setRelatedId('');
    setRelatedClientName('');
    setDueDate(getTodayIso());
    setPriority('medium');
    setStatus('todo');
    setProgressPercent(0);
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (t: WorkTask) => {
    setEditing(t);
    setTitle(t.title);
    setCategory(t.category);
    setRelatedId(t.relatedId);
    setRelatedClientName(t.relatedClientName);
    setDueDate(t.dueDate);
    setPriority(t.priority);
    setStatus(t.status);
    setProgressPercent(t.progressPercent);
    setNotes(t.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const normalizedProgress = status === 'done' ? 100 : Number(progressPercent) || 0;
      const payload = {
        title: title.trim(),
        category,
        relatedId,
        relatedClientName: relatedClientName.trim(),
        dueDate,
        priority,
        status,
        progressPercent: normalizedProgress,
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

  const handleGenerateWeeklySocialTasks = async () => {
    setGenerating(true);
    try {
      const activeSocial = socialClients.filter((c) => c.status === 'active');
      const existingPairs = new Set(
        tasks
          .filter((t) => t.category === 'social_post' && t.status !== 'done')
          .map((t) => `${t.relatedId}:${t.dueDate}`)
      );

      for (const c of activeSocial) {
        const key = `${c.id}:${c.nextPostDate}`;
        if (!existingPairs.has(key)) {
          const page = c.facebookPageName || c.instagramHandle || c.clientName;
          await onCreate({
            title: `Lên bài tuần cho ${page} (${c.scheduleTime})`,
            category: 'social_post',
            relatedId: c.id,
            relatedClientName: c.clientName,
            dueDate: c.nextPostDate,
            priority: diffDaysFromToday(c.nextPostDate) <= 1 ? 'high' : 'medium',
            status: 'todo',
            progressPercent: 0,
            notes: `Lịch cố định ${c.country} (${c.timezone})`,
          });
        }
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(['all', 'todo', 'in_progress', 'review', 'done'] as const).map((st) => (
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
              {st === 'all' ? `Tất cả (${tasks.length})` : STATUS_LABEL[st]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm đầu việc, khách hàng..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
            />
          </div>
          {socialClients.length > 0 && (
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateWeeklySocialTasks}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4 text-blue-700" />
              {generating ? 'Đang tạo...' : 'Đồng bộ việc từ lịch Social'}
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm công việc
          </button>
        </div>
      </div>

      {/* Overall Progress Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-xs text-slate-600">
          Tiến độ chung: <strong className="font-mono tabular-nums text-slate-900">{summary.avg}%</strong> ·{' '}
          <span className="font-mono tabular-nums">
            {summary.done}/{summary.total} đầu việc đã hoàn thành
          </span>
        </div>
        <div className="w-full sm:w-64 h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-700 transition-all duration-200"
            style={{ width: `${summary.avg}%` }}
          />
        </div>
      </div>

      {/* Tasks Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <ClipboardCheck className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 mb-1">
              Chưa có công việc nào trong mục này
            </p>
            <p className="text-xs text-slate-500 mb-5">
              Tạo công việc mới hoặc đồng bộ tự động từ lịch đăng bài hàng tuần của khách Social.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tạo công việc đầu tiên
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((t) => {
                const daysLeft = diffDaysFromToday(t.dueDate);
                return (
                  <div key={t.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            t.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-900'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {t.relatedClientName || 'Nội bộ'} · {CATEGORY_LABEL[t.category]} · Ưu tiên{' '}
                          {PRIORITY_LABEL[t.priority]}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono tabular-nums shrink-0 ${
                          t.status === 'done'
                            ? 'text-slate-400'
                            : daysLeft < 0
                            ? 'text-red-700 font-medium'
                            : daysLeft <= 1
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-500'
                        }`}
                      >
                        {formatDateVi(t.dueDate)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={t.progressPercent}
                        onChange={(e) => {
                          const pct = Number(e.target.value);
                          const nextSt: TaskStatus =
                            pct === 100
                              ? 'done'
                              : pct >= 75
                              ? 'review'
                              : pct > 0
                              ? 'in_progress'
                              : 'todo';
                          onUpdateProgress(t.id, nextSt, pct);
                        }}
                        className="flex-1 accent-blue-700 cursor-pointer"
                      />
                      <span className="text-xs font-mono tabular-nums text-slate-700 w-10 text-right">
                        {t.progressPercent}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={t.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as TaskStatus;
                          const nextPct =
                            nextStatus === 'done'
                              ? 100
                              : nextStatus === 'review'
                              ? Math.max(75, t.progressPercent)
                              : nextStatus === 'in_progress'
                              ? Math.max(25, Math.min(80, t.progressPercent || 40))
                              : 0;
                          onUpdateProgress(t.id, nextStatus, nextPct);
                        }}
                        className={`text-xs font-medium px-2.5 py-2 min-h-[40px] rounded-lg border bg-white cursor-pointer ${
                          t.status === 'done'
                            ? 'text-emerald-700 border-emerald-200'
                            : t.status === 'review'
                            ? 'text-amber-700 border-amber-200'
                            : t.status === 'in_progress'
                            ? 'text-blue-700 border-blue-200'
                            : 'text-slate-700 border-slate-200'
                        }`}
                      >
                        <option value="todo">{STATUS_LABEL.todo}</option>
                        <option value="in_progress">{STATUS_LABEL.in_progress}</option>
                        <option value="review">{STATUS_LABEL.review}</option>
                        <option value="done">{STATUS_LABEL.done}</option>
                      </select>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          aria-label="Sửa"
                          className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(t.id)}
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
                    <th className="py-3 px-4">Công việc &amp; Khách hàng</th>
                    <th className="py-3 px-4">Phân loại</th>
                    <th className="py-3 px-4">Hạn chót</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4">Tiến độ (%)</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((t) => {
                    const daysLeft = diffDaysFromToday(t.dueDate);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 max-w-md">
                          <p
                            className={`font-medium ${
                              t.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-900'
                            }`}
                          >
                            {t.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {t.relatedClientName || 'Nội bộ'} · Ưu tiên {PRIORITY_LABEL[t.priority]}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          {CATEGORY_LABEL[t.category]}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums">
                          <div className="text-slate-800">{formatDateVi(t.dueDate)}</div>
                          {t.status !== 'done' && (
                            <div
                              className={
                                daysLeft < 0
                                  ? 'text-red-700'
                                  : daysLeft <= 1
                                  ? 'text-amber-700'
                                  : 'text-slate-400'
                              }
                            >
                              {daysLeft < 0
                                ? `Trễ ${Math.abs(daysLeft)} ngày`
                                : daysLeft === 0
                                ? 'Hôm nay'
                                : `Còn ${daysLeft} ngày`}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={t.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value as TaskStatus;
                              const nextPct =
                                nextStatus === 'done'
                                  ? 100
                                  : nextStatus === 'review'
                                  ? Math.max(75, t.progressPercent)
                                  : nextStatus === 'in_progress'
                                  ? Math.max(25, Math.min(80, t.progressPercent || 40))
                                  : 0;
                              onUpdateProgress(t.id, nextStatus, nextPct);
                            }}
                            className={`text-xs font-medium px-2 py-1 rounded-md border bg-white cursor-pointer ${
                              t.status === 'done'
                                ? 'text-emerald-700 border-emerald-200'
                                : t.status === 'review'
                                ? 'text-amber-700 border-amber-200'
                                : t.status === 'in_progress'
                                ? 'text-blue-700 border-blue-200'
                                : 'text-slate-700 border-slate-200'
                            }`}
                          >
                            <option value="todo">{STATUS_LABEL.todo}</option>
                            <option value="in_progress">{STATUS_LABEL.in_progress}</option>
                            <option value="review">{STATUS_LABEL.review}</option>
                            <option value="done">{STATUS_LABEL.done}</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5 w-36">
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={t.progressPercent}
                              onChange={(e) => {
                                const pct = Number(e.target.value);
                                const nextSt: TaskStatus =
                                  pct === 100
                                    ? 'done'
                                    : pct >= 75
                                    ? 'review'
                                    : pct > 0
                                    ? 'in_progress'
                                    : 'todo';
                                onUpdateProgress(t.id, nextSt, pct);
                              }}
                              className="w-20 accent-blue-700 cursor-pointer"
                            />
                            <span className="text-xs font-mono tabular-nums text-slate-700 w-9 text-right">
                              {t.progressPercent}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(t)}
                              aria-label="Sửa"
                              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(t.id)}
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

      {/* Add/Edit Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Chỉnh sửa công việc' : 'Thêm công việc mới'}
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
                  Tên công việc *
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Thiết kế banner & lên lịch đăng bài thứ 2"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Liên kết khách hàng
                  </label>
                  <select
                    value={relatedId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setRelatedId(id);
                      const found = clientOptions.find((o) => o.id === id);
                      if (found) {
                        setRelatedClientName(found.name.replace(/\s*\(.*\)$/, ''));
                        setCategory(found.type);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="">-- Không liên kết --</option>
                    {clientOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tên khách hàng (hiển thị)
                  </label>
                  <input
                    value={relatedClientName}
                    onChange={(e) => setRelatedClientName(e.target.value)}
                    placeholder="Tên khách hàng..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phân loại
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="social_post">Đăng bài Social</option>
                    <option value="hosting_renewal">Gia hạn Hosting</option>
                    <option value="domain_renewal">Gia hạn Tên miền</option>
                    <option value="website">Thiết kế Web</option>
                    <option value="other">Khác</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hạn chót
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mức ưu tiên
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="low">Thấp</option>
                    <option value="medium">Trung bình</option>
                    <option value="high">Cao</option>
                    <option value="urgent">Khẩn cấp</option>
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
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="todo">Chờ làm</option>
                    <option value="in_progress">Đang làm</option>
                    <option value="review">Chờ duyệt</option>
                    <option value="done">Hoàn thành</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tiến độ ({status === 'done' ? 100 : progressPercent}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={status === 'done' ? 100 : progressPercent}
                    onChange={(e) => setProgressPercent(Number(e.target.value))}
                    className="w-full mt-2 accent-blue-700"
                  />
                </div>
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
                  {saving ? 'Đang lưu...' : editing ? 'Cập nhật' : 'Lưu công việc'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
