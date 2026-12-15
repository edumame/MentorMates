import { TESTIMONIALS } from "./testimonials";

// Audit L1: quotes render as plain text, so an HTML entity such as "&mdash;"
// shows up literally. Use the real character in the data instead.
describe("TESTIMONIALS", () => {
  it.each(TESTIMONIALS.map((t) => [t.author, t] as const))("%s has no literal HTML entities", (_author, testimonial) => {
    for (const text of [testimonial.quote, testimonial.author, testimonial.title]) {
      expect(text).not.toMatch(/&(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);/i);
    }
  });

  it("keeps the dash in Elina Les' quote as a real em dash", () => {
    const quote = TESTIMONIALS.find((t) => t.author === "Elina Les")?.quote;
    expect(quote).toContain("insight — especially");
  });
});
