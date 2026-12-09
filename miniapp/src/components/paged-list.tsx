import type { ReactNode } from "react";
import { Button, List } from "zmp-ui";
import { errorText, t } from "@/lib/i18n";
import { usePages } from "@/lib/pages";
import { Empty, ListGroup, Loading, Section } from "@/components/ui";

type Props<T> = {
  path: string;
  empty: string;
  children: (item: T) => ReactNode;
  /** Renders ZaUI list groups (children are `List.Item`s) under the title `of` gives, in `order`. "" has no title. */
  groups?: { of: (item: T) => string; order?: string[] };
};

export function PagedList<T>({ path, empty, children, groups }: Props<T>) {
  const { items, error, hasNextPage, fetchNextPage, isFetchingNextPage } = usePages<T>(path);
  if (!items) return error ? <Empty icon="zi-info-circle" text={errorText(error)} /> : <Loading />;
  const more = hasNextPage ? (
    <div className="center">
      <Button size="small" variant="secondary" loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
        {t.more}
      </Button>
    </div>
  ) : null;
  if (!groups || !items.length) {
    return (
      <Section>
        {items.length ? items.map(children) : <Empty text={empty} />}
        {more}
      </Section>
    );
  }
  const titles = [...new Set([...(groups.order ?? []), ...items.map(groups.of)])];
  return (
    <>
      {titles.map((title) => {
        const members = items.filter((item) => groups.of(item) === title);
        return members.length ? (
          <ListGroup key={title} title={title}>
            {members.map(children)}
          </ListGroup>
        ) : null;
      })}
      {more}
    </>
  );
}
