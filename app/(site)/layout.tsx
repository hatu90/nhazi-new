import { Logo } from "@/client/ui/logo";
import { AuthProvider } from "@/client/auth/auth-provider";
import { AccountMenu } from "@/client/site/account-menu";
import { COMPANY_ADDRESS, COMPANY_NAME, COMPANY_PHONE, COMPANY_TAX_CODE } from "@/lib/company";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

const COPYRIGHT_YEAR = 2026;

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations("Common");
  return (
    <AuthProvider>
      <header>
        <HStack align="center" justify="between" paddingInline={2} paddingBlock={3} gap={2} className="sm:px-5">
          <Link href="/" aria-label="Nhazi" className="inline-flex items-center gap-2.5 rounded-lg px-2 py-1 text-2xl font-bold hover:bg-black/5">
            <Logo size={40} />
            <span>Nhazi</span>
          </Link>
          <HStack align="center" gap={1}>
            <span className="hidden items-center gap-1 sm:inline-flex">
              <Button label={t("pricing")} variant="ghost" href="/pricing" />
              <Button label={t("about")} variant="ghost" href="/about" />
              <Button label={t("terms")} variant="ghost" href="/term" />
              <Button label={t("feedback")} variant="ghost" href="/feedbacks" />
            </span>
            <AccountMenu />
          </HStack>
        </HStack>
        <Divider />
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer>
        <Divider />
        <HStack justify="between" align="end" wrap="wrap" gap={2} paddingInline={2} paddingBlock={3} className="sm:px-5">
          <VStack as="address" gap={0} className="px-2 not-italic">
            <Text weight="semibold" size="sm">{COMPANY_NAME}</Text>
            <Text color="secondary" size="sm">
              {t("footerTaxCode", { taxCode: COMPANY_TAX_CODE })} · <a href={`tel:${COMPANY_PHONE}`} className="hover:underline">{t("footerPhone", { phone: COMPANY_PHONE })}</a> · {COMPANY_ADDRESS}
            </Text>
          </VStack>
          <Text color="secondary" size="sm" className="px-2">{t("footerCopyright", { year: String(COPYRIGHT_YEAR), company: "Nhazi" })}</Text>
        </HStack>
      </footer>
    </AuthProvider>
  );
}
