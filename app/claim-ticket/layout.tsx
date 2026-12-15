import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicNavbarOffset } from "@/components/layout/PublicNavbarOffset";
import { SidebarLayout } from "@/components/layout/SidebarLayout";

// Distinct browser-tab title (audit L3); the root layout's template appends the site name.
export const metadata: Metadata = { title: "Claim ticket" };

// App shell (audit L14): signed-in visitors get the sidebar every other
// signed-in page has. Signed-out visitors get the public Navbar from the root
// layout, and PublicNavbarOffset keeps the page clear of that fixed bar.
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <SidebarLayout showLogoInSidebar>
      <PublicNavbarOffset>{children}</PublicNavbarOffset>
    </SidebarLayout>
  );
}
