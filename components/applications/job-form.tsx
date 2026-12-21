"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { useFieldArray, useForm, type Path, type UseFormRegister } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ExtensibleSelect } from "@/components/applications/extensible-select";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  addDropdownOption,
  deleteJobApplication,
  saveJobApplication,
} from "@/lib/actions/applications";
import { haptics } from "@/lib/haptics";
import { JOB_STATUSES, PRIORITIES, type JobApplication } from "@/lib/types";

const url = z.union([z.literal(""), z.string().url("Enter a valid URL")]);

const INTERVIEW_OUTCOMES = ["Pending", "Passed", "Rejected", "No response"] as const;

const interviewRoundSchema = z.object({
  id: z.string().min(1),
  date: z.string().optional(),
  round: z.string().optional(),
  outcome: z.string().optional(),
  questions: z.string().optional(),
  notes: z.string().optional(),
});

const schema = z.object({
  company: z.string().min(1, "Company is required"),
  role_type: z.string().optional(),
  status: z.string(),
  stage_detail: z.string().optional(),
  priority: z.string(),
  location_mode: z.string().optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  deadline: z.string().optional(),
  applied_date: z.string().optional(),
  follow_up_date: z.string().optional(),
  application_link: url.optional(),
  source: z.string().optional(),
  contact_person: z.string().optional(),
  resume_version: z.string().optional(),
  job_description: z.string().optional(),
  interviews: z.array(interviewRoundSchema).default([]),
  notes: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

export function JobForm({
  item,
  customOptions,
  onClose,
}: {
  item: JobApplication | null;
  customOptions: Record<string, string[]>;
  onClose: () => void;
}) {
  const [error, setError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      company: item?.company ?? "",
      role_type: item?.role_type ?? "",
      status: item?.status ?? "Saved",
      stage_detail: item?.stage_detail ?? "",
      priority: item?.priority ?? "Medium",
      location_mode: item?.location_mode ?? "",
      start_date: item?.start_date ?? "",
      end_date: item?.end_date ?? "",
      deadline: item?.deadline ?? "",
      applied_date: item?.applied_date ?? "",
      follow_up_date: item?.follow_up_date ?? "",
      application_link: item?.application_link ?? "",
      source: item?.source ?? "",
      contact_person: item?.contact_person ?? "",
      resume_version: item?.resume_version ?? "",
      job_description: item?.job_description ?? "",
      interviews: (item?.interviews ?? []).map((round) => ({
        id: round.id,
        date: round.date ?? "",
        round: round.round ?? "",
        outcome: round.outcome ?? "Pending",
        questions: round.questions ?? "",
        notes: round.notes ?? "",
      })),
      notes: item?.notes ?? "",
    },
  });

  const { fields: rounds, append: addRound, remove: removeRound } = useFieldArray({
    control,
    name: "interviews",
  });

  const onAddRound = () => {
    addRound({
      id: crypto.randomUUID(),
      date: "",
      round: "",
      outcome: "Pending",
      questions: "",
      notes: "",
    });
  };

  const onSubmit = async (data: FormData) => {
    setError(null);
    try {
      const result = await saveJobApplication(data, item?.id);
      if (result.error) {
        haptics.error();
        setError(result.error);
        return;
      }
      haptics.success();
      toast.success(item ? "Application updated" : "Application added");
      onClose();
    } catch {
      haptics.error();
      setError("We couldn't save this application. Please try again.");
    }
  };

  const remove = async () => {
    if (!item) return;
    try {
      const result = await deleteJobApplication(item.id);
      if (result.error) {
        haptics.error();
        toast.error(result.error);
        return;
      }
      haptics.delete();
      toast.success("Application deleted");
      onClose();
    } catch {
      haptics.error();
      toast.error("We couldn't delete this application. Please try again.");
    }
  };

  const add = (field: string) => (value: string) =>
    addDropdownOption("jobs", field, value);

  return (
    <motion.form
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15, delay: 0.05 }}
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4 pt-3"
      noValidate
    >
      <div className="space-y-1.5">
        <Label htmlFor="company">Company *</Label>
        <Input id="company" placeholder="Acme Inc." {...register("company")} />
        <FormError message={errors.company?.message ?? null} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ExtensibleSelect
          name="role_type"
          label="Role type"
          control={control}
          options={customOptions.role_type ?? []}
          placeholder="e.g. Frontend Intern"
          onAddOption={add("role_type")}
        />
        <div className="space-y-1.5">
          <Label htmlFor="status">Status</Label>
          <Select id="status" {...register("status")}>
            {JOB_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="stage_detail">Stage detail</Label>
          <Input id="stage_detail" placeholder="e.g. Round 2, take-home" {...register("stage_detail")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="priority">Priority</Label>
          <Select id="priority" {...register("priority")}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <ExtensibleSelect
        name="location_mode"
        label="Location mode"
        control={control}
        options={customOptions.location_mode ?? []}
        placeholder="e.g. Remote, Hybrid"
        onAddOption={add("location_mode")}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <DateField id="deadline" label="Deadline" register={register} />
        <DateField id="follow_up_date" label="Follow-up date" register={register} />
        <DateField id="applied_date" label="Applied date" register={register} />
        <DateField id="start_date" label="Start date" register={register} />
        <DateField id="end_date" label="End date" register={register} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="application_link">Application link</Label>
        <Input id="application_link" placeholder="https://…" {...register("application_link")} />
        <FormError message={errors.application_link?.message ?? null} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ExtensibleSelect
          name="source"
          label="Source"
          control={control}
          options={customOptions.source ?? []}
          placeholder="e.g. LinkedIn, referral"
          onAddOption={add("source")}
        />
        <div className="space-y-1.5">
          <Label htmlFor="contact_person">Contact person</Label>
          <Input id="contact_person" {...register("contact_person")} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="resume_version">Resume version</Label>
        <Input id="resume_version" placeholder="v3 – ML focus" {...register("resume_version")} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="job_description">Job description</Label>
        <Textarea
          id="job_description"
          rows={4}
          placeholder="Paste the posting here so it doesn't disappear"
          {...register("job_description")}
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Label>Interview rounds</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 lg:h-9"
            onClick={onAddRound}
          >
            Add round
          </Button>
        </div>
        {rounds.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No interview rounds logged yet.
          </p>
        ) : (
          <div className="space-y-3">
            {rounds.map((field, index) => (
              <div
                key={field.id}
                className="glass-section space-y-3 rounded-card p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Round {index + 1}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-11 lg:h-9"
                    onClick={() => removeRound(index)}
                  >
                    Remove
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`interviews.${index}.date`}>Date</Label>
                    <Input
                      id={`interviews.${index}.date`}
                      type="date"
                      className="font-mono lg:text-xs"
                      {...register(`interviews.${index}.date`)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`interviews.${index}.outcome`}>Outcome</Label>
                    <Select
                      id={`interviews.${index}.outcome`}
                      {...register(`interviews.${index}.outcome`)}
                    >
                      {INTERVIEW_OUTCOMES.map((outcome) => (
                        <option key={outcome} value={outcome}>
                          {outcome}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`interviews.${index}.round`}>Round</Label>
                  <Input
                    id={`interviews.${index}.round`}
                    placeholder="e.g. Round 1 – Screen"
                    {...register(`interviews.${index}.round`)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`interviews.${index}.questions`}>Questions asked</Label>
                  <Textarea
                    id={`interviews.${index}.questions`}
                    rows={2}
                    {...register(`interviews.${index}.questions`)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`interviews.${index}.notes`}>Notes</Label>
                  <Textarea
                    id={`interviews.${index}.notes`}
                    rows={2}
                    {...register(`interviews.${index}.notes`)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" rows={3} {...register("notes")} />
      </div>

      <FormError message={error} />

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" size="lg" className="flex-1" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : item ? "Save changes" : "Add application"}
        </Button>
        {item && (
          <Button type="button" variant="outline" size="lg" onClick={remove}>
            Delete
          </Button>
        )}
      </div>
    </motion.form>
  );
}

function DateField({
  id,
  label,
  register,
}: {
  id: Path<FormData>;
  label: string;
  register: UseFormRegister<FormData>;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="date" className="font-mono lg:text-xs" {...register(id)} />
    </div>
  );
}
