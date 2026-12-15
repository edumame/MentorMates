"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useActiveRole } from "./ActiveRoleContext";
import { EVENT_PAGE_SHELL_CLASS } from "./event-page-shell";
import { EventRole } from "@/lib/types";

export interface ScrollEdges {
  /** More content is hidden before the visible area (left in LTR). */
  start: boolean;
  /** More content is hidden after the visible area (right in LTR). */
  end: boolean;
}

// Sub-pixel layouts report fractional scroll positions; treat anything within
// a pixel of an edge as "at the edge" so a fade never lingers.
const SCROLL_EDGE_TOLERANCE_PX = 1;

/** Which sides of a horizontal scroller still hide content. */
export function getScrollEdges({
  scrollLeft,
  scrollWidth,
  clientWidth,
}: {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}): ScrollEdges {
  const maxScrollLeft = scrollWidth - clientWidth;
  if (maxScrollLeft <= SCROLL_EDGE_TOLERANCE_PX) return { start: false, end: false };
  return {
    start: scrollLeft > SCROLL_EDGE_TOLERANCE_PX,
    end: scrollLeft < maxScrollLeft - SCROLL_EDGE_TOLERANCE_PX,
  };
}

/**
 * The scrollLeft that centres an item in its scroller, or null when the item
 * is already fully visible (so nothing moves on desktop or for visible tabs).
 * Positions are viewport coordinates, as returned by getBoundingClientRect.
 */
export function getRevealScrollLeft({
  scrollLeft,
  containerLeft,
  containerWidth,
  itemLeft,
  itemWidth,
}: {
  scrollLeft: number;
  containerLeft: number;
  containerWidth: number;
  itemLeft: number;
  itemWidth: number;
}): number | null {
  const isFullyVisible =
    itemLeft >= containerLeft && itemLeft + itemWidth <= containerLeft + containerWidth;
  if (isFullyVisible) return null;
  const centred = scrollLeft + (itemLeft - containerLeft) - (containerWidth - itemWidth) / 2;
  return Math.max(0, centred);
}

interface EventPageTabsProps {
  eventId: string;
  participantCount?: number;
  projectCount?: number;
  showTicketsTab?: boolean;
  showParticipantsTab?: boolean;
  showTeamTab?: boolean;
}

export function EventPageTabs({
  eventId,
  participantCount,
  projectCount,
  showTicketsTab,
  showParticipantsTab = true,
  showTeamTab = false,
}: EventPageTabsProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { activeRole } = useActiveRole();

  // Judges use Overview for the scoring deck; they still need Projects to open the event gallery.
  const isJudge = activeRole === EventRole.Judge;

  const tabs: Array<{
    name: string;
    path: string;
    badge?: number | null;
  }> = [
    { name: "Overview", path: `/events/${eventId}/overview` },
  ];

  if (isJudge) {
    tabs.push({
      name: "Projects",
      path: `/events/${eventId}/gallery`,
      badge: projectCount,
    });
  }

  if (!isJudge) {
    tabs.push({ name: "Schedule", path: `/events/${eventId}/schedule`, badge: null });
  }

  if (!isJudge && showParticipantsTab) {
    tabs.push({
      name: "Participants",
      path: `/events/${eventId}/participants`,
      badge: participantCount,
    });
  }

  if (!isJudge && showTeamTab) {
    tabs.push({ name: "Team", path: `/events/${eventId}/team` });
  }

  if (!isJudge) {
    tabs.push({
      name: "Projects",
      path: `/events/${eventId}/gallery`,
      badge: projectCount,
    });

    tabs.push({
      name: "Voting",
      path: `/events/${eventId}/voting`,
    });

    tabs.push({ name: "FAQs", path: `/events/${eventId}/faqs` });
    // { name: "Gallery", path: `/events/${eventId}/gallery` }, // TODO: Add back when image upload functionality is ready
  }

  if (!isJudge && showTicketsTab) {
    tabs.push({ name: "Tickets", path: `/events/${eventId}/tickets` });
  }

  // Helper function to preserve query params
  const getHrefWithParams = (path: string) => {
    const params = new URLSearchParams(searchParams);
    const queryString = params.toString();
    return queryString ? `${path}?${queryString}` : path;
  };

  // On narrow screens the row scrolls sideways with a hidden scrollbar, so a
  // fade on each side that still hides tabs is the only hint (L13). When the
  // row fits (desktop) neither fade renders.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [scrollEdges, setScrollEdges] = useState<ScrollEdges>({ start: false, end: false });
  const updateScrollEdges = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const next = getScrollEdges(scroller);
    setScrollEdges((previous) =>
      previous.start === next.start && previous.end === next.end ? previous : next
    );
  }, []);

  // Changes whenever the set of tabs or a badge width changes.
  const tabsSignature = tabs.map((tab) => `${tab.name}:${tab.badge ?? ""}`).join("|");

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    updateScrollEdges();
    window.addEventListener("resize", updateScrollEdges);
    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateScrollEdges);
    resizeObserver?.observe(scroller);

    return () => {
      window.removeEventListener("resize", updateScrollEdges);
      resizeObserver?.disconnect();
    };
  }, [updateScrollEdges, tabsSignature]);

  // Bring the active tab into view when it is (partly) scrolled out, e.g.
  // after navigating to "FAQs" on a phone. Only the row scrolls, never the page.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const activeTab = scroller?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!scroller || !activeTab) return;

    const scrollerRect = scroller.getBoundingClientRect();
    const tabRect = activeTab.getBoundingClientRect();
    const nextScrollLeft = getRevealScrollLeft({
      scrollLeft: scroller.scrollLeft,
      containerLeft: scrollerRect.left,
      containerWidth: scrollerRect.width,
      itemLeft: tabRect.left,
      itemWidth: tabRect.width,
    });
    if (nextScrollLeft !== null) {
      scroller.scrollLeft = nextScrollLeft;
    }
    updateScrollEdges();
  }, [pathname, tabsSignature, updateScrollEdges]);

  return (
    <div className="border-b border-[#f2f2f2] w-full">
      <div className={EVENT_PAGE_SHELL_CLASS}>
        <div className="relative w-full">
          <div
            ref={scrollerRef}
            onScroll={updateScrollEdges}
            data-testid="event-tabs-scroller"
            className="flex gap-4 md:gap-6 items-start w-full overflow-x-auto no-scrollbar whitespace-nowrap"
          >
            {tabs.map((tab) => {
              const isActive = pathname === tab.path;

              return (
                <Link
                  key={tab.name}
                  href={getHrefWithParams(tab.path)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex gap-2 items-center px-0 py-2 flex-shrink-0 ${
                    isActive ? "border-b-2 border-[#4b89ef]" : ""
                  }`}
                >
                  <p
                    className={`${
                      isActive ? "font-medium" : "font-normal"
                    } text-base text-black`}
                  >
                    {tab.name}
                  </p>
                  {tab.badge !== null && tab.badge !== undefined && (
                    <div className="border border-[rgba(0,0,0,0.15)] flex gap-3 items-start px-2 rounded-[50px] flex-shrink-0">
                      <p className="font-normal text-xs md:text-sm text-black">
                        {tab.badge}
                      </p>
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
          {scrollEdges.start && (
            <div
              aria-hidden="true"
              data-testid="event-tabs-fade-start"
              className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-background to-transparent"
            />
          )}
          {scrollEdges.end && (
            <div
              aria-hidden="true"
              data-testid="event-tabs-fade-end"
              className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent"
            />
          )}
        </div>
      </div>
    </div>
  );
}
