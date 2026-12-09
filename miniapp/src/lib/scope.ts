import { useParams } from "react-router-dom";

/**
 * Invoice and request screens serve both sides: `/leases/:leaseId/...` (tenant) and `/manage/:propertyId/...` (staff).
 * Both APIs have the same shape under their base.
 */
export function useScope() {
  const { leaseId, propertyId } = useParams();
  return propertyId
    ? { staff: true as const, propertyId, leaseId: undefined, api: `/api/admin/properties/${propertyId}`, route: `/manage/${propertyId}` }
    : { staff: false as const, propertyId: undefined, leaseId: leaseId!, api: `/api/lease/${leaseId}`, route: `/leases/${leaseId}` };
}
