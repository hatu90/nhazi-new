import { useState } from "react";
import { Button, Input } from "zmp-ui";
import { formatMoney, todayIso } from "@/lib/format";
import { useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import { uploadEvidence } from "@/lib/upload";
import type { PaymentMethod } from "@/lib/types";
import { AddPhotos } from "@/components/add-photos";
import { Chips, DateInput, Field, NumberInput } from "@/components/ui";

// The server's limit on proof photos per payment.
const MAX_EVIDENCE = 20;

/**
 * Tenant ("I paid this", pending until confirmed, with photos) or staff (`leaseId` omitted: recorded as received).
 */
export function PaymentForm({ path, owed, leaseId, onDone }: { path: string; owed: number; leaseId?: string; onDone: () => void }) {
  const staff = !leaseId;
  const [amount, setAmount] = useState(String(owed));
  const [method, setMethod] = useState<PaymentMethod>(staff ? "cash" : "bank_transfer");
  const [paidOn, setPaidOn] = useState(todayIso());
  const [reference, setReference] = useState("");
  const [evidence, setEvidence] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const save = useSend<object>("POST", `${path}/payments`, { done: staff ? t.paymentRecorded : t.paymentSent, onSuccess: onDone });

  const addEvidence = async (photo: Blob) => {
    if (!leaseId) return;
    const uploaded = await uploadEvidence(leaseId, photo);
    setEvidence((all) => [...all, uploaded]);
  };

  return (
    <>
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
          <AddPhotos label={t.addPhoto} room={MAX_EVIDENCE - evidence.length} busy={uploading} onBusy={setUploading} onPhoto={addEvidence} />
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
    </>
  );
}
