/**
 * @jest-environment node
 */
// PUB-017 / audit L3: every page needs its own browser-tab title instead of
// the landing default. Routes set a bare `title`; the root layout's template
// appends the site name.
import type { Metadata } from "next";
import { seoMetadata } from "@/app/seo-metadata";
import { PAGE_TITLE_TEMPLATE, SITE_NAME } from "@/lib/config/site";
import { metadata as about } from "@/app/(static)/about/layout";
import { metadata as blog } from "@/app/(static)/blog/layout";
import { metadata as faq } from "@/app/(static)/faq/layout";
import { metadata as help } from "@/app/(static)/help/layout";
import { metadata as host } from "@/app/(static)/host/layout";
import { metadata as join } from "@/app/(static)/join/layout";
import { metadata as contributors } from "@/app/(static)/previous-contributors/layout";
import { metadata as privacy } from "@/app/(static)/privacy/layout";
import { metadata as research } from "@/app/(static)/research/layout";
import { metadata as support } from "@/app/(static)/support/layout";
import { metadata as terms } from "@/app/(static)/terms/layout";
import { metadata as login } from "@/app/login/layout";
import { metadata as admin } from "@/app/admin/layout";
import { metadata as agents } from "@/app/agents/layout";
import { metadata as aiVibeGuide } from "@/app/ai-vibe-guide/layout";
import { metadata as masterclassCheckout } from "@/app/ai-vibe-masterclass/checkout/layout";
import { metadata as mobileCheck } from "@/app/article/mobile-check/layout";
import { metadata as authCodeError } from "@/app/auth/auth-code-error/layout";
import { metadata as call } from "@/app/call/layout";
import { metadata as certificate } from "@/app/certificate/layout";
import { metadata as chat } from "@/app/chat/layout";
import { metadata as checkin } from "@/app/checkin/layout";
import { metadata as checkout } from "@/app/checkout/layout";
import { metadata as claimTicket } from "@/app/claim-ticket/layout";
import { metadata as confirmation } from "@/app/confirmation/layout";
import { metadata as curriculum } from "@/app/curriculum/layout";
import { metadata as devpost } from "@/app/devpost-integration/layout";
import { metadata as eventInvitation } from "@/app/events/(invitations)/layout";
import { metadata as newEvent } from "@/app/events/new/layout";
import { metadata as feedback } from "@/app/feedback/layout";
import { metadata as feedbackGiven } from "@/app/feedback/given/layout";
import { metadata as joinProject } from "@/app/join-project/layout";
import { metadata as keys } from "@/app/keys/layout";
import { metadata as learn } from "@/app/learn/layout";
import { metadata as onboarding } from "@/app/onboarding/layout";
import { metadata as profile } from "@/app/profile/layout";
import { metadata as projects } from "@/app/projects/layout";
import { metadata as project } from "@/app/projects/[id]/layout";
import { metadata as editProject } from "@/app/projects/[id]/edit/layout";
import { metadata as projectInvite } from "@/app/projects/join/layout";
import { metadata as submitProject } from "@/app/projects/submit/layout";
import { metadata as resetPassword } from "@/app/reset-password/layout";
import { metadata as resources } from "@/app/resources/layout";
import { metadata as paymentReturn } from "@/app/return/layout";
import { metadata as selectRole } from "@/app/select-role/layout";
import { metadata as ticket } from "@/app/ticket/layout";

// Layout shells are irrelevant to metadata; keep their auth/Supabase deps out.
jest.mock("@/components/layout/SidebarLayout", () => ({ SidebarLayout: () => null }));
jest.mock("@/components/layout/PublicNavbarOffset", () => ({ PublicNavbarOffset: () => null }));

const ROUTE_TITLES: [route: string, metadata: Metadata, title: string][] = [
  ["/about", about, "About"],
  ["/blog", blog, "Blog"],
  ["/faq", faq, "FAQ"],
  ["/help", help, "Help"],
  ["/host", host, "Host a Hackathon"],
  ["/join", join, "Join"],
  ["/previous-contributors", contributors, "Previous Contributors"],
  ["/privacy", privacy, "Privacy Policy"],
  ["/research", research, "Research"],
  ["/support", support, "Support"],
  ["/terms", terms, "Terms of Service"],
  ["/login", login, "Log in"],
  ["/admin", admin, "Admin"],
  ["/agents", agents, "Agents"],
  ["/ai-vibe-guide", aiVibeGuide, "AI Vibe Coding Guide"],
  ["/ai-vibe-masterclass/checkout", masterclassCheckout, "Masterclass checkout"],
  ["/article/mobile-check", mobileCheck, "Mobile check"],
  ["/auth/auth-code-error", authCodeError, "Authentication error"],
  ["/call/:meetingId", call, "Call"],
  ["/certificate/:id", certificate, "Certificate"],
  ["/chat", chat, "Chat"],
  ["/checkin", checkin, "Event check-in"],
  ["/checkout", checkout, "Checkout"],
  ["/claim-ticket", claimTicket, "Claim ticket"],
  ["/confirmation", confirmation, "Check your email"],
  ["/curriculum", curriculum, "Curriculum"],
  ["/devpost-integration", devpost, "Devpost integration"],
  ["/events/:id/accept-*", eventInvitation, "Event invitation"],
  ["/events/new", newEvent, "Create event"],
  ["/feedback", feedback, "Feedback"],
  ["/feedback/given", feedbackGiven, "Feedback given"],
  ["/join-project", joinProject, "Join project"],
  ["/keys", keys, "API keys"],
  ["/learn", learn, "Learn"],
  ["/onboarding", onboarding, "Onboarding"],
  ["/profile/:userId", profile, "Profile"],
  ["/projects", projects, "Projects"],
  ["/projects/:id", project, "Project"],
  ["/projects/:id/edit", editProject, "Edit project"],
  ["/projects/join/:id/:token", projectInvite, "Join project"],
  ["/projects/submit", submitProject, "Submit project"],
  ["/reset-password", resetPassword, "Reset password"],
  ["/resources", resources, "Resources"],
  ["/return", paymentReturn, "Payment status"],
  ["/select-role", selectRole, "Select role"],
  ["/ticket", ticket, "Your ticket"],
];

describe("page titles", () => {
  it("keeps the landing title as the default and suffixes every other page", () => {
    expect(seoMetadata.title).toEqual({
      default: "MentorMates — Hackathon Mentorship Platform for Students & Mentors",
      template: PAGE_TITLE_TEMPLATE,
    });
    expect(PAGE_TITLE_TEMPLATE).toBe("%s | MentorMates");
  });

  it.each(ROUTE_TITLES)("%s is titled by its own layout", (_route, metadata, title) => {
    expect(metadata.title).toBe(title);
  });

  it("never repeats the site name the template already appends", () => {
    for (const [, metadata] of ROUTE_TITLES) {
      expect(String(metadata.title)).not.toContain(SITE_NAME);
    }
  });

  it("gives each route a distinct title", () => {
    // Both project-invite entry points (/join-project and /projects/join) share one title on purpose.
    const titles = ROUTE_TITLES.filter(([route]) => route !== "/projects/join/:id/:token").map(([, , title]) => title);
    expect(new Set(titles).size).toBe(titles.length);
  });
});
