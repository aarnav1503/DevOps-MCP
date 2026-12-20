import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { MobileNavigation } from "./MobileNavigation";
import { PageContainer } from "./PageContainer";
import { Sidebar } from "./Sidebar";
import { TopHeader } from "./TopHeader";

const SIDEBAR_STORAGE_KEY = "devops-mcp.sidebar-collapsed";

function getInitialCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (stored === "true") return true;
    if (stored === "false") return false;
  } catch {
    /* ignore storage errors */
  }
  return window.innerWidth >= 768 && window.innerWidth < 1024;
}

export function AppLayout() {
  const [collapsed, setCollapsed] = useState<boolean>(getInitialCollapsed);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const location = useLocation();

  useEffect(() => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  };

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      <Sidebar collapsed={collapsed} onToggleCollapse={handleToggleCollapse} />
      <MobileNavigation open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <PageContainer>
          <Outlet />
        </PageContainer>
      </div>
    </div>
  );
}
