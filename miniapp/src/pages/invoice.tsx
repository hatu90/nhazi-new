import { useState } from "react";
import { useParams } from "react-router-dom";
import { openWebview } from "zmp-sdk/apis";
import { Button, Header, Page, useSnackbar } from "zmp-ui";
import { api } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet, useRole, useSend } from "@/lib/hooks";
import { errorText, invoiceTitle, t } from "@/lib/i18n";
import { useScope } from "@/lib/scope";
import type { InvoiceDetail } from "@/lib/types";
import { PaymentSheet } from "@/components/payment-sheet";
import { Confirm, Empty, Facts, Query, Section, StatusBadge } from "@/components/ui";

type Review = { id: string; decision: "confirm" | "reject" };

export default function InvoicePage() {
  const scope = useScope();
  const { invoiceId } = useParams();
  const { canManage } = useRole(scope.propertyId ?? "");
  const { openSnackbar } = useSnackbar();
  const path = `${scope.api}/invoices/${invoiceId}`;
  const query = useGet<InvoiceDetail>(path);
  const [paying, setPaying] = useState(false);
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
    <Page className="page-bg with-bar">
      <Header title={t.invoice} />
      <Query query={query}>
        {(invoice) => {
          const open = invoice.status === "pending" || invoice.status === "partial";
          const owed = invoice.status === "cancelled" ? 0 : invoice.amount - invoice.paidAmount;
          const canPay = open && owed > 0 && (!scope.staff || canManage);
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
                <div className="bar">
                  <Button fullWidth onClick={() => setPaying(true)}>
                    {scope.staff ? t.recordPayment : t.reportPayment}
                  </Button>
                </div>
              ) : null}
              {paying ? <PaymentSheet path={path} owed={owed} leaseId={scope.leaseId} onClose={() => setPaying(false)} /> : null}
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
    </Page>
  );
}
