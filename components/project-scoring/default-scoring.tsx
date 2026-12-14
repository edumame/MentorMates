"use client";

import { useState, useEffect } from "react";
import { PROJECT_CLIENT_COLUMNS } from "@/lib/projects/columns";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/hooks/use-toast";
import {
  EventScoringConfig,
  EventTrackScoringConfig,
  Project,
  ScoringCriterion,
  TrackScoringConfig,
} from "@/lib/types";
import { QuestionFactory } from "./question-types/question-factory";
import {
  buildScoresPayload,
  getDefaultScores,
  getScoreSaveErrorMessage,
  findUnscoredCriteria,
  isCriterionUnscored,
} from "./scoring-defaults";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import Link from "next/link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { getActiveRound } from "@/lib/judging/rounds";
import { getTrackScoringConfigForRound } from "@/lib/judging/scoring-config";

interface DefaultScoringProps {
  projectId: string;
  eventId: string;
  judgeId: string;
  trackId: string;
  scoringConfig?: EventScoringConfig | null;
  roundNumber?: number;
  finalistFeatureEnabled?: boolean;
  onScoreSaved?: (scores: FormValues["scores"]) => void;
  onScoreDeleted?: () => void;
  /** Lets a parent that owns the round reload it. Without one, the form reloads itself. */
  onRoundChanged?: () => void;
  hideProjectHeader?: boolean;
  className?: string;
}

interface FormValues {
  scores: Record<string, number | string>;
  comments: string;
  finalist_recommendation?: boolean;
}

