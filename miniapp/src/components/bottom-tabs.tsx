import { useLocation, useNavigate } from "react-router-dom";
import { BottomNavigation } from "zmp-ui";
import { t } from "@/lib/i18n";
import { Ico } from "@/components/ui";

const TABS = [
  { key: "/", label: t.home, icon: "zi-home" },
  { key: "/search", label: t.search, icon: "zi-search" },
  { key: "/account", label: t.account, icon: "zi-user" },
];

/** The tab a screen belongs to. */
function tabOf(pathname: string): string {
  if (pathname.startsWith("/search")) return "/search";
  // Single properties open from Account; the property list, leases and notifications from Home.
  if (pathname === "/account" || pathname.startsWith("/manage/")) return "/account";
  return "/";
}

export function BottomTabs() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <BottomNavigation fixed activeKey={tabOf(pathname)}>
      {TABS.map((tab) => (
        // onClick, not onChange: the highlighted tab must still lead back to its first screen.
        <BottomNavigation.Item
          key={tab.key}
          label={tab.label}
          icon={<Ico name={tab.icon} size={24} />}
          onClick={() => {
            if (pathname !== tab.key) navigate(tab.key);
          }}
        />
      ))}
    </BottomNavigation>
  );
}
