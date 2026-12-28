import { cn } from "@/lib/utils";
import { DAYS, hhmm } from "@/lib/days";
import { dyeFor, wash } from "@/lib/dyes";
import type { GridRow } from "@/lib/types";
import { clusterSessions, type SessionCluster } from "./blocks";

/** One placed lesson. */
export interface GridSession {
  key: string;
  slotId: number;
  /** One id per hour of the lesson. */
  slotIds: number[];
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
  isManualOverride?: boolean;
}

export type GridCellMarker = "only here" | "different";

export interface TimetableGridProps {
  sessions: GridSession[];
  /** 0-indexed days to draw, Monday first. */
  days: number[];
  /** Teaching slots and breaks in clock order, as served by the API. */
  rows: GridRow[];
  /** Makes each lesson a button. */
  onSelect?: (session: GridSession) => void;
  /** Compare: which lessons differ, by `session.key`. */
  markers?: Record<string, GridCellMarker>;
  /** Names the grid for screen readers when a page shows several. */
  label?: string;
  /** Names the class instead of the teacher, for a teacher's own week. */
  forTeacher?: boolean;
}

export function TimetableGrid({ sessions, days, rows, onSelect, markers, forTeacher, label = "Weekly timetable" }: TimetableGridProps) {
  const clusters = clusterSessions(sessions, rows);
  const dye = dyeFor(sessions.map((s) => s.subjectId));

  return (
    <div className="relative overflow-x-auto rounded-lg border bg-surface print:overflow-visible print:rounded-none" tabIndex={0} role="region" aria-label={label}>
      <div
        className="timetable-grid grid min-w-max print:min-w-0"
        style={{
          "--rows": rows.length,
          gridTemplateColumns: `64px repeat(${days.length}, minmax(var(--day-min), 1fr))`,
          // Rows grow with their content, so parallel batches never clip.
          gridTemplateRows: `44px ${rows
            .map((r) => (r.kind === "break" ? "30px" : "minmax(var(--slot-min), auto)"))
            .join(" ")}`,
        } as React.CSSProperties}
      >
        <div className="sticky left-0 z-20 bg-surface" style={{ gridColumn: 1, gridRow: 1 }} />
        {days.map((day, i) => (
          <div
            key={day}
            className="flex items-center px-3 text-sm font-semibold"
            style={{ gridColumn: i + 2, gridRow: 1 }}
          >
            {DAYS[day]}
          </div>
        ))}

        {rows.map((row, r) =>
          row.kind === "break" ? (
            <div
              key={`break-${row.start}`}
              className="flex items-center border-t bg-canvas text-[13px] text-ink-soft"
              style={{ gridColumn: "1 / -1", gridRow: r + 2 }}
            >
              <span className="sticky left-0 pl-3">Break, {hhmm(row.start)} to {hhmm(row.end)}</span>
            </div>
          ) : (
            <div key={`slot-${row.slot}`} className="contents">
              <div
                className="narrow sticky left-0 z-10 border-t bg-surface pl-3 pt-2 text-[13px] leading-tight"
                style={{ gridColumn: 1, gridRow: r + 2 }}
              >
                {hhmm(row.start)}
                <span className="block text-ink-faint">{hhmm(row.end)}</span>
              </div>
              {days.map((day, i) => (
                <div key={day} className="border-l border-t" style={{ gridColumn: i + 2, gridRow: r + 2 }} />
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
              dye={dye}
              markers={markers}
              forTeacher={forTeacher}
              onSelect={onSelect}
            />
          ))}
      </div>
    </div>
  );
}

/** Everything a class has at one time: one lesson, or parallel batches. */
function Cluster({ cluster, column, rows, dye, markers, forTeacher, onSelect }: {
  cluster: SessionCluster;
  column: number;
  rows: GridRow[];
  dye: (id: number | null) => string;
} & Pick<TimetableGridProps, "markers" | "forTeacher" | "onSelect">) {
  const { firstRow, lastRow, sessions } = cluster;
  return (
    <div
      className="flex min-w-0 flex-col gap-[3px] p-[3px] pl-1 pt-1"
      style={{ gridColumn: column, gridRow: `${firstRow + 2} / ${lastRow + 3}` }}
    >
      {sessions.map((s) => {
        const first = rows.findIndex((r) => r.slot === s.startSlot);
        const last = first + s.duration - 1;
        const time = `${hhmm(rows[first].start)} to ${hhmm(rows[last].end)}`;
        return (
          <Lesson
            key={s.key}
            session={s}
            compact={sessions.length > 1}
            time={time}
            // Stacked batches of a long block run at once, not one after
            // another, so each has to say when it runs unless all fill the block.
            showTime={sessions.some((o) => o.duration !== lastRow - firstRow + 1)}
            color={dye(s.subjectId)}
            marker={markers?.[s.key]}
            forTeacher={forTeacher}
            onSelect={onSelect}
          />
        );
      })}
    </div>
  );
}

const batchNames = (batches: number[]) => batches.map((b) => `B${b}`).join(" + ");

function Lesson({ session: s, compact, time, showTime, color, marker, forTeacher, onSelect }: {
  session: GridSession;
  compact: boolean;
  time: string;
  showTime: boolean;
  color: string;
  marker?: GridCellMarker;
  forTeacher?: boolean;
  onSelect?: (s: GridSession) => void;
}) {
  const tutorial = s.sessionType === "TUTORIAL";
  const kind = tutorial ? "Tutorial" : s.sessionType === "LAB" ? "Lab" : null;
  const who = forTeacher ? s.groupName : s.facultyName;
  const name = s.subjectName ?? s.subjectCode ?? "Not named";
  const Tag = onSelect ? "button" : "div";
  return (
    <Tag
      {...(onSelect && { type: "button" as const, onClick: () => onSelect(s) })}
      title={[name, who, s.roomCode].filter(Boolean).join(", ")}
      className={cn(
        "flex w-full min-w-0 flex-1 flex-col rounded-md px-2.5 py-1.5 text-left text-[13px] leading-snug",
        compact ? "justify-center" : "justify-start",
        tutorial && "border-[1.5px] border-dashed",
        onSelect && "transition-shadow hover:shadow-md",
        marker && "ring-2 ring-inset ring-ink",
      )}
      style={tutorial ? { borderColor: color, background: "white" } : { background: wash(color) }}
    >
      <span className="sr-only">{DAYS[s.day]}, {time}: </span>
      <span className={cn("font-semibold", compact ? "truncate" : "line-clamp-2")}>
        {s.batches.length > 0 && <span className="narrow mr-1.5">{batchNames(s.batches)}</span>}
        {name}
      </span>
      <span className="flex min-w-0 gap-2 text-ink-soft">
        {who && <span className="truncate">{who}</span>}
        {s.roomCode && <span className="narrow shrink-0">{s.roomCode}</span>}
      </span>
      {!compact && kind && <span className="text-ink-soft">{kind}</span>}
      {showTime && <span className="narrow text-ink-soft" aria-hidden>{time}</span>}
      {marker && <span className="sr-only">({marker})</span>}
    </Tag>
  );
}
