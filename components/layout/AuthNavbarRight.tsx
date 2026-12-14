"use client";

import { useState, useEffect } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { Session } from "@supabase/supabase-js";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdmin } from "@/lib/hooks/use-admin";
import { useNotificationData } from "@/components/layout/NotificationPopoverContent";
import posthog from "posthog-js";
import { useAccountDisplayName } from "@/features/user/profiles/account-display-name";
import { useRedirect } from "@/features/user/authentication/redirect/RedirectProvider";

interface AuthNavbarRightProps {
  className?: string;
}

export function AuthNavbarRight({ className }: AuthNavbarRightProps) {
  const router = useRouter();
  const { clearReturnUrl, setReturnUrlFromCurrentLocation } = useRedirect();
  const [session, setSession] = useState<Session | null>(null);
  const { needsProfileCompletion } = useNotificationData();
  const isAdmin = useAdmin();
  // user_profiles.display_name (what the profile page edits), not auth metadata.
  const accountDisplayName = useAccountDisplayName(session?.user);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => setSession(session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  const handleLogin = () => {
    setReturnUrlFromCurrentLocation();
    router.push("/login");
  };

  const handleSignOut = async () => {
    clearReturnUrl();
    await supabase.auth.signOut();
    posthog.reset();
    // Full navigation, not push + reload: reload can fire before the push lands,
    // and reloading a protected page signed out would redirect to login.
    window.location.assign("/");
  };

  return (
    <div className={className}>
      {session ? (
        <DropdownMenu>
          <DropdownMenuTrigger aria-label="Account menu">
            <Avatar className="h-8 w-8">
              <AvatarImage src={session.user.user_metadata?.avatar_url} />
              <AvatarFallback>
                {session.user.email?.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <div className="p-3">
              <div className="px-2 pb-3">
                <div className="flex items-center gap-2">
                  <p className="text-xl font-bold leading-tight">
                    {accountDisplayName}
                  </p>
                  {isAdmin && (
                    <span className="text-sm rounded-full bg-blue-100 text-blue-700 px-3 py-0.5">
                      Admin
                    </span>
                  )}
                </div>
                <p className="text-base text-gray-700 mt-1">
                  {session.user.email}
                </p>
                {needsProfileCompletion ? (
                  <DropdownMenuItem
                    onSelect={() =>
                      router.push(`/profile/${session?.user?.id}?edit=1`)
                    }
                    className={cn(
                      buttonVariants({ variant: "defaultGray" }),
                      "mt-4 w-full text-base"
                    )}
                  >
                    Set up profile
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    onSelect={() =>
                      router.push(`/profile/${session?.user?.id}`)
                    }
                    className={cn(
                      buttonVariants({ variant: "defaultGray" }),
                      "mt-4 w-full text-base"
                    )}
                  >
                    View profile
                  </DropdownMenuItem>
                )}
              </div>
              <DropdownMenuSeparator />
              <div className="py-1">
                <DropdownMenuItem onSelect={() => router.push("/help")}>
                  Support
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push("/blog")}>
                  Blog
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void handleSignOut()}
                  className="text-red-600 hover:bg-red-50"
                >
                  Log out
                </DropdownMenuItem>
              </div>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <button
          onClick={handleLogin}
          aria-label="Log in"
          className="rounded-full focus:outline-none"
        >
          <Avatar className="h-8 w-8">
            <AvatarImage src="" />
            <AvatarFallback>U</AvatarFallback>
          </Avatar>
        </button>
      )}
    </div>
  );
}
