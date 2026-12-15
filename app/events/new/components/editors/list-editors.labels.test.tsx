import { render, screen } from "@testing-library/react";
import { INITIAL_WIZARD_EVENT, type WizardEventData } from "@/lib/types/wizard";
import { FAQEditor } from "./FAQEditor";
import { ResourcesEditor } from "./ResourcesEditor";
import { RulesEditor } from "./RulesEditor";

const event: WizardEventData = {
  ...INITIAL_WIZARD_EVENT,
  faqs: [
    { id: "f1", question: "", answer: "" },
    { id: "f2", question: "", answer: "" },
  ],
  rules: [{ id: "r1", title: "", items: ["", ""] }],
  resources: [{ id: "s1", name: "", link: "" }],
};

// Audit L8: repeated inputs on the Details step need names that tell the
// rows apart, since their visible labels are not tied to the inputs.
describe("Details list editors label every input", () => {
  it("FAQs", () => {
    render(<FAQEditor event={event} update={jest.fn()} />);
    for (const name of ["Question 1", "Answer 1", "Question 2", "Answer 2"]) {
      expect(screen.getByRole("textbox", { name })).toBeInTheDocument();
    }
  });

  it("Rules", () => {
    render(<RulesEditor event={event} update={jest.fn()} />);
    for (const name of ["Rule section 1 title", "Section 1, rule 1", "Section 1, rule 2"]) {
      expect(screen.getByRole("textbox", { name })).toBeInTheDocument();
    }
  });

  it("Resources", () => {
    render(<ResourcesEditor event={event} update={jest.fn()} />);
    for (const name of ["Resource 1 name", "Resource 1 link"]) {
      expect(screen.getByRole("textbox", { name })).toBeInTheDocument();
    }
  });
});
