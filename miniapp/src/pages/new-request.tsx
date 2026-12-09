import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Header, Input, Page } from "zmp-ui";
import { useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { useScope } from "@/lib/scope";
import type { RequestPriority, RequestType } from "@/lib/types";
import { Chips, DateInput, Field, Section } from "@/components/ui";

type NewType = Exclude<RequestType, "close_period">;

export default function NewRequestPage() {
  const scope = useScope();
  const navigate = useNavigate();
  const [type, setType] = useState<NewType>("maintenance");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<RequestPriority>("normal");
  const [closeDate, setCloseDate] = useState("");
  const save = useSend<object, { id: string }>("POST", `${scope.api}/requests`, {
    done: t.requestSent,
    onSuccess: ({ id }) => navigate(`${scope.route}/requests/${id}`, { replace: true }),
  });
  const { close_period: _, ...types } = t.requestTypes;

  return (
    <Page className="page-bg">
      <Header title={t.newRequest} />
      <Section>
        <div className="card card-body form">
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
        </div>
      </Section>
    </Page>
  );
}
