import {
  formatTeamMemberCount,
  getProjectTeamDisplayMembers,
  getProjectTeamMemberCount,
  isViewerOnProjectTeam,
} from "./team-display";
import type { ProjectTeamMember } from "@/lib/types";

const roster: ProjectTeamMember[] = [
  { id: "u1", display_name: "Lead", avatar_url: "a.png", affiliation: "Uni", role: "lead" },
  { id: null, display_name: "Team member", avatar_url: null, affiliation: null, role: "member" },
];

describe("getProjectTeamDisplayMembers", () => {
  it("uses the email-free roster as-is for public payloads", () => {
    const members = getProjectTeamDisplayMembers({ lead_name: "Lead", team_members: roster });
    expect(members.map((m) => [m.displayName, m.role, m.email])).toEqual([
      ["Lead", "lead", null],
      ["Team member", "member", null],
    ]);
    expect(new Set(members.map((m) => m.key)).size).toBe(2);
  });

  it("follows current emails on the private route and borrows profile data by email", () => {
    const members = getProjectTeamDisplayMembers(
      {
        lead_name: "Lead",
        lead_email: "LEAD@x.test",
        teammates: ["new@x.test"],
        team_members: [{ ...roster[0], email: "lead@x.test" }],
      },
      { "new@x.test": "Newly Added" }
    );
    expect(members).toEqual([
      expect.objectContaining({ id: "u1", displayName: "Lead", avatarUrl: "a.png", email: "lead@x.test", role: "lead" }),
      expect.objectContaining({ id: null, displayName: "Newly Added", email: "new@x.test", role: "member" }),
    ]);
  });

  it("never uses an email as a display name when nothing else is known", () => {
    const members = getProjectTeamDisplayMembers({ lead_name: "", lead_email: "l@x.test", teammates: ["m@x.test", "l@x.test"] });
    expect(members.map((m) => m.displayName)).toEqual(["Project lead", "Team member"]);
  });
});

describe("getProjectTeamMemberCount", () => {
  const count = (project: Parameters<typeof getProjectTeamDisplayMembers>[0]) =>
    getProjectTeamMemberCount(getProjectTeamDisplayMembers(project));

  it("counts the email-free roster a non-member receives (audit M1)", () => {
    expect(count({ lead_name: "Lead", team_members: roster })).toBe(2);
  });

  it("gives team members the same count from their email payload", () => {
    expect(
      count({ lead_name: "Lead", lead_email: "lead@x.test", teammates: ["m@x.test"], team_members: roster })
    ).toBe(2);
  });

  it("de-duplicates the lead and repeated teammates, ignoring case and blanks", () => {
    expect(
      count({ lead_name: "Lead", lead_email: "Lead@x.test", teammates: ["lead@x.test", "m@x.test", " M@x.test ", ""] })
    ).toBe(2);
  });

  it("never drops below the lead when no roster is known", () => {
    expect(count({ lead_name: "Lead" })).toBe(1);
    expect(count({ lead_name: "Lead", team_members: [], teammates: null })).toBe(1);
  });
});

describe("formatTeamMemberCount", () => {
  it.each([
    [0, "0 members"],
    [1, "1 member"],
    [2, "2 members"],
    [11, "11 members"],
  ])("formats %d as %s", (value, label) => {
    expect(formatTeamMemberCount(value)).toBe(label);
  });
});

describe("isViewerOnProjectTeam", () => {
  const withEmails = {
    lead_name: "Lead",
    lead_email: "Lead@Example.test",
    teammates: ["mate@example.test"],
    team_members: roster,
  };
  const emailFree = { lead_name: "Lead", team_members: roster };

  it("is false for signed-out viewers", () => {
    expect(isViewerOnProjectTeam(withEmails, null)).toBe(false);
    expect(isViewerOnProjectTeam(withEmails, undefined)).toBe(false);
    expect(isViewerOnProjectTeam(emailFree, {})).toBe(false);
    expect(isViewerOnProjectTeam(emailFree, { id: null, email: "" })).toBe(false);
  });

  it("matches the lead and teammates by email, case-insensitively", () => {
    expect(isViewerOnProjectTeam(withEmails, { email: " lead@example.TEST " })).toBe(true);
    expect(isViewerOnProjectTeam(withEmails, { email: "MATE@example.test" })).toBe(true);
    expect(isViewerOnProjectTeam(withEmails, { email: "other@example.test" })).toBe(false);
  });

  it("matches by profile id on email-free (public) payloads", () => {
    expect(isViewerOnProjectTeam(emailFree, { id: "u1", email: "lead@example.test" })).toBe(true);
    expect(isViewerOnProjectTeam(emailFree, { id: "u2", email: "other@example.test" })).toBe(false);
  });

  it("never matches roster members without a profile id", () => {
    expect(isViewerOnProjectTeam(emailFree, { id: "" })).toBe(false);
    expect(isViewerOnProjectTeam({ lead_name: "Lead", team_members: undefined }, { id: "u1" })).toBe(false);
  });
});
