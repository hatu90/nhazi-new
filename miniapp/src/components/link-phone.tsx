import { Button } from "zmp-ui";
import { useLinkPhone } from "@/lib/hooks";
import { t } from "@/lib/i18n";

/**
 * Explains why the phone number is needed, then asks for it when the person presses the button. Never shown at
 * launch: only on a feature that cannot work without the number.
 */
export function LinkPhone({ reason, onLinked }: { reason: string; onLinked?: () => void }) {
  const link = useLinkPhone(onLinked);
  return (
    <>
      <p className="muted">{`${t.linkAccountWhy} ${reason}`}</p>
      <Button fullWidth loading={link.isPending} onClick={() => link.mutate()}>
        {t.linkAccount}
      </Button>
    </>
  );
}
