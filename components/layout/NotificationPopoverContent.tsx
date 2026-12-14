"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Session } from "@supabase/supabase-js";
import {
  getMissingProfileFieldLabels,
  loadProfileCompletionFields,
  profileNeedsCompletion,
  type ProfileCompletionFields,
} from "@/features/user/profile/profile-completion";
import {
  loadDerivedNotifications,
  type DerivedNotification,
} from "@/lib/notifications/derived-notifications";
import {
  dismissNotificationId,
  readDismissedNotificationIds,
  subscribeToDismissedNotifications,
} from "@/lib/notifications/dismissed-notifications";
import { ApprovalStatus } from "@/lib/types";
import { NotificationsNone } from "@mui/icons-material";
import { CalendarCheck, CalendarX, GraduationCap, MessageSquare, X } from "lucide-react";

/**
 * The bell, the sidebar dot and the mobile header each mount this hook, so
 * loads for the same user within this window share one set of queries.
 */
const DERIVED_NOTIFICATIONS_TTL_MS = 15_000;
const derivedNotificationsCache = new Map<
  string,
  { loadedAt: number; promise: Promise<DerivedNotification[]> }
>();

function loadDerivedNotificationsShared(userId: string): Promise<DerivedNotification[]> {
  const cached = derivedNotificationsCache.get(userId);
  if (cached && Date.now() - cached.loadedAt < DERIVED_NOTIFICATIONS_TTL_MS) {
    return cached.promise;
  }
  // Only this user's entry is kept: never serve one account's list to another.
  derivedNotificationsCache.clear();
  const promise = loadDerivedNotifications(supabase, userId);
  derivedNotificationsCache.set(userId, { loadedAt: Date.now(), promise });
  return promise;
}

/** Test-only: forget cached loads between tests. */
export function resetDerivedNotificationsCache() {
  derivedNotificationsCache.clear();
}

