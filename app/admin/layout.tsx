import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";

// Distinct browser-tab title (audit L3); the root layout's template appends the site name.
export const metadata: Metadata = { title: "Admin" };

// App shell (audit L15): the admin console gets the same sidebar as every
// other signed-in page. It is admin-only, so no signed-out offset is needed.
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <SidebarLayout showLogoInSidebar>{children}</SidebarLayout>
  );
}
