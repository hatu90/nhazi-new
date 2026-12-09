import { useState } from "react";
import { Button, Input, useSnackbar } from "zmp-ui";
import { formatMoney, todayIso } from "@/lib/format";
import { useSend } from "@/lib/hooks";
import { errorText, t } from "@/lib/i18n";
import { uploadEvidence } from "@/lib/upload";
import type { PaymentMethod } from "@/lib/types";
import { Chips, DateInput, Field, FormSheet, NumberInput } from "@/components/ui";

/**
 * Tenant ("I paid this", pending until confirmed, with photos) or staff (`leaseId` omitted: recorded as received).
 */
export function PaymentSheet({ path, owed, leaseId, onClose }: { path: string; owed: number; leaseId?: string; onClose: () => void }) {
  const staff = !leaseId;
  const { openSnackbar } = useSnackbar();
  const [amount, setAmount] = useState(String(owed));
  const [method, setMethod] = useState<PaymentMethod>(staff ? "cash" : "bank_transfer");
  const [paidOn, setPaidOn] = useState(todayIso());
  const [reference, setReference] = useState("");
  const [evidence, setEvidence] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const save = useSend<object>("POST", `${path}/payments`, { done: staff ? t.paymentRecorded : t.paymentSent, onSuccess: onClose });

  const pick = async (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    if (!files.length || !leaseId) return;
    setUploading(true);
    try {
      for (const file of files) {
        const uploaded = await uploadEvidence(leaseId, file);
        setEvidence((all) => [...all, uploaded]);
      }
    } catch (error) {
      openSnackbar({ text: errorText(error), type: "error" });
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  return (
    <FormSheet title={staff ? t.recordPayment : t.reportPayment} onClose={onClose}>
      <Field label={t.amount} hint={formatMoney(Number(amount))}>
        <NumberInput value={amount} onChange={setAmount} />
      </Field>
      <Field label={t.method}>
        <Chips value={method} options={t.methods} onChange={setMethod} />
      </Field>
      <Field label={t.paidOn}>
        <DateInput value={paidOn} onChange={setPaidOn} />
      </Field>
      <Input label={t.reference} value={reference} maxLength={200} onChange={(event) => setReference(event.target.value)} />
      {staff ? null : (
        <div className="wrap">
          {evidence.map((file, i) => (
            <button key={file} type="button" className="chip" onClick={() => setEvidence((all) => all.filter((x) => x !== file))}>
              {t.photo} {i + 1} ✕
            </button>
          ))}
          <label className="chip">
            {uploading ? "…" : t.addPhoto}
            <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(event) => void pick(event.target)} />
          </label>
        </div>
      )}
      <Button
        fullWidth
        loading={save.isPending}
        disabled={uploading || !paidOn || !(Number(amount) > 0)}
        onClick={() => save.mutate({ amount: Number(amount), method, paidOn, reference: reference.trim() || undefined, evidence })}
      >
        {staff ? t.recordPayment : t.send}
      </Button>
    </FormSheet>
  );
}
