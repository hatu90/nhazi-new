import { useEffect, useRef, useState, type ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Button, DatePicker, Icon, List, Modal, Picker, Sheet, Spinner } from "zmp-ui";
import { currentLocale, errorText, t } from "@/lib/i18n";
import { formatDate, todayIso } from "@/lib/format";

/** `Icon` takes a closed union of names; the wrapper lets screens pass plain strings. */
export const Ico = ({ name, size = 16 }: { name: string; size?: number }) => <Icon icon={name as never} size={size} />;

const TONES: Record<string, string> = {
  active: "success", paid: "success", confirmed: "success", resolved: "success",
  upcoming: "info", open: "info", in_progress: "warning", unresolved: "warning", pending: "warning", partial: "warning", high: "warning",
  rejected: "danger", urgent: "danger", overdue: "danger",
};
export const Badge = ({ tone = "neutral", children }: { tone?: string; children: ReactNode }) => (
  <span className="badge" data-tone={tone}>
    {children}
  </span>
);
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={TONES[status]}>{t.status[status] ?? status}</Badge>;
export const PriorityBadge = ({ priority }: { priority: keyof typeof t.priorities }) => <Badge tone={TONES[priority]}>{t.priorities[priority]}</Badge>;

export function Chips<T extends string>({ value, options, onChange }: { value: T; options: Record<T, string>; onChange: (value: T) => void }) {
  return (
    <div className="wrap">
      {(Object.keys(options) as T[]).map((key) => (
        <button key={key} type="button" className="chip" data-active={key === value} onClick={() => onChange(key)}>
          {options[key]}
        </button>
      ))}
    </div>
  );
}

/** A person's or property's first letter, for avatars. */
export const initial = (name: string | undefined) => (name?.trim()[0] ?? "?").toUpperCase();

export const Empty = ({ icon = "zi-note", text, children }: { icon?: string; text: string; children?: ReactNode }) => (
  <div className="empty">
    <span className="ico">
      <Ico name={icon} size={40} />
    </span>
    {text}
    {children}
  </div>
);

export const Loading = () => (
  <div className="center">
    <Spinner visible />
  </div>
);

/** Spinner, then error with retry, then the data. */
export function Query<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (!query.error) return <Loading />;
  return (
    <Empty icon="zi-info-circle" text={errorText(query.error)}>
      <div className="center">
        <Button size="small" variant="secondary" onClick={() => void query.refetch()}>
          {t.retry}
        </Button>
      </div>
    </Empty>
  );
}

/** A titled ZaUI list, as on Account. Without a title it only keeps its distance from what is above. */
export const ListGroup = ({ title, children }: { title?: string; children: ReactNode }) => (
  <>
    {title ? <div className="group-title">{title}</div> : <div className="group-gap" />}
    <List className="group">{children}</List>
  </>
);

/** ZaUI keeps list titles on one line, which lets a long one push the suffix off screen. */
export const wrapped = (text: string) => (<span style={{ whiteSpace: "normal" }}>{text}</span>) as never;

export const Section = ({ title, count, action, children }: { title?: string; count?: number; action?: ReactNode; children: ReactNode }) => (
  <div className="section">
    {title ? (
      <div className="section-row">
        <h3 className="section-title">
          {title}
          {count ? <Badge tone="warning">{count}</Badge> : null}
        </h3>
        {action}
      </div>
    ) : null}
    {children}
  </div>
);

/** A tappable summary card: title and detail on the left, anything on the right. */
export function Row({ title, detail, trailing, onClick }: { title: string; detail?: ReactNode; trailing?: ReactNode; onClick?: () => void }) {
  return (
    <div className={`card card-body row-between${onClick ? " card-tap" : ""}`} onClick={onClick}>
      <div className="grow">
        <h4 className="title">{title}</h4>
        {detail ? <div className="sub">{detail}</div> : null}
      </div>
      {trailing}
    </div>
  );
}

