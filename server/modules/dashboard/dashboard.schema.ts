/** Home dashboard of an account: what it manages as a property member, and what it rents as a tenant. Dates are ISO `YYYY-MM-DD`. */

/** A period that needs action: `unresolved`, or still running although its end date has arrived. */
export interface IDuePeriod {
  id: string;
  status: "active" | "unresolved";
  propertyId: string;
  propertyName: string;
  leaseId: string;
  unitName: string;
  startDate: string;
  endDate: string;
}

/** A pending / partial invoice past its due date. */
export interface IOverdueInvoice {
  id: string;
  propertyId: string;
  propertyName: string;
  leaseId: string;
  unitName: string;
  title: string;
  dueDate: string;
  /** invoice amount minus confirmed payments */
  outstanding: number;
}

/** A payment waiting for an admin to confirm. */
export interface IPendingPayment {
  id: string;
  invoiceId: string;
  propertyId: string;
  propertyName: string;
  leaseId: string;
  unitName: string;
  amount: number;
  paidOn: string;
}

export interface IOpenRequest {
  id: string;
  propertyId: string;
  propertyName: string;
  unitName: string | null;
  type: string;
  title: string;
  priority: string;
  status: string;
  createdAt: string;
}

/** `total` counts everything; `items` is the first few, most urgent first. */
export interface IDashboardList<T> {
  total: number;
  items: T[];
}

/** One property the account manages, with what is going on in it. */
export interface IPortfolioProperty {
  id: string;
  name: string;
  category: string;
  address: string;
  units: number;
  occupiedUnits: number;
  /** pending / partial invoices, due or not */
  unpaidInvoices: number;
  overdueInvoices: number;
  /** open or in progress */
  openRequests: number;
  urgentRequests: number;
  /** payments waiting to be confirmed */
  pendingPayments: number;
}

/** One started lease of the account as tenant; its names, status and rent come from `GET /api/lease`. */
export interface IRental {
  leaseId: string;
  address: string;
  floor: number;
  area: number;
  /** Invoices with something left to pay once reported payments are taken off; `amount` is that rest. */
  unpaid: { count: number; amount: number; overdue: boolean; next: { invoiceId: string; dueDate: string } | null };
  /** reported, not confirmed yet */
  awaitingAmount: number;
  /** billing periods over or unresolved, as in `periodsToClose` */
  periodsToClose: number;
  /** the running billing period */
  period: { startDate: string; endDate: string } | null;
}

export interface IDashboardResponse {
  management: {
    properties: { total: number; units: number; occupiedUnits: number };
    /** every managed property, by name */
    portfolio: IPortfolioProperty[];
    periodsToClose: IDashboardList<IDuePeriod>;
    requests: IDashboardList<IOpenRequest> & { maintenance: number; closeLease: number };
    overdueInvoices: IDashboardList<IOverdueInvoice> & { outstanding: number };
    payments: IDashboardList<IPendingPayment> & { collectedThisMonth: number };
  };
  tenant: {
    leases: { total: number; active: number };
    rentals: IRental[];
    periodsToClose: IDashboardList<IDuePeriod>;
    overdueInvoices: IDashboardList<IOverdueInvoice> & { outstanding: number };
    /** payments this account reported that nobody has confirmed yet */
    payments: IDashboardList<IPendingPayment> & { paidThisMonth: number };
  };
}
