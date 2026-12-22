import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Button, Header, Input, List, Page, Sheet } from "zmp-ui";
import { useAuth } from "@/lib/auth";
import { useGet, useLinkPhone, useMe, useSend, useUnread } from "@/lib/hooks";
import { currentLocale, setLocale, t, type Locale } from "@/lib/i18n";
import type { Paginated, PropertyAddress } from "@/lib/types";
import { Badge, FormSheet, Ico, initial, Query, useScrollUnlock } from "@/components/ui";

function NameSheet({ current, onClose }: { current: string; onClose: () => void }) {
  const [name, setName] = useState(current);
  const save = useSend<{ displayName: string }>("PATCH", "/api/me", { done: t.saved, onSuccess: onClose });
  return (
    <FormSheet title={t.editName} onClose={onClose}>
      <Input label={t.name} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
      <Button fullWidth loading={save.isPending} disabled={!name.trim()} onClick={() => save.mutate({ displayName: name.trim() })}>
        {t.save}
      </Button>
    </FormSheet>
  );
}

const LANGUAGES: Record<Locale, string> = { vi: "Tiếng Việt", en: "English" };

function LanguageSheet({ onClose }: { onClose: () => void }) {
  useScrollUnlock();
  return (
    <Sheet visible onClose={onClose} title={t.language} autoHeight mask handler swipeToClose>
      <List>
        {(Object.keys(LANGUAGES) as Locale[]).map((locale) => (
          <List.Item
            key={locale}
            title={LANGUAGES[locale]}
            suffix={locale === currentLocale ? <Ico name="zi-check" /> : undefined}
            onClick={() => (locale === currentLocale ? onClose() : setLocale(locale))}
          />
        ))}
      </List>
    </Sheet>
  );
}

export default function AccountPage() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const me = useMe();
  const unread = useUnread();
  const link = useLinkPhone();
  // `/api/me` carries only names and roles; the addresses come from the managed list.
  const managed = useGet<Paginated<PropertyAddress>>("/api/admin/properties?pageSize=100");
  const addresses = new Map(managed.data?.items.map((p) => [p.id, [p.street, p.ward.name, p.province.name].join(", ")]));
  const [sheet, setSheet] = useState<"name" | "language" | null>(null);
  const close = () => setSheet(null);
  const chevron = <Ico name="zi-chevron-right" />;
  return (
    <Page className="page-bg">
      <Header title={t.account} showBackIcon={false} />
      <Query query={me}>
        {(account) => (
          <>
            <div className="profile">
              <Avatar size={64}>{initial(account.displayName)}</Avatar>
              <div className="grow">
                <h2>{account.displayName}</h2>
                <div className="muted">{account.phoneNumber || t.notLinked}</div>
              </div>
              <Button size="small" variant="secondary" onClick={() => setSheet("name")}>
                {t.editName}
              </Button>
            </div>
            {sheet === "name" ? <NameSheet current={account.displayName} onClose={close} /> : null}
            {account.phoneNumber ? null : (
              <>
                <div className="group-title">{t.linkAccount}</div>
                <List className="group">
                  <List.Item title={t.linkAccount} subTitle={t.linkAccountHint} prefix={<Ico name="zi-user-check" size={22} />} suffix={link.isPending ? undefined : <Ico name="zi-chevron-right" />} onClick={() => !link.isPending && link.mutate()} />
                </List>
              </>
            )}
          </>
        )}
      </Query>

      <div className="group-title">{t.account}</div>
      <List className="group">
        <List.Item
          title={t.notifications}
          prefix={<Ico name="zi-notif" size={22} />}
          suffix={
            <span className="row">
              {unread ? <Badge tone="info">{unread}</Badge> : null}
              {chevron}
            </span>
          }
          onClick={() => navigate("/notifications")}
        />
        <List.Item
          title={t.language}
          subTitle={LANGUAGES[currentLocale]}
          prefix={<Ico name="zi-more-grid" size={22} />}
          suffix={chevron}
          onClick={() => setSheet("language")}
        />
      </List>

      <div className="group-title">{t.myProperties}</div>
      <List className="group">
        <List.Item title={t.addProperty} prefix={<Ico name="zi-plus-circle" size={22} />} suffix={chevron} onClick={() => navigate("/manage/new")} />
      </List>
      {me.data?.properties.length ? (
        <List className="group">
          {me.data.properties.map((property) => (
            <List.Item
              key={property.propertyId}
              // ZaUI keeps titles on one line, which lets a long name push the suffix off screen.
              title={(<span style={{ whiteSpace: "normal" }}>{property.propertyName}</span>) as never}
              subTitle={addresses.get(property.propertyId)}
              prefix={<Avatar size={36}>{initial(property.propertyName)}</Avatar>}
              suffix={
                <span className="row">
                  <Badge>{t.roles[property.role]}</Badge>
                  {chevron}
                </span>
              }
              onClick={() => navigate(`/manage/${property.propertyId}`)}
            />
          ))}
        </List>
      ) : null}

      <div className="pad" style={{ marginTop: 24 }}>
        <Button
          fullWidth
          variant="secondary"
          onClick={() => {
            signOut();
            navigate("/search", { replace: true });
          }}
        >
          {t.signOut}
        </Button>
      </div>
      {sheet === "language" ? <LanguageSheet onClose={close} /> : null}
    </Page>
  );
}
