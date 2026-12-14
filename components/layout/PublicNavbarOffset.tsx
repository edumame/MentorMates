"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/features/user/authentication/auth/AuthContext";
import { cn } from "@/lib/utils";
import { useLayoutConfig } from "./LayoutConfigProvider";

/**
 * Top padding equal to the height of the fixed signed-out <Navbar>
 * (py-4 around a 40px logo = 72px). Keep in sync with Navbar.tsx.
 */
export const PUBLIC_NAVBAR_OFFSET_CLASS = "pt-[72px]";

interface PublicNavbarOffsetProps {
  children: ReactNode;
  className?: string;
}

/**
 * Wrapper for public pages that start at the top of the document: it pushes
 * the content below the fixed signed-out Navbar so the page heading is not
 * hidden behind it. Signed-in visitors get no Navbar (see ConditionalNavbar),
 * so they get no offset. While auth is still loading the offset is kept, so
 * signed-out visitors see no layout shift when the Navbar appears.
 */
export function PublicNavbarOffset({ children, className }: PublicNavbarOffsetProps) {
  const { isAuthenticated } = useAuth();
  const { showNavbar } = useLayoutConfig();
  const needsOffset = showNavbar && !isAuthenticated;

  return (
    <div className={cn(needsOffset && PUBLIC_NAVBAR_OFFSET_CLASS, className)}>
      {children}
    </div>
  );
}
