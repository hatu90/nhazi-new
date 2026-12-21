import { useState } from "react";
import { Header, Page } from "zmp-ui";
import { formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import { useScope } from "@/lib/scope";
import type { Invoice } from "@/lib/types";
import { InvoiceRow } from "@/components/invoice-row";
import { InvoiceSheet } from "@/components/invoice-view";
import { PagedList } from "@/components/paged-list";

export default function InvoicesPage() {
  const scope = useScope();
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <Page className="page-bg">
      <Header title={t.invoices} />
      <PagedList<Invoice>
        path={`${scope.api}/invoices`}
        empty={t.noInvoices}
        groups={{ of: (invoice) => t.invoiceGroups[invoice.status], order: [...new Set(Object.values(t.invoiceGroups))] }}
      >
        {(invoice) => (
          <InvoiceRow
            key={invoice.id}
            invoice={invoice}
            detail={[invoice.unitName, `${t.due} ${formatDate(invoice.dueDate)}`].filter(Boolean).join(" · ")}
            onClick={() => setOpened(invoice.id)}
          />
        )}
      </PagedList>
      {opened ? <InvoiceSheet invoiceId={opened} onClose={() => setOpened(null)} /> : null}
    </Page>
  );
}
