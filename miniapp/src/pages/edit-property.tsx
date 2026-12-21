import { useNavigate, useParams } from "react-router-dom";
import { Button, Header, Page } from "zmp-ui";
import { useGet, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedProperty } from "@/lib/types";
import { PropertyFields, RulesField, usePropertyFields } from "@/components/property-fields";
import { Empty, Query } from "@/components/ui";

/** Mounted once the property is here, so the fields start from it and a later refetch leaves typing alone. */
function EditForm({ path, property }: { path: string; property: ManagedProperty }) {
  const navigate = useNavigate();
  const fields = usePropertyFields(property);
  const save = useSend<object>("PATCH", path, { done: t.saved, onSuccess: () => navigate(-1) });
  return (
    <>
      <PropertyFields fields={fields} />
      <RulesField fields={fields} />
      <div className="bar">
        <Button fullWidth loading={save.isPending} disabled={!fields.valid} onClick={() => save.mutate(fields.values)}>
          {t.save}
        </Button>
      </div>
    </>
  );
}

/** Photos have their own screen. */
export default function EditPropertyPage() {
  const { propertyId = "" } = useParams();
  const path = `/api/admin/properties/${propertyId}`;
  const property = useGet<ManagedProperty>(path);
  return (
    <Page className="page-bg with-bar">
      <Header title={t.editProperty} />
      <Query query={property}>
        {(p) => (p.role === "owner" || p.role === "admin" ? <EditForm key={propertyId} path={path} property={p} /> : <Empty text={t.noAccess} />)}
      </Query>
    </Page>
  );
}
