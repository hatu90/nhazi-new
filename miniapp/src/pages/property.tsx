import { useNavigate, useParams } from "react-router-dom";
import { Avatar, Header, List, Page } from "zmp-ui";
import { formatMoney } from "@/lib/format";
import { useGet, useRole } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedProperty, PropertyStats } from "@/lib/types";
import { UnitList } from "@/components/unit-list";
import { Badge, Ico, initial, Query, Section } from "@/components/ui";

export default function PropertyPage() {
  const { propertyId = "" } = useParams();
  const navigate = useNavigate();
  const { name, canManage } = useRole(propertyId);
  const base = `/api/admin/properties/${propertyId}`;
  const property = useGet<ManagedProperty>(base);
  const stats = useGet<PropertyStats>(`${base}/stats`).data;
  const open = (to: string) => () => navigate(`/manage/${propertyId}/${to}`);
  const chevron = <Ico name="zi-chevron-right" />;
  const openRequests = stats ? stats.requests.maintenanceOpen + stats.requests.closeLeaseOpen : 0;
  const links = [
    ...(canManage ? [{ to: "edit", label: t.editProperty, icon: "zi-edit", count: 0 }] : []),
    { to: "photos", label: t.photos, icon: "zi-photo", count: 0 },
    { to: "services", label: t.services, icon: "zi-list-1", count: 0 },
    { to: "meters", label: t.meterList, icon: "zi-clock-1", count: 0 },
    { to: "items", label: t.items, icon: "zi-more-grid", count: 0 },
    { to: "invoices", label: t.invoices, icon: "zi-note", count: stats?.invoices.overdue ?? 0 },
    { to: "requests", label: t.requests, icon: "zi-chat", count: openRequests },
  ];
  const figures: [string, string | number, string][] = stats
    ? [
        [t.collectedThisMonth, formatMoney(stats.payments.collectedThisMonth), "invoices"],
        [t.paymentsToConfirm, stats.payments.awaitingConfirmation, "invoices"],
        [t.overdue, stats.invoices.overdue, "invoices"],
        [t.requests, openRequests, "requests"],
      ]
    : [];

  return (
    <Page className="page-bg">
      <Header title={name} />
      <Query query={property}>
        {(p) => (
          <>
            <div className="profile">
              <Avatar size={64} src={p.imageUrls[Math.max(p.images.indexOf(p.headerImage ?? ""), 0)]}>
                {initial(p.name)}
              </Avatar>
              <div className="grow">
                <h2>{p.name}</h2>
                <div className="muted">{[p.street, p.ward.name, p.province.name].join(", ")}</div>
                <div className="wrap line">
                  <Badge tone="info">{t.categories[p.category]}</Badge>
                  <Badge>{t.roles[p.role]}</Badge>
                </div>
              </div>
            </div>

            {figures.length ? (
              <Section>
                <div className="stats">
                  {figures.map(([label, value, to]) => (
                    <button key={label} type="button" className="card stat" onClick={open(to)}>
                      <b>{value}</b>
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </Section>
            ) : null}

            <div className="group-title">{t.manage}</div>
            <List className="group">
              {links.map((link) => (
                  <List.Item
                    key={link.to}
                    title={link.label}
                    prefix={<Ico name={link.icon} size={22} />}
                    suffix={
                      // A fixed height keeps the chevron level with the title, badge or not.
                      <span className="row" style={{ height: 22 }}>
                        {link.count ? <Badge tone="warning">{link.count}</Badge> : null}
                        {chevron}
                      </span>
                    }
                    onClick={open(link.to)}
                  />
                ))}
            </List>

            <UnitList propertyId={propertyId} units={p.units} canManage={canManage} />
          </>
        )}
      </Query>
    </Page>
  );
}
