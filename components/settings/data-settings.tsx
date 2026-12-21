"use client";

import * as React from "react";
import { Calendar, Check, Copy, Database, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { ModalShell } from "@/components/shared/modal-shell";
import { Spinner } from "@/components/shared/spinner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { haptics } from "@/lib/haptics";
import { useIsMobile } from "@/lib/hooks";
import { importCsv } from "@/lib/actions/import";

const EXPORTS = [
  { type: "jobs", label: "Jobs" },
  { type: "hackathons", label: "Hackathons" },
  { type: "tasks", label: "Tasks" },
  { type: "notes", label: "Notes" },
  { type: "tracks", label: "Tracks" },
] as const;

const IMPORT_SECTIONS = [
  { value: "jobs", label: "Jobs" },
  { value: "hackathons", label: "Hackathons" },
  { value: "tasks", label: "Tasks" },
] as const;

type ImportSection = (typeof IMPORT_SECTIONS)[number]["value"];

export function DataSettings({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const isMobile = useIsMobile();
  const [calendarUrl, setCalendarUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [copied, setCopied] = React.useState(false);
  const [section, setSection] = React.useState<ImportSection>("jobs");
  const [importing, setImporting] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    fetch("/api/profile", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { calendarUrl?: string | null } | null) => {
        if (cancelled) return;
        setCalendarUrl(typeof data?.calendarUrl === "string" ? data.calendarUrl : null);
      })
      .catch(() => {
        if (!cancelled) setCalendarUrl(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  React.useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (!calendarUrl) return;
    try {
      await navigator.clipboard.writeText(calendarUrl);
      haptics.success();
      setCopied(true);
      toast.success("Calendar URL copied");
    } catch {
      haptics.error();
      toast.error("Unable to copy. Select the URL and copy it manually.");
    }
  };

  const handleExport = (type: string) => {
    haptics.tap();
    // A real anchor click triggers the browser download without navigating
    // the SPA away from the current page.
    const link = document.createElement("a");
    link.href = `/api/export?type=${encodeURIComponent(type)}`;
    link.download = "";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file || importing) return;
    setImporting(true);
    try {
      const text = await file.text();
      const result = await importCsv(section, text);
      if (result.error) {
        haptics.error();
        toast.error(result.error);
      } else {
        haptics.success();
        toast.success(`Imported ${result.imported ?? 0} ${section}`);
      }
    } catch {
      haptics.error();
      toast.error("Unable to read that file. Please try again.");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <ModalShell open={open} onClose={onClose} variant={isMobile ? "sheet" : "centered"}>
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center gap-2.5 border-b border-white/10 px-5 py-4">
          <Database className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
          <h2 className="text-base font-semibold text-foreground">Data &amp; calendar</h2>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-2 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} />
              Calendar feed
            </div>
            {loading ? (
              <div className="flex items-center justify-center py-4">
                <Spinner className="h-4 w-4" />
              </div>
            ) : calendarUrl ? (
              <>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={calendarUrl}
                    aria-label="Calendar feed URL"
                    onFocus={(e) => e.currentTarget.select()}
                    className="glass-input h-11 min-w-0 flex-1 rounded-field px-3 text-base text-foreground focus:outline-none lg:h-10 lg:text-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="shrink-0"
                    onClick={() => void handleCopy()}
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
                <p className="mt-2 text-2xs text-muted-foreground">
                  Paste this URL into Google Calendar (&ldquo;From URL&rdquo;) or Apple Calendar
                  (&ldquo;New Calendar Subscription&rdquo;). Deadlines, follow-ups, task due
                  dates and learning steps stay in sync.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Unable to load your calendar URL. Please try again.
              </p>
            )}
          </div>

          <div className="border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-2 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              Export
            </div>
            <div className="flex flex-wrap gap-2">
              {EXPORTS.map((item) => (
                <Button
                  key={item.type}
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => handleExport(item.type)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
            <p className="mt-2 text-2xs text-muted-foreground">
              Downloads a CSV file for the chosen section.
            </p>
          </div>

          <div className="px-5 py-4">
            <div className="flex items-center gap-2 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
              Import CSV
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Select
                aria-label="Import section"
                className="sm:w-40"
                value={section}
                onChange={(event) => setSection(event.target.value as ImportSection)}
              >
                {IMPORT_SECTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(event) => void handleImportFile(event.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={importing}
                onClick={() => {
                  haptics.tap();
                  fileRef.current?.click();
                }}
              >
                {importing ? <Spinner /> : <Upload className="h-4 w-4" />}
                Choose CSV file
              </Button>
            </div>
            <p className="mt-2 text-2xs text-muted-foreground">
              Header row required (for example company, status, deadline). Unknown columns
              are ignored. Dates must be YYYY-MM-DD. Up to 1000 rows per import.
            </p>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
