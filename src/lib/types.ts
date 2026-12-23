export type AppRole = 'USER' | 'OWNER' | 'ADMIN';
export type AppType = 'DOWNLOAD' | 'WEB';
export type PaymentMethod = 'PAYPAL' | 'MANUAL';
export type PaymentStatus =
  | 'NOT_REQUIRED'
  | 'PENDING'
  | 'REVIEW'
  | 'PAID'
  | 'REJECTED';
export type RequestStatus = 'AUTO_APPROVED' | 'DELIVERED' | 'REVOKED';
export type PublishFeeMode = 'FREE' | 'PAID';
export type ListingFeeStatus = 'NOT_REQUIRED' | 'PENDING' | 'REVIEW' | 'PAID' | 'REJECTED';

export interface AppCurrencyPrice {
  currency: string;
  amount: number;
}

export interface CurrentUser {
  id: string;
  username?: string | null;
  email: string;
  displayName: string | null;
  role: AppRole;
  canPublish?: boolean;
  publishFeeMode?: PublishFeeMode;
  publishFeeAmount?: number;
  publishFeeCurrency?: string;
  telegramChatId: string | null;
  emailOptIn: boolean;
  hasPassword?: boolean;
  createdAt?: string;
}

export interface AdminUserItem {
  id: string;
  username: string | null;
  email: string;
  displayName: string | null;
  role: AppRole;
  canPublish: boolean;
  publishFeeMode: PublishFeeMode;
  publishFeeAmount: number;
  publishFeeCurrency: string;
  appCount: number;
  createdAt: string;
}

export interface ListingFeeInboxItem {
  id: string;
  name: string;
  type: AppType;
  listingFeeStatus: ListingFeeStatus;
  listingFeeAmount: number;
  listingFeeCurrency: string;
  hasProof: boolean;
  proofName: string | null;
  createdAt: string;
  ownerEmail: string;
  ownerUsername: string | null;
}

export interface PublicConfig {
  manualInstructions: string;
  defaultCurrency: string;
  paypalConfigured: boolean;
  s3Configured: boolean;
  vapidPublic: string | null;
  hasAdmin: boolean;
}

export interface AppVersionItem {
  id: string;
  version: string;
  changelog: string | null;
  isLatest: boolean;
  fileName: string | null;
  fileSize: number | null;
  checksum: string | null;
  checksumVerifiedAt: string | null;
  createdAt: string;
  hasFile?: boolean;
  hasExternalUrl?: boolean;
}

export interface AppItem {
  id: string;
  ownerId?: string;
  ownerEmail?: string;
  ownerUsername?: string | null;
  name: string;
  description: string;
  type: AppType;
  price: number;
  currency: string;
  prices?: AppCurrencyPrice[];
  maxActivations: number;
  coverImage: string | null;
  published: boolean;
  listingFeeStatus?: ListingFeeStatus;
  listingFeeAmount?: number;
  listingFeeCurrency?: string;
  hasListingProof?: boolean;
  listingFeeProofName?: string | null;
  listingFeeRejectReason?: string | null;
  createdAt: string;
  latestVersion: AppVersionItem | null;
  versions?: AppVersionItem[];
}

export interface RequestItem {
  id: string;
  status: RequestStatus;
  paymentMethod: PaymentMethod | null;
  paymentStatus: PaymentStatus;
  paymentAmount: number;
  paymentCurrency: string;
  hasProof: boolean;
  paymentProofName: string | null;
  rejectReason: string | null;
  confirmedAt: string | null;
  createdAt: string;
  app: {
    id: string;
    name: string;
    type: AppType;
    price: number;
    currency: string;
    coverImage: string | null;
  };
  version: {
    id: string;
    version: string | null;
    fileName: string | null;
    checksumVerifiedAt: string | null;
  } | null;
  license: {
    key: string;
    maxActivations: number | null;
    revokedAt: string | null;
  } | null;
}

export interface InboxItem {
  id: string;
  paymentMethod: PaymentMethod | null;
  paymentStatus: PaymentStatus;
  paymentAmount: number;
  paymentCurrency: string | null;
  hasProof: boolean;
  paymentProofName: string | null;
  createdAt: string;
  userEmail: string;
  app: {
    id: string;
    name: string;
    type: AppType;
  };
}

export interface LicenseItem {
  id: string;
  key: string;
  appId?: string;
  appName?: string;
  userEmail?: string;
  maxActivations: number;
  activationCount: number;
  revokedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface AdminStats {
  totalUsers: number;
  totalApps: number;
  totalRequests: number;
  paidRequests: number;
  reviewRequests: number;
  pendingRequests: number;
}

export interface RequestCreationResponse {
  requestId: string;
  existing: boolean;
  next: 'download' | 'redirect' | 'paypal' | 'manual';
  paymentStatus?: PaymentStatus;
  approvalUrl?: string | null;
  paypalConfigured?: boolean;
  orderId?: string;
  instructions?: string;
  licenseKey?: string;
  message?: string;
}
