import { isHttpUrl } from "@/lib/events/approval";

/**
 * Project links are rendered as clickable hrefs on the project pages, so a
 * submitted project may only carry http(s) URLs. Drafts are left alone so
 * autosave doesn't fail while someone is still typing.
 */
export interface ProjectLinkInput {
  projectUrl?: string | null;
  videoUrl?: string | null;
  extraProjectUrls?: ReadonlyArray<string | null | undefined> | null;
  extraVideoUrls?: ReadonlyArray<string | null | undefined> | null;
}

export interface InvalidProjectLink {
  label: string;
  value: string;
  message: string;
}

/** Returns the first link that is filled in but is not an http(s) URL. */
export function findInvalidProjectLink(input: ProjectLinkInput): InvalidProjectLink | null {
  const candidates: Array<[string, string | null | undefined]> = [
    ["Project URL", input.projectUrl],
    ["Demo video link", input.videoUrl],
    ...(input.extraProjectUrls ?? []).map((value): [string, string | null | undefined] => ["Additional project link", value]),
    ...(input.extraVideoUrls ?? []).map((value): [string, string | null | undefined] => ["Additional video link", value]),
  ];

  for (const [label, value] of candidates) {
    if (!value || !value.trim() || isHttpUrl(value)) continue;
    return {
      label,
      value,
      message: `${label} must be a full web address starting with http:// or https://.`,
    };
  }
  return null;
}
