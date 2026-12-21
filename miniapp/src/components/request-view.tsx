import { useState } from "react";
import { Button, Input } from "zmp-ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { useGet, useRole, useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { useScope } from "@/lib/scope";
import type { RequestDetail, RequestStatus } from "@/lib/types";
import { Confirm, FormSheet, PriorityBadge, Query, Section, StatusBadge } from "@/components/ui";

const STAFF_STATUSES: RequestStatus[] = ["open", "in_progress", "resolved", "rejected"];

/** One request with its conversation, for the request page and the sheet. */
export function RequestView({ requestId }: { requestId: string }) {
  const scope = useScope();
  const { canField } = useRole(scope.propertyId ?? "");
  const path = `${scope.api}/requests/${requestId}`;
  const query = useGet<RequestDetail>(path);
  const [text, setText] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const comment = useSend<{ body: string }>("POST", `${path}/comments`, { onSuccess: () => setText("") });
  const update = useSend<{ status: RequestStatus }>("PATCH", path, { done: t.saved });
  const cancel = useSend("POST", `${path}/cancel`, { done: t.saved });
  const canReply = !scope.staff || canField;

  return (
    <>
      <Query query={query}>
        {(request) => {
          const closed = ["resolved", "rejected", "cancelled"].includes(request.status);
          return (
            <>
              <Section>
                <div className="card card-body">
                  <h3 className="title">{request.title}</h3>
                  <div className="actions">
                    <StatusBadge status={request.status} />
                    <PriorityBadge priority={request.priority} />
                  </div>
                  <div className="sub">
                    {[t.requestTypes[request.type], request.unitName, scope.staff ? request.requestedBy.displayName : null, formatDateTime(request.createdAt)]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  {request.requestedCloseDate ? (
                    <div className="line">
                      {t.moveOut}: {formatDate(request.requestedCloseDate)}
                    </div>
                  ) : null}
                  {request.description ? <p className="text">{request.description}</p> : null}
                </div>
              </Section>

              {scope.staff && canField && !closed ? (
                <Section title={t.setStatus}>
                  <div className="wrap">
                    {STAFF_STATUSES.map((status) => (
                      <button
                        key={status}
                        type="button"
                        className="chip"
                        data-active={status === request.status}
                        disabled={update.isPending || status === request.status}
                        onClick={() => update.mutate({ status })}
                      >
                        {t.status[status]}
                      </button>
                    ))}
                  </div>
                </Section>
              ) : null}

              <Section title={t.conversation}>
                {request.comments.map((c) => (
                  <div key={c.id} className="card card-body">
                    <div className="muted">
                      {c.author.displayName} · {formatDateTime(c.createdAt)}
                    </div>
                    <p className="text">{c.body}</p>
                  </div>
                ))}
                {canReply && !(closed && !scope.staff) ? (
                  <div className="card card-body form">
                    <Input.TextArea placeholder={t.reply} value={text} maxLength={4000} onChange={(event) => setText(event.target.value)} />
                    <Button size="small" loading={comment.isPending} disabled={!text.trim()} onClick={() => comment.mutate({ body: text.trim() })}>
                      {t.send}
                    </Button>
                  </div>
                ) : null}
              </Section>

              {!scope.staff && !closed ? (
                <Section>
                  <Button fullWidth variant="secondary" type="danger" loading={cancel.isPending} onClick={() => setCancelling(true)}>
                    {t.cancelRequest}
                  </Button>
                </Section>
              ) : null}
            </>
          );
        }}
      </Query>
      {cancelling ? <Confirm title={`${t.cancelRequest}?`} onConfirm={() => cancel.mutate()} onClose={() => setCancelling(false)} /> : null}
    </>
  );
}

export function RequestSheet({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  return (
    <FormSheet title={t.requests} onClose={onClose}>
      <RequestView requestId={requestId} />
    </FormSheet>
  );
}
