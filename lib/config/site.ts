// Site-wide copy constants shared by metadata and marketing sections.

export const SITE_NAME = "MentorMates";

/** Root-layout title template: a route's `title: "Projects"` renders as "Projects | MentorMates". */
export const PAGE_TITLE_TEMPLATE = `%s | ${SITE_NAME}`;

/**
 * Lower bound of events hosted on the platform. Marketing copy must quote this
 * one figure (audit L2: the landing page said "20+" and "10+" at once).
 */
export const EVENTS_HOSTED_MIN = 10;
export const EVENTS_HOSTED_LABEL = `${EVENTS_HOSTED_MIN}+`;
