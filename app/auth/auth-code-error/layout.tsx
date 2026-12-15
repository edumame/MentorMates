import type { Metadata } from "next";
import type { ReactNode } from "react";

// Distinct browser-tab title (audit L3); the root layout's template appends the site name.
export const metadata: Metadata = { title: "Authentication error" };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
