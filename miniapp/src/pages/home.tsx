import type { UseQueryResult } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Page } from "zmp-ui";
import { useGet, useMe } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Dashboard, Lease, Me, Paginated } from "@/lib/types";
import { Attention } from "@/components/home/attention";
import { Properties } from "@/components/home/properties";
import { Rentals } from "@/components/home/rentals";
import { TaskList } from "@/components/home/shared";
import { Query, Section } from "@/components/ui";

const Greeting = ({ name }: { name?: string }) => (
  <div className="greeting">
    <h1>{name ? t.hi(name) : t.hello}</h1>
  </div>
);

/** Nothing rented and nothing managed yet: the two ways to start. */
function GetStarted() {
  const navigate = useNavigate();
  return (
    <Section>
      <TaskList
        tasks={[
          { key: "find", icon: "zi-search", tone: "info", title: t.findHome, detail: t.findHomeHint, onClick: () => navigate("/search") },
          { key: "add", icon: "zi-plus-circle", tone: "info", title: t.addProperty, detail: t.addPropertyHint, onClick: () => navigate("/manage/new") },
        ]}
      />
    </Section>
  );
}

// Running leases first, finished ones last.
const LEASE_ORDER: Record<Lease["status"], number> = { active: 0, upcoming: 1, draft: 2, ended: 3 };

/** One page for both sides: the counts, what needs an answer, the homes rented, the properties managed. */
function Overview({ leases, memberships, dashboard }: { leases: Lease[]; memberships: Me["properties"]; dashboard: Dashboard }) {
  const { tenant, management } = dashboard;
  const kpis = [
    { label: t.rentalCount, value: leases.filter((lease) => lease.status !== "ended").length },
    { label: t.propertyCount, value: memberships.length },
  ];
  return (
    <>
      <Section>
        <div className="kpis">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="card">
              <b>{kpi.value}</b>
              <span>{kpi.label}</span>
            </div>
          ))}
        </div>
      </Section>
      <Attention periods={management.periodsToClose} />
      {leases.length ? <Rentals leases={leases} rentals={tenant.rentals} /> : null}
      {memberships.length ? <Properties portfolio={management.portfolio} memberships={memberships} /> : null}
      {!leases.length && !memberships.length ? <GetStarted /> : null}
    </>
  );
}

/** The shape of what is coming, so the screen doesn't jump when it arrives. */
const Skeleton = () => (
  <div className="section skeleton" role="status" aria-label={t.home}>
    <div style={{ height: 140 }} />
    <div style={{ height: 64 }} />
    <div style={{ height: 64 }} />
  </div>
);

export default function HomePage() {
  const me = useMe();
  const leases = useGet<Paginated<Lease>>("/api/lease?pageSize=100");
  const dashboard = useGet<Dashboard>("/api/me/dashboard");
  const failed = ([me, leases, dashboard] as UseQueryResult<unknown>[]).find((query) => query.data === undefined && query.error);
  return (
    <Page className="page-bg home-page">
      <Greeting name={me.data?.displayName} />
      <div>
        {me.data && leases.data && dashboard.data ? (
          <Overview
            leases={[...leases.data.items].sort((a, b) => LEASE_ORDER[a.status] - LEASE_ORDER[b.status])}
            memberships={me.data.properties}
            dashboard={dashboard.data}
          />
        ) : failed ? (
          <Section>
            <div className="card">
              <Query query={failed}>{() => null}</Query>
            </div>
          </Section>
        ) : (
          <Skeleton />
        )}
      </div>
    </Page>
  );
}
