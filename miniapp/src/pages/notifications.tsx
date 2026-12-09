import { useNavigate } from "react-router-dom";
import { Button, Header, Page } from "zmp-ui";
import { formatDateTime } from "@/lib/format";
import { useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { Notification } from "@/lib/types";
import { PagedList } from "@/components/paged-list";
import { Section } from "@/components/ui";

/** This app's screen for a notification (the server's `path` points at the web app's routes). */
function routeOf({ area, targetType, metadata }: Notification): string {
  const staff = area === "admin";
  if (targetType === "invitation" && !staff) return "/";
  const base = staff ? (metadata.propertyId ? `/manage/${metadata.propertyId}` : null) : metadata.leaseId ? `/leases/${metadata.leaseId}` : null;
  if (!base) return staff ? "/manage" : "/";
  if (metadata.invoiceId) return `${base}/invoices/${metadata.invoiceId}`;
  if (metadata.requestId) return `${base}/requests/${metadata.requestId}`;
  if (staff && metadata.leaseId) return `${base}/leases/${metadata.leaseId}`;
  return base;
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const markRead = useSend<{ id: string }>("POST", ({ id }) => `/api/me/notifications/${id}/read`);
  const markAll = useSend("POST", "/api/me/notifications/read-all");
  return (
    <Page className="page-bg">
      <Header title={t.notifications} />
      <Section>
        <Button size="small" variant="secondary" loading={markAll.isPending} onClick={() => markAll.mutate()}>
          {t.markAllRead}
        </Button>
      </Section>
      <PagedList<Notification> path="/api/me/notifications" empty={t.noNotifications}>
        {(item) => (
          <div
            key={item.id}
            className="card card-body card-tap"
            data-read={!!item.readAt}
            onClick={() => {
              if (!item.readAt) markRead.mutate({ id: item.id });
              navigate(routeOf(item));
            }}
          >
            <div className="row">
              {item.readAt ? null : <span className="dot" />}
              <h4 className="title">{item.title}</h4>
            </div>
            <p className="text">{item.body}</p>
            <div className="muted">{formatDateTime(item.createdAt)}</div>
          </div>
        )}
      </PagedList>
    </Page>
  );
}
