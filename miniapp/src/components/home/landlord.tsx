import { useNavigate } from "react-router-dom";
import { formatDate, formatMoney } from "@/lib/format";
import { invoiceTitle, t } from "@/lib/i18n";
import type { Dashboard, Me } from "@/lib/types";
import { dueLabel, Meter, TaskList, type Task } from "@/components/home/shared";
import { Badge, Ico, Section } from "@/components/ui";

/** Rows shown on Home; the manage screen has the rest. */
const SHOWN = 5;

export const pendingCount = ({ payments, periodsToClose, requests, overdueInvoices }: Dashboard["management"]) =>
  payments.total + periodsToClose.total + requests.total + overdueInvoices.total;

function Overview({ data, showMoney }: { data: Dashboard["management"]; showMoney: boolean }) {
  const { units, occupiedUnits } = data.properties;
  return (
    <div className="hero-card" data-tone="primary">
      {showMoney ? (
        <>
          <div className="hero-label">{t.collectedThisMonth}</div>
          <div className="hero-amount">{formatMoney(data.payments.collectedThisMonth)}</div>
        </>
      ) : null}
      {units ? (
        <>
          <div className="row-between hero-label">
            <span>
              {t.occupied} {occupiedUnits}/{units}
            </span>
            <span>
              {t.vacant}: {units - occupiedUnits}
            </span>
          </div>
          <Meter label={t.occupied} ratio={occupiedUnits / units} />
        </>
      ) : (
        <div className="hero-label">{t.noUnits}</div>
      )}
      {showMoney && data.overdueInvoices.outstanding ? (
        <div className="hero-foot row-between">
          <span>{t.overdueOwed}</span>
          <b>{formatMoney(data.overdueInvoices.outstanding)}</b>
        </div>
      ) : null}
    </div>
  );
}

export function LandlordHome({ data, properties }: { data: Dashboard["management"]; properties: Me["properties"] }) {
  const navigate = useNavigate();
  const request = (r: Dashboard["management"]["requests"]["items"][number]): Task => ({
    key: r.id,
    icon: "zi-chat",
    tone: r.priority === "urgent" ? "danger" : "info",
    title: r.title,
    detail: [r.priority === "urgent" ? t.priorities.urgent : t.status[r.status], r.propertyName, r.unitName].filter(Boolean).join(" · "),
    onClick: () => navigate(`/manage/${r.propertyId}/requests/${r.id}`),
  });
  // Most pressing first: emergencies, money to confirm, bills to issue, money to chase, everything else.
  const tasks: Task[] = [
    ...data.requests.items.filter((r) => r.priority === "urgent").map(request),
    ...data.payments.items.map((p) => ({
      key: p.id,
      icon: "zi-check-circle",
      tone: "warning" as const,
      title: `${t.confirmPayment} · ${p.unitName}`,
      detail: `${p.propertyName} · ${formatDate(p.paidOn)}`,
      value: formatMoney(p.amount),
      onClick: () => navigate(`/manage/${p.propertyId}/invoices/${p.invoiceId}`),
    })),
    ...data.periodsToClose.items.map((p) => ({
      key: p.id,
      icon: "zi-calendar",
      tone: "warning" as const,
      title: `${t.closePeriod} · ${p.unitName}`,
      detail: `${p.propertyName} · ${formatDate(p.endDate)}`,
      onClick: () => navigate(`/manage/${p.propertyId}/leases/${p.leaseId}`),
    })),
    ...data.overdueInvoices.items.map((i) => ({
      key: i.id,
      icon: "zi-warning-circle",
      tone: "danger" as const,
      title: `${invoiceTitle(i.title)} · ${i.unitName}`,
      detail: `${i.propertyName} · ${dueLabel(i.dueDate)}`,
      value: formatMoney(i.outstanding),
      onClick: () => navigate(`/manage/${i.propertyId}/invoices/${i.id}`),
    })),
    ...data.requests.items.filter((r) => r.priority !== "urgent").map(request),
  ];
  const total = pendingCount(data);
  return (
    <>
      <Section>
        <Overview data={data} showMoney={properties.some((p) => p.role !== "technician")} />
      </Section>
      <Section title={t.attention} action={total ? <Badge tone="warning">{total}</Badge> : null}>
        {tasks.length ? (
          <>
            <TaskList tasks={tasks.slice(0, SHOWN)} />
            {total > Math.min(tasks.length, SHOWN) ? (
              <button type="button" className="link" onClick={() => navigate("/manage")}>
                {t.viewAll}
              </button>
            ) : null}
          </>
        ) : (
          <div className="card card-body row">
            <span className="task-icon" data-tone="success">
              <Ico name="zi-check" size={20} />
            </span>
            <span>{t.nothingWaiting}</span>
          </div>
        )}
      </Section>
    </>
  );
}
