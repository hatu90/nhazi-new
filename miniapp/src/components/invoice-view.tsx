import { useState } from "react";
import { openWebview } from "zmp-sdk/apis";
import { Button, useSnackbar } from "zmp-ui";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet, useRole, useSend } from "@/lib/hooks";
import { errorText, invoiceTitle, t } from "@/lib/i18n";
import { useScope } from "@/lib/scope";
import type { InvoiceDetail } from "@/lib/types";
import { PaymentForm } from "@/components/payment-form";
import { Confirm, Empty, Facts, FormSheet, Query, Section, StatusBadge } from "@/components/ui";

type Review = { id: string; decision: "confirm" | "reject" };

/** One invoice with its payments, for the invoice page and the sheet. `onPay` gets what is left to pay. */
function InvoiceView({ invoiceId, barClass, onPay }: { invoiceId: string; barClass?: string; onPay: (owed: number) => void }) {
  const scope = useScope();
  const { canManage } = useRole(scope.propertyId ?? "");
  const { openSnackbar } = useSnackbar();
  const path = `${scope.api}/invoices/${invoiceId}`;
  const query = useGet<InvoiceDetail>(path);
  const [reviewing, setReviewing] = useState<Review | null>(null);
  const review = useSend<Review>("POST", ({ id, decision }) => `${path}/payments/${id}/${decision}`, { done: t.saved });

  /** Attachments are private: ask for a short-lived link, then open it. */
  const openFile = async (leaseId: string, file: string) => {
    try {
      const base = scope.staff ? `${scope.api}/leases/${leaseId}` : scope.api;
      const { url } = await api<{ url: string }>(`${base}/files?path=${encodeURIComponent(file)}`);
      await openWebview({ url }).catch(() => window.open(url, "_blank", "noopener"));
    } catch (error) {
      openSnackbar({ text: errorText(error), type: "error" });
    }
  };

  return (
    <>
      <Query query={query}>
        {(invoice) => {
          const open = invoice.status === "pending" || invoice.status === "partial";
          const owed = invoice.status === "cancelled" ? 0 : invoice.amount - invoice.paidAmount;
          // A tenant's payment counts once confirmed; what they already reported is not asked for again.
          const reported = scope.staff ? 0 : invoice.payments.reduce((sum, p) => (p.status === "pending" ? sum + p.amount : sum), 0);
          const canPay = open && owed - reported > 0 && (!scope.staff || canManage);
          return (
            <>
              <Section title={invoiceTitle(invoice.title)} action={<StatusBadge status={invoice.status} />}>
                <Facts
                  rows={[
                    [t.due, formatDate(invoice.dueDate)],
                    [t.total, formatMoney(invoice.amount)],
                    [t.paid, formatMoney(invoice.paidAmount)],
                    [t.outstanding, <b>{formatMoney(owed)}</b>],
                  ]}
                />
                <Facts rows={invoice.items.filter((item) => !item.voided).map((item) => [invoiceTitle(item.title), formatMoney(item.amount)])} />
              </Section>
              <Section title={t.payments}>
                {invoice.payments.length ? null : <Empty text={t.noPayments} />}
                {invoice.payments.map((payment) => (
                  <div key={payment.id} className="card card-body">
                    <div className="row-between">
                      <b>{formatMoney(payment.amount)}</b>
                      <StatusBadge status={payment.status} />
                    </div>
                    <div className="sub">
                      {[formatDate(payment.paidOn), t.methods[payment.method], payment.reference].filter(Boolean).join(" · ")}
                    </div>
                    {payment.evidence.length ? (
                      <div className="actions">
                        {payment.evidence.map((file, i) => (
                          <button key={file} type="button" className="chip" onClick={() => void openFile(invoice.leaseId, file)}>
                            {t.photo} {i + 1}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {scope.staff && canManage && payment.status === "pending" ? (
                      <div className="actions">
                        <Button size="small" variant="secondary" disabled={review.isPending} onClick={() => setReviewing({ id: payment.id, decision: "reject" })}>
                          {t.reject}
                        </Button>
                        <Button size="small" disabled={review.isPending} onClick={() => setReviewing({ id: payment.id, decision: "confirm" })}>
                          {t.confirm}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </Section>
              {canPay ? (
                <div className={barClass}>
                  <Button fullWidth onClick={() => onPay(owed - reported)}>
                    {scope.staff ? t.recordPayment : t.reportPayment}
                  </Button>
                </div>
              ) : null}
            </>
          );
        }}
      </Query>
      {reviewing ? (
        <Confirm
          title={`${reviewing.decision === "confirm" ? t.confirm : t.reject}?`}
          onConfirm={() => review.mutate(reviewing)}
          onClose={() => setReviewing(null)}
        />
      ) : null}
    </>
  );
}

/** The invoice and the form that pays it, which the page and the sheet lay out differently. */
function usePaying(invoiceId: string) {
  const scope = useScope();
  const [owed, setOwed] = useState<number | null>(null);
  const done = () => setOwed(null);
  const form = owed === null ? null : <PaymentForm path={`${scope.api}/invoices/${invoiceId}`} owed={owed} leaseId={scope.leaseId} onDone={done} />;
  return { form, pay: setOwed, done, title: scope.staff ? t.recordPayment : t.reportPayment };
}

export function InvoicePageBody({ invoiceId }: { invoiceId: string }) {
  const paying = usePaying(invoiceId);
  return (
    <>
      <InvoiceView invoiceId={invoiceId} barClass="bar" onPay={paying.pay} />
      {paying.form ? (
        <FormSheet title={paying.title} onClose={paying.done}>
          {paying.form}
        </FormSheet>
      ) : null}
    </>
  );
}

/** Paying swaps the sheet's content for the form, so sheets never stack; saving returns to the invoice. */
export function InvoiceSheet({ invoiceId, onClose }: { invoiceId: string; onClose: () => void }) {
  const paying = usePaying(invoiceId);
  return (
    <FormSheet title={paying.form ? paying.title : t.invoice} onClose={onClose}>
      {paying.form ? (
        <>
          {paying.form}
          <Button fullWidth variant="tertiary" onClick={paying.done}>
            {t.cancel}
          </Button>
        </>
      ) : (
        <InvoiceView invoiceId={invoiceId} onPay={paying.pay} />
      )}
    </FormSheet>
  );
}
