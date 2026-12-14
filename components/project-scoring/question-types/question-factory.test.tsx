import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { Form, FormField } from "@/components/ui/form";
import { QuestionFactory } from "./question-factory";
import { normalizeCriterion } from "@/lib/judging/scoring-config";

// Radix Slider measures itself; jsdom has no ResizeObserver.
beforeAll(() => {
  global.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

function Harness({ value, unset, onTouch }: { value: number; unset?: boolean; onTouch?: () => void }) {
  const form = useForm({ defaultValues: { v: value } });
  const criterion = normalizeCriterion({ id: "yn", name: "Ready?", description: "", type: "numeric", min: 0, max: 1 });
  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name="v"
        render={({ field }) => (
          <QuestionFactory criterion={criterion} value={field.value} onChange={field.onChange} unset={unset} onTouch={onTouch} />
        )}
      />
    </Form>
  );
}

it("renders a Yes/No (0..1) slider starting at 0 after normalization", () => {
  render(<Harness value={0} />);
  const slider = screen.getByRole("slider");
  expect(slider).toHaveAttribute("aria-valuemin", "0");
  expect(slider).toHaveAttribute("aria-valuemax", "1");
  expect(slider).toHaveAttribute("aria-valuenow", "0");
});

it("shows the value of a scored criterion", () => {
  render(<Harness value={1} />);
  expect(screen.queryByText("Not scored")).not.toBeInTheDocument();
});

it("reads 'Not scored' while unset and reports a key press as the judge choosing", () => {
  const onTouch = jest.fn();
  render(<Harness value={0} unset onTouch={onTouch} />);
  expect(screen.getByText("Not scored")).toBeInTheDocument();

  fireEvent.keyDown(screen.getByRole("slider"), { key: "Home" });

  expect(onTouch).toHaveBeenCalled();
});

it("reports a pointer press on the slider as the judge choosing", () => {
  const onTouch = jest.fn();
  render(<Harness value={0} unset onTouch={onTouch} />);

  // Fired on the wrapper: jsdom lacks the pointer capture Radix uses on the track.
  fireEvent.pointerDown(screen.getByRole("slider").closest("div") as HTMLElement);

  expect(onTouch).toHaveBeenCalled();
});
