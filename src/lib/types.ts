/**
 * Domain types, following the "How everything connects" section of the
 * My Business Hub blueprint (v3). The SLOT ties the system together:
 * contributions, payouts and Benta Slot sales hang off a slot, not a person.
 *
 * All money values are integer CENTAVOS (₱1.00 = 100) to avoid floating-point
 * errors. The backend should store them as DECIMAL(12,2).
 */

export type ID = string;
/** ISO date, YYYY-MM-DD */
export type ISODate = string;
/** ISO timestamp */
export type ISODateTime = string;
/** Integer centavos */
export type Cents = number;

export type Frequency = "weekly" | "monthly";
export type PaymentMethod = "GCash" | "Bank transfer" | "Cash" | "Other" | "Payout deduction";

export interface Person {
  id: ID;
  fullName: string;
  contactNumber: string;
  messengerName: string;
  address?: string;
  notes?: string;
  active: boolean;
  createdAt: ISODate;
}

export type GroupStoredStatus = "Open" | "Full" | "Active" | "Completed";
/** Status the admin sets by hand. Left empty, the system works it out from dates and slots. */
export type GroupManualStatus = "Open" | "Full" | "Active" | "Completed";

export interface Group {
  id: ID;
  name: string;
  description?: string;
  contribution: Cents;
  frequency: Frequency;
  /** current number of members (one slot each); grows and shrinks as members join or leave */
  slotCount: number;
  startDate: ISODate;
  adminFee: Cents;
  graceDays: number;
  /** admin-edited schedule; when absent the due dates are generated from startDate + frequency */
  dueDates?: ISODate[];
  /** admin-edited payout date per position (index 0 = position 1) */
  payoutDates?: ISODate[];
  /** admin-edited payout per member; when absent it is pot − admin fee */
  payoutAmount?: Cents;
  /** admin-set status; overrides the automatic one */
  status?: GroupManualStatus;
  /** archived groups leave Paluwagan Management and appear under Settings > Archived Groups, records intact */
  archived?: { at: ISODateTime };
  createdAt: ISODate;
}

export type SaleStatus = "Available" | "Reserved" | "Transferred" | "Completed" | "Cancelled";

export interface Slot {
  id: ID;
  groupId: ID;
  position: number;
  /** null while the seat is still unassigned */
  originalMemberId: ID | null;
  /** current holder: receives the payout and owes future contributions */
  holderId: ID | null;
  /** date the member joined the group (slot assigned) */
  joinedAt?: ISODate;
}

export interface Contribution {
  id: ID;
  slotId: ID;
  groupId: ID;
  period: number;
  dueDate: ISODate;
  amountDue: Cents;
  /** who owes this period (changes to the buyer after a Benta Slot transfer) */
  payerId: ID | null;
}

export interface PaymentAllocation {
  contributionId: ID;
  amount: Cents;
}

export interface Payment {
  id: ID;
  kind: "contribution" | "slot_purchase";
  personId: ID;
  allocations: PaymentAllocation[];
  saleId?: ID;
  amount: Cents;
  dateReceived: ISODate;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  recordedBy: string;
  recordedAt: ISODateTime;
  voided?: { reason: string; by: string; at: ISODateTime };
}

export interface Payout {
  id: ID;
  slotId: ID;
  groupId: ID;
  scheduledDate: ISODate;
  scheduledAmount: Cents;
  release?: {
    date: ISODate;
    amount: Cents;
    method: PaymentMethod;
    reference?: string;
    recipientId: ID;
    deductedArrears: Cents;
    recordedBy: string;
    recordedAt: ISODateTime;
  };
  voidedReleases: { date: ISODate; amount: Cents; reason: string; by: string; at: ISODateTime }[];
}

export interface SlotSale {
  id: ID;
  slotId: ID;
  sellerId: ID;
  buyerId: ID | null;
  price: Cents;
  status: SaleStatus;
  listedAt: ISODate;
  reservedAt?: ISODate;
  transferredAt?: ISODate;
  buyerPaymentId?: ID;
  sellerPaid?: { date: ISODate; method: PaymentMethod; reference?: string; at: ISODateTime };
  cancelled?: { reason: string; at: ISODateTime; refunded: Cents };
  reversed?: { reason: string; at: ISODateTime; refunded: Cents; repaid: Cents };
}

export type LedgerCategory =
  | "Contribution"
  | "Slot purchase"
  | "Seller proceeds"
  | "Payout"
  | "Refund"
  | "Adjustment";

export interface LedgerEntry {
  id: ID;
  date: ISODate;
  category: LedgerCategory;
  direction: "in" | "out";
  amount: Cents;
  personId: ID | null;
  groupId: ID | null;
  slotId: ID | null;
  description: string;
  sourceType: "payment" | "payout" | "sale";
  sourceId: ID;
  /** set when the source was voided (shown with strike-through) */
  voided?: boolean;
  /** an Adjustment entry that reverses another ledger entry */
  reverses?: ID;
  createdAt: ISODateTime;
}

export type AuditAction =
  | "login"
  | "login_failed"
  | "logout"
  | "create"
  | "edit"
  | "record"
  | "void"
  | "release"
  | "list"
  | "reserve"
  | "transfer"
  | "seller_paid"
  | "cancel"
  | "archive"
  | "reverse"
  | "alert_ack"
  | "alert_resolve"
  | "settings";

export interface AuditLog {
  id: ID;
  at: ISODateTime;
  admin: string;
  action: AuditAction;
  entity: string;
  entityId?: ID;
  summary: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  /** Activity Log fields, filled in when the action is recorded */
  category?: ActivityCategory;
  personId?: ID;
  groupId?: ID;
  amount?: Cents;
}

export type ActivityCategory = "Payments" | "Payouts" | "Members" | "Paluwagan Groups" | "Benta Slot" | "Buyers" | "Settings";

export type Severity = "critical" | "error" | "warning" | "info";
export type AlertModule = "People" | "Groups" | "Payments" | "Payouts" | "Benta Slot" | "System";

export interface Alert {
  key: string;
  severity: Severity;
  title: string;
  description: string;
  module: AlertModule;
  href?: string;
  recordLabel?: string;
  detectedAt: ISODateTime;
  /** derived alerts clear automatically when the condition is fixed; event alerts must be resolved by Admin */
  kind: "derived" | "event";
}

export interface AlertState {
  status: "acknowledged" | "resolved";
  note?: string;
  at: ISODateTime;
}

export interface Settings {
  adminName: string;
  adminEmail: string;
  businessName: string;
  businessContact: string;
  businessEmail: string;
  defaultFrequency: Frequency;
  defaultGraceDays: number;
  defaultAdminFee: Cents;
  paymentMethods: PaymentMethod[];
  allowPartial: boolean;
  sessionTimeoutMinutes: number;
  notifyOverdue: boolean;
  notifyPayouts: boolean;
}

export interface DB {
  people: Person[];
  groups: Group[];
  slots: Slot[];
  contributions: Contribution[];
  payments: Payment[];
  payouts: Payout[];
  sales: SlotSale[];
  ledger: LedgerEntry[];
  audit: AuditLog[];
  eventAlerts: Alert[];
  alertStates: Record<string, AlertState>;
  /** notification keys the admin has marked as read */
  readNotifications: string[];
  settings: Settings;
}
