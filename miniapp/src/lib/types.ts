import type { IResolveCharges } from "@billing/close";
/**
 * The subset of the backend's responses this app reads. Kept here so the mini app builds on its own; the source of
 * truth is `server/modules/<module>/<module>.schema.ts` in the repo root.
 */
export type Paginated<T> = { items: T[]; total: number; page: number; pageSize: number };

export type PropertyRole = "owner" | "admin" | "technician" | "viewer";
export type InvoiceStatus = "pending" | "partial" | "paid" | "cancelled";
export type PaymentMethod = "cash" | "bank_transfer";
export type RequestType = "maintenance" | "close_lease" | "close_period" | "enquiry";
export type RequestStatus = "open" | "in_progress" | "resolved" | "rejected" | "cancelled";
export type RequestPriority = "low" | "normal" | "high" | "urgent";

export type Me = {
  id: string;
  phoneNumber: string;
  displayName: string;
  properties: { propertyId: string; propertyName: string; role: PropertyRole }[];
  leaseCount: number;
};

export type PropertyAddress = { id: string; street: string; ward: { name: string }; province: { name: string } };

export type ManagedProperty = {
  name: string;
  category: PropertyCategory;
  street: string;
  ward: { code: number; name: string; codename: string; provinceCode: number };
  province: { code: number; name: string; codename: string };
  latitude: number | null;
  longitude: number | null;
  rentPriceFrom: number | null;
  rentPriceTo: number | null;
  rentNegotiable: boolean;
  rules: string[];
  role: PropertyRole;
  /** storage keys, in gallery order */
  images: string[];
  imageUrls: string[];
  headerImage: string | null;
  units: { id: string; name: string; area: number; floor: number; rentPrice: number | null; rentNegotiable: boolean }[];
  referenceAddresses: { id: string; name: string; distance: number | null }[];
};

export type LeaseSummary = {
  id: string;
  unitId: string;
  status: Lease["status"];
  currentRent: number | null;
  tenants: { accountId: string; displayName: string; phoneNumber: string }[];
  members: { id: string; name: string; phoneNumber: string | null }[];
};

export type Subscription = { id: string; serviceName: string; serviceId: string; usageBase: UsageBase; meterId: string | null; meterName: string | null; quantity: number; details: string | null; startDate: string; endDate: string | null };

export type ManagedLease = Omit<LeaseSummary, "members"> & {
  unitName: string;
  startDate: string;
  endDate: string | null;
  terminatedAt: string | null;
  depositAmount: number;
  firstPeriodEnd: string | null;
  subscriptions: Subscription[];
  pendingInvites: string[];
  handovers: Handover[];
  members: { id: string; name: string; phoneNumber: string | null; yearOfBirth: number }[];
};

export type AgreementTemplate = { id: string; name: string; isDefault: boolean };

export type UsageBase = "meter" | "lease" | "device" | "member";
export type PriceTier = { upTo: number | null; rate: number };
export type Service = { id: string; name: string; usageBase: UsageBase; unitOfMeasure: string | null; prices: { effectiveDate: string; tiers: PriceTier[] }[] };

export type InventoryItem = { id: string; name: string };
export type ItemCondition = "good" | "damaged" | "missing";
export type Handover = { id: string; itemId: string; itemName: string; quantity: number; condition: ItemCondition; description: string | null };

export type PropertyStats = {
  requests: { maintenanceOpen: number; closeLeaseOpen: number };
  payments: { collectedThisMonth: number; awaitingConfirmation: number };
  invoices: { overdue: number };
};

export type DuePeriod = { id: string; status: "active" | "unresolved"; propertyId: string; propertyName: string; leaseId: string; unitName: string; endDate: string };
export type OverdueInvoice = { id: string; propertyId: string; propertyName: string; leaseId: string; unitName: string; title: string; dueDate: string; outstanding: number };
export type PendingPayment = { id: string; invoiceId: string; propertyId: string; propertyName: string; leaseId: string; unitName: string; amount: number; paidOn: string };
export type OpenRequest = { id: string; propertyId: string; propertyName: string; unitName: string | null; title: string; priority: RequestPriority; status: RequestStatus };
type List<T> = { total: number; items: T[] };

export type PortfolioProperty = {
  id: string;
  name: string;
  category: PropertyCategory;
  address: string;
  units: number;
  occupiedUnits: number;
  unpaidInvoices: number;
  overdueInvoices: number;
  openRequests: number;
  urgentRequests: number;
  pendingPayments: number;
};
export type Rental = {
  leaseId: string;
  address: string;
  floor: number;
  area: number;
  unpaid: { count: number; amount: number; overdue: boolean; next: { invoiceId: string; dueDate: string } | null };
  awaitingAmount: number;
  periodsToClose: number;
  period: { startDate: string; endDate: string } | null;
};

export type Dashboard = {
  management: {
    properties: { total: number; units: number; occupiedUnits: number };
    portfolio: PortfolioProperty[];
    periodsToClose: List<DuePeriod>;
    requests: List<OpenRequest>;
    overdueInvoices: List<OverdueInvoice> & { outstanding: number };
    payments: List<PendingPayment> & { collectedThisMonth: number };
  };
  tenant: { rentals: Rental[]; periodsToClose: List<DuePeriod>; overdueInvoices: List<OverdueInvoice>; payments: List<PendingPayment> };
};

