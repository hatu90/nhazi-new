import { useNavigate } from "react-router-dom";
import { Header, List, Page } from "zmp-ui";
import { formatDate, formatMoney } from "@/lib/format";
import { invoiceTitle, t } from "@/lib/i18n";
import { useScope } from "@/lib/scope";
import type { Invoice } from "@/lib/types";
import { PagedList } from "@/components/paged-list";
import { Ico, StatusBadge, wrapped } from "@/components/ui";

export default function InvoicesPage() {
  const scope = useScope();
  const navigate = useNavigate();
  return (
    <Page className="page-bg">
      <Header title={t.invoices} />
      <PagedList<Invoice>
        path={`${scope.api}/invoices`}
        empty={t.noInvoices}
        groups={{ of: (invoice) => t.invoiceGroups[invoice.status], order: [...new Set(Object.values(t.invoiceGroups))] }}
      >
        {(invoice) => (
          <List.Item
            key={invoice.id}
            title={wrapped(invoiceTitle(invoice.title))}
            subTitle={[invoice.unitName, `${t.due} ${formatDate(invoice.dueDate)}`].filter(Boolean).join(" · ")}
            suffix={
              <div className="row">
                <div className="end">
                  <b>{formatMoney(invoice.amount)}</b>
                  <StatusBadge status={invoice.status} />
                </div>
                <Ico name="zi-chevron-right" />
              </div>
            }
            onClick={() => navigate(`${scope.route}/invoices/${invoice.id}`)}
          />
        )}
      </PagedList>
    </Page>
  );
}
