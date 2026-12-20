import { useNavigate } from "react-router-dom";
import { t } from "@/lib/i18n";
import type { Me, PortfolioProperty } from "@/lib/types";
import { Meter } from "@/components/home/shared";
import { Ico, initial, Section } from "@/components/ui";

/** A managed property: how full it is, then what is waiting in it. Each figure leads to its list. */
function PropertyCard({ property, role }: { property: PortfolioProperty; role: Me["properties"][number]["role"] | undefined }) {
  const navigate = useNavigate();
  const base = `/manage/${property.id}`;
  const { units, occupiedUnits } = property;
  const figures = [
    { label: t.outstandingInvoices, value: property.unpaidInvoices, to: `${base}/invoices`, tone: property.overdueInvoices ? "danger" : undefined },
    { label: t.requests, value: property.openRequests, to: `${base}/requests`, tone: property.urgentRequests ? "danger" : undefined },
    // Payments are confirmed from their invoice.
    { label: t.unconfirmedPayments, value: property.pendingPayments, to: `${base}/invoices`, tone: property.pendingPayments ? "warning" : undefined },
  ];
  return (
    <div className="card entity">
      <button type="button" className="entity-head" onClick={() => navigate(base)}>
        <span className="entity-avatar">{initial(property.name)}</span>
        <span className="grow">
          <span className="entity-title">{property.name}</span>
          <span className="entity-sub">{property.address}</span>
        </span>
        <Ico name="zi-chevron-right" />
      </button>
      <div className="tags">
        <span className="tag">{t.categories[property.category]}</span>
        {role ? <span className="tag">{t.roles[role]}</span> : null}
      </div>
      <div className="meter-block">
        <div className="meter-head">
          <span>{t.occupiedUnits}</span>
          <b>
            {units ? `${occupiedUnits}/${units} · ${Math.round((occupiedUnits / units) * 100)}%` : t.noUnits}
          </b>
        </div>
        <Meter label={t.occupiedUnits} ratio={units ? occupiedUnits / units : 0} />
      </div>
      <div className="figures">
        {figures.map((figure) => (
          <button key={figure.label} type="button" data-tone={figure.tone} onClick={() => navigate(figure.to)}>
            <b>{figure.value}</b>
            <span>{figure.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Properties({ portfolio, memberships }: { portfolio: PortfolioProperty[]; memberships: Me["properties"] }) {
  const navigate = useNavigate();
  return (
    <Section
      title={t.properties}
      action={
        <button type="button" className="link" onClick={() => navigate("/manage/new")}>
          {t.addProperty}
        </button>
      }
    >
      {portfolio.map((property) => (
        <PropertyCard key={property.id} property={property} role={memberships.find((m) => m.propertyId === property.id)?.role} />
      ))}
    </Section>
  );
}
