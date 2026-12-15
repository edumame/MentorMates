import { redirect } from "next/navigation";

// Retired (audit L14): the old "Participant / Mentor-Judge" chooser had no
// inbound links or redirects and was reachable only by typing the URL. Roles
// are now picked per event, so old bookmarks land on the events list.
export default function LegacySelectRoleRedirect() {
  redirect("/events");
}