export function DefaultScoring({
  projectId,
  eventId,
  judgeId,
  trackId,
  scoringConfig: scoringConfigProp = null,
  roundNumber: roundNumberProp,
  finalistFeatureEnabled = false,
  onScoreSaved,
  onScoreDeleted,
  onRoundChanged,
  hideProjectHeader = false,
  className = "",
}: DefaultScoringProps) {
  const fallbackRoundNumber =
    typeof roundNumberProp === "number" && roundNumberProp > 0
      ? roundNumberProp
      : getActiveRound(scoringConfigProp);
  const [loading, setLoading] = useState(true);
  const [project, setProject] = useState<Project | null>(null);
  const [criteria, setCriteria] = useState<ScoringCriterion[]>([]);
  const [currentRoundNumber, setCurrentRoundNumber] = useState(fallbackRoundNumber);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [hasExistingScore, setHasExistingScore] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  // Numeric criteria the judge has set in this session. A first evaluation
  // can't be submitted until each one is chosen, so a rubric left on its
  // resting minimums is never saved as real scores.
  const [touchedCriteria, setTouchedCriteria] = useState<ReadonlySet<string>>(new Set());
  const markCriterionTouched = (criterionId: string) =>
    setTouchedCriteria((prev) => (prev.has(criterionId) ? prev : new Set(prev).add(criterionId)));
  const { toast } = useToast();

  const form = useForm<FormValues>({
    defaultValues: {
      scores: {},
      comments: "",
      finalist_recommendation: false,
    },
  });

  useEffect(() => {
    async function fetchData() {
      try {
        // Fetch project details
        const { data: projectData, error: projectError } = await supabase
          .from("projects")
          // Explicit client-readable columns (team emails are not readable).
          .select(PROJECT_CLIENT_COLUMNS)
          .eq("id", projectId)
          .single();

        if (projectError) throw projectError;
        setProject(projectData as unknown as Project);

        const [trackResponse, eventResponse] = await Promise.all([
          supabase
            .from("event_tracks")
            .select("scoring_criteria, name")
            .eq("track_id", trackId)
            .single(),
          scoringConfigProp
            ? Promise.resolve({
                data: { scoring_config: scoringConfigProp },
                error: null,
              })
            : supabase
                .from("events")
                .select("scoring_config")
                .eq("event_id", eventId)
                .maybeSingle(),
        ]);

        if (trackResponse.error) throw trackResponse.error;
        if (eventResponse.error) throw eventResponse.error;

        const eventScoringConfig =
          (eventResponse.data?.scoring_config as EventScoringConfig | null) ??
          null;
        const resolvedRound =
          typeof roundNumberProp === "number" && roundNumberProp > 0
            ? roundNumberProp
            : getActiveRound(eventScoringConfig);
        setCurrentRoundNumber(resolvedRound);
        const resolvedTrackConfig =
          getTrackScoringConfigForRound({
            scoringConfig: eventScoringConfig,
            trackId,
            roundNumber: resolvedRound,
            fallbackTrackName: trackResponse.data?.name || "",
            trackScoringCriteria:
              (trackResponse.data?.scoring_criteria as EventTrackScoringConfig | null) ??
              null,
          }) ||
          (trackResponse.data?.scoring_criteria as TrackScoringConfig | null);

        if (resolvedTrackConfig?.criteria) {
          const trackCriteria = resolvedTrackConfig.criteria as ScoringCriterion[];
          setCriteria(trackCriteria);

          form.reset({
            scores: getDefaultScores(trackCriteria),
            comments: "",
            finalist_recommendation: false,
          });
        }

        // Check if this project has already been scored by this judge
        const { data: existingScore, error: scoreError } = await supabase
          .from("project_scores")
          .select("scores, comments, finalist_recommendation")
          .eq("project_id", projectId)
          .eq("track_id", trackId)
          .eq("judge_id", judgeId)
          .eq("round_number", resolvedRound)
          .maybeSingle();

        if (!scoreError && existingScore) {
          // Pre-fill the form with existing scores
          setHasExistingScore(true);
          form.reset({
            scores: existingScore.scores,
            comments: existingScore.comments || "",
            finalist_recommendation: !!existingScore.finalist_recommendation,
          });
        } else {
          setHasExistingScore(false);
          setTouchedCriteria(new Set());
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({
          title: "Error",
          description: "Failed to load project data",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [projectId, trackId, judgeId, toast, form, eventId, roundNumberProp, scoringConfigProp, reloadCount]);

  // The round on screen was read when the form loaded, and a judge can leave
  // the tab open while the organizer changes it. Confirm it before any write.
  const roundHasChanged = async () => {
    const { data, error } = await supabase
      .from("events")
      .select("scoring_config")
      .eq("event_id", eventId)
      .maybeSingle();

    if (error) throw error;

    const latestRound = getActiveRound(
      (data?.scoring_config as EventScoringConfig | null) ?? null
    );
    if (latestRound === currentRoundNumber) return false;

    toast({
      title: "Judging round changed",
      description:
        "Your evaluation was not saved. Reloading the current round.",
      variant: "destructive",
    });
    if (onRoundChanged) {
      onRoundChanged();
    } else {
      setReloadCount((count) => count + 1);
    }
    return true;
  };

  const onSubmit = async (values: FormValues) => {
    const unscored = findUnscoredCriteria(criteria, touchedCriteria, hasExistingScore);
    if (unscored.length > 0) {
      toast({
        title: "Score every criterion first",
        description: `Still not scored: ${unscored.map((criterion) => criterion.name).join(", ")}.`,
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    // Only send the current rubric's criteria (the DB rejects stale/unknown keys).
    const scoresPayload = buildScoresPayload(criteria, values.scores);

    try {
      if (await roundHasChanged()) return;

      // Check if a score already exists
      const { data: existingScore, error: checkError } = await supabase
        .from("project_scores")
        .select("id")
        .eq("project_id", projectId)
        .eq("track_id", trackId)
        .eq("judge_id", judgeId)
        .eq("round_number", currentRoundNumber)
        .maybeSingle();

      if (checkError) throw checkError;

      if (existingScore) {
        // Update existing score
        const { error: updateError } = await supabase
          .from("project_scores")
          .update({
            scores: scoresPayload,
            comments: values.comments,
            finalist_recommendation: !!values.finalist_recommendation,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingScore.id);

        if (updateError) throw updateError;
      } else {
        // Insert new score
        const { error: insertError } = await supabase
          .from("project_scores")
          .insert({
            project_id: projectId,
            track_id: trackId,
            judge_id: judgeId,
            event_id: eventId,
            round_number: currentRoundNumber,
            scores: scoresPayload,
            comments: values.comments,
            finalist_recommendation: !!values.finalist_recommendation,
          });

        if (insertError) throw insertError;
      }
      setHasExistingScore(true);
      onScoreSaved?.(values.scores);

      toast({
        title: "Score submitted",
        description: "Your evaluation has been saved successfully.",
      });
    } catch (error) {
      console.error("Error submitting score:", error);
      toast({
        title: "Error",
        description: getScoreSaveErrorMessage(error),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const onDeleteScore = async () => {
    setDeleting(true);
    try {
      if (await roundHasChanged()) return;

      let query = supabase
        .from("project_scores")
        .delete()
        .eq("project_id", projectId)
        .eq("track_id", trackId)
        .eq("judge_id", judgeId);
      query = query.eq("round_number", currentRoundNumber);

      const { error } = await query;
      if (error) throw error;

      form.reset({
        scores: getDefaultScores(criteria),
        comments: "",
        finalist_recommendation: false,
      });
      setHasExistingScore(false);
          setTouchedCriteria(new Set());
      onScoreDeleted?.();

      toast({
        title: "Score deleted",
        description: "Your evaluation was removed successfully.",
      });
    } catch (error) {
      console.error("Error deleting score:", error);
      toast({
        title: "Error",
        description: "Failed to delete your evaluation",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-4 text-center">
        <p className="text-red-500">Project not found</p>
      </div>
    );
  }

  if (criteria.length === 0) {
    return (
      <div className="p-4 text-center">
        <p className="text-yellow-600">
          No scoring criteria defined for this track.
        </p>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {!hideProjectHeader && (
        <div>
          <h2 className="text-xl font-bold">
            <Link
              href={`/projects/public/${project.id}`}
              className="text-blue-600 hover:text-blue-700 hover:underline"
            >
              {project.project_name}
            </Link>
          </h2>
          <p className="text-gray-600">{project.project_description}</p>
        </div>
      )}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="space-y-4">
            {criteria.map((criterion) => (
              <FormField
                key={criterion.id}
                control={form.control}
                name={`scores.${criterion.id}`}
                render={({ field }) => (
                  <QuestionFactory
                    criterion={criterion}
                    value={field.value}
                    onChange={field.onChange}
                    unset={isCriterionUnscored(criterion, touchedCriteria, hasExistingScore)}
                    onTouch={() => markCriterionTouched(criterion.id)}
                  />
                )}
              />
            ))}
          </div>

          <FormItem>
            <FormLabel>Comments</FormLabel>
            <Textarea
              placeholder="Add any additional feedback for this project..."
              {...form.register("comments")}
              className="min-h-32"
            />
          </FormItem>

          {finalistFeatureEnabled && (
            <div className="flex items-center gap-2">
              <Checkbox
                id="finalist_recommendation"
                checked={!!form.watch("finalist_recommendation")}
                onCheckedChange={(checked) =>
                  form.setValue("finalist_recommendation", Boolean(checked))
                }
              />
              <label htmlFor="finalist_recommendation" className="text-sm">
                Recommend as Finalist
              </label>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={submitting || deleting}>
              {submitting ? "Submitting..." : "Submit Evaluation"}
            </Button>
            {hasExistingScore && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="delete"
                    disabled={submitting || deleting}
                  >
                    {deleting ? "Deleting..." : "Delete Evaluation"}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete Evaluation</AlertDialogTitle>
                    <AlertDialogDescription>
                      Delete your score for this track? This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction type="button" onClick={onDeleteScore}>
                      Delete Evaluation
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </form>
      </Form>
    </div>
  );
}
