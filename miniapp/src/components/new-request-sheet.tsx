import { useState } from "react";
import { Button, Input } from "zmp-ui";
import { useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { useScope } from "@/lib/scope";
import type { RequestPriority, RequestType } from "@/lib/types";
import { Chips, DateInput, Field, FormSheet } from "@/components/ui";

type NewType = Exclude<RequestType, "close_period">;

/** A tenant's new request. `preset`: start on a given type. */
export function NewRequestSheet({ preset, onClose }: { preset?: NewType; onClose: () => void }) {
  const scope = useScope();
  const [type, setType] = useState<NewType>(preset ?? "maintenance");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<RequestPriority>("normal");
  const [closeDate, setCloseDate] = useState("");
  const save = useSend<object>("POST", `${scope.api}/requests`, { done: t.requestSent, onSuccess: onClose });
  const { close_period: _, ...types } = t.requestTypes;

  return (
    <FormSheet title={preset === "close_lease" ? t.requestEndLease : t.newRequest} onClose={onClose}>
      <Field label={t.requestType}>
        <Chips<NewType> value={type} options={types} onChange={setType} />
      </Field>
      <Input label={t.title} value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
      <Input.TextArea label={t.details} value={description} maxLength={4000} onChange={(event) => setDescription(event.target.value)} />
      <Field label={t.priority}>
        <Chips value={priority} options={t.priorities} onChange={setPriority} />
      </Field>
      {type === "close_lease" ? (
        <Field label={t.moveOut}>
          <DateInput value={closeDate} onChange={setCloseDate} />
        </Field>
      ) : null}
      <Button
        fullWidth
        loading={save.isPending}
        disabled={!title.trim() || (type === "close_lease" && !closeDate)}
        onClick={() =>
          save.mutate({
            type,
            title: title.trim(),
            description: description.trim() || undefined,
            priority,
            requestedCloseDate: type === "close_lease" ? closeDate : undefined,
          })
        }
      >
        {t.send}
      </Button>
    </FormSheet>
  );
}
