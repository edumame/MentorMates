import type { Metadata } from "next";
import React from "react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";

export const metadata: Metadata = { title: "Learn" };

export default function LearnLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SidebarLayout showLogoInSidebar>{children}</SidebarLayout>;
}
