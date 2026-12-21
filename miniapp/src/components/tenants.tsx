import { useState } from "react";
import { Button, Input } from "zmp-ui";
import { useSend } from "@/lib/hooks";
import { t } from "@/lib/i18n";
import type { ManagedLease } from "@/lib/types";
import { Empty, Field, FormSheet, NumberInput, Section } from "@/components/ui";

/** Adds a person to the lease; the server invites them when there is a phone number. */
function TenantSheet({ path, onClose }: { path: string; onClose: () => void }) {
  const [name, setName] = useState("");
  const [yearOfBirth, setYearOfBirth] = useState("");
  const [phone, setPhone] = useState("");
  const add = useSend<object>("POST", `${path}/members`, { done: t.saved, onSuccess: onClose });
  const year = Number(yearOfBirth);
  return (
    <FormSheet title={t.addTenant} onClose={onClose}>
      <Input label={t.fullName} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
      <Field label={t.yearOfBirth}>
        <NumberInput value={yearOfBirth} onChange={(value) => setYearOfBirth(value.slice(0, 4))} />
      </Field>
      <Input label={t.phoneOptional} type="text" inputMode="tel" value={phone} maxLength={20} onChange={(event) => setPhone(event.target.value)} />
      <span className="muted">{t.inviteHint}</span>
      <Button
        fullWidth
        loading={add.isPending}
        disabled={!name.trim() || !(year >= 1900 && year <= new Date().getFullYear())}
        onClick={() => add.mutate({ name: name.trim(), yearOfBirth: year, phoneNumber: phone.trim() || undefined })}
      >
        {t.save}
      </Button>
    </FormSheet>
  );
}

/** The people on a lease, those with an account who are not listed among them, and open invitations. */
export function Tenants({ path, lease, canEdit }: { path: string; lease: ManagedLease; canEdit: boolean }) {
  const [adding, setAdding] = useState(false);
  const people = [
    ...lease.members.map((m) => ({ id: m.id, name: m.name, detail: [m.yearOfBirth, m.phoneNumber].filter(Boolean).join(" · ") })),
    ...lease.tenants
      .filter((tenant) => !lease.members.some((m) => m.phoneNumber === tenant.phoneNumber))
      .map((tenant) => ({ id: tenant.accountId, name: tenant.displayName, detail: tenant.phoneNumber })),
  ];
  return (
    <Section title={t.tenants}>
      {people.length ? (
        <div className="card">
          {people.map((person) => (
            <div key={person.id} className="list-row">
              <div className="grow">
                <p className="title">{person.name}</p>
                <p className="sub">{person.detail}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {!people.length && !canEdit ? <Empty icon="zi-user" text={t.none} /> : null}
      {canEdit ? (
        <div className="actions">
          <Button fullWidth variant="secondary" onClick={() => setAdding(true)}>
            {t.addTenant}
          </Button>
        </div>
      ) : null}
      {lease.pendingInvites.length ? (
        <p className="muted">
          {t.awaitingInvite}: {lease.pendingInvites.join(", ")}
        </p>
      ) : null}
      {adding ? <TenantSheet path={path} onClose={() => setAdding(false)} /> : null}
    </Section>
  );
}
