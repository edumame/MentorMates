import type { Metadata } from "next";
import { SidebarLayout } from "@/components/layout/SidebarLayout";

export const metadata: Metadata = { title: "Feedback" };

export default function FeedbackLayout({ children }: { children: React.ReactNode }) {
    return <SidebarLayout showLogoInSidebar>{children}</SidebarLayout>;
}