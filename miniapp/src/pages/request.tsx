import { useParams } from "react-router-dom";
import { Header, Page } from "zmp-ui";
import { t } from "@/lib/i18n";
import { RequestView } from "@/components/request-view";

export default function RequestPage() {
  const { requestId = "" } = useParams();
  return (
    <Page className="page-bg">
      <Header title={t.requests} />
      <RequestView requestId={requestId} />
    </Page>
  );
}
