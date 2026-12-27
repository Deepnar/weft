"use client";

import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";
import { chartColor } from "@/lib/chart-colors";
import type { GridRow } from "@/lib/types";
import { clusterSessions, type SessionCluster } from "./blocks";

/** One placed session. */
export interface GridSession {
  key: string;
  slotId: number;
  subjectId: number | null;
  facultyId?: number;
  roomId?: number;
  groupId?: number;
  subjectCode?: string;
  subjectName?: string;
  facultyName?: string;
  roomCode?: string;
  groupName?: string;
  /** Lab batches this session covers; two for a merged pair, empty otherwise. */
  batches: number[];
  day: number; // 0..6
  startSlot: number; // 1-based
  duration: number; // consecutive slots
  sessionType?: string;
  warnings?: string[];
  isManualOverride?: boolean;
}

/** Per-session diff marker used by compare mode. Keyed by `session.key`. */
export type GridCellMarker = "added" | "removed" | "changed";

export interface TimetableGridProps {
  sessions: GridSession[];
  /** 0-indexed days to draw, Monday first. */
  days: number[];
  /** Teaching slots and breaks in clock order, as served by the API. */
  rows: GridRow[];
  dayLabels?: (day: number) => string;
  readOnly?: boolean;
  onCellClick?: (session: GridSession, event: React.MouseEvent<HTMLButtonElement>) => void;
  /** Forward the scroll container so compare can sync two grids. */
  scrollRef?: React.Ref<HTMLDivElement>;
  markers?: Record<string, GridCellMarker>;
  /** Scroll listener forwarded to the container (compare scroll sync). */
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void;
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hhmm = (time: string) => time.slice(0, 5);

export function TimetableGrid({
  sessions,
  days,
  rows,
  dayLabels = (d) => DAY_NAMES[d] ?? `Day ${d}`,
  readOnly = false,
  onCellClick,
  scrollRef,
  markers,
  onScroll,
}: TimetableGridProps) {
  const clusters = clusterSessions(sessions, rows);

  return (
    <div className="overflow-x-auto print:overflow-visible" ref={scrollRef} onScroll={onScroll}>
      <div
        className="timetable-grid grid min-w-[980px] border-b border-r border-border print:min-w-0"
        style={{
          gridTemplateColumns: `64px repeat(${days.length}, minmax(var(--day-min), 1fr))`,
          // Rows grow with their content, so parallel batches never clip.
          gridTemplateRows: `38px ${rows
            .map((r) => (r.kind === "break" ? "32px" : "minmax(var(--slot-min), auto)"))
            .join(" ")}`,
        }}
      >
        <div className="sticky left-0 z-20 bg-muted" style={{ gridColumn: 1, gridRow: 1 }} />
        {days.map((day, i) => (
          <div
            key={day}
            data-day={day}
            className="sticky top-0 z-10 flex items-center justify-center bg-muted px-2 text-xs font-medium uppercase tracking-wide text-ink-soft"
            style={{ gridColumn: i + 2, gridRow: 1 }}
          >
            {dayLabels(day)}
          </div>
        ))}

        {rows.map((row, r) =>
          row.kind === "break" ? (
            <div
              key={`break-${row.start}`}
              className="flex items-center justify-center border-t border-border bg-muted/60 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-soft"
              style={{ gridColumn: "1 / -1", gridRow: r + 2 }}
            >
              Break {hhmm(row.start)}–{hhmm(row.end)}
            </div>
          ) : (
            <div key={`slot-${row.slot}`} className="contents">
              <div
                data-slot={row.slot}
                className="sticky left-0 z-10 border-t border-border bg-muted pr-2 pt-1 text-right font-mono text-[11px] text-ink-soft"
                style={{ gridColumn: 1, gridRow: r + 2 }}
              >
                {hhmm(row.start)}
                <span className="block text-ink-faint">{hhmm(row.end)}</span>
              </div>
              {days.map((day, i) => (
                <div
                  key={day}
                  className="border-l border-t border-border"
                  style={{ gridColumn: i + 2, gridRow: r + 2 }}
                />
              ))}
            </div>
          ),
        )}

        {clusters
          .filter((c) => days.includes(c.day))
          .map((c) => (
            <Cluster
              key={`${c.day}:${c.firstRow}`}
              cluster={c}
              column={days.indexOf(c.day) + 2}
              rows={rows}
              readOnly={readOnly}
              markers={markers}
              onClick={onCellClick}
            />
          ))}
      </div>
    </div>
  );
}

/** Everything a division has at one time: one session, or parallel batches. */
function Cluster({ cluster, column, rows, readOnly, markers, onClick }: {
  cluster: SessionCluster;
  column: number;
  rows: GridRow[];
  readOnly: boolean;
  markers?: Record<string, GridCellMarker>;
  onClick?: (s: GridSession, e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const { firstRow, lastRow, sessions } = cluster;
  return (
    <div
      className="z-[1] flex min-w-0 flex-col gap-px p-px"
      style={{ gridColumn: column, gridRow: `${firstRow + 2} / ${lastRow + 3}` }}
    >
      {sessions.map((s) => {
        const first = rows.findIndex((r) => r.slot === s.startSlot);
        const last = first + s.duration - 1;
        // Stacked batches of a long block run at once, not one after another,
        // so each card has to say when it runs.
        const showTime = sessions.length > 1 && lastRow > firstRow;
        return (
          <SessionCard
            key={s.key}
            session={s}
            compact={sessions.length > 1}
            time={showTime && rows[first] && rows[last]
              ? `${hhmm(rows[first].start)}–${hhmm(rows[last].end)}`
              : undefined}
            readOnly={readOnly}
            marker={markers?.[s.key]}
            onClick={(e) => onClick?.(s, e)}
          />
        );
      })}
    </div>
  );
}

function SessionCard({ session, compact, time, readOnly, marker, onClick }: {
  session: GridSession;
  compact: boolean;
  time?: string;
  readOnly: boolean;
  marker?: GridCellMarker;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const color = chartColor(session.subjectId ?? 0);
  const isTutorial = session.sessionType === "TUTORIAL";
  const isOnline = !session.roomId && session.sessionType === "ACTIVITY";
  return (
    <button
      type="button"
      onClick={readOnly ? undefined : onClick}
      title={[session.subjectName, session.facultyName, session.roomCode].filter(Boolean).join(" · ")}
      className={cn(
        "flex w-full min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-r-sm border-l-[3px] bg-surface px-2 py-1 text-left",
        isTutorial && "border border-l-[3px] border-dashed bg-muted/50",
        readOnly ? "cursor-default" : "cursor-pointer transition-shadow hover:shadow-md",
        marker === "added" && "ring-2 ring-inset ring-primary/70",
        marker === "removed" && "opacity-60 ring-2 ring-inset ring-danger/70",
        marker === "changed" && "ring-2 ring-inset ring-warning/80",
      )}
      style={isTutorial ? { borderColor: color } : { borderLeftColor: color }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1 font-mono text-xs font-semibold" style={{ color }}>
        <span>{session.subjectCode ?? "—"}</span>
        {session.batches.length > 0 && (
          <span className="rounded bg-ink/10 px-1">{session.batches.map((b) => `B${b}`).join("+")}</span>
        )}
        {session.sessionType === "LAB" && <FlaskConical className="h-3 w-3" aria-label="Lab" />}
        {isTutorial && (
          <span className="rounded border border-current px-1 text-[10px] uppercase tracking-wide">Tut</span>
        )}
        {isOnline && <span className="text-[10px] uppercase tracking-wide text-primary">online</span>}
        {time && <span className="text-[10px] font-normal text-ink-soft">{time}</span>}
      </div>
      {!compact && session.subjectName && (
        <div className="truncate text-[13px] font-medium text-ink">{session.subjectName}</div>
      )}
      <div className="flex min-w-0 items-center gap-1 text-xs text-ink-soft">
        {session.facultyName && <span className="truncate">{session.facultyName}</span>}
        {session.roomCode && <span className="shrink-0 font-mono text-muted-foreground">{session.roomCode}</span>}
      </div>
      {session.groupName && !compact && (
        <div className="truncate text-[11px] text-muted-foreground print:hidden">{session.groupName}</div>
      )}
    </button>
  );
}
