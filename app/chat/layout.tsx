import type { Metadata } from "next";
import React from "react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";

export const metadata: Metadata = { title: "Chat" };

// Same shell as /learn (both render LearnLayout). The fixed AuthNavbar used
// here before sat on top of SidebarLayout's own fixed frame and hid the page
// heading; the sidebar (logo at top) and its mobile header replace it.
export default function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SidebarLayout showLogoInSidebar>{children}</SidebarLayout>;
}