export function useNotificationData() {
  const [session, setSession] = useState<Session | null>(null);
  const [completionFields, setCompletionFields] =
    useState<ProfileCompletionFields | null>(null);
  const [completionLoaded, setCompletionLoaded] = useState(false);
  // Tagged with the user they were loaded for, so a previous account's
  // notifications are never shown to the next one.
  const [derived, setDerived] = useState<{
    userId: string;
    notifications: DerivedNotification[];
  } | null>(null);
  const [dismissed, setDismissed] = useState<{ userId: string; ids: string[] } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    // Shared by the bell, the desktop sidebar and the mobile drawer so all
    // three agree; includes the phone number from user_phone_numbers.
    loadProfileCompletionFields(supabase, userId)
      .then((fields) => {
        if (active) setCompletionFields(fields);
      })
      .catch(() => {
        if (active) setCompletionFields(null);
      })
      .finally(() => {
        if (active) setCompletionLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [userId]);
  const userProfile = completionFields;

  // Feedback received and event approval decisions (M11), derived from
  // existing tables under the user's own RLS-scoped client.
  useEffect(() => {
    if (!userId) {
      setDerived(null);
      setDismissed(null);
      return;
    }
    let active = true;
    loadDerivedNotificationsShared(userId)
      .then((notifications) => {
        if (active) setDerived({ userId, notifications });
      })
      .catch(() => {
        if (active) setDerived({ userId, notifications: [] });
      });
    setDismissed({ userId, ids: readDismissedNotificationIds(userId) });
    const unsubscribe = subscribeToDismissedNotifications(userId, (ids) =>
      setDismissed({ userId, ids })
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  const notifications = useMemo(() => {
    if (!userId || derived?.userId !== userId) return [];
    const dismissedIds = new Set(dismissed?.userId === userId ? dismissed.ids : []);
    return derived.notifications.filter(
      (notification) => !(notification.dismissible && dismissedIds.has(notification.id))
    );
  }, [userId, derived, dismissed]);

  const dismissNotification = useCallback(
    (notificationId: string) => {
      if (userId) dismissNotificationId(userId, notificationId);
    },
    [userId]
  );

  // Don't flash the reminder before the fields have loaded.
  const needsProfileCompletion =
    Boolean(session) && completionLoaded && profileNeedsCompletion(userProfile);
  const missingProfileFields =
    session && completionLoaded ? getMissingProfileFieldLabels(userProfile) : [];

  const notificationCount = notifications.length + (needsProfileCompletion ? 1 : 0);

  return {
    session,
    userProfile,
    needsProfileCompletion,
    missingProfileFields,
    notifications,
    notificationCount,
    /** Drives the red dot on every bell. */
    hasNotifications: notificationCount > 0,
    dismissNotification,
  };
}

function formatNotificationDate(createdAt: string | null): string | null {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function NotificationIcon({ notification }: { notification: DerivedNotification }) {
  if (notification.kind === "feedback_received") {
    return (
      <div className="flex-shrink-0 w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
        <MessageSquare className="h-5 w-5 text-blue-600" aria-hidden />
      </div>
    );
  }
  return notification.decision === ApprovalStatus.Approved ? (
    <div className="flex-shrink-0 w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
      <CalendarCheck className="h-5 w-5 text-green-600" aria-hidden />
    </div>
  ) : (
    <div className="flex-shrink-0 w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
      <CalendarX className="h-5 w-5 text-red-600" aria-hidden />
    </div>
  );
}

function NotificationRow({
  notification,
  onDismiss,
}: {
  notification: DerivedNotification;
  onDismiss: (notificationId: string) => void;
}) {
  const date = formatNotificationDate(notification.createdAt);
  return (
    <li className="flex items-start gap-1 rounded-lg hover:bg-gray-50 transition-colors">
      <Link href={notification.href} className="flex flex-1 min-w-0 items-start gap-3 p-3">
        <NotificationIcon notification={notification} />
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-medium text-zinc-900 break-words">
            {notification.title}
          </p>
          <p className="text-[14px] text-zinc-500 mt-0.5 break-words line-clamp-3">
            {notification.body}
          </p>
          {date && <p className="text-[12px] text-zinc-400 mt-1">{date}</p>}
        </div>
      </Link>
      {notification.dismissible && (
        <button
          type="button"
          onClick={() => onDismiss(notification.id)}
          aria-label={`Dismiss notification: ${notification.title}`}
          className="mt-2 mr-2 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-gray-100 hover:text-zinc-700"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </li>
  );
}

export function NotificationPopoverContent() {
  const {
    session,
    needsProfileCompletion,
    missingProfileFields,
    notifications,
    notificationCount,
    dismissNotification,
  } = useNotificationData();
  const showProfileCompletion = needsProfileCompletion && Boolean(session);

  return (
    <>
      <div className="p-4">
        <div className="flex items-center gap-1">
          <h3 className="text-[20px] font-semibold leading-7 tracking-[-0.5px] text-black">
            Notification
          </h3>
          <div className="border border-[rgba(0,0,0,0.15)] border-solid rounded-[50px] px-2 py-0">
            <p className="text-[14px] font-normal leading-[1.5] text-black">
              {notificationCount}
            </p>
          </div>
        </div>
      </div>
      {showProfileCompletion || notifications.length > 0 ? (
        <div className="px-4 pb-4 max-h-[min(60vh,480px)] overflow-y-auto">
          {notifications.length > 0 && (
            <ul className="flex flex-col">
              {notifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onDismiss={dismissNotification}
                />
              ))}
            </ul>
          )}
          {showProfileCompletion && session && (
          <Link
            href={`/profile/${session.user.id}?edit=1`}
            className="flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <div className="flex-shrink-0 w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center">
              <GraduationCap className="h-5 w-5 text-amber-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-medium text-zinc-900">
                Complete your profile
              </p>
              <p className="text-[14px] text-zinc-500 mt-0.5">
                Add your{" "}
                {missingProfileFields.length > 0
                  ? missingProfileFields.join(", ")
                  : "details"}{" "}
                to help others connect with you.
              </p>
            </div>
          </Link>
          )}
        </div>
      ) : (
        <div className="px-4 pb-4">
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <NotificationsNone className="h-12 w-12 text-gray-300 mb-3" />
            <p className="text-[16px] font-medium text-zinc-900 mb-1">
              No notifications
            </p>
            <p className="text-[14px] text-zinc-500">
              You&apos;re all caught up!
            </p>
          </div>
        </div>
      )}
    </>
  );
}