export const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="card card-body facts">
    {rows.map(([label, value]) => (
      <div key={label} className="row-between">
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

export const Field = ({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) => (
  <label className="field">
    <span className="field-label">{label}</span>
    {children}
    {hint ? <span className="muted">{hint}</span> : null}
  </label>
);

const pickerLocale = currentLocale === "vi" ? "vi-VN" : "en-US";

/** `yyyy-mm-dd` as local midnight; `new Date(iso)` would read it as UTC. */
const toDate = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
};
const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * ZaUI's date picker over a `yyyy-mm-dd` string, "" when nothing is picked. What it gets wrong, and this works around:
 * - a controlled `value` leaves the field blank, so it gets `defaultValue` and the text shown comes from ours;
 * - it reports nothing until all three columns have a value, so it starts on today even when empty;
 * - it reports a date just by being opened, so an empty field takes one only on confirm;
 * - it crashes on reopening after a month change shortened the day (31 Jan → Feb), so it is remounted once closed.
 */
export function DateInput({ value, onChange, clearable }: { value: string; onChange: (value: string) => void; clearable?: boolean }) {
  const [session, setSession] = useState(0);
  const pending = useRef<string>();
  const remount = () => {
    pending.current = undefined;
    setSession((n) => n + 1);
  };
  return (
    <>
      <DatePicker
        key={session}
        locale={pickerLocale}
        defaultValue={toDate(value || todayIso())}
        formatPickedValueDisplay={() => (value ? formatDate(value) : "")}
        onChange={(date) => {
          pending.current = toIso(date);
          if (value) onChange(pending.current);
        }}
        // Called with false after any way of closing, once the sheet has slid out.
        onVisibilityChange={(open) => open || remount()}
        // Confirming without scrolling takes the date on show.
        action={{ text: t.confirm, close: true, onClick: () => value || onChange(pending.current ?? todayIso()) }}
      />
      {clearable && value ? (
        <Button
          size="small"
          variant="tertiary"
          onClick={(event) => {
            // Inside a <label>, and this button unmounts: without this the click moves on to the input and reopens it.
            event.preventDefault();
            onChange("");
            remount();
          }}
        >
          {t.clear}
        </Button>
      ) : null}
    </>
  );
}

const timeColumn = (name: "hour" | "minute", count: number) => ({
  name,
  options: Array.from({ length: count }, (_, n) => ({ value: pad(n), displayName: pad(n) })),
});
const TIME_COLUMNS = [timeColumn("hour", 24), timeColumn("minute", 60)];

/** ZaUI has no time picker, so hour and minute columns over an `HH:mm` string. */
export function TimeInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [hour, minute] = value.split(":");
  return (
    <Picker
      data={TIME_COLUMNS}
      defaultValue={{ hour, minute }}
      formatPickedValueDisplay={() => value}
      onChange={(picked) => onChange(`${picked.hour.value}:${picked.minute.value}`)}
      action={{ text: t.confirm, close: true }}
      suffix={
        <span className="zaui-date-picker-suffix">
          <Ico name="zi-clock-1" />
        </span>
      }
    />
  );
}

export const NumberInput = ({ value, onChange, decimal }: { value: string; onChange: (value: string) => void; decimal?: boolean }) => (
  <input
    className="input"
    inputMode={decimal ? "decimal" : "numeric"}
    value={value}
    // Vietnamese keyboards type a comma as the decimal separator; money is whole VND.
    onChange={(event) => onChange(decimal ? event.target.value.replace(",", ".").replace(/[^\d.]/g, "") : event.target.value.replace(/\D/g, ""))}
  />
);

/**
 * ZaUI locks the page's scrolling while a sheet or modal is open, and unlocks it only when `visible` turns false. Ours
 * close by unmounting, so call this in whatever renders one.
 */
export function useScrollUnlock() {
  useEffect(() => () => document.querySelectorAll(".zaui-page.disable-scrolling").forEach((page) => page.classList.remove("disable-scrolling")), []);
}

/** A bottom sheet form. Render it only while open, so its state starts fresh each time. */
export function FormSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useScrollUnlock();
  return (
    <Sheet visible onClose={onClose} title={title} autoHeight mask handler swipeToClose>
      <div className="sheet-body">{children}</div>
    </Sheet>
  );
}

export function Confirm({ title, onConfirm, onClose }: { title: string; onConfirm: () => void; onClose: () => void }) {
  useScrollUnlock();
  return (
    <Modal
      visible
      title={title}
      onClose={onClose}
      actions={[
        { text: t.cancel, close: true },
        { text: t.confirm, highLight: true, onClick: () => { onConfirm(); onClose(); } },
      ]}
    />
  );
}
