import { Ico } from "@/components/ui";
import { todayIso } from "@/lib/format";
import { t } from "@/lib/i18n";

/** Whole days from today to `iso`; negative once it has passed. */
export const daysUntil = (iso: string) => Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(todayIso())) / 86_400_000);

export const dueLabel = (iso: string) => {
  const days = daysUntil(iso);
  return days < 0 ? t.daysLate(-days) : days === 0 ? t.dueToday : t.dueIn(days);
};

export type Task = {
  key: string;
  icon: string;
  tone: "danger" | "warning" | "info";
  title: string;
  detail?: string;
  value?: string;
  onClick: () => void;
};

/** One thing to do per row; the icon's colour says how pressing it is. */
export const TaskList = ({ tasks }: { tasks: Task[] }) => (
  <div className="card tasks">
    {tasks.map((task) => (
      <button key={task.key} type="button" className="task" onClick={task.onClick}>
        <span className="task-icon" data-tone={task.tone}>
          <Ico name={task.icon} size={20} />
        </span>
        <span className="grow">
          <span className="task-title">{task.title}</span>
          {task.detail ? <span className="task-detail">{task.detail}</span> : null}
        </span>
        {task.value ? <b className="task-value">{task.value}</b> : null}
        <Ico name="zi-chevron-right" />
      </button>
    ))}
  </div>
);

export const Meter = ({ ratio, label }: { ratio: number; label: string }) => (
  <div className="meter" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
    <span style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%` }} />
  </div>
);
