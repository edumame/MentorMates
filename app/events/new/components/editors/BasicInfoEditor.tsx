"use client";

import {
  WIZARD_DETAILS_REQUIRED_FIELDS,
  isEventDateInPast,
  parseParticipantCapacity,
  wizardDetailsErrorId,
  wizardDetailsFieldId,
  type WizardDetailsField,
  type WizardDetailsFieldErrors,
} from "@/lib/events/wizard-details-validation";
import { useEffect, useState } from "react";
import {
  MapPin,
  Building2,
  Video,
  Calendar,
  Users,
} from "lucide-react";
import type { WizardEventData } from "@/lib/types/wizard";
import { EVENT_NAME_MAX_LENGTH, slugify } from "@/lib/types/wizard";
import { Switch } from "@/components/ui/switch";
import { CoverImageInput } from "./CoverImageInput";

const PRESET_EVENT_TYPES = ["Hackathon", "Workshop", "Conference"] as const;

// Ids for the inputs that have no validation of their own, so every <label>
// on this section is tied to its control.
const FIELD_IDS = {
  blurb: "wizard-details-blurb",
  externalUrl: "wizard-details-external-url",
  externalRedirect: "wizard-details-external-redirect",
  participantCap: "wizard-details-participant-cap",
  customEventType: "wizard-details-custom-event-type",
} as const;

const NO_ERRORS: WizardDetailsFieldErrors = {};

interface BasicInfoEditorProps {
  event: WizardEventData;
  update: (fields: Partial<WizardEventData>) => void;
  /** Inline errors to show, keyed by field. Omitted until the step is checked. */
  errors?: WizardDetailsFieldErrors;
}

/** Visible marker for a required field; aria-required carries it to screen readers. */
function RequiredMark() {
  return (
    <span aria-hidden="true" className="text-red-600">
      {" "}*
    </span>
  );
}

function FieldError({ field, errors }: { field: WizardDetailsField; errors: WizardDetailsFieldErrors }) {
  const message = errors[field];
  if (!message) return null;
  return (
    <p id={wizardDetailsErrorId(field)} className="text-xs font-medium text-red-600">
      {message}
    </p>
  );
}

/**
 * id + ARIA state for a validated input. `describedBy` lists hint/warning ids
 * that are on the page right now; the field's error is added when it has one.
 */
function validatedInputProps(
  field: WizardDetailsField,
  errors: WizardDetailsFieldErrors,
  describedBy: Array<string | false | null | undefined> = [],
) {
  const hasError = Boolean(errors[field]);
  const descriptions = [hasError && wizardDetailsErrorId(field), ...describedBy].filter(Boolean);
  return {
    id: wizardDetailsFieldId(field),
    "aria-invalid": hasError ? (true as const) : undefined,
    "aria-required": WIZARD_DETAILS_REQUIRED_FIELDS.has(field) ? (true as const) : undefined,
    "aria-describedby": descriptions.length > 0 ? descriptions.join(" ") : undefined,
  };
}

// Red border for an input marked aria-invalid (wins over the resting and focus borders).
const INVALID_INPUT_CLASS =
  "aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus:border-red-500 aria-[invalid=true]:focus:ring-red-500";

