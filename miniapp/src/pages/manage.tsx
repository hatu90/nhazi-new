import { useNavigate } from "react-router-dom";
import { Header, Page } from "zmp-ui";
import { formatDate, formatMoney } from "@/lib/format";
import { useGet, useMe } from "@/lib/hooks";
import { invoiceTitle, t } from "@/lib/i18n";
import type { Dashboard } from "@/lib/types";
import { Badge, Empty, Query, Row, Section, StatusBadge } from "@/components/ui";

/** The few most urgent items of each kind; the full lists are inside each property. */
function Urgent({ data }: { data: Dashboard["management"] }) {
  const navigate = useNavigate();
  const { payments, periodsToClose, requests, overdueInvoices } = data;
  return (
    <>
      {payments.total ? (
        <Section title={t.paymentsToConfirm} action={<Badge tone="warning">{payments.total}</Badge>}>
          {payments.items.map((p) => (
            <Row
              key={p.id}
              title={`${p.propertyName} · ${p.unitName}`}
              detail={formatDate(p.paidOn)}
              trailing={<b>{formatMoney(p.amount)}</b>}
              onClick={() => navigate(`/manage/${p.propertyId}/invoices/${p.invoiceId}`)}
            />
          ))}
        </Section>
      ) : null}
      {periodsToClose.total ? (
        <Section title={t.periodDue} action={<Badge tone="warning">{periodsToClose.total}</Badge>}>
          {periodsToClose.items.map((p) => (
            <Row
              key={p.id}
              title={`${p.propertyName} · ${p.unitName}`}
              detail={`${t.endsOn} ${formatDate(p.endDate)}${p.status === "unresolved" ? ` · ${t.status.unresolved}` : ""}`}
              onClick={() => navigate(`/manage/${p.propertyId}/leases/${p.leaseId}`)}
            />
          ))}
        </Section>
      ) : null}
      {requests.total ? (
        <Section title={t.requests} action={<Badge tone="info">{requests.total}</Badge>}>
          {requests.items.map((r) => (
            <Row
              key={r.id}
              title={r.title}
              detail={[r.propertyName, r.unitName].filter(Boolean).join(" · ")}
              trailing={<StatusBadge status={r.status} />}
              onClick={() => navigate(`/manage/${r.propertyId}/requests/${r.id}`)}
            />
          ))}
        </Section>
      ) : null}
      {overdueInvoices.total ? (
        <Section title={t.overdue} action={<Badge tone="danger">{overdueInvoices.total}</Badge>}>
          {overdueInvoices.items.map((i) => (
            <Row
              key={i.id}
              title={invoiceTitle(i.title)}
              detail={`${i.propertyName} · ${i.unitName}`}
              trailing={<b className="error">{formatMoney(i.outstanding)}</b>}
              onClick={() => navigate(`/manage/${i.propertyId}/invoices/${i.id}`)}
            />
          ))}
        </Section>
      ) : null}
    </>
  );
}

export default function ManagePage() {
  const navigate = useNavigate();
  const me = useMe();
  const dashboard = useGet<Dashboard>("/api/me/dashboard");
  return (
    <Page className="page-bg">
      <Header title={t.manage} />
      <Query query={dashboard}>{(data) => <Urgent data={data.management} />}</Query>
      <Section title={t.properties}>
        <Query query={me}>
          {({ properties }) =>
            properties.length ? (
              properties.map((p) => (
                <Row key={p.propertyId} title={p.propertyName} trailing={<Badge>{t.roles[p.role]}</Badge>} onClick={() => navigate(`/manage/${p.propertyId}`)} />
              ))
            ) : (
              <Empty icon="zi-home" text={t.noProperties} />
            )
          }
        </Query>
      </Section>
    </Page>
  );
}
