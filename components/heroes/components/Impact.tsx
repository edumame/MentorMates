"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { EVENTS_HOSTED_LABEL, EVENTS_HOSTED_MIN } from "@/lib/config/site";

const STATS = [
  { value: "95%", label: "Satisfaction Rate" },
  { value: "200+", label: "Projects Created" },
  { value: EVENTS_HOSTED_LABEL, label: "Events Hosted" },
  { value: "1,000+", label: "Students Impacted" },
];

type CSSVarStyle = React.CSSProperties & { ["--value"]?: number };

export function Impact() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [hasAnimated, setHasAnimated] = useState(false);

  // Parse once: digits (for width), target number, and suffix (%, +, etc.)
  const parsed = useMemo(() => {
    return STATS.map((s) => {
      const digitsOnly = s.value.replace(/[^0-9]/g, "");
      return {
        label: s.label,
        target: Number(digitsOnly || "0"),
        minDigits: digitsOnly.length || 1,
        suffix: s.value.replace(/[0-9,]/g, "").trim(),
      };
    });
  }, []);

  const [curr, setCurr] = useState<number[]>(() => parsed.map(() => 0));

  // Intersection Observer to trigger animation when section is visible
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !hasAnimated) {
            setHasAnimated(true);
          }
        });
      },
      {
        threshold: 0.3, // Trigger when 30% of the section is visible
        rootMargin: "-50px",
      }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    return () => {
      if (sectionRef.current) {
        observer.unobserve(sectionRef.current);
      }
    };
  }, [hasAnimated]);

  // Simple one-time count-up animation (ease-out) triggered by intersection
  useEffect(() => {
    if (!hasAnimated) return;

    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    const start = performance.now();
    const duration = 1200; // ms
    let raf = 0;

    const tick = (ts: number) => {
      const p = Math.min(1, (ts - start) / duration);
      const e = easeOut(p);
      setCurr(parsed.map((p) => Math.round(p.target * e)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hasAnimated, parsed]);

  return (
    <div ref={sectionRef} className="mx-auto px-4 sm:px-8 lg:px-24 py-28 bg-white">
      <div className="max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-2 gap-10 sm:gap-12 lg:gap-16 items-center">
          {/* Left */}
          <div className="space-y-6">
            <div className="space-y-4">
              <p className="text-sm font-medium tracking-wide">Our Impact</p>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold text-gray-900 leading-tight font-geist tracking-[-0.06em]">
                Transforming Ideas into Reality
              </h2>
              <p className="text-base sm:text-md leading-relaxed">
                MentorMates has successfully hosted over {EVENTS_HOSTED_MIN} events, empowering
                thousands of students. Our platform has facilitated the creation
                of more than 200 innovative projects.
              </p>
            </div>

            <Button asChild variant="default" className="px-6 py-3 rounded-lg font-semibold text-sm">
              <Link href="/join">Get Started</Link>
            </Button>
          </div>

          {/* Right - Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 lg:border-l-2 lg:border-gray-200 lg:pl-8 text-center lg:text-left">
            {parsed.map((p, i) => {
              const str = curr[i].toString().padStart(p.minDigits, "0");
              return (
                <div key={p.label} className="space-y-2">
                  <div className="text-4xl sm:text-3xl lg:text-5xl font-bold text-gray-900">
                    {/* render each digit as a daisyUI countdown cell */}
                    <span className="inline-flex items-center gap-0.5">
                      {Array.from(str).map((ch, idx) => {
                        const countdownStyle: CSSVarStyle = {
                          ["--value"]: Number(ch),
                        };
                        return (
                          <span key={idx} className="countdown">
                            <span
                              style={countdownStyle}
                              aria-live="polite"
                              aria-label={ch}
                            >
                              {ch}
                            </span>
                          </span>
                        );
                      })}
                    </span>
                    {p.suffix && <span className="ml-1">{p.suffix}</span>}
                  </div>
                  <div className="text-sm font-semibold text-gray-700">
                    {p.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
