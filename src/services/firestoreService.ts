import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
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

const clampStr = (val: string | undefined | null, max: number): string =>
  (val ?? '').trim().slice(0, max);

const clampNum = (val: number, min: number, max: number): number => {
  const num = Number.isFinite(val) ? val : min;
  return Math.min(max, Math.max(min, num));
};

const sanitizePrompts = (items: ContentPromptItem[] | undefined): ContentPromptItem[] => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((p) => p && (p.title?.trim() || p.prompt?.trim()))
    .slice(0, 5)
    .map((p) => ({
      title: clampStr(p.title || 'Prompt mẫu', 120),
      prompt: clampStr(p.prompt || '', 1500),
    }));
};

export function subscribeWorkspacePreference(
  userId: string,
  onData: (pref: WorkspacePreference | null) => void
) {
  const ref = doc(db, 'users', userId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<WorkspacePreference, 'id'>) });
    },
    (error) => handleFirestoreError(error, OperationType.GET, `users/${userId}`)
  );
}

export async function ensureWorkspacePreference(userId: string): Promise<void> {
  const ref = doc(db, 'users', userId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: userId,
        usdToVndRate: 25400,
        reminderLeadMinutes: 120,
        browserNotificationsEnabled: false,
        soundEnabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
  }
}

export async function updateWorkspacePreference(
  userId: string,
  patch: Pick<
    WorkspacePreference,
    'usdToVndRate' | 'reminderLeadMinutes' | 'browserNotificationsEnabled' | 'soundEnabled'
  >
): Promise<void> {
  const ref = doc(db, 'users', userId);
  try {
    await updateDoc(ref, {
      usdToVndRate: clampNum(patch.usdToVndRate, 1000, 1000000),
      reminderLeadMinutes: clampNum(patch.reminderLeadMinutes, 0, 10080),
      browserNotificationsEnabled: Boolean(patch.browserNotificationsEnabled),
      soundEnabled: Boolean(patch.soundEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export function subscribeCollectionByOwner<T>(
  collectionName: 'webServices' | 'socialClients' | 'workTasks' | 'revenueEntries',
  ownerId: string,
  onData: (items: T[]) => void
) {
  const q = query(collection(db, collectionName), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        if (collectionName === 'socialClients') {
          return {
            id: d.id,
            ...raw,
            servicePackage: raw.servicePackage || 'post_only',
            adBudget: typeof raw.adBudget === 'number' ? raw.adBudget : 0,
            contentPrompts: Array.isArray(raw.contentPrompts) ? raw.contentPrompts : [],
          } as T;
        }
        return {
          id: d.id,
          ...raw,
        } as T;
      });
      onData(rows);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, collectionName)
  );
}

export async function createWebService(
  ownerId: string,
  input: Omit<WebService, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const ref = doc(collection(db, 'webServices'));
  try {
    await setDoc(ref, {
      ownerId,
      clientName: clampStr(input.clientName, 120),
      clientContact: clampStr(input.clientContact, 160),
      domainName: clampStr(input.domainName, 180),
      serviceType: input.serviceType,
      packageName: clampStr(input.packageName, 120),
      registrationDate: input.registrationDate,
      durationMonths: clampNum(input.durationMonths, 1, 120),
      expiryDate: input.expiryDate,
      renewalFee: clampNum(input.renewalFee, 0, 1000000000),
      currency: input.currency,
      status: input.status,
      notes: clampStr(input.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'webServices');
  }
}

export async function updateWebService(
  serviceId: string,
  input: Omit<WebService, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'webServices', serviceId);
  try {
    await updateDoc(ref, {
      clientName: clampStr(input.clientName, 120),
      clientContact: clampStr(input.clientContact, 160),
      domainName: clampStr(input.domainName, 180),
      serviceType: input.serviceType,
      packageName: clampStr(input.packageName, 120),
      registrationDate: input.registrationDate,
      durationMonths: clampNum(input.durationMonths, 1, 120),
      expiryDate: input.expiryDate,
      renewalFee: clampNum(input.renewalFee, 0, 1000000000),
      currency: input.currency,
      status: input.status,
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `webServices/${serviceId}`);
  }
}

export async function renewWebService(
  ownerId: string,
  service: WebService,
  addMonths: number,
  logRevenue: boolean,
  paymentStatus: PaymentStatus
): Promise<void> {
  const today = getTodayIso();
  const baseDate = service.expiryDate >= today ? service.expiryDate : today;
  const newExpiry = addMonthsToIso(baseDate, addMonths);
  const serviceRef = doc(db, 'webServices', service.id);

  try {
    await updateDoc(serviceRef, {
      registrationDate: today,
      durationMonths: clampNum(addMonths, 1, 120),
      expiryDate: newExpiry,
      status: 'active',
      updatedAt: serverTimestamp(),
    });

    if (logRevenue) {
      await createRevenueEntry(ownerId, {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `webServices/${service.id}`);
  }
}

export async function deleteWebService(serviceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'webServices', serviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `webServices/${serviceId}`);
  }
}

export async function createSocialClient(
  ownerId: string,
  input: Omit<SocialClient, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const ref = doc(collection(db, 'socialClients'));
  try {
    await setDoc(ref, {
      ownerId,
      clientName: clampStr(input.clientName, 120),
      country: clampStr(input.country, 80),
      timezone: clampStr(input.timezone, 60),
      platform: input.platform,
      servicePackage: input.servicePackage || 'post_only',
      adBudget: clampNum(input.adBudget || 0, 0, 1000000000),
      facebookPageName: clampStr(input.facebookPageName, 160),
      instagramHandle: clampStr(input.instagramHandle, 120),
      contentPrompts: sanitizePrompts(input.contentPrompts),
      scheduleDayOfWeek: clampNum(input.scheduleDayOfWeek, 0, 6),
      scheduleTime: input.scheduleTime,
      nextPostDate: input.nextPostDate,
      lastPostedDate: input.lastPostedDate || '',
      monthlyFee: clampNum(input.monthlyFee, 0, 1000000000),
      currency: input.currency,
      billingDay: clampNum(input.billingDay, 1, 31),
      paymentStatus: input.paymentStatus,
      postsCompletedThisMonth: clampNum(input.postsCompletedThisMonth, 0, 100),
      autoRemind: Boolean(input.autoRemind),
      status: input.status,
      notes: clampStr(input.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'socialClients');
  }
}

export async function updateSocialClient(
  clientId: string,
  input: Omit<SocialClient, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'socialClients', clientId);
  try {
    await updateDoc(ref, {
      clientName: clampStr(input.clientName, 120),
      country: clampStr(input.country, 80),
      timezone: clampStr(input.timezone, 60),
      platform: input.platform,
      servicePackage: input.servicePackage || 'post_only',
      adBudget: clampNum(input.adBudget || 0, 0, 1000000000),
      facebookPageName: clampStr(input.facebookPageName, 160),
      instagramHandle: clampStr(input.instagramHandle, 120),
      contentPrompts: sanitizePrompts(input.contentPrompts),
      scheduleDayOfWeek: clampNum(input.scheduleDayOfWeek, 0, 6),
      scheduleTime: input.scheduleTime,
      nextPostDate: input.nextPostDate,
      lastPostedDate: input.lastPostedDate || '',
      monthlyFee: clampNum(input.monthlyFee, 0, 1000000000),
      currency: input.currency,
      billingDay: clampNum(input.billingDay, 1, 31),
      paymentStatus: input.paymentStatus,
      postsCompletedThisMonth: clampNum(input.postsCompletedThisMonth, 0, 100),
      autoRemind: Boolean(input.autoRemind),
      status: input.status,
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `socialClients/${clientId}`);
  }
}

export async function updateSocialPrompts(
  clientId: string,
  contentPrompts: ContentPromptItem[]
): Promise<void> {
  const ref = doc(db, 'socialClients', clientId);
  try {
    await updateDoc(ref, {
      contentPrompts: sanitizePrompts(contentPrompts),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `socialClients/${clientId}`);
  }
}

export async function markWeeklyPostDone(client: SocialClient): Promise<void> {
  const today = getTodayIso();
  const baseDate = client.nextPostDate > today ? client.nextPostDate : today;
  const nextWeek = addDaysToIso(baseDate, 7);
  const ref = doc(db, 'socialClients', client.id);

  try {
    await updateDoc(ref, {
      lastPostedDate: today,
      nextPostDate: nextWeek,
      postsCompletedThisMonth: clampNum((client.postsCompletedThisMonth || 0) + 1, 0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `socialClients/${client.id}`);
  }
}

export async function updateSocialPaymentStatus(
  clientId: string,
  paymentStatus: PaymentStatus
): Promise<void> {
  const ref = doc(db, 'socialClients', clientId);
  try {
    await updateDoc(ref, {
      paymentStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `socialClients/${clientId}`);
  }
}

export async function deleteSocialClient(clientId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'socialClients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `socialClients/${clientId}`);
  }
}

export async function createWorkTask(
  ownerId: string,
  input: Omit<WorkTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const ref = doc(collection(db, 'workTasks'));
  try {
    await setDoc(ref, {
      ownerId,
      title: clampStr(input.title, 180),
      category: input.category,
      relatedId: clampStr(input.relatedId, 128),
      relatedClientName: clampStr(input.relatedClientName, 120),
      dueDate: input.dueDate,
      priority: input.priority,
      status: input.status,
      progressPercent: clampNum(input.progressPercent, 0, 100),
      notes: clampStr(input.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'workTasks');
  }
}

export async function updateWorkTask(
  taskId: string,
  input: Omit<WorkTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'workTasks', taskId);
  try {
    await updateDoc(ref, {
      title: clampStr(input.title, 180),
      category: input.category,
      relatedId: clampStr(input.relatedId, 128),
      relatedClientName: clampStr(input.relatedClientName, 120),
      dueDate: input.dueDate,
      priority: input.priority,
      status: input.status,
      progressPercent: clampNum(input.progressPercent, 0, 100),
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workTasks/${taskId}`);
  }
}

export async function updateWorkTaskProgress(
  taskId: string,
  status: TaskStatus,
  progressPercent: number
): Promise<void> {
  const ref = doc(db, 'workTasks', taskId);
  try {
    await updateDoc(ref, {
      status,
      progressPercent: clampNum(progressPercent, 0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workTasks/${taskId}`);
  }
}

export async function deleteWorkTask(taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'workTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workTasks/${taskId}`);
  }
}

export async function createRevenueEntry(
  ownerId: string,
  input: Omit<RevenueEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const ref = doc(collection(db, 'revenueEntries'));
  try {
    await setDoc(ref, {
      ownerId,
      clientName: clampStr(input.clientName, 120),
      sourceType: input.sourceType,
      relatedId: clampStr(input.relatedId, 128),
      amount: clampNum(input.amount, 0, 1000000000),
      currency: input.currency,
      billingMonth: input.billingMonth,
      paidDate: input.paidDate || '',
      status: input.status,
      notes: clampStr(input.notes, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'revenueEntries');
  }
}

export async function updateRevenueEntry(
  entryId: string,
  input: Omit<RevenueEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'revenueEntries', entryId);
  try {
    await updateDoc(ref, {
      clientName: clampStr(input.clientName, 120),
      sourceType: input.sourceType,
      relatedId: clampStr(input.relatedId, 128),
      amount: clampNum(input.amount, 0, 1000000000),
      currency: input.currency,
      billingMonth: input.billingMonth,
      paidDate: input.paidDate || '',
      status: input.status,
      notes: clampStr(input.notes, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `revenueEntries/${entryId}`);
  }
}

export async function markRevenuePaid(entryId: string, status: PaymentStatus): Promise<void> {
  const ref = doc(db, 'revenueEntries', entryId);
  try {
    await updateDoc(ref, {
      status,
      paidDate: status === 'paid' ? getTodayIso() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `revenueEntries/${entryId}`);
  }
}

export async function deleteRevenueEntry(entryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'revenueEntries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `revenueEntries/${entryId}`);
  }
}

export async function generateMonthlySocialInvoices(
  ownerId: string,
  clients: SocialClient[],
  existingEntries: RevenueEntry[],
  targetMonth: string
): Promise<number> {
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
  if (toCreate.length === 0) return 0;

  const batch = writeBatch(db);
  for (const c of toCreate) {
    const ref = doc(collection(db, 'revenueEntries'));
    batch.set(ref, {
      ownerId,
      clientName: clampStr(c.clientName, 120),
      sourceType: c.servicePackage === 'post_only' ? 'social_monthly' : 'social_ads_combo',
      relatedId: c.id,
      amount: clampNum(c.monthlyFee, 0, 1000000000),
      currency: c.currency,
      billingMonth: targetMonth,
      paidDate: '',
      status: 'pending',
      notes: clampStr(
        `${SERVICE_PACKAGE_LABEL[c.servicePackage]} (${c.facebookPageName || c.instagramHandle || 'Social'})`,
        500
      ),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return toCreate.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'revenueEntries');
  }
}

export async function seedStarterData(ownerId: string): Promise<void> {
  const today = getTodayIso();
  const curMonth = getCurrentMonthIso();
  const prevMonthDate = new Date();
  prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
  const prevMonth = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

  const batch = writeBatch(db);

  const webSamples = [
    {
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

  const webIds: string[] = [];
  for (const w of webSamples) {
    const ref = doc(collection(db, 'webServices'));
    webIds.push(ref.id);
    batch.set(ref, {
      ownerId,
      ...w,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const socialSamples = [
    {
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
          prompt: 'Write an authentic Australian English Instagram caption highlighting our single-origin Ethiopian pour-over roast at Harbour Roast Coffee Sydney.',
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
      notes: 'Khách Úc, tập trung Reels/Carousel về hạt rang specialty.',
    },
    {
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
          prompt: 'Write a refined Facebook post in German & English presenting our handcrafted solid oak dining table from Munich workshop.',
        },
        {
          title: 'Ads Lead Form tư vấn nội thất',
          prompt: 'Create a Facebook Lead Ad copy in German targeting homeowners in Bavaria looking for custom solid wood furniture.',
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

  const socialIds: string[] = [];
  for (const s of socialSamples) {
    const ref = doc(collection(db, 'socialClients'));
    socialIds.push(ref.id);
    batch.set(ref, {
      ownerId,
      ...s,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const taskSamples = [
    {
      title: 'Gửi thông báo gia hạn Hosting Pro & Domain cho Nội thất Hoàng Gia',
      category: 'hosting_renewal',
      relatedId: webIds[0],
      relatedClientName: 'Nội thất Hoàng Gia',
      dueDate: addDaysToIso(today, 1),
      priority: 'urgent',
      status: 'in_progress',
      progressPercent: 60,
      notes: 'Chuẩn bị invoice và hướng dẫn chuyển khoản.',
    },
    {
      title: 'Tạo bài tuần + tối ưu Ads cuối tuần cho Bella Nails NYC',
      category: 'social_post',
      relatedId: socialIds[0],
      relatedClientName: 'Bella Nails & Spa',
      dueDate: today,
      priority: 'high',
      status: 'review',
      progressPercent: 85,
      notes: 'Dùng Prompt #2 cho chiến dịch Meta Ads mới.',
    },
    {
      title: 'Viết caption tiếng Anh & chọn ảnh cho Harbour Roast Coffee',
      category: 'social_post',
      relatedId: socialIds[1],
      relatedClientName: 'Harbour Roast Coffee',
      dueDate: addDaysToIso(today, 1),
      priority: 'medium',
      status: 'todo',
      progressPercent: 20,
      notes: 'Focus vào Cold Brew launch tại Sydney.',
    },
    {
      title: 'Gia hạn tên miền khangthinhlog.com trước hạn 6 ngày',
      category: 'domain_renewal',
      relatedId: webIds[1],
      relatedClientName: 'Khang Thịnh Logistics',
      dueDate: addDaysToIso(today, 2),
      priority: 'high',
      status: 'todo',
      progressPercent: 0,
      notes: 'Xác nhận gia hạn 1 năm với nhà cung cấp.',
    },
  ];

  for (const t of taskSamples) {
    const ref = doc(collection(db, 'workTasks'));
    batch.set(ref, {
      ownerId,
      ...t,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const revenueSamples = [
    {
      clientName: 'Bella Nails & Spa',
      sourceType: 'social_ads_combo',
      relatedId: socialIds[0],
      amount: 550,
      currency: 'USD',
      billingMonth: curMonth,
      paidDate: today,
      status: 'paid',
      notes: 'Combo Đăng bài tuần + Chạy Meta Ads',
    },
    {
      clientName: 'Nordic Timber Craft',
      sourceType: 'social_ads_combo',
      relatedId: socialIds[2],
      amount: 480,
      currency: 'EUR',
      billingMonth: curMonth,
      paidDate: today,
      status: 'paid',
      notes: 'Combo Fanpage + Lead Ads Đức',
    },
    {
      clientName: 'Harbour Roast Coffee',
      sourceType: 'social_monthly',
      relatedId: socialIds[1],
      amount: 450,
      currency: 'AUD',
      billingMonth: curMonth,
      paidDate: '',
      status: 'pending',
      notes: 'Đợi thanh toán qua Wise ngày 10',
    },
    {
      clientName: 'Camden Vintage Apparel',
      sourceType: 'social_monthly',
      relatedId: socialIds[3],
      amount: 260,
      currency: 'GBP',
      billingMonth: curMonth,
      paidDate: '',
      status: 'overdue',
      notes: 'Quá hạn thanh toán 3 ngày',
    },
    {
      clientName: 'VinaCoffee Export',
      sourceType: 'hosting_renewal',
      relatedId: webIds[2],
      amount: 5400000,
      currency: 'VND',
      billingMonth: prevMonth,
      paidDate: `${prevMonth}-18`,
      status: 'paid',
      notes: 'Gia hạn VPS Singapore 12 tháng',
    },
    {
      clientName: 'Bella Nails & Spa',
      sourceType: 'social_ads_combo',
      relatedId: socialIds[0],
      amount: 550,
      currency: 'USD',
      billingMonth: prevMonth,
      paidDate: `${prevMonth}-05`,
      status: 'paid',
      notes: 'Phí Combo tháng trước',
    },
  ];

  for (const r of revenueSamples) {
    const ref = doc(collection(db, 'revenueEntries'));
    batch.set(ref, {
      ownerId,
      ...r,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedStarterData');
  }
}

export async function migrateLocalDataToFirestore(
  ownerId: string,
  localData: {
    webServices: WebService[];
    socialClients: SocialClient[];
    tasks: WorkTask[];
    revenueEntries: RevenueEntry[];
  }
): Promise<number> {
  const totalCount =
    localData.webServices.length +
    localData.socialClients.length +
    localData.tasks.length +
    localData.revenueEntries.length;

  if (totalCount === 0) return 0;

  const batch = writeBatch(db);
  const idMap = new Map<string, string>();

  for (const w of localData.webServices) {
    const ref = doc(collection(db, 'webServices'));
    idMap.set(w.id, ref.id);
    batch.set(ref, {
      ownerId,
      clientName: clampStr(w.clientName, 120) || 'Khách hàng',
      clientContact: clampStr(w.clientContact, 160),
      domainName: clampStr(w.domainName, 180) || 'domain.com',
      serviceType: w.serviceType || 'combo',
      packageName: clampStr(w.packageName, 120) || 'Gói tiêu chuẩn',
      registrationDate: w.registrationDate,
      durationMonths: clampNum(w.durationMonths, 1, 120),
      expiryDate: w.expiryDate,
      renewalFee: clampNum(w.renewalFee, 0, 1000000000),
      currency: w.currency || 'VND',
      status: w.status || 'active',
      notes: clampStr(w.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const s of localData.socialClients) {
    const ref = doc(collection(db, 'socialClients'));
    idMap.set(s.id, ref.id);
    batch.set(ref, {
      ownerId,
      clientName: clampStr(s.clientName, 120) || 'Khách hàng',
      country: clampStr(s.country, 80) || 'International',
      timezone: clampStr(s.timezone, 60) || 'UTC',
      platform: s.platform || 'both',
      servicePackage: s.servicePackage || 'post_only',
      adBudget: clampNum(s.adBudget || 0, 0, 1000000000),
      facebookPageName: clampStr(s.facebookPageName, 160),
      instagramHandle: clampStr(s.instagramHandle, 120),
      contentPrompts: sanitizePrompts(s.contentPrompts),
      scheduleDayOfWeek: clampNum(s.scheduleDayOfWeek, 0, 6),
      scheduleTime: s.scheduleTime || '09:00',
      nextPostDate: s.nextPostDate,
      lastPostedDate: s.lastPostedDate || '',
      monthlyFee: clampNum(s.monthlyFee, 0, 1000000000),
      currency: s.currency || 'USD',
      billingDay: clampNum(s.billingDay, 1, 31),
      paymentStatus: s.paymentStatus || 'pending',
      postsCompletedThisMonth: clampNum(s.postsCompletedThisMonth || 0, 0, 100),
      autoRemind: Boolean(s.autoRemind),
      status: s.status || 'active',
      notes: clampStr(s.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const t of localData.tasks) {
    const ref = doc(collection(db, 'workTasks'));
    batch.set(ref, {
      ownerId,
      title: clampStr(t.title, 180) || 'Công việc',
      category: t.category || 'other',
      relatedId: clampStr(idMap.get(t.relatedId) || t.relatedId, 128),
      relatedClientName: clampStr(t.relatedClientName, 120),
      dueDate: t.dueDate,
      priority: t.priority || 'medium',
      status: t.status || 'todo',
      progressPercent: clampNum(t.progressPercent || 0, 0, 100),
      notes: clampStr(t.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const r of localData.revenueEntries) {
    const ref = doc(collection(db, 'revenueEntries'));
    batch.set(ref, {
      ownerId,
      clientName: clampStr(r.clientName, 120) || 'Khách hàng',
      sourceType: r.sourceType || 'social_monthly',
      relatedId: clampStr(idMap.get(r.relatedId) || r.relatedId, 128),
      amount: clampNum(r.amount, 0, 1000000000),
      currency: r.currency || 'USD',
      billingMonth: r.billingMonth,
      paidDate: r.paidDate || '',
      status: r.status || 'pending',
      notes: clampStr(r.notes, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return totalCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'migrateLocalDataToFirestore');
  }
}

