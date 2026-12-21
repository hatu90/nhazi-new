import { List } from "zmp-ui";
import { formatMoney } from "@/lib/format";
import { invoiceTitle, t } from "@/lib/i18n";
import type { Invoice } from "@/lib/types";
import { Ico, StatusBadge, wrapped } from "@/components/ui";

/** What the tenant has not yet paid or reported. */
const unreported = (invoice: Invoice) =>
  invoice.status === "pending" || invoice.status === "partial" ? invoice.amount - invoice.paidAmount - (invoice.pendingAmount ?? 0) : 0;

/** A row of an invoice list. */
export function InvoiceRow({ invoice, detail, onClick }: { invoice: Invoice; detail: string; onClick: () => void }) {
  return (
    <List.Item
      title={wrapped(invoiceTitle(invoice.title))}
      subTitle={detail}
      suffix={
        <div className="row">
          <div className="end">
            <b>{formatMoney(invoice.amount)}</b>
            <StatusBadge status={invoice.status} />
            {invoice.pendingAmount && !unreported(invoice) ? <span className="muted">{t.awaitingConfirmation}</span> : null}
          </div>
          <Ico name="zi-chevron-right" />
        </div>
      }
      onClick={onClick}
    />
  );
}
