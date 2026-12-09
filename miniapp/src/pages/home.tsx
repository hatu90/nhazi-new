import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Button, Header, Page } from "zmp-ui";
import { formatDate } from "@/lib/format";
import { useGet, useMe, useSend, useUnread } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { storage } from "@/lib/storage";
import type { Dashboard, Invitation, Lease, Me, Paginated } from "@/lib/types";
import { LandlordHome, pendingCount } from "@/components/home/landlord";
import { TaskList } from "@/components/home/shared";
import { TenantHome } from "@/components/home/tenant";
import { Badge, Ico, initial, Query, Section } from "@/components/ui";

function Greeting({ name }: { name?: string }) {
  const navigate = useNavigate();
  const unread = useUnread();
  return (
    <div className="greeting">
      <button type="button" className="plain" aria-label={t.account} onClick={() => navigate("/account")}>
        <Avatar size={44}>{initial(name)}</Avatar>
      </button>
      <div className="grow">
        <div className="muted">{t.hello}</div>
        <h2>{name ?? "…"}</h2>
      </div>
      <button type="button" className="bell" aria-label={t.notifications} onClick={() => navigate("/notifications")}>
        <Ico name="zi-notif" size={22} />
        {unread ? <Badge tone="danger">{unread > 99 ? "99+" : unread}</Badge> : null}
      </button>
    </div>
  );
}

function Invitations() {
  const query = useGet<Paginated<Invitation>>("/api/me/invitations?status=pending&pageSize=50");
  const respond = useSend<{ id: string; decision: "accept" | "decline" }>("POST", ({ id, decision }) => `/api/me/invitations/${id}/${decision}`, {
    done: t.answered,
  });
  if (!query.data?.items.length) return null;
  return (
    <Section title={t.invitations}>
      {query.data.items.map((invitation) => (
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
    </Section>
  );
}

/** Nothing rented and nothing managed yet: the two ways to start. */
function GetStarted() {
  const navigate = useNavigate();
  return (
    <>
      <Section>
        <div className="hero-card" data-tone="primary">
          <div className="hero-title">{t.startTitle}</div>
          <div className="hero-label">{t.startHintHome}</div>
        </div>
      </Section>
      <Section>
        <TaskList
          tasks={[
            { key: "find", icon: "zi-search", tone: "info", title: t.findHome, detail: t.findHomeHint, onClick: () => navigate("/search") },
            { key: "add", icon: "zi-plus-circle", tone: "info", title: t.addProperty, detail: t.addPropertyHint, onClick: () => navigate("/manage/new") },
          ]}
        />
      </Section>
    </>
  );
}

type Side = "rent" | "manage";
const SIDE_KEY = "home-side";
// Running leases first, finished ones last.
const LEASE_ORDER: Record<Lease["status"], number> = { active: 0, upcoming: 1, draft: 2, ended: 3 };

/** Someone can both rent and let; each side gets its own screen, with what waits on the other one counted. */
function Overview({ leases, properties, dashboard }: { leases: Lease[]; properties: Me["properties"]; dashboard: Dashboard }) {
  const [choice, setChoice] = useState(() => storage.get(SIDE_KEY));
  const rents = leases.length > 0;
  const manages = properties.length > 0;
  if (!rents && !manages) return <GetStarted />;
  const side: Side = rents && manages ? (choice === "manage" ? "manage" : "rent") : manages ? "manage" : "rent";
  const { tenant, management } = dashboard;
  const sides: [Side, string, number][] = [
    ["rent", t.renting, tenant.overdueInvoices.total + tenant.periodsToClose.total],
    ["manage", t.letting, pendingCount(management)],
  ];
  return (
    <>
      {rents && manages ? (
        <div className="switch" role="tablist">
          {sides.map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={side === key}
              onClick={() => {
                storage.set(SIDE_KEY, key);
                setChoice(key);
              }}
            >
              {label}
              {count ? <Badge tone="danger">{count}</Badge> : null}
            </button>
          ))}
        </div>
      ) : null}
      {side === "manage" ? <LandlordHome data={management} properties={properties} /> : <TenantHome leases={leases} dashboard={tenant} />}
    </>
  );
}

export default function HomePage() {
  const me = useMe();
  const leases = useGet<Paginated<Lease>>("/api/lease?pageSize=100");
  const dashboard = useGet<Dashboard>("/api/me/dashboard");
  return (
    <Page className="page-bg">
      <Header title="Handly" showBackIcon={false} />
      <Greeting name={me.data?.displayName} />
      <Invitations />
      <Query query={me}>
        {({ properties }) => (
          <Query query={leases}>
            {({ items }) => (
              <Query query={dashboard}>
                {(data) => <Overview leases={[...items].sort((a, b) => LEASE_ORDER[a.status] - LEASE_ORDER[b.status])} properties={properties} dashboard={data} />}
              </Query>
            )}
          </Query>
        )}
      </Query>
    </Page>
  );
}