export type Invitation = {
  id: string;
  kind: "property" | "lease";
  role: PropertyRole | null;
  property: { id: string; name: string };
  lease: { id: string; unitName: string; startDate: string } | null;
  invitedBy: { displayName: string };
};

export type Lease = {
  id: string;
  propertyName: string;
  unitName: string;
  startDate: string;
  endDate: string | null;
  terminatedAt: string | null;
  status: "draft" | "upcoming" | "active" | "ended";
  currentRent: number | null;
  depositAmount: number;
};

/** The tenant's view of one lease (`/api/lease/:leaseId`). */
export type LeaseDetail = Lease & {
  members: { id: string; name: string; phoneNumber: string | null; yearOfBirth: number; leftAt: string | null }[];
  subscriptions: Pick<Subscription, "id" | "serviceName" | "usageBase" | "meterId" | "quantity" | "details" | "startDate" | "endDate">[];
  handovers: Pick<Handover, "id" | "itemName" | "quantity" | "condition" | "description">[];
};

export type MeterToRead = { meterId: string; serviceName: string; openingValue: number };

export type ResolveForm = Omit<IResolveCharges, "meters"> & {
  periodId: string;
  startDate: string;
  endDate: string;
  meters: (IResolveCharges["meters"][number] & { suggestedValue: number | null })[];
};

export type MyBilling = {
  unresolved: { id: string; startDate: string; endDate: string } | null;
  current: { id: string; startDate: string; endDate: string; rentAmount: number; services: { subscriptionId: string; serviceName: string }[]; meters: MeterToRead[] } | null;
};

export type Invoice = {
  id: string;
  leaseId: string;
  /** Staff lists only. */
  unitName?: string;
  title: string;
  amount: number;
  paidAmount: number;
  /** Tenant lists only: reported, not confirmed yet. */
  pendingAmount?: number;
  dueDate: string;
  status: InvoiceStatus;
};

export type Payment = {
  id: string;
  amount: number;
  method: PaymentMethod;
  status: "pending" | "confirmed" | "rejected";
  paidOn: string;
  evidence: string[];
  /** Staff view only. */
  reference?: string | null;
};

export type InvoiceDetail = Invoice & {
  items: { id: string; title: string; amount: number; voided?: boolean }[];
  payments: Payment[];
};

export type RequestSummary = {
  id: string;
  unitName: string | null;
  type: RequestType;
  title: string;
  description: string | null;
  priority: RequestPriority;
  status: RequestStatus;
  requestedBy: { displayName: string };
  requestedCloseDate: string | null;
  createdAt: string;
};

export type RequestDetail = RequestSummary & {
  comments: { id: string; author: { displayName: string }; body: string; createdAt: string }[];
};

export type BillingPeriod = { id: string; status: "active" | "closed" | "unresolved"; leaseId: string; unitName: string; startDate: string; endDate: string; rentAmount: number };

export type BillingPeriodDetail = BillingPeriod & {
  usages: { id: string; serviceName: string; usageBase: string; meterId: string | null; openingReading: { value: number } | null }[];
};

export type Meter = { id: string; unitId: string; serviceId: string; name: string; unitName: string; serviceName: string; serialNumber: string | null };
export type Reading = { id: string; readOn: string; readAt: string; value: number };

export type Notification = {
  id: string;
  targetType: "lease" | "invitation" | "agreement" | "billing_period" | "request" | "request_comment" | "invoice" | "payment";
  title: string;
  body: string;
  area: "admin" | "dashboard";
  metadata: { propertyId?: string; leaseId?: string; requestId?: string; invoiceId?: string };
  readAt: string | null;
  createdAt: string;
};

export type PropertyCategory = "apartment" | "house" | "mini_apartment" | "office";
export type VerificationStatus = "none" | "registered" | "verified";

/** What anyone may see of a property (`/api/public/properties`). */
export type PublicProperty = {
  id: string;
  name: string;
  category: PropertyCategory;
  street: string;
  province: { name: string };
  ward: { name: string };
  rentPriceFrom: number | null;
  rentPriceTo: number | null;
  rentNegotiable: boolean;
  unitCount: number;
  verificationStatus: VerificationStatus;
  referenceAddresses: { slug: string; name: string; distance: number | null }[];
};
export type PublicPropertyCard = PublicProperty & {
  headerImageUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  /** only when searching around a point */
  distanceMeters?: number;
};
export type PublicPropertyDetail = PublicProperty & {
  imageUrls: string[];
  rules: string[];
  units: { id: string; name: string; area: number; floor: number; bedrooms: number | null; bathrooms: number | null; rentPrice: number | null; rentNegotiable: boolean }[];
  emptyUnitIds: string[];
  inventoryItems: string[];
  services: {
    name: string;
    usageBase: string;
    unitOfMeasure: string | null;
    description: string | null;
    tiers: { upTo: number | null; rate: number }[];
  }[];
};
