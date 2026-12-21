/**
 * Pure planning: invoice lines, overrides and refund / credit suggestions. No I/O, so it is testable and the
 * numbers come from the same calculator the frontend runs (lib/billing/pricing).
 */
import { unusedOf } from "@/lib/billing/lines";
import { prorate } from "@/lib/billing/pricing";
import { ConflictError, ValidationError } from "@/server/shared/errors";
import type { IBilledLine, INewRefundPlan } from "./lifecycle.repository";
import type { IExtraItem, IPlanItem, IPlanLine } from "./lifecycle.schema";

export { advanceLine, creditLines, meterLine, rentLine } from "@/lib/billing/lines";

// ── invoice lines ───────────────────────────────────────────────────────────────────
export const depositLine = (amount: number): IPlanLine => ({ key: "deposit", kind: "deposit", title: "Tiền cọc", amount, detail: null });

// ── overrides ───────────────────────────────────────────────────────────────────────
/** Apply the admin's typed amounts to the suggestions, add their extra lines, and drop the keys. */
export function finalize(lines: IPlanLine[], overrides: Record<string, number>, extra: IExtraItem[] = [], allowedExtraKeys: string[] = []): IPlanItem[] {
  const keys = new Set([...lines.map((l) => l.key), ...allowedExtraKeys]);
  for (const k of Object.keys(overrides)) {
    if (!keys.has(k)) throw new ValidationError("Unknown line in overrides", { fieldErrors: { overrides: [`Unknown line "${k}". Available: ${[...keys].join(", ") || "none"}`] } });
  }
  const items: IPlanItem[] = lines.map(({ key, ...l }) => ({ ...l, amount: overrides[key] ?? l.amount }));
  for (const e of extra) items.push({ kind: e.kind, title: e.title, amount: e.amount, detail: null });
  if (items.reduce((s, i) => s + i.amount, 0) < 0) {
    throw new ValidationError("Invoice total cannot be negative", { fieldErrors: { overrides: ["Credits exceed the charges: lower a credit or settle it as a refund"] } });
  }
  return items;
}

export const amountOf = (items: IPlanItem[], kind: IPlanItem["kind"]) => items.find((i) => i.kind === kind)?.amount;

// ── refund (prefilled; admin may type another amount within the limits) ──────────────
/**
 * Unused rent + unused non-meter services of the last period, and the deposit.
 * Suggestions never exceed the line's charge nor what was actually paid on its invoice (money goes back where it came from);
 * a typed override is validated against the same limits.
 */
export function planRefund(
  billed: IBilledLine[],
  period: { start: string; plannedEnd: string; terminatedAt: string; id: string },
  overrides: Record<string, number>,
  opts: { method?: "cash" | "bank_transfer"; note?: string },
  /** false: size the lines from what was charged only (the value held), ignoring what was paid */
  capByPaid = true,
): { refund: INewRefundPlan | null; keys: string[]; itemKeys: string[] } {
  const room = new Map<string, number>(); // what each invoice can still give back
  for (const b of billed) room.set(b.invoiceId, Math.max(0, b.invoicePaid - b.invoiceRefunded));

  const order: Record<IBilledLine["role"], number> = { rent: 0, service: 1, deposit: 2 };
  const keys: string[] = [];
  const items: INewRefundPlan["items"] = [];
  const itemKeys: string[] = [];
  for (const b of [...billed].sort((a, c) => order[a.role] - order[c.role])) {
    const key = b.role === "rent" ? "refund:rent" : b.role === "deposit" ? "refund:deposit" : `refund:service:${b.subscriptionId}`;
    keys.push(key);
    const lineRoom = b.amount - b.refunded;
    const { unused: unusedDays, total: totalDays } = b.role === "deposit" ? { unused: 0, total: 0 } : unusedOf(b, period, period.terminatedAt);
    const suggested = b.role === "deposit" ? b.amount : unusedDays > 0 ? prorate(b.amount, unusedDays, totalDays) : 0;
    const typed = overrides[key];
    const invoiceRoom = capByPaid ? (room.get(b.invoiceId) ?? 0) : Number.POSITIVE_INFINITY;
    let amount: number;
    if (typed !== undefined) {
      if (typed > lineRoom) throw new ConflictError(`${key}: exceeds what is left on the invoice line (${lineRoom})`, "REFUND_EXCEEDS_CHARGE");
      if (typed > invoiceRoom) throw new ConflictError(`${key}: exceeds what is still refundable from what was paid on the invoice (${invoiceRoom})`, "REFUND_EXCEEDS_PAID");
      amount = typed;
    } else {
      amount = Math.min(suggested, lineRoom, invoiceRoom);
    }
    if (amount <= 0) continue;
    room.set(b.invoiceId, invoiceRoom - amount);
    itemKeys.push(key);
    const partial = b.role !== "deposit";
    items.push({
      invoiceId: b.invoiceId,
      invoiceItemId: b.invoiceItemId,
      kind: b.role === "deposit" ? "deposit" : b.role === "rent" ? "unused_rent" : "unused_service",
      title: b.role === "deposit" ? "Tiền cọc" : b.title,
      chargedAmount: b.amount,
      ...(partial && { unusedDays, totalDays }),
      amount,
    });
  }
  for (const k of Object.keys(overrides)) {
    if (k.startsWith("refund:") && !keys.includes(k)) throw new ValidationError("Unknown refund line", { fieldErrors: { overrides: [`Unknown line "${k}". Available: ${keys.join(", ") || "none"}`] } });
  }
  return { refund: items.length ? { billingPeriodId: period.id, ...opts, items } : null, keys, itemKeys };
}
