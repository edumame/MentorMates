"use client";

import { ScoringCriterion } from "@/lib/types";
import { MultipleChoice } from "./multiple-choice";
import { Slider } from "@/components/ui/slider";
import { FormItem, FormLabel, FormControl, FormDescription } from "@/components/ui/form";

interface QuestionFactoryProps {
  criterion: ScoringCriterion;
  value: number | string;
  onChange: (value: number | string) => void;
  /**
   * True while a judge has not yet chosen a score for this criterion. The
   * slider still rests on the minimum, but the value reads "Not scored".
   */
  unset?: boolean;
  /** Called when the judge interacts with the control, even without moving it. */
  onTouch?: () => void;
}

export function QuestionFactory({ criterion, value, onChange, unset = false, onTouch }: QuestionFactoryProps) {
  // Default to numeric if no type specified
  const questionType = criterion.type || "numeric";

  switch (questionType) {
    case "multiplechoice":
      return (
        <MultipleChoice 
          criterion={criterion} 
          value={value} 
          onChange={onChange} 
        />
      );
    
    case "numeric":
    default:
      // Default to a numeric slider
      const min = criterion.min !== undefined ? criterion.min : 0;
      const max = criterion.max !== undefined ? criterion.max : 10;
      const numericValue = Number(value);
      const currentValue =
        value === "" || Number.isNaN(numericValue) ? min : numericValue;
      
      return (
        <FormItem className="space-y-3 pb-6 border-b border-gray-200 last:border-b-0">
          <FormLabel>
            <h3 className="text-lg font-semibold">{criterion.name}</h3>
          </FormLabel>
          <FormControl>
            {/* Pressing or focusing-and-keying the slider counts as choosing a
                score, so a judge can deliberately give the minimum. */}
            <div
              className="space-y-3"
              onPointerDown={() => { onTouch?.(); if (unset) onChange(currentValue); }}
              onKeyDown={() => { onTouch?.(); if (unset) onChange(currentValue); }}
            >
              <Slider 
                value={[currentValue]}
                min={min}
                max={max}
                step={1}
                onValueChange={(values) => { onTouch?.(); onChange(values[0]); }}
              />
              <div className="flex justify-between items-center">
                <span className="text-xs">{min}</span>
                {unset ? (
                  <span className="text-sm font-medium text-amber-700">Not scored</span>
                ) : (
                  <span className="text-sm font-medium text-blue-500">{currentValue}</span>
                )}
                <span className="text-xs">{max}</span>
              </div>
            </div>
          </FormControl>
          {criterion.description && (
            <FormDescription>{criterion.description}</FormDescription>
          )}
        </FormItem>
      );
  }
} 
