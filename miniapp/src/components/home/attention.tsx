import { useNavigate } from "react-router-dom";
import { Button } from "zmp-ui";
import { TaskList } from "@/components/home/shared";
import { formatDate } from "@/lib/format";
import { useGet, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Dashboard, Invitation, Paginated } from "@/lib/types";
import { Section } from "@/components/ui";

/** What waits for an answer: invitations, and billing periods the landlord has to close. Hidden when there is nothing. */
export function Attention({ periods }: { periods: Dashboard["management"]["periodsToClose"] }) {
  const navigate = useNavigate();
  const query = useGet<Paginated<Invitation>>("/api/me/invitations?status=pending&pageSize=50");
  const respond = useSend<{ id: string; decision: "accept" | "decline" }>("POST", ({ id, decision }) => `/api/me/invitations/${id}/${decision}`, {
    done: t.answered,
  });
  const invitations = query.data?.items ?? [];
  const count = invitations.length + periods.total;
  if (!count) return null;
  return (
    <Section
      title={t.attention}
      count={count}
      action={
        periods.total > periods.items.length ? (
          <button type="button" className="link" onClick={() => navigate("/manage")}>
            {t.viewAll}
          </button>
        ) : null
      }
    >
      {invitations.map((invitation) => (
        <div key={invitation.id} className="card card-body invite">
          <h4 className="title">
            {invitation.property.name}
            {invitation.lease ? ` · ${invitation.lease.unitName}` : ""}
          </h4>
          <div className="sub">
            {invitation.kind === "lease" ? t.lease : invitation.role ? t.roles[invitation.role] : ""} · {t.invitedBy} {invitation.invitedBy.displayName}
            {invitation.lease ? ` · ${t.startDate} ${formatDate(invitation.lease.startDate)}` : ""}
          </div>
          <div className="actions">
            <Button size="small" variant="secondary" disabled={respond.isPending} onClick={() => respond.mutate({ id: invitation.id, decision: "decline" })}>
              {t.decline}
            </Button>
            <Button size="small" disabled={respond.isPending} onClick={() => respond.mutate({ id: invitation.id, decision: "accept" })}>
              {t.accept}
            </Button>
          </div>
        </div>
      ))}
      {periods.items.length ? (
        <div className={invitations.length ? "stack" : undefined}>
          <TaskList
            tasks={periods.items.map((p) => ({
              key: p.id,
              icon: "zi-calendar",
              tone: "warning" as const,
              title: `${p.status === "unresolved" ? t.addReadings : t.closePeriod} · ${p.unitName}`,
              detail: `${p.propertyName} · ${formatDate(p.endDate)}`,
              onClick: () => navigate(`/manage/${p.propertyId}/leases/${p.leaseId}`),
            }))}
          />
        </div>
      ) : null}
    </Section>
  );
}
