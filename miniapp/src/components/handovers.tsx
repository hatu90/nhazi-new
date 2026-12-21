import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Input } from "zmp-ui";
import { useAll, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Handover, InventoryItem, ItemCondition } from "@/lib/types";
import { Badge, Chips, Empty, Field, FormSheet, Ico, NumberInput, Query, Section } from "@/components/ui";

export const TONES: Record<ItemCondition, string> = { good: "success", damaged: "warning", missing: "danger" };

/** One item of the property on this lease: hand it over, or change and remove what was handed over. */
function HandoverSheet({ path, item, handover, onClose }: { path: string; item: InventoryItem; handover?: Handover; onClose: () => void }) {
  const [quantity, setQuantity] = useState(String(handover?.quantity ?? 1));
  const [condition, setCondition] = useState<ItemCondition>(handover?.condition ?? "good");
  const [description, setDescription] = useState(handover?.description ?? "");
  const add = useSend<object>("POST", path, { done: t.saved, onSuccess: onClose });
  const change = useSend<object>("PATCH", `${path}/${handover?.id}`, { done: t.saved, onSuccess: onClose });
  const remove = useSend("DELETE", `${path}/${handover?.id}`, { done: t.removed, onSuccess: onClose });
  const count = Number(quantity);

  const submit = () =>
    handover
      ? change.mutate({ quantity: count, condition, description: description.trim() || null })
      : add.mutate({ itemId: item.id, quantity: count, condition, description: description.trim() || undefined });

  return (
    <FormSheet title={item.name} onClose={onClose}>
      <Field label={t.quantity}>
        <NumberInput value={quantity} onChange={(value) => setQuantity(value.slice(0, 4))} />
      </Field>
      <Field label={t.condition}>
        <Chips<ItemCondition> value={condition} options={t.conditions} onChange={setCondition} />
      </Field>
      <Input label={t.note} value={description} maxLength={1000} onChange={(event) => setDescription(event.target.value)} />
      <Button fullWidth loading={add.isPending || change.isPending} disabled={!(count <= 1000 && count >= (handover ? 0 : 1)) || quantity === ""} onClick={submit}>
        {t.save}
      </Button>
      {handover ? (
        <Button fullWidth variant="tertiary" type="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
          {t.remove}
        </Button>
      ) : null}
    </FormSheet>
  );
}

/** An item in the list: whether it is handed over and in what state. Without `onClick` it only shows. */
function HandoverRow({ name, handover, onClick }: { name: string; handover?: Handover; onClick?: () => void }) {
  return (
    <button type="button" className="list-row" disabled={!onClick} onClick={onClick}>
      <span className="grow">
        <span className="title">
          {name}
          {handover ? ` × ${handover.quantity}` : ""}
        </span>
        {handover?.description ? <span className="sub">{handover.description}</span> : null}
      </span>
      <Badge tone={handover ? TONES[handover.condition] : "neutral"}>{handover ? t.conditions[handover.condition] : t.notHandedOver}</Badge>
      {onClick ? <Ico name="zi-chevron-right" /> : null}
    </button>
  );
}

/** Every item of the property, so that each can be handed over or edited. */
function EditableHandovers({ propertyId, leaseId, handovers }: { propertyId: string; leaseId: string; handovers: Handover[] }) {
  const navigate = useNavigate();
  const base = `/api/admin/properties/${propertyId}`;
  const items = useAll<InventoryItem>(`${base}/inventory-items`);
  const [opened, setOpened] = useState<InventoryItem | null>(null);
  const find = (item: InventoryItem) => handovers.find((h) => h.itemId === item.id);
  return (
    <>
      <Query query={items}>
        {(all) =>
          all.length ? (
            <div className="card">
              {all.map((item) => (
                <HandoverRow key={item.id} name={item.name} handover={find(item)} onClick={() => setOpened(item)} />
              ))}
            </div>
          ) : (
            <div className="actions">
              <Button fullWidth variant="secondary" onClick={() => navigate(`/manage/${propertyId}/items`)}>
                {t.addItems}
              </Button>
            </div>
          )
        }
      </Query>
      {opened ? <HandoverSheet path={`${base}/leases/${leaseId}/handovers`} item={opened} handover={find(opened)} onClose={() => setOpened(null)} /> : null}
    </>
  );
}

/** The items handed to the tenant with this lease. */
export function Handovers({ propertyId, leaseId, handovers, canEdit }: { propertyId: string; leaseId: string; handovers: Handover[]; canEdit: boolean }) {
  return (
    <Section title={t.handoverItems}>
      {canEdit ? (
        <EditableHandovers propertyId={propertyId} leaseId={leaseId} handovers={handovers} />
      ) : handovers.length ? (
        <div className="card">
          {handovers.map((handover) => (
            <HandoverRow key={handover.id} name={handover.itemName} handover={handover} />
          ))}
        </div>
      ) : (
        <Empty text={t.noHandovers} />
      )}
    </Section>
  );
}
