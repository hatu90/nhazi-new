import { useState } from "react";
import { Button, Header, List, Page } from "zmp-ui";
import { formatDateTime } from "@/lib/format";
import { useGet } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { useScope } from "@/lib/scope";
import type { Lease, RequestSummary } from "@/lib/types";
import { NewRequestSheet } from "@/components/new-request-sheet";
import { PagedList } from "@/components/paged-list";
import { RequestSheet } from "@/components/request-view";
import { Ico, StatusBadge, wrapped } from "@/components/ui";

export default function RequestsPage() {
  const scope = useScope();
  const lease = useGet<Lease>(scope.api, !scope.staff);
  const [opened, setOpened] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  return (
    <Page className="page-bg with-bar">
      <Header title={t.requests} />
      <PagedList<RequestSummary>
        path={`${scope.api}/requests`}
        empty={t.noRequests}
        groups={{ of: (request) => t.requestGroups[request.status], order: [...new Set(Object.values(t.requestGroups))] }}
      >
        {(request) => (
          <List.Item
            key={request.id}
            title={wrapped(request.title)}
            subTitle={[request.unitName, t.requestTypes[request.type], formatDateTime(request.createdAt)].filter(Boolean).join(" · ")}
            suffix={
              <span className="row">
                <StatusBadge status={request.status} />
                <Ico name="zi-chevron-right" />
              </span>
            }
            onClick={() => setOpened(request.id)}
          />
        )}
      </PagedList>
      {!scope.staff && lease.data && lease.data.status !== "ended" ? (
        <div className="bar">
          <Button fullWidth onClick={() => setAdding(true)}>
            {t.newRequest}
          </Button>
        </div>
      ) : null}
      {opened ? <RequestSheet requestId={opened} onClose={() => setOpened(null)} /> : null}
      {adding ? <NewRequestSheet onClose={() => setAdding(false)} /> : null}
    </Page>
  );
}
