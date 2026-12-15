import type { Metadata } from "next";
import { SidebarLayout } from "@/components/layout/SidebarLayout";

export const metadata: Metadata = { title: "API keys" };

export default function KeysLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SidebarLayout showLogoInSidebar>{children}</SidebarLayout>;
}
