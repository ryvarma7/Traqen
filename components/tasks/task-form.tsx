"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { deleteTask, saveTask } from "@/lib/actions/tasks";
import { haptics } from "@/lib/haptics";
import { PRIORITIES, TASK_STATUSES, type Task } from "@/lib/types";

const schema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  notes: z.string().optional(),
  status: z.enum(["To do", "In progress", "Done"]),
  priority: z.string(),
  due_date: z.string().optional(),
  category: z.string().optional(),
  related_type: z.string().optional(),
  related_name: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

export function TaskForm({
  item,
  presetStatus = "To do",
  onClose,
}: {
  item: Task | null;
  presetStatus?: Task["status"];
  onClose: () => void;
}) {
  const [error, setError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: item?.title ?? "",
      description: item?.description ?? "",
      notes: item?.notes ?? "",
      status: item?.status ?? presetStatus,
      priority: item?.priority ?? "Medium",
      due_date: item?.due_date ?? "",
      category: item?.category ?? "",
      related_type: item?.related_type ?? "",
      related_name: item?.related_name ?? "",
    },
  });

  const relatedType = watch("related_type");

  const onSubmit = async (data: FormData) => {
    setError(null);
    try {
      const result = await saveTask(data, item?.id);
      if (result.error) {
        haptics.error();
        setError(result.error);
        return;
      }
      haptics.success();
      toast.success(item ? "Task updated" : "Task added");
      onClose();
    } catch {
      haptics.error();
      setError("We couldn't save this task. Please try again.");
    }
  };

  const remove = async () => {
    if (!item) return;
    try {
      const result = await deleteTask(item.id);
      if (result.error) {
        haptics.error();
        toast.error(result.error);
        return;
      }
      haptics.delete();
      toast.success("Task deleted");
      onClose();
    } catch {
      haptics.error();
      toast.error("We couldn't delete this task. Please try again.");
    }
  };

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
        <Label htmlFor="title">Title *</Label>
        <Input id="title" placeholder="What needs doing?" {...register("title")} />
        <FormError message={errors.title?.message ?? null} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <Textarea id="description" rows={2} {...register("description")} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" rows={3} placeholder="Anything worth remembering…" {...register("notes")} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="status">Status</Label>
          <Select id="status" {...register("status")}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="due_date">Due date</Label>
          <Input id="due_date" type="date" className="font-mono text-xs" {...register("due_date")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category">Category</Label>
          <Input id="category" placeholder="e.g. Prep, Admin" {...register("category")} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="related_type">Link to application (optional)</Label>
        <Select
          id="related_type"
          value={relatedType ?? ""}
          onChange={(e) => {
            setValue("related_type", e.target.value);
            setValue("related_name", "");
          }}
        >
          <option value="">Not linked</option>
          <option value="job">Job application</option>
          <option value="hackathon">Hackathon</option>
        </Select>
      </div>

      {relatedType && (
        <div className="space-y-1.5">
          <Label htmlFor="related_name">
            {relatedType === "job" ? "Company" : "Hackathon name"}
          </Label>
          <Input
            id="related_name"
            autoComplete="off"
            placeholder={
              relatedType === "job"
                ? "e.g. Acme Corp"
                : "e.g. Climate Code Sprint"
            }
            {...register("related_name")}
          />
        </div>
      )}

      <FormError message={error} />

      <div className="flex items-center gap-2 pt-1">
        <Button type="submit" size="lg" className="flex-1" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : item ? "Save changes" : "Add task"}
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
