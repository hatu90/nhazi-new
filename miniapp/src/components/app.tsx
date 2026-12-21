import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimationRoutes, App, Route, SnackbarProvider, ZMPRouter } from "zmp-ui";
import { ApiError } from "@/lib/api";
import { AuthProvider, useAuth } from "@/lib/auth";
import { BottomTabs } from "@/components/bottom-tabs";
import { Loading } from "@/components/ui";
import AccountPage from "@/pages/account";
import HomePage from "@/pages/home";
import InvoicePage from "@/pages/invoice";
import InvoicesPage from "@/pages/invoices";
import ItemsPage from "@/pages/items";
import EditPropertyPage from "@/pages/edit-property";
import BillingPeriodsPage from "@/pages/billing-periods";
import TenantLeasePage from "@/pages/tenant-lease";
import ManageLeasePage from "@/pages/manage-lease";
import ManagePage from "@/pages/manage";
import MetersPage from "@/pages/meters";
import NewLeasePage from "@/pages/new-lease";
import NewPropertyPage from "@/pages/new-property";
import NewUnitsPage from "@/pages/new-units";
import PhotosPage from "@/pages/photos";
import NotificationsPage from "@/pages/notifications";
import PropertyPage from "@/pages/property";
import RequestPage from "@/pages/request";
import RequestsPage from "@/pages/requests";
import SearchPage from "@/pages/search";
import SearchPropertyPage from "@/pages/search-property";
import ServicesPage from "@/pages/services";
import SignInPage from "@/pages/sign-in";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // A 4xx answer will not change by asking again.
      retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

/**
 * Opens on Home for signed-in people and on Search for everyone else. Only at launch: the tabs work normally after.
 * Returns false until that is decided.
 */
function useStartTab() {
  const { signedIn, restoring } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [started, setStarted] = useState(false);
  // Not useLayoutEffect: the router starts listening in its own one, which runs after ours, and would miss this.
  useEffect(() => {
    if (restoring || started) return;
    if (!signedIn && pathname === "/") navigate("/search", { replace: true });
    setStarted(true);
  }, [restoring, started, signedIn, pathname, navigate]);
  return started;
}

/** Search is open to anyone; every other screen belongs to an account and asks to sign in first. */
function Screens() {
  const { signedIn } = useAuth();
  // Also false while an expired session is being renewed.
  if (!useStartTab()) return <Loading />;
  // The URL stays put while signed out, so a deep link opens after signing in.
  const signedInOnly = (page: ReactNode) => (signedIn ? page : <SignInPage />);
  return (
    <>
      <AnimationRoutes>
        <Route path="/search" element={<SearchPage />} />
        <Route path="/search/:propertyId" element={<SearchPropertyPage />} />
        <Route path="/" element={signedInOnly(<HomePage />)} />
        <Route path="/leases/:leaseId" element={signedInOnly(<TenantLeasePage />)} />
        <Route path="/leases/:leaseId/billing-periods" element={signedInOnly(<BillingPeriodsPage />)} />
        <Route path="/leases/:leaseId/invoices" element={signedInOnly(<InvoicesPage />)} />
        <Route path="/leases/:leaseId/invoices/:invoiceId" element={signedInOnly(<InvoicePage />)} />
        <Route path="/leases/:leaseId/requests" element={signedInOnly(<RequestsPage />)} />
        <Route path="/leases/:leaseId/requests/:requestId" element={signedInOnly(<RequestPage />)} />
        <Route path="/manage" element={signedInOnly(<ManagePage />)} />
        <Route path="/manage/new" element={signedInOnly(<NewPropertyPage />)} />
        <Route path="/manage/:propertyId" element={signedInOnly(<PropertyPage />)} />
        <Route path="/manage/:propertyId/edit" element={signedInOnly(<EditPropertyPage />)} />
        <Route path="/manage/:propertyId/units/new" element={signedInOnly(<NewUnitsPage />)} />
        <Route path="/manage/:propertyId/units/:unitId/lease" element={signedInOnly(<NewLeasePage />)} />
        <Route path="/manage/:propertyId/leases/:leaseId" element={signedInOnly(<ManageLeasePage />)} />
        <Route path="/manage/:propertyId/photos" element={signedInOnly(<PhotosPage />)} />
        <Route path="/manage/:propertyId/meters" element={signedInOnly(<MetersPage />)} />
        <Route path="/manage/:propertyId/items" element={signedInOnly(<ItemsPage />)} />
        <Route path="/manage/:propertyId/services" element={signedInOnly(<ServicesPage />)} />
        <Route path="/manage/:propertyId/invoices" element={signedInOnly(<InvoicesPage />)} />
        <Route path="/manage/:propertyId/invoices/:invoiceId" element={signedInOnly(<InvoicePage />)} />
        <Route path="/manage/:propertyId/requests" element={signedInOnly(<RequestsPage />)} />
        <Route path="/manage/:propertyId/requests/:requestId" element={signedInOnly(<RequestPage />)} />
        <Route path="/notifications" element={signedInOnly(<NotificationsPage />)} />
        <Route path="/account" element={signedInOnly(<AccountPage />)} />
      </AnimationRoutes>
      <BottomTabs />
    </>
  );
}

export function Providers() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App>
          <SnackbarProvider>
            {/* Outside Screens: ZaUI's Page needs a router, on the sign-in screen too. */}
            <ZMPRouter>
              <Screens />
            </ZMPRouter>
          </SnackbarProvider>
        </App>
      </AuthProvider>
    </QueryClientProvider>
  );
}