export function BasicInfoEditor({ event, update, errors = NO_ERRORS }: BasicInfoEditorProps) {
  const [customEventType, setCustomEventType] = useState("");
  const timeZone = useBrowserTimeZone();
  const [baseUrl, setBaseUrl] = useState(process.env.NEXT_PUBLIC_BASE_URL || "");
  const dateIsInPast = isEventDateInPast(event.event_date);

  useEffect(() => {
    if (!baseUrl && typeof window !== "undefined") {
      setBaseUrl(window.location.origin);
    }
  }, [baseUrl]);

  return (
    <>
      {/* Event Name + Blurb */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <p className="text-xs text-gray-500">
          <span aria-hidden="true" className="text-red-600">*</span> Required
        </p>
        <label
          htmlFor={wizardDetailsFieldId("event_name")}
          className="text-sm font-medium text-gray-700"
        >
          Event title
          <RequiredMark />
        </label>
        <input
          type="text"
          {...validatedInputProps("event_name", errors, ["wizard-details-event-name-count"])}
          value={event.event_name}
          onChange={(e) => {
            const name = e.target.value;
            update({
              event_name: name,
              slug: event.slug === slugify(event.event_name) ? slugify(name) : event.slug,
            });
          }}
          placeholder="Event Title"
          maxLength={EVENT_NAME_MAX_LENGTH}
          className="w-full border-0 border-b-2 border-transparent bg-transparent text-3xl font-semibold tracking-tight text-gray-900 outline-none placeholder:text-gray-300 aria-[invalid=true]:border-red-500"
        />
        <FieldError field="event_name" errors={errors} />
        <p id="wizard-details-event-name-count" className="text-right text-xs text-gray-400" aria-live="polite">
          {event.event_name.length}/{EVENT_NAME_MAX_LENGTH}
        </p>
        <div className="space-y-1.5">
          <label htmlFor={FIELD_IDS.blurb} className="text-sm font-medium text-gray-700">Blurb</label>
          <input
            type="text"
            id={FIELD_IDS.blurb}
            aria-describedby={`${FIELD_IDS.blurb}-hint`}
            value={event.event_blurb}
            onChange={(e) => update({ event_blurb: e.target.value })}
            placeholder="Short description shown in the preview card"
            className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF]"
          />
          <p id={`${FIELD_IDS.blurb}-hint`} className="text-xs text-gray-400">
            A short tagline that appears in the event card and header.
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={FIELD_IDS.externalUrl} className="text-sm font-medium text-gray-700">
            External link <span className="text-gray-400">(optional)</span>
          </label>
          <input
            type="url"
            id={FIELD_IDS.externalUrl}
            aria-describedby={`${FIELD_IDS.externalUrl}-hint`}
            value={event.external_url}
            onChange={(e) => update({ external_url: e.target.value })}
            placeholder="https://example.com/your-event"
            className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF]"
          />
          <p id={`${FIELD_IDS.externalUrl}-hint`} className="text-xs text-gray-400">
            Leave blank for a normal event.
          </p>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50 px-3 py-3">
            <div className="min-w-0">
              <p id={`${FIELD_IDS.externalRedirect}-label`} className="text-sm font-medium text-gray-800">
                Redirect visitors to external link
              </p>
              <p id={`${FIELD_IDS.externalRedirect}-hint`} className="text-xs text-gray-500">
                Turn off to keep the MentorMates event page open while storing
                the external URL.
              </p>
            </div>
            <Switch
              id={FIELD_IDS.externalRedirect}
              aria-labelledby={`${FIELD_IDS.externalRedirect}-label`}
              aria-describedby={`${FIELD_IDS.externalRedirect}-hint`}
              checked={event.external_redirect_enabled === true}
              disabled={!event.external_url.trim()}
              onCheckedChange={(checked) =>
                update({ external_redirect_enabled: checked })
              }
            />
          </div>
        </div>
      </div>

      {/* Core Details Card */}
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="mb-6 text-lg font-semibold text-gray-900">
          Basic Information
        </h2>

        <div className="space-y-5">
          {/* Slug */}
          <div className="space-y-1.5">
            <label
              htmlFor={wizardDetailsFieldId("slug")}
              className="text-sm font-medium text-gray-700"
            >
              URL Slug
            </label>
            <input
              type="text"
              {...validatedInputProps("slug", errors, ["wizard-details-slug-hint"])}
              value={event.slug}
              onChange={(e) =>
                update({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })
              }
              placeholder="auto-generated-from-name"
              className={`h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF] ${INVALID_INPUT_CLASS}`}
            />
            <FieldError field="slug" errors={errors} />
            <p id="wizard-details-slug-hint" className="text-xs text-gray-400">
              {baseUrl}/events/{event.slug || "your-event-slug"}
            </p>
          </div>

          {/* Date */}
          <div className="space-y-1.5">
            <label
              htmlFor={wizardDetailsFieldId("event_date")}
              className="text-sm font-medium text-gray-700"
            >
              Date
              <RequiredMark />
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-gray-400" />
              <input
                type="date"
                {...validatedInputProps("event_date", errors, [
                  dateIsInPast && "wizard-details-event-date-past",
                ])}
                value={event.event_date}
                onChange={(e) => update({ event_date: e.target.value })}
                className={`h-11 w-full rounded-xl border border-gray-200 bg-white pl-11 pr-3 text-sm text-gray-900 outline-none transition-colors focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF] ${INVALID_INPUT_CLASS}`}
              />
            </div>
            <FieldError field="event_date" errors={errors} />
            {dateIsInPast && (
              <p id="wizard-details-event-date-past" role="status" className="text-xs text-amber-700">
                This date is in the past. You can still save it if the event already happened.
              </p>
            )}
          </div>

          {/* Submission Window */}
          <div
            role="group"
            aria-labelledby="wizard-details-submission-window-label"
            className="space-y-3"
          >
            <p
              id="wizard-details-submission-window-label"
              className="text-sm font-medium text-gray-700"
            >
              Submission Window <span className="font-normal text-gray-400">(optional)</span>
            </p>
            <p id="wizard-details-submission-window-hint" className="text-xs text-gray-500">
              Times are in your time zone{timeZone ? ` (${timeZone})` : ""}.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor={wizardDetailsFieldId("submission_time_start")}
                  className="text-xs text-gray-500"
                >
                  Opens
                </label>
                <input
                  type="datetime-local"
                  {...validatedInputProps("submission_time_start", errors, [
                    "wizard-details-submission-window-hint",
                  ])}
                  value={event.submission_time_start}
                  onChange={(e) =>
                    update({ submission_time_start: e.target.value })
                  }
                  className={`h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition-colors focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF] ${INVALID_INPUT_CLASS}`}
                />
                <FieldError field="submission_time_start" errors={errors} />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor={wizardDetailsFieldId("submission_time_cutoff")}
                  className="text-xs text-gray-500"
                >
                  Closes
                </label>
                <input
                  type="datetime-local"
                  {...validatedInputProps("submission_time_cutoff", errors, [
                    "wizard-details-submission-window-hint",
                  ])}
                  value={event.submission_time_cutoff}
                  onChange={(e) =>
                    update({ submission_time_cutoff: e.target.value })
                  }
                  className={`h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition-colors focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF] ${INVALID_INPUT_CLASS}`}
                />
                <FieldError field="submission_time_cutoff" errors={errors} />
              </div>
            </div>
          </div>

          {/* Participant Cap */}
          <div className="space-y-1.5">
            <label
              htmlFor={FIELD_IDS.participantCap}
              className="text-sm font-medium text-gray-700"
            >
              Participant Cap
            </label>
            <div className="relative">
              <Users className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-gray-400" />
              <input
                type="number"
                id={FIELD_IDS.participantCap}
                min={1}
                step={1}
                value={
                  event.participant_capacity !== null
                    ? String(event.participant_capacity)
                    : ""
                }
                onChange={(e) =>
                  update({
                    participant_capacity:
                      parseParticipantCapacity(e.target.value),
                  })
                }
                placeholder="Leave blank for unlimited"
                className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-11 pr-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF]"
              />
            </div>
          </div>

          {/* Location */}
          <div className="space-y-2">
            <label
              htmlFor={wizardDetailsFieldId("location")}
              className="text-sm font-medium text-gray-700"
            >
              Location
              <RequiredMark />
            </label>
            <div role="group" aria-label="Location type" className="flex gap-2">
              <button
                type="button"
                aria-pressed={event.location_type === "in-person"}
                onClick={() => {
                  if (
                    !event.location ||
                    event.location.toLowerCase() === "online"
                  ) {
                    update({ location: "", location_type: "in-person" });
                  } else {
                    update({ location_type: "in-person" });
                  }
                }}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                  event.location_type === "in-person"
                    ? "bg-[#4B89EF] text-white"
                    : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                <Building2 className="size-5" />
                In-person
              </button>
              <button
                type="button"
                aria-pressed={event.location_type === "virtual"}
                onClick={() =>
                  update({ location_type: "virtual", location: "Online" })
                }
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                  event.location_type === "virtual"
                    ? "bg-[#4B89EF] text-white"
                    : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                <Video className="size-5" />
                Virtual
              </button>
            </div>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                {...validatedInputProps("location", errors)}
                value={event.location}
                onChange={(e) => update({ location: e.target.value })}
                placeholder={
                  event.location_type === "in-person"
                    ? "Enter venue address"
                    : "Online"
                }
                className={`h-11 w-full rounded-xl border border-gray-200 bg-white pl-11 pr-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF] ${INVALID_INPUT_CLASS}`}
              />
            </div>
            <FieldError field="location" errors={errors} />
          </div>

          {/* Cover Image */}
          <CoverImageInput event={event} update={update} />

          {/* Event Type (tags) */}
          <div className="space-y-1.5">
            <label
              htmlFor={FIELD_IDS.customEventType}
              className="text-sm font-medium text-gray-700"
            >
              Event Type
            </label>
            {/* Selected tags */}
            <div className="flex flex-wrap gap-2">
              {(event.event_type || []).map((type) => (
                <span
                  key={type}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-blue-50 border border-blue-200 rounded-full text-sm text-blue-800"
                >
                  {type}
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        event_type: (event.event_type || []).filter(
                          (t) => t !== type
                        ),
                      })
                    }
                    aria-label={`Remove ${type}`}
                    className="ml-1 text-blue-400 hover:text-blue-600"
                  >
                    &times;
                  </button>
                </span>
              ))}
            </div>
            {/* Preset buttons */}
            <div className="flex flex-wrap gap-2">
              {PRESET_EVENT_TYPES.filter(
                (opt) => !(event.event_type || []).includes(opt)
              ).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() =>
                    update({
                      event_type: [...(event.event_type || []), opt],
                    })
                  }
                  className="px-3 py-1 border border-dashed border-gray-300 rounded-full text-sm text-gray-600 hover:border-blue-400 hover:text-blue-600 transition-colors"
                >
                  + {opt}
                </button>
              ))}
            </div>
            {/* Custom type input */}
            <div className="flex gap-2">
              <input
                type="text"
                id={FIELD_IDS.customEventType}
                value={customEventType}
                onChange={(e) => setCustomEventType(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && customEventType.trim()) {
                    e.preventDefault();
                    if (
                      !(event.event_type || []).includes(
                        customEventType.trim()
                      )
                    ) {
                      update({
                        event_type: [
                          ...(event.event_type || []),
                          customEventType.trim(),
                        ],
                      });
                    }
                    setCustomEventType("");
                  }
                }}
                placeholder="Add custom type (e.g., Demo Day)"
                className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-[#4B89EF] focus:ring-1 focus:ring-[#4B89EF]"
              />
              <button
                type="button"
                disabled={!customEventType.trim()}
                onClick={() => {
                  if (
                    customEventType.trim() &&
                    !(event.event_type || []).includes(customEventType.trim())
                  ) {
                    update({
                      event_type: [
                        ...(event.event_type || []),
                        customEventType.trim(),
                      ],
                    });
                    setCustomEventType("");
                  }
                }}
                className="px-4 h-11 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// Read after mount: the server render does not know the browser's time zone.
function useBrowserTimeZone() {
  const [timeZone, setTimeZone] = useState<string | null>(null);
  useEffect(() => {
    try {
      setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || null);
    } catch {
      setTimeZone(null);
    }
  }, []);
  return timeZone;
}
