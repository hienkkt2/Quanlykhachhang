import {
  ContentPromptItem,
  PaymentStatus,
  RevenueEntry,
  SERVICE_PACKAGE_LABEL,
  SocialClient,
  TaskStatus,
  WebService,
  WorkspacePreference,
  WorkTask,
} from '../types';
import { addDaysToIso, addMonthsToIso, getCurrentMonthIso, getTodayIso } from '../utils/dateAndCurrency';

const KEYS = {
  pref: 'pulsedesk_local_pref_v1',
  web: 'pulsedesk_local_web_v1',
  social: 'pulsedesk_local_social_v1',
  tasks: 'pulsedesk_local_tasks_v1',
  revenue: 'pulsedesk_local_revenue_v1',
} as const;

const LOCAL_OWNER = 'local_owner';

function normalizeSocialClient(c: SocialClient): SocialClient {
  return {
    ...c,
    servicePackage: c.servicePackage || 'post_only',
    adBudget: typeof c.adBudget === 'number' ? c.adBudget : 0,
    contentPrompts: Array.isArray(c.contentPrompts) ? c.contentPrompts : [],
  };
}

function readList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, items: T[]): void {
  localStorage.setItem(key, JSON.stringify(items));
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function loadLocalWorkspacePreference(): WorkspacePreference {
  try {
    const raw = localStorage.getItem(KEYS.pref);
    if (raw) {
      return JSON.parse(raw) as WorkspacePreference;
    }
  } catch {
    // ignore
  }
  const initial: WorkspacePreference = {
    id: LOCAL_OWNER,
    ownerId: LOCAL_OWNER,
    usdToVndRate: 25400,
    reminderLeadMinutes: 120,
    browserNotificationsEnabled: false,
    soundEnabled: true,
  };
  localStorage.setItem(KEYS.pref, JSON.stringify(initial));
  return initial;
}

export function saveLocalWorkspacePreference(
  patch: Pick<
    WorkspacePreference,
    'usdToVndRate' | 'reminderLeadMinutes' | 'browserNotificationsEnabled' | 'soundEnabled'
  >
): WorkspacePreference {
  const current = loadLocalWorkspacePreference();
  const next: WorkspacePreference = {
    ...current,
    ...patch,
  };
  localStorage.setItem(KEYS.pref, JSON.stringify(next));
  return next;
}

export function loadLocalAllData(): {
  preference: WorkspacePreference;
  webServices: WebService[];
  socialClients: SocialClient[];
  tasks: WorkTask[];
  revenueEntries: RevenueEntry[];
} {
  return {
    preference: loadLocalWorkspacePreference(),
    webServices: readList<WebService>(KEYS.web),
    socialClients: readList<SocialClient>(KEYS.social).map(normalizeSocialClient),
    tasks: readList<WorkTask>(KEYS.tasks),
    revenueEntries: readList<RevenueEntry>(KEYS.revenue),
  };
}

export function createLocalWebService(
  input: Omit<WebService, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): WebService[] {
  const list = readList<WebService>(KEYS.web);
  const next: WebService = { id: makeId('web'), ownerId: LOCAL_OWNER, ...input };
  const updated = [next, ...list];
  writeList(KEYS.web, updated);
  return updated;
}

export function updateLocalWebService(
  id: string,
  input: Omit<WebService, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): WebService[] {
  const updated = readList<WebService>(KEYS.web).map((item) =>
    item.id === id ? { ...item, ...input } : item
  );
  writeList(KEYS.web, updated);
  return updated;
}

export function renewLocalWebService(
  service: WebService,
  addMonths: number,
  logRevenue: boolean,
  paymentStatus: PaymentStatus
): { webServices: WebService[]; revenueEntries: RevenueEntry[] } {
  const today = getTodayIso();
  const baseDate = service.expiryDate >= today ? service.expiryDate : today;
  const newExpiry = addMonthsToIso(baseDate, addMonths);

  const webServices = readList<WebService>(KEYS.web).map((item) =>
    item.id === service.id
      ? {
          ...item,
          registrationDate: today,
          durationMonths: addMonths,
          expiryDate: newExpiry,
          status: 'active' as const,
        }
      : item
  );
  writeList(KEYS.web, webServices);

  let revenueEntries = readList<RevenueEntry>(KEYS.revenue);
  if (logRevenue) {
    revenueEntries = createLocalRevenueEntry({
      clientName: service.clientName,
      sourceType: service.serviceType === 'domain' ? 'domain_renewal' : 'hosting_renewal',
      relatedId: service.id,
      amount: service.renewalFee,
      currency: service.currency,
      billingMonth: getCurrentMonthIso(),
      paidDate: paymentStatus === 'paid' ? today : '',
      status: paymentStatus,
      notes: `Gia hạn ${service.packageName} (${service.domainName}) +${addMonths} tháng`,
    });
  }

  return { webServices, revenueEntries };
}

export function deleteLocalWebService(id: string): WebService[] {
  const updated = readList<WebService>(KEYS.web).filter((item) => item.id !== id);
  writeList(KEYS.web, updated);
  return updated;
}

export function createLocalSocialClient(
  input: Omit<SocialClient, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): SocialClient[] {
  const list = readList<SocialClient>(KEYS.social).map(normalizeSocialClient);
  const next: SocialClient = { id: makeId('soc'), ownerId: LOCAL_OWNER, ...input };
  const updated = [next, ...list];
  writeList(KEYS.social, updated);
  return updated;
}

export function updateLocalSocialClient(
  id: string,
  input: Omit<SocialClient, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): SocialClient[] {
  const updated = readList<SocialClient>(KEYS.social)
    .map(normalizeSocialClient)
    .map((item) => (item.id === id ? { ...item, ...input } : item));
  writeList(KEYS.social, updated);
  return updated;
}

export function updateLocalSocialPrompts(
  clientId: string,
  contentPrompts: ContentPromptItem[]
): SocialClient[] {
  const updated = readList<SocialClient>(KEYS.social)
    .map(normalizeSocialClient)
    .map((item) => (item.id === clientId ? { ...item, contentPrompts } : item));
  writeList(KEYS.social, updated);
  return updated;
}

export function markLocalWeeklyPostDone(client: SocialClient): SocialClient[] {
  const today = getTodayIso();
  const baseDate = client.nextPostDate > today ? client.nextPostDate : today;
  const nextWeek = addDaysToIso(baseDate, 7);

  const updated = readList<SocialClient>(KEYS.social)
    .map(normalizeSocialClient)
    .map((item) =>
      item.id === client.id
        ? {
            ...item,
            lastPostedDate: today,
            nextPostDate: nextWeek,
            postsCompletedThisMonth: Math.min(100, (item.postsCompletedThisMonth || 0) + 1),
          }
        : item
    );
  writeList(KEYS.social, updated);
  return updated;
}

export function updateLocalSocialPayment(
  clientId: string,
  paymentStatus: PaymentStatus
): SocialClient[] {
  const updated = readList<SocialClient>(KEYS.social)
    .map(normalizeSocialClient)
    .map((item) => (item.id === clientId ? { ...item, paymentStatus } : item));
  writeList(KEYS.social, updated);
  return updated;
}

export function deleteLocalSocialClient(id: string): SocialClient[] {
  const updated = readList<SocialClient>(KEYS.social)
    .map(normalizeSocialClient)
    .filter((item) => item.id !== id);
  writeList(KEYS.social, updated);
  return updated;
}

export function createLocalWorkTask(
  input: Omit<WorkTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): WorkTask[] {
  const list = readList<WorkTask>(KEYS.tasks);
  const next: WorkTask = { id: makeId('tsk'), ownerId: LOCAL_OWNER, ...input };
  const updated = [next, ...list];
  writeList(KEYS.tasks, updated);
  return updated;
}

export function updateLocalWorkTask(
  id: string,
  input: Omit<WorkTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): WorkTask[] {
  const updated = readList<WorkTask>(KEYS.tasks).map((item) =>
    item.id === id ? { ...item, ...input } : item
  );
  writeList(KEYS.tasks, updated);
  return updated;
}

export function updateLocalWorkTaskProgress(
  id: string,
  status: TaskStatus,
  progressPercent: number
): WorkTask[] {
  const updated = readList<WorkTask>(KEYS.tasks).map((item) =>
    item.id === id ? { ...item, status, progressPercent } : item
  );
  writeList(KEYS.tasks, updated);
  return updated;
}

export function deleteLocalWorkTask(id: string): WorkTask[] {
  const updated = readList<WorkTask>(KEYS.tasks).filter((item) => item.id !== id);
  writeList(KEYS.tasks, updated);
  return updated;
}

export function createLocalRevenueEntry(
  input: Omit<RevenueEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): RevenueEntry[] {
  const list = readList<RevenueEntry>(KEYS.revenue);
  const next: RevenueEntry = { id: makeId('rev'), ownerId: LOCAL_OWNER, ...input };
  const updated = [next, ...list];
  writeList(KEYS.revenue, updated);
  return updated;
}

export function updateLocalRevenueEntry(
  id: string,
  input: Omit<RevenueEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): RevenueEntry[] {
  const updated = readList<RevenueEntry>(KEYS.revenue).map((item) =>
    item.id === id ? { ...item, ...input } : item
  );
  writeList(KEYS.revenue, updated);
  return updated;
}

export function markLocalRevenuePaid(id: string, status: PaymentStatus): RevenueEntry[] {
  const today = getTodayIso();
  const updated = readList<RevenueEntry>(KEYS.revenue).map((item) =>
    item.id === id
      ? { ...item, status, paidDate: status === 'paid' ? today : '' }
      : item
  );
  writeList(KEYS.revenue, updated);
  return updated;
}

export function deleteLocalRevenueEntry(id: string): RevenueEntry[] {
  const updated = readList<RevenueEntry>(KEYS.revenue).filter((item) => item.id !== id);
  writeList(KEYS.revenue, updated);
  return updated;
}

export function generateLocalMonthlySocialInvoices(
  clients: SocialClient[],
  existingEntries: RevenueEntry[],
  targetMonth: string
): { revenueEntries: RevenueEntry[]; createdCount: number } {
  const activeClients = clients.filter((c) => c.status === 'active');
  const existingKeys = new Set(
    existingEntries
      .filter(
        (e) =>
          e.billingMonth === targetMonth &&
          (e.sourceType === 'social_monthly' || e.sourceType === 'social_ads_combo')
      )
      .map((e) => e.relatedId)
  );

  const toCreate = activeClients.filter((c) => !existingKeys.has(c.id));
  if (toCreate.length === 0) {
    return { revenueEntries: existingEntries, createdCount: 0 };
  }

  const newItems: RevenueEntry[] = toCreate.map((c) => ({
    id: makeId('rev'),
    ownerId: LOCAL_OWNER,
    clientName: c.clientName,
    sourceType: c.servicePackage === 'post_only' ? 'social_monthly' : 'social_ads_combo',
    relatedId: c.id,
    amount: c.monthlyFee,
    currency: c.currency,
    billingMonth: targetMonth,
    paidDate: '',
    status: 'pending',
    notes: `${SERVICE_PACKAGE_LABEL[c.servicePackage]} (${c.facebookPageName || c.instagramHandle || 'Social'})`,
  }));

  const updated = [...newItems, ...existingEntries];
  writeList(KEYS.revenue, updated);
  return { revenueEntries: updated, createdCount: newItems.length };
}

export function seedLocalStarterData(): {
  webServices: WebService[];
  socialClients: SocialClient[];
  tasks: WorkTask[];
  revenueEntries: RevenueEntry[];
} {
  const today = getTodayIso();
  const curMonth = getCurrentMonthIso();
  const prevMonthDate = new Date();
  prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
  const prevMonth = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

  const webServices: WebService[] = [
    {
      id: makeId('web'),
      ownerId: LOCAL_OWNER,
      clientName: 'Nội thất Hoàng Gia',
      clientContact: '0908 412 889 · anhminh@hoanggia.vn',
      domainName: 'noithathoanggia.vn',
      serviceType: 'combo',
      packageName: 'Combo Web + Hosting Pro 20GB',
      registrationDate: addMonthsToIso(addDaysToIso(today, 4), -12),
      durationMonths: 12,
      expiryDate: addDaysToIso(today, 4),
      renewalFee: 3200000,
      currency: 'VND',
      status: 'active',
      notes: 'Cần gửi báo giá gia hạn trước 5 ngày cho anh Minh.',
    },
    {
      id: makeId('web'),
      ownerId: LOCAL_OWNER,
      clientName: 'Khang Thịnh Logistics',
      clientContact: 'ops@khangthinhlog.com',
      domainName: 'khangthinhlog.com',
      serviceType: 'domain',
      packageName: 'Tên miền .COM (1 năm)',
      registrationDate: addMonthsToIso(addDaysToIso(today, 6), -12),
      durationMonths: 12,
      expiryDate: addDaysToIso(today, 6),
      renewalFee: 450000,
      currency: 'VND',
      status: 'active',
      notes: 'Tên miền chính công ty, bật khóa chuyển nhượng.',
    },
    {
      id: makeId('web'),
      ownerId: LOCAL_OWNER,
      clientName: 'VinaCoffee Export',
      clientContact: 'export@vinacoffee.com.vn',
      domainName: 'vinacoffee-export.com',
      serviceType: 'hosting',
      packageName: 'VPS Doanh nghiệp (4 vCPU)',
      registrationDate: addMonthsToIso(addDaysToIso(today, 48), -12),
      durationMonths: 12,
      expiryDate: addDaysToIso(today, 48),
      renewalFee: 5400000,
      currency: 'VND',
      status: 'active',
      notes: 'Server Singapore phục vụ khách B2B quốc tế.',
    },
    {
      id: makeId('web'),
      ownerId: LOCAL_OWNER,
      clientName: 'Studio Kiến trúc An Decor',
      clientContact: 'hello@andecor.vn',
      domainName: 'andecor.vn',
      serviceType: 'hosting',
      packageName: 'Hosting Cơ bản (5GB SSD)',
      registrationDate: addMonthsToIso(addDaysToIso(today, -2), -12),
      durationMonths: 12,
      expiryDate: addDaysToIso(today, -2),
      renewalFee: 1500000,
      currency: 'VND',
      status: 'active',
      notes: 'Đã gửi nhắc lần 1, cần gọi xác nhận chuyển khoản hôm nay.',
    },
  ];

  const socialClients: SocialClient[] = [
    {
      id: makeId('soc'),
      ownerId: LOCAL_OWNER,
      clientName: 'Bella Nails & Spa',
      country: 'United States (East)',
      timezone: 'America/New_York',
      platform: 'both',
      servicePackage: 'combo_post_ads',
      adBudget: 600,
      facebookPageName: 'Bella Nails & Spa NYC',
      instagramHandle: '@bellanails.nyc',
      contentPrompts: [
        {
          title: 'Giới thiệu mẫu Nail mới (Showcase)',
          prompt: 'Write an engaging English Facebook & Instagram caption showcasing our luxury winter gel nail set at Bella Nails & Spa NYC. Tone: warm, chic, inviting. Include 5 relevant NYC beauty hashtags and a booking CTA.',
        },
        {
          title: 'Bài chạy Ads ưu đãi cuối tuần',
          prompt: 'Write a high-converting Meta Ad copy (Hook + 3 benefits + Offer 15% off first visit) targeting women aged 22-45 within 5 miles of Manhattan for Bella Nails & Spa.',
        },
        {
          title: 'Mẹo chăm sóc móng & Feedback khách',
          prompt: 'Create a short educational IG carousel caption sharing 3 cuticle care tips after gel manicure, ending with a soft question to boost comments.',
        },
      ],
      scheduleDayOfWeek: new Date().getDay(),
      scheduleTime: '20:00',
      nextPostDate: today,
      lastPostedDate: addDaysToIso(today, -7),
      monthlyFee: 550,
      currency: 'USD',
      billingDay: 5,
      paymentStatus: 'paid',
      postsCompletedThisMonth: 3,
      autoRemind: true,
      status: 'active',
      notes: 'Combo đăng bài tuần + chạy Meta Ads thu hút khách đặt lịch ở Manhattan.',
    },
    {
      id: makeId('soc'),
      ownerId: LOCAL_OWNER,
      clientName: 'Harbour Roast Coffee',
      country: 'Australia',
      timezone: 'Australia/Sydney',
      platform: 'instagram',
      servicePackage: 'post_only',
      adBudget: 0,
      facebookPageName: '',
      instagramHandle: '@harbourroast.syd',
      contentPrompts: [
        {
          title: 'Câu chuyện hạt rang Specialty',
          prompt: 'Write an authentic Australian English Instagram caption highlighting our single-origin Ethiopian pour-over roast at Harbour Roast Coffee Sydney. Keep it relaxed and coffee-nerdy.',
        },
        {
          title: 'Reels pha chế Cold Brew buổi sáng',
          prompt: 'Write a snappy 2-sentence Reel caption + 6 Sydney cafe hashtags for a morning cold brew pour video.',
        },
      ],
      scheduleDayOfWeek: (new Date().getDay() + 1) % 7,
      scheduleTime: '09:30',
      nextPostDate: addDaysToIso(today, 1),
      lastPostedDate: addDaysToIso(today, -6),
      monthlyFee: 450,
      currency: 'AUD',
      billingDay: 10,
      paymentStatus: 'pending',
      postsCompletedThisMonth: 3,
      autoRemind: true,
      status: 'active',
      notes: 'Khách Úc, chỉ đăng bài Instagram tuần 1 lần.',
    },
    {
      id: makeId('soc'),
      ownerId: LOCAL_OWNER,
      clientName: 'Nordic Timber Craft',
      country: 'Germany',
      timezone: 'Europe/Berlin',
      platform: 'facebook',
      servicePackage: 'combo_post_ads',
      adBudget: 400,
      facebookPageName: 'Nordic Timber Craft DE',
      instagramHandle: '',
      contentPrompts: [
        {
          title: 'Bàn gỗ sồi thủ công (Song ngữ EN/DE)',
          prompt: 'Write a refined Facebook post in German & English presenting our handcrafted solid oak dining table from Munich workshop. Focus on durability and minimalist Scandinavian design.',
        },
        {
          title: 'Ads Lead Form tư vấn thiết kế nội thất',
          prompt: 'Create a Facebook Lead Ad copy in German targeting homeowners in Bavaria looking for custom solid wood furniture, with CTA "Kostenlose Beratung anfragen".',
        },
      ],
      scheduleDayOfWeek: (new Date().getDay() + 3) % 7,
      scheduleTime: '15:00',
      nextPostDate: addDaysToIso(today, 3),
      lastPostedDate: addDaysToIso(today, -4),
      monthlyFee: 480,
      currency: 'EUR',
      billingDay: 15,
      paymentStatus: 'paid',
      postsCompletedThisMonth: 4,
      autoRemind: true,
      status: 'active',
      notes: 'Combo đăng bài Fanpage + chạy Lead Ads nội thất gỗ tại Munich.',
    },
    {
      id: makeId('soc'),
      ownerId: LOCAL_OWNER,
      clientName: 'Camden Vintage Apparel',
      country: 'United Kingdom',
      timezone: 'Europe/London',
      platform: 'both',
      servicePackage: 'post_only',
      adBudget: 0,
      facebookPageName: 'Camden Vintage London',
      instagramHandle: '@camdenvintage.uk',
      contentPrompts: [
        {
          title: 'Lookbook hàng 90s mới về',
          prompt: 'Write a witty British English caption introducing this week’s curated 90s denim & leather jacket drop at Camden Vintage London.',
        },
        {
          title: 'Story / Post Styling Tips',
          prompt: 'Write 3 quick outfit styling ideas for oversized vintage blazers, tailored for London Gen-Z shoppers.',
        },
      ],
      scheduleDayOfWeek: (new Date().getDay() + 5) % 7,
      scheduleTime: '17:00',
      nextPostDate: addDaysToIso(today, 5),
      lastPostedDate: addDaysToIso(today, -2),
      monthlyFee: 260,
      currency: 'GBP',
      billingDay: 20,
      paymentStatus: 'overdue',
      postsCompletedThisMonth: 2,
      autoRemind: true,
      status: 'active',
      notes: 'Cần nhắc thanh toán phí tháng trước qua Wise.',
    },
  ];

  const tasks: WorkTask[] = [
    {
      id: makeId('tsk'),
      ownerId: LOCAL_OWNER,
      title: 'Gửi thông báo gia hạn Hosting Pro & Domain cho Nội thất Hoàng Gia',
      category: 'hosting_renewal',
      relatedId: webServices[0].id,
      relatedClientName: 'Nội thất Hoàng Gia',
      dueDate: addDaysToIso(today, 1),
      priority: 'urgent',
      status: 'in_progress',
      progressPercent: 60,
      notes: 'Chuẩn bị invoice và hướng dẫn chuyển khoản.',
    },
    {
      id: makeId('tsk'),
      ownerId: LOCAL_OWNER,
      title: 'Tạo bài tuần + tối ưu Ads cuối tuần cho Bella Nails NYC',
      category: 'social_post',
      relatedId: socialClients[0].id,
      relatedClientName: 'Bella Nails & Spa',
      dueDate: today,
      priority: 'high',
      status: 'review',
      progressPercent: 85,
      notes: 'Dùng Prompt #2 cho chiến dịch Meta Ads mới.',
    },
    {
      id: makeId('tsk'),
      ownerId: LOCAL_OWNER,
      title: 'Viết caption tiếng Anh & chọn ảnh cho Harbour Roast Coffee',
      category: 'social_post',
      relatedId: socialClients[1].id,
      relatedClientName: 'Harbour Roast Coffee',
      dueDate: addDaysToIso(today, 1),
      priority: 'medium',
      status: 'todo',
      progressPercent: 20,
      notes: 'Focus vào Cold Brew launch tại Sydney.',
    },
    {
      id: makeId('tsk'),
      ownerId: LOCAL_OWNER,
      title: 'Gia hạn tên miền khangthinhlog.com trước hạn 6 ngày',
      category: 'domain_renewal',
      relatedId: webServices[1].id,
      relatedClientName: 'Khang Thịnh Logistics',
      dueDate: addDaysToIso(today, 2),
      priority: 'high',
      status: 'todo',
      progressPercent: 0,
      notes: 'Xác nhận gia hạn 1 năm với nhà cung cấp.',
    },
  ];

  const revenueEntries: RevenueEntry[] = [
    {
      id: makeId('rev'),
      ownerId: LOCAL_OWNER,
      clientName: 'Bella Nails & Spa',
      sourceType: 'social_ads_combo',
      relatedId: socialClients[0].id,
      amount: 550,
      currency: 'USD',
      billingMonth: curMonth,
      paidDate: today,
      status: 'paid',
      notes: 'Combo Đăng bài tuần + Chạy Meta Ads',
    },
    {
      id: makeId('rev'),
      ownerId: LOCAL_OWNER,
      clientName: 'Nordic Timber Craft',
      sourceType: 'social_ads_combo',
      relatedId: socialClients[2].id,
      amount: 480,
      currency: 'EUR',
      billingMonth: curMonth,
      paidDate: today,
      status: 'paid',
      notes: 'Combo Fanpage + Lead Ads Đức',
    },
    {
      id: makeId('rev'),
      ownerId: LOCAL_OWNER,
      clientName: 'Harbour Roast Coffee',
      sourceType: 'social_monthly',
      relatedId: socialClients[1].id,
      amount: 450,
      currency: 'AUD',
      billingMonth: curMonth,
      paidDate: '',
      status: 'pending',
      notes: 'Đợi thanh toán qua Wise ngày 10',
    },
    {
      id: makeId('rev'),
      ownerId: LOCAL_OWNER,
      clientName: 'Camden Vintage Apparel',
      sourceType: 'social_monthly',
      relatedId: socialClients[3].id,
      amount: 260,
      currency: 'GBP',
      billingMonth: curMonth,
      paidDate: '',
      status: 'overdue',
      notes: 'Quá hạn thanh toán 3 ngày',
    },
    {
      id: makeId('rev'),
      ownerId: LOCAL_OWNER,
      clientName: 'VinaCoffee Export',
      sourceType: 'hosting_renewal',
      relatedId: webServices[2].id,
      amount: 5400000,
      currency: 'VND',
      billingMonth: prevMonth,
      paidDate: `${prevMonth}-18`,
      status: 'paid',
      notes: 'Gia hạn VPS Singapore 12 tháng',
    },
    {
      id: makeId('rev'),
      ownerId: LOCAL_OWNER,
      clientName: 'Bella Nails & Spa',
      sourceType: 'social_ads_combo',
      relatedId: socialClients[0].id,
      amount: 550,
      currency: 'USD',
      billingMonth: prevMonth,
      paidDate: `${prevMonth}-05`,
      status: 'paid',
      notes: 'Phí Combo tháng trước',
    },
  ];

  writeList(KEYS.web, webServices);
  writeList(KEYS.social, socialClients);
  writeList(KEYS.tasks, tasks);
  writeList(KEYS.revenue, revenueEntries);

  return { webServices, socialClients, tasks, revenueEntries };
}

export function clearLocalWorkspaceData(): void {
  localStorage.removeItem(KEYS.web);
  localStorage.removeItem(KEYS.social);
  localStorage.removeItem(KEYS.tasks);
  localStorage.removeItem(KEYS.revenue);
}

function mergeById<T extends { id: string }>(incoming: T[], current: T[]): T[] {
  const seen = new Set(incoming.map((item) => item.id));
  return [...incoming, ...current.filter((item) => !seen.has(item.id))];
}

export function importLocalWorkspaceSnapshot(
  snapshot: {
    preference?: Partial<WorkspacePreference>;
    webServices: WebService[];
    socialClients: SocialClient[];
    tasks: WorkTask[];
    revenueEntries: RevenueEntry[];
  },
  mode: 'replace' | 'merge' = 'replace'
): {
  preference: WorkspacePreference;
  webServices: WebService[];
  socialClients: SocialClient[];
  tasks: WorkTask[];
  revenueEntries: RevenueEntry[];
} {
  const current = loadLocalAllData();

  const nextPreference: WorkspacePreference = snapshot.preference
    ? saveLocalWorkspacePreference({
        usdToVndRate: Number(snapshot.preference.usdToVndRate) || current.preference.usdToVndRate,
        reminderLeadMinutes:
          typeof snapshot.preference.reminderLeadMinutes === 'number'
            ? snapshot.preference.reminderLeadMinutes
            : current.preference.reminderLeadMinutes,
        browserNotificationsEnabled:
          typeof snapshot.preference.browserNotificationsEnabled === 'boolean'
            ? snapshot.preference.browserNotificationsEnabled
            : current.preference.browserNotificationsEnabled,
        soundEnabled:
          typeof snapshot.preference.soundEnabled === 'boolean'
            ? snapshot.preference.soundEnabled
            : current.preference.soundEnabled,
      })
    : current.preference;

  const incomingSocial = snapshot.socialClients.map(normalizeSocialClient);

  const webServices =
    mode === 'replace'
      ? snapshot.webServices
      : mergeById(snapshot.webServices, current.webServices);
  const socialClients =
    mode === 'replace' ? incomingSocial : mergeById(incomingSocial, current.socialClients);
  const tasks = mode === 'replace' ? snapshot.tasks : mergeById(snapshot.tasks, current.tasks);
  const revenueEntries =
    mode === 'replace'
      ? snapshot.revenueEntries
      : mergeById(snapshot.revenueEntries, current.revenueEntries);

  writeList(KEYS.web, webServices);
  writeList(KEYS.social, socialClients);
  writeList(KEYS.tasks, tasks);
  writeList(KEYS.revenue, revenueEntries);

  return {
    preference: nextPreference,
    webServices,
    socialClients,
    tasks,
    revenueEntries,
  };
}

