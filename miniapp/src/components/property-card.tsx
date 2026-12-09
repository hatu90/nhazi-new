import { formatDistance, rentRange } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { PublicPropertyCard } from "@/lib/types";
import { Badge } from "@/components/ui";

export function PropertyCard({ property, onClick }: { property: PublicPropertyCard; onClick: () => void }) {
  return (
    <div className="card card-tap" onClick={onClick}>
      {property.headerImageUrl ? <img className="cover" src={property.headerImageUrl} alt="" loading="lazy" /> : null}
      <div className="card-body">
        <div className="row-between">
          <h4 className="title">{property.name}</h4>
          <Badge tone="info">{t.categories[property.category]}</Badge>
        </div>
        <div className="sub">
          {property.street}, {property.ward.name}, {property.province.name}
        </div>
        {property.distanceMeters !== undefined ? <div className="sub">{formatDistance(property.distanceMeters)}</div> : null}
        <div className="row-between line">
          <b>{rentRange(property.rentPriceFrom, property.rentPriceTo, property.rentNegotiable, t.negotiable)}</b>
          <span className="muted">
            {t.unitCount}: {property.unitCount}
          </span>
        </div>
        {property.verificationStatus !== "none" ? (
          <div className="line">
            <Badge tone={property.verificationStatus === "verified" ? "success" : "info"}>{t.verification[property.verificationStatus]}</Badge>
          </div>
        ) : null}
      </div>
    </div>
  );
}
