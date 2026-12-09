import { useNavigate } from "react-router-dom";
import { List } from "zmp-ui";
import { formatMoney } from "@/lib/format";
import { useAll } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { LeaseSummary, ManagedProperty } from "@/lib/types";
import { Badge, Empty, Ico, Query, StatusBadge } from "@/components/ui";

type Unit = ManagedProperty["units"][number];

const byPlace = (a: Unit, b: Unit) => a.floor - b.floor || a.name.localeCompare(b.name, undefined, { numeric: true });

/** Occupied units first, then empty ones. A unit with a lease that has not begun yet is still empty. */
export function UnitList({ propertyId, units, canManage, canField }: { propertyId: string; units: Unit[]; canManage: boolean; canField: boolean }) {
  const navigate = useNavigate();
  const leases = useAll<LeaseSummary>(`/api/admin/properties/${propertyId}/leases`);
  const chevron = <Ico name="zi-chevron-right" />;
  const openLease = (leaseId: string) => navigate(`/manage/${propertyId}/leases/${leaseId}`);

  return (
    <>
      {canManage ? (
        <>
          <div className="group-title">{t.units}</div>
          <List className="group">
            <List.Item title={t.addUnits} prefix={<Ico name="zi-plus-circle" size={22} />} suffix={chevron} onClick={() => navigate(`/manage/${propertyId}/units/new`)} />
          </List>
        </>
      ) : null}
      {!units.length ? <Empty icon="zi-home" text={t.noUnits} /> : null}
      {/* Without the leases every unit would look empty, so nothing is listed until they are here. */}
      {units.length ? (
        <Query query={leases}>
          {(all) => {
            const find = (unit: Unit, status: LeaseSummary["status"]) => all.find((lease) => lease.unitId === unit.id && lease.status === status);
            const sorted = [...units].sort(byPlace);
            const occupied = sorted.flatMap((unit) => {
              const lease = find(unit, "active");
              return lease ? [{ unit, lease }] : [];
            });
            const empty = sorted.filter((unit) => !find(unit, "active"));
            return (
              <>
                {occupied.length ? (
                  <>
                    <div className="group-title">
                      {t.occupied} ({occupied.length})
                    </div>
                    <List className="group">
                      {occupied.map(({ unit, lease }) => (
                        <List.Item
                          key={unit.id}
                          title={unit.name}
                          subTitle={(lease.members.length ? lease.members.map((m) => m.name) : lease.tenants.map((x) => x.displayName)).join(", ") || `${t.floor} ${unit.floor}`}
                          suffix={
                            <span className="row">
                              <b>{formatMoney(lease.currentRent)}</b>
                              {chevron}
                            </span>
                          }
                          onClick={() => openLease(lease.id)}
                        />
                      ))}
                    </List>
                  </>
                ) : null}
                {empty.length ? (
                  <>
                    <div className="group-title">
                      {t.vacant} ({empty.length})
                    </div>
                    <List className="group">
                      {empty.map((unit) => {
                        const next = find(unit, "upcoming") ?? find(unit, "draft");
                        const price = unit.rentPrice === null ? (unit.rentNegotiable ? t.negotiable : "") : formatMoney(unit.rentPrice);
                        return (
                          <List.Item
                            key={unit.id}
                            title={unit.name}
                            subTitle={[`${t.floor} ${unit.floor}`, `${unit.area} m²`, price].filter(Boolean).join(" · ")}
                            suffix={
                              <span className="row">
                                {next ? <StatusBadge status={next.status} /> : <Badge tone="success">{t.vacant}</Badge>}
                                {next || canField ? chevron : null}
                              </span>
                            }
                            onClick={next ? () => openLease(next.id) : canField ? () => navigate(`/manage/${propertyId}/units/${unit.id}/lease`) : undefined}
                          />
                        );
                      })}
                    </List>
                  </>
                ) : null}
              </>
            );
          }}
        </Query>
      ) : null}
    </>
  );
}
