import { useParams } from "react-router-dom";
import { Header, Page } from "zmp-ui";
import { t } from "@/lib/i18n";
import { InvoicePageBody } from "@/components/invoice-view";

export default function InvoicePage() {
  const { invoiceId } = useParams();
  return (
    <Page className="page-bg with-bar">
      <Header title={t.invoice} />
      <InvoicePageBody invoiceId={invoiceId!} />
    </Page>
  );
}
