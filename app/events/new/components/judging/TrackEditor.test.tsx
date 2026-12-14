import React, { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TrackEditor } from "./TrackEditor";
import { INITIAL_WIZARD_EVENT, type WizardEventData } from "@/lib/types/wizard";

let latestEvent: WizardEventData;

function Harness() {
  const [event, setEvent] = useState<WizardEventData>({
    ...INITIAL_WIZARD_EVENT,
    tracks: [],
  });
  latestEvent = event;
  return <TrackEditor event={event} setEvent={setEvent} />;
}

describe("TrackEditor", () => {
  it("keeps the track open and focused while typing a multi-letter name", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: /add new track/i }));
    const nameInput = screen.getByPlaceholderText("e.g., Best Overall");
    const originalClientId = latestEvent.tracks[0].client_id;

    await user.click(nameInput);
    await user.keyboard("Best AI Hack");

    const inputAfter = screen.getByPlaceholderText("e.g., Best Overall");
    expect(inputAfter).toHaveValue("Best AI Hack");
    expect(inputAfter).toBe(nameInput); // not remounted
    expect(inputAfter).toHaveFocus();
    expect(latestEvent.tracks[0].client_id).toBe(originalClientId);
  });

  it("flags an unnamed track as required and shows the shared fallback label (M7)", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: /add new track/i }));
    const nameInput = screen.getByLabelText("Track Name");

    expect(screen.getByText("Untitled Track")).toBeInTheDocument();
    expect(screen.getByText("Track name is required")).toBeInTheDocument();
    expect(nameInput).toBeInvalid();

    await user.type(nameInput, "   ");
    expect(screen.getByText("Track name is required")).toBeInTheDocument();

    await user.type(nameInput, "Best AI");
    expect(screen.queryByText("Track name is required")).not.toBeInTheDocument();
    expect(screen.queryByText("Untitled Track")).not.toBeInTheDocument();
    expect(nameInput).toBeValid();
  });

  it("lets rubric numbers be cleared and retyped", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: /add new track/i }));
    await user.click(screen.getByRole("button", { name: /add criterion/i }));
    const [weight, , maxScore] = screen.getAllByRole("spinbutton");

    await user.clear(weight);
    expect(weight).toHaveValue(null);
    await user.keyboard("10");
    expect(weight).toHaveValue(10);

    await user.clear(maxScore);
    expect(maxScore).toHaveValue(null);
    await user.keyboard("5");
    await user.tab();

    const criterion = latestEvent.tracks[0].criteria.at(-1);
    expect(criterion).toMatchObject({ weight: 10, max: 5 });
  });

  it("keeps prize linkage intact when a track is renamed", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: /add new track/i }));
    await user.click(screen.getByRole("button", { name: /add prize/i }));
    await user.type(screen.getByPlaceholderText("e.g., $2000"), "$500");
    await user.type(screen.getByPlaceholderText("e.g., Best Overall"), "Grand");

    const track = latestEvent.tracks[0];
    expect(track.name).toBe("Grand");
    expect(track.prizes).toHaveLength(1);
    expect(track.prizes[0].name).toBe("$500");
    expect(screen.getByPlaceholderText("e.g., $2000")).toHaveValue("$500");
  });
});
