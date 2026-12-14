"use client";

import { Badge } from "@/components/ui/badge";
import { CalendarClock, MessageSquarePlus, MoreHorizontal, ThumbsUp } from "lucide-react";
import { CoverImageWithFallback } from "@/features/projects/components/displays/cover-image-with-fallback";
import { PROJECT_NAME_PLACEHOLDER } from "@/features/projects/components/forms/utils/submissionFieldPlaceholders";

export const PREVIEW_DESCRIPTION_PLACEHOLDER =
  "Your project description will appear here.";

const MAX_PREVIEW_AVATARS = 4;
const BADGE_CLASS =
  "bg-white border border-[rgba(0,0,0,0.15)] text-black rounded-full text-sm";

interface ProjectPreviewCardProps {
  projectName: string;
  projectDescription: string;
  coverImageUrl?: string | null;
  /** Lead plus teammates. */
  memberCount: number;
  /** e.g. "Draft", "Public", "Private". */
  statusLabel: string;
  /** Date shown on the card; an unparsable or missing date hides the row item. */
  date?: Date | string | null;
}

function formatPreviewDate(date: ProjectPreviewCardProps["date"]): string | null {
  if (!date) return null;
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Live preview of the project card, shared by the new-project and
 * edit-project forms so the two stay in step. Before anything is typed it
 * shows neutral placeholders and zero counts, never sample content.
 */
export function ProjectPreviewCard({
  projectName,
  projectDescription,
  coverImageUrl,
  memberCount,
  statusLabel,
  date,
}: ProjectPreviewCardProps) {
  const name = projectName.trim();
  const description = projectDescription.trim();
  const dateLabel = formatPreviewDate(date);
  const avatarCount = Math.max(0, Math.min(memberCount, MAX_PREVIEW_AVATARS));

  return (
    <div
      data-testid="project-preview-card"
      className="bg-white border border-[rgba(0,0,0,0.15)] rounded-xl overflow-hidden w-full sm:w-[339px]"
    >
      <div className="aspect-[339/220] relative">
        {coverImageUrl ? (
          <CoverImageWithFallback
            src={coverImageUrl}
            alt="Cover"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300" />
        )}
      </div>

      <div className="p-6 space-y-3">
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h3
                className={`text-[22px] font-semibold tracking-[-0.06em] leading-[1.4] break-words min-w-0 ${
                  name ? "text-black" : "text-[#7f7f7f]"
                }`}
              >
                {name || PROJECT_NAME_PLACEHOLDER}
              </h3>
              <Badge variant="secondary" className={BADGE_CLASS}>
                {statusLabel}
              </Badge>
              <Badge variant="secondary" className={BADGE_CLASS}>
                Owner
              </Badge>
            </div>
            <p
              className={`text-base line-clamp-2 ${
                description ? "text-black" : "text-[#7f7f7f]"
              }`}
            >
              {description || PREVIEW_DESCRIPTION_PLACEHOLDER}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {dateLabel ? (
              <div className="flex items-center gap-1">
                <CalendarClock className="h-5 w-5 text-[#575d65]" />
                <span className="text-sm text-[#575d65]">{dateLabel}</span>
              </div>
            ) : null}
            {/* A project being edited here has no reactions to show yet. */}
            <div className="flex items-center gap-1" aria-label="0 likes">
              <ThumbsUp className="h-5 w-5 text-[#575d65]" />
              <span className="text-sm text-[#575d65]">0</span>
            </div>
            <div className="flex items-center gap-1" aria-label="0 comments">
              <MessageSquarePlus className="h-5 w-5 text-[#575d65]" />
              <span className="text-sm text-[#575d65]">0</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center -space-x-2">
            {Array.from({ length: avatarCount }, (_, i) => (
              <div
                key={i}
                className="w-10 h-10 rounded-full bg-gray-300 border-2 border-white"
              />
            ))}
          </div>
          <MoreHorizontal className="h-6 w-6 text-[#7f7f7f]" />
        </div>
      </div>
    </div>
  );
}
