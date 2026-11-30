import { Timestamp } from 'firebase/firestore';

export type NavSection = 'overview' | 'web' | 'social' | 'tasks' | 'revenue';

export type WebServiceType = 'hosting' | 'domain' | 'combo';
export type WebServiceStatus = 'active' | 'renewed' | 'suspended';
export type WebCurrency = 'VND' | 'USD';

export type SocialPlatform = 'facebook' | 'instagram' | 'both';
export type SocialServicePackage = 'post_only' | 'combo_post_ads' | 'ads_only';
export type SocialCurrency = 'USD' | 'VND' | 'EUR' | 'AUD' | 'GBP';
export type PaymentStatus = 'paid' | 'pending' | 'overdue';
export type SocialStatus = 'active' | 'paused';

export interface ContentPromptItem {
  title: string;
  prompt: string;
}

export type TaskCategory = 'website' | 'hosting_renewal' | 'domain_renewal' | 'social_post' | 'other';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';

export type RevenueSourceType =
  | 'social_monthly'
  | 'social_ads_combo'
  | 'hosting_renewal'
  | 'domain_renewal'
  | 'website_build';

export interface WorkspacePreference {
  id: string;
  ownerId: string;
  usdToVndRate: number;
  reminderLeadMinutes: number;
  browserNotificationsEnabled: boolean;
  soundEnabled: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface WebService {
  id: string;
  ownerId: string;
  clientName: string;
  clientContact: string;
  domainName: string;
  serviceType: WebServiceType;
  packageName: string;
  registrationDate: string; // YYYY-MM-DD
  durationMonths: number;
  expiryDate: string; // YYYY-MM-DD
  renewalFee: number;
  currency: WebCurrency;
  status: WebServiceStatus;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SocialClient {
  id: string;
  ownerId: string;
  clientName: string;
  country: string;
  timezone: string;
  platform: SocialPlatform;
  servicePackage: SocialServicePackage;
  adBudget: number;
  facebookPageName: string;
  instagramHandle: string;
  contentPrompts: ContentPromptItem[];
  scheduleDayOfWeek: number; // 0 = Sun .. 6 = Sat
  scheduleTime: string; // HH:MM
  nextPostDate: string; // YYYY-MM-DD
  lastPostedDate: string; // "" or YYYY-MM-DD
  monthlyFee: number;
  currency: SocialCurrency;
  billingDay: number; // 1..31
  paymentStatus: PaymentStatus;
  postsCompletedThisMonth: number;
  autoRemind: boolean;
  status: SocialStatus;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface WorkTask {
  id: string;
  ownerId: string;
  title: string;
  category: TaskCategory;
  relatedId: string;
  relatedClientName: string;
  dueDate: string; // YYYY-MM-DD
  priority: TaskPriority;
  status: TaskStatus;
  progressPercent: number;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RevenueEntry {
  id: string;
  ownerId: string;
  clientName: string;
  sourceType: RevenueSourceType;
  relatedId: string;
  amount: number;
  currency: SocialCurrency;
  billingMonth: string; // YYYY-MM
  paidDate: string; // "" or YYYY-MM-DD
  status: PaymentStatus;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const DAY_OF_WEEK_VI: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  0: 'Chủ nhật',
};

export const ORDERED_DAYS_MON_SUN = [1, 2, 3, 4, 5, 6, 0];

export const INTERNATIONAL_TIMEZONES: { country: string; timezone: string; label: string }[] = [
  { country: 'United States (East)', timezone: 'America/New_York', label: 'Hoa Kỳ - New York (EST/EDT)' },
  { country: 'United States (West)', timezone: 'America/Los_Angeles', label: 'Hoa Kỳ - Los Angeles (PST/PDT)' },
  { country: 'United Kingdom', timezone: 'Europe/London', label: 'Anh Quốc - London (GMT/BST)' },
  { country: 'Australia', timezone: 'Australia/Sydney', label: 'Úc - Sydney (AEST/AEDT)' },
  { country: 'Germany', timezone: 'Europe/Berlin', label: 'Đức - Berlin (CET/CEST)' },
  { country: 'France', timezone: 'Europe/Paris', label: 'Pháp - Paris (CET/CEST)' },
  { country: 'Canada', timezone: 'America/Toronto', label: 'Canada - Toronto (EST/EDT)' },
  { country: 'Singapore', timezone: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { country: 'Japan', timezone: 'Asia/Tokyo', label: 'Nhật Bản - Tokyo (JST)' },
  { country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh', label: 'Việt Nam (ICT)' },
];

export const DEFAULT_HOSTING_PACKAGES = [
  'Hosting Cơ bản (5GB SSD)',
  'Hosting Pro Cloud (20GB NVMe)',
  'VPS Doanh nghiệp (4 vCPU)',
  'Tên miền .COM / .NET (1 năm)',
  'Tên miền .VN / .COM.VN (1 năm)',
  'Combo Web + Hosting + Domain',
];

export const SERVICE_PACKAGE_LABEL: Record<SocialServicePackage, string> = {
  post_only: 'Chỉ đăng bài tuần',
  combo_post_ads: 'Combo Đăng bài + Chạy Ads',
  ads_only: 'Chỉ chạy quảng cáo',
};
