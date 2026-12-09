import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Header, Input, List, Page } from "zmp-ui";
import { useRole, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { InventoryItem } from "@/lib/types";
import { PagedList } from "@/components/paged-list";
import { Confirm, Field, FormSheet, Ico, wrapped } from "@/components/ui";

/** The server takes at most this many at once. */
const BULK_MAX = 200;

/** One item per line, so a whole room's contents can be typed in one go. */
function AddSheet({ path, onClose }: { path: string; onClose: () => void }) {
  const [text, setText] = useState("");
  const save = useSend<object>("POST", `${path}/bulk`, { done: t.saved, onSuccess: onClose });
  // A name typed twice is one item.
  const names = [...new Map(text.split("\n").map((line) => line.trim().slice(0, 100)).filter(Boolean).map((name) => [name.toLowerCase(), name])).values()];
  return (
    <FormSheet title={t.addItems} onClose={onClose}>
      <Field label={t.oneItemPerLine}>
        <textarea className="input textarea" rows={6} placeholder={t.itemExamples} value={text} onChange={(event) => setText(event.target.value)} />
      </Field>
      <Button fullWidth loading={save.isPending} disabled={!names.length || names.length > BULK_MAX} onClick={() => save.mutate({ items: names.map((name) => ({ name })) })}>
        {`${t.addItems} (${names.length})`}
      </Button>
    </FormSheet>
  );
}

function EditSheet({ path, item, onClose }: { path: string; item: InventoryItem; onClose: () => void }) {
  const [name, setName] = useState(item.name);
  const [removing, setRemoving] = useState(false);
  const save = useSend<object>("PATCH", `${path}/${item.id}`, { done: t.saved, onSuccess: onClose });
  const remove = useSend("DELETE", `${path}/${item.id}`, { done: t.removed, onSuccess: onClose });
  return (
    <FormSheet title={item.name} onClose={onClose}>
      <Input label={t.itemName} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
      <Button fullWidth loading={save.isPending} disabled={!name.trim()} onClick={() => save.mutate({ name: name.trim() })}>
        {t.save}
      </Button>
      <Button fullWidth variant="tertiary" loading={remove.isPending} onClick={() => setRemoving(true)}>
        {t.remove}
      </Button>
      {removing ? <Confirm title={`${t.remove} ${item.name}?`} onConfirm={() => remove.mutate()} onClose={() => setRemoving(false)} /> : null}
    </FormSheet>
  );
}

/** The property's catalogue of items; leases pick their handover items from it. */
export default function ItemsPage() {
  const { propertyId = "" } = useParams();
  const { canManage } = useRole(propertyId);
  const path = `/api/admin/properties/${propertyId}/inventory-items`;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  return (
    <Page className="page-bg with-bar">
      <Header title={t.items} />
      <PagedList<InventoryItem> path={path} empty={t.noItems} groups={{ of: () => "" }}>
        {(item) => (
          <List.Item
            key={item.id}
            title={wrapped(item.name)}
            suffix={canManage ? <Ico name="zi-chevron-right" /> : undefined}
            onClick={canManage ? () => setEditing(item) : undefined}
          />
        )}
      </PagedList>
      {canManage ? (
        <div className="bar">
          <Button fullWidth onClick={() => setAdding(true)}>
            {t.addItems}
          </Button>
        </div>
      ) : null}
      {adding ? <AddSheet path={path} onClose={() => setAdding(false)} /> : null}
      {editing ? <EditSheet path={path} item={editing} onClose={() => setEditing(null)} /> : null}
    </Page>
  );
}
