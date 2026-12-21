"use client";

import { useTranslations } from "next-intl";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { useForm, useWatch } from "react-hook-form";
import { formatDate, formatMoney, todayIso } from "@/client/lib/format";
import { useGet, useSend } from "@/client/lib/hooks";
import type { IResolveForm } from "@/client/lib/types";
import { useInvoiceTitle } from "@/client/lib/use-invoice-title";
import { ErrorBox, Modal, Raised, Section } from "@/client/ui";
import { num } from "@/client/ui/form";
import { FDate, FNumber, FormFooter, useOpenReset, useSubmit } from "@/client/ui/rhf";
import { planResolve } from "@/lib/billing/close";

interface Values {
  dueDate: string;
  readings: Record<string, string>;
  /** Typed amounts by line number; empty = the suggestion. */
  amounts: Record<string, string>;
}

/**
 * Resolve an ended (`unresolved`) billing period: type the missing readings, check the invoice, confirm.
 * `path` = the resolve endpoint (GET = form, POST = resolve). `editable`: the landlord may change the due date and amounts.
 */
export function ResolvePeriodDialog({ path, invalidate, open, editable, onClose }: { path: string; invalidate: string[]; open: boolean; editable?: boolean; onClose: () => void }) {
  const t = useTranslations("ClosePeriod");
  const title = useInvoiceTitle();
  const info = useGet<IResolveForm>(path, undefined, { enabled: open });
  const save = useSend<object>("POST", path, invalidate);
  const defaults = (): Values => ({ dueDate: todayIso(), readings: {}, amounts: {} });
  const form = useForm<Values>({ defaultValues: defaults() });
  useOpenReset(open, () => { form.reset(defaults()); save.reset(); });
  const watched = useWatch({ control: form.control });

  const meters = info.data?.meters ?? [];
  const wanted = meters.filter((m) => m.closingValue === null);
  const typed = (values: Partial<Values["readings"]> | undefined) => wanted.map((m) => ({ meterId: m.meterId, value: num(values?.[m.meterId] ?? "") }));
  const complete = !!info.data && wanted.every((m) => {
    const v = watched.readings?.[m.meterId];
    return v !== undefined && v !== "" && Number(v) >= (m.openingValue ?? 0);
  });
  const base = info.data && complete ? planResolve(info.data, Object.fromEntries(typed(watched.readings).map((r) => [r.meterId, r.value!]))) : null;
  const overrides = (amounts: Partial<Values["amounts"]> | undefined) =>
    Object.fromEntries((base?.lines ?? []).flatMap((item, i) => (item.key && amounts?.[i] ? [[item.key, num(amounts[i]!)]] : [])));
  const total = (base?.lines ?? []).reduce((sum, item, i) => sum + (watched.amounts?.[i] ? Number(watched.amounts[i]) : item.amount), 0);
  const submit = useSubmit(
    form,
    save,
    (v) => ({ readings: typed(v.readings), ...(editable && { dueDate: v.dueDate, overrides: overrides(v.amounts) }) }),
    onClose,
  );

  return (
    <Modal open={open} onClose={onClose}>
      <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <Layout
          height="fill"
          padding={5}
          header={<DialogHeader title={t("resolveTitle")} onOpenChange={(o) => { if (!o) onClose(); }} />}
          content={
            <LayoutContent isScrollable style={{ paddingBlock: 16 }}>
              {info.error ? <ErrorBox error={info.error} retry={() => void info.refetch()} /> : !info.data ? <Text color="secondary">{t("calculating")}</Text> : (
                <VStack gap={4}>
                  <Text size="sm" color="secondary">{t("resolveHint", { from: formatDate(info.data.startDate), to: formatDate(info.data.endDate) })}</Text>
                  {meters.length > 0 && (
                    <Section title={t("readings")}>
                      <VStack gap={2}>
                        {meters.map((m) => (
                          <Raised key={m.meterId}>
                            <VStack gap={2}>
                              <HStack justify="between" align="center" gap={2} wrap="wrap">
                                <Text weight="semibold">{m.serviceName}</Text>
                                {m.openingValue !== null && <Text size="sm" color="secondary">{t("previous", { n: m.openingValue })}</Text>}
                              </HStack>
                              {m.closingValue !== null ? <Text size="sm">{t("recorded", { n: m.closingValue })}</Text> : (
                                <FNumber
                                  control={form.control}
                                  name={`readings.${m.meterId}`}
                                  label={t("newReading")}
                                  required
                                  rules={{ validate: (v) => Number(v) >= (m.openingValue ?? 0) || t("min", { n: m.openingValue ?? 0 }) }}
                                  hint={m.suggestedValue !== null ? t("onFile", { n: m.suggestedValue }) : undefined}
                                  width="100%"
                                />
                              )}
                            </VStack>
                          </Raised>
                        ))}
                      </VStack>
                    </Section>
                  )}
                  <Section title={t("invoice")}>
                    {!complete ? <Text size="sm" color="secondary">{t("enterReadings")}</Text>
                      : !base ? <Text size="sm" color="secondary">{t("calculating")}</Text>
                      : base.error ? <Text size="sm" color="secondary">{base.error.message}</Text>
                      : !base.lines.length ? <Text size="sm" color="secondary">{t("nothing")}</Text>
                      : (
                        <VStack gap={2}>
                          {editable && <FDate control={form.control} name="dueDate" label={t("dueDate")} required width="100%" />}
                          {base.lines.map((item, i) => (editable ? (
                            <FNumber key={i} control={form.control} name={`amounts.${i}`} label={title(item.title)} hint={t("suggested", { amount: formatMoney(item.amount) })} width="100%" />
                          ) : (
                            <HStack key={i} justify="between" gap={2}>
                              <Text size="sm">{title(item.title)}</Text>
                              <Text size="sm">{formatMoney(item.amount)}</Text>
                            </HStack>
                          )))}
                          <HStack justify="between" gap={2}>
                            <Text weight="semibold">{t("total")}</Text>
                            <Text weight="semibold">{formatMoney(total)}</Text>
                          </HStack>
                        </VStack>
                      )}
                  </Section>
                </VStack>
              )}
            </LayoutContent>
          }
          footer={<LayoutFooter padding={5}><FormFooter error={save.error} busy={save.isPending || !base || !!base.error} submitLabel={t("resolveSubmit")} onCancel={onClose} /></LayoutFooter>}
        />
      </form>
    </Modal>
  );
}
