import { Button, Page } from "zmp-ui";
import { useAuth } from "@/lib/auth";
import { t } from "@/lib/i18n";

export default function SignInPage() {
  const { signIn, busy, error } = useAuth();
  return (
    <Page className="page-bg">
      <div className="sign-in">
        <h1>Handly</h1>
        <h2>{t.welcome}</h2>
        <p className="muted">{t.welcomeHint}</p>
        {error ? <p className="error">{error}</p> : null}
        <Button fullWidth loading={busy} onClick={() => void signIn()}>
          {t.signIn}
        </Button>
      </div>
    </Page>
  );
}
