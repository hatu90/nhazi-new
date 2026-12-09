import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Input } from "zmp-ui";
import { useAll, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Handover, InventoryItem, ItemCondition } from "@/lib/types";
import { Badge, Chips, Confirm, Empty, Field, FormSheet, NumberInput, Query, Row, Section } from "@/components/ui";

const TONES: Record<ItemCondition, string> = { good: "success", damaged: "warning", missing: "danger" };

/** Adds an item to the lease, or (with `handover`) changes or removes one. */
function HandoverSheet({ propertyId, leaseId, handover, taken, onClose }: { propertyId: string; leaseId: string; handover?: Handover; taken: string[]; onClose: () => void }) {
  const navigate = useNavigate();
  const base = `/api/admin/properties/${propertyId}`;
  const path = `${base}/leases/${leaseId}/handovers`;
  const items = useAll<InventoryItem>(`${base}/inventory-items`);
  const [itemId, setItemId] = useState(handover?.itemId ?? "");
  const [quantity, setQuantity] = useState(String(handover?.quantity ?? 1));
  const [condition, setCondition] = useState<ItemCondition>(handover?.condition ?? "good");
  const [description, setDescription] = useState(handover?.description ?? "");
  const [removing, setRemoving] = useState(false);
  const add = useSend<object>("POST", path, { done: t.saved, onSuccess: onClose });
  const change = useSend<object>("PATCH", `${path}/${handover?.id}`, { done: t.saved, onSuccess: onClose });
  const remove = useSend("DELETE", `${path}/${handover?.id}`, { done: t.removed, onSuccess: onClose });
  const count = Number(quantity);

  const submit = () =>
    handover
      ? change.mutate({ quantity: count, condition, description: description.trim() || null })
      : add.mutate({ itemId, quantity: count, condition, description: description.trim() || undefined });

  return (
    <FormSheet title={handover ? handover.itemName : t.addHandover} onClose={onClose}>
      {handover ? null : (
        <Query query={items}>
          {(all) => {
            const left = all.filter((item) => !taken.includes(item.id));
            return left.length ? (
              <Field label={t.item}>
                <Chips value={itemId} options={Object.fromEntries(left.map((item) => [item.id, item.name]))} onChange={setItemId} />
              </Field>
            ) : (
              <Empty text={all.length ? t.allItemsAdded : t.noItems}>
                <div className="center">
                  <Button size="small" variant="secondary" onClick={() => navigate(`/manage/${propertyId}/items`)}>
                    {t.addItems}
                  </Button>
                </div>
              </Empty>
            );
          }}
        </Query>
      )}
      <Field label={t.quantity}>
        <NumberInput value={quantity} onChange={(value) => setQuantity(value.slice(0, 4))} />
      </Field>
      <Field label={t.condition}>
        <Chips<ItemCondition> value={condition} options={t.conditions} onChange={setCondition} />
      </Field>
      <Input label={t.note} value={description} maxLength={1000} onChange={(event) => setDescription(event.target.value)} />
      <Button
        fullWidth
        loading={add.isPending || change.isPending}
        disabled={!(count <= 1000 && count >= (handover ? 0 : 1)) || quantity === "" || (!handover && !itemId)}
        onClick={submit}
      >
        {t.save}
      </Button>
      {handover ? (
        <Button fullWidth variant="tertiary" loading={remove.isPending} onClick={() => setRemoving(true)}>
          {t.remove}
        </Button>
      ) : null}
      {removing ? <Confirm title={`${t.remove} ${handover?.itemName}?`} onConfirm={() => remove.mutate()} onClose={() => setRemoving(false)} /> : null}
    </FormSheet>
  );
}

/** The items handed to the tenant with this lease. */
export function Handovers({ propertyId, leaseId, handovers, canEdit }: { propertyId: string; leaseId: string; handovers: Handover[]; canEdit: boolean }) {
  const [open, setOpen] = useState<Handover | "new" | null>(null);
  return (
    <Section title={t.handoverItems}>
      {handovers.map((handover) => (
        <Row
          key={handover.id}
          title={`${handover.itemName} × ${handover.quantity}`}
          detail={handover.description}
          trailing={<Badge tone={TONES[handover.condition]}>{t.conditions[handover.condition]}</Badge>}
          onClick={canEdit ? () => setOpen(handover) : undefined}
        />
      ))}
      {!handovers.length ? <Empty text={t.noHandovers} /> : null}
      {canEdit ? (
        <div className="actions">
          <Button fullWidth variant="secondary" onClick={() => setOpen("new")}>
            {t.addHandover}
          </Button>
        </div>
      ) : null}
      {open ? (
        <HandoverSheet
          propertyId={propertyId}
          leaseId={leaseId}
          handover={open === "new" ? undefined : open}
          taken={handovers.map((h) => h.itemId)}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Section>
  );
}
