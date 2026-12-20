import {useRecipients} from "./Recipients";
import {sync} from "./sync";
import React, { useEffect, useRef, useState, useId } from "react";
import {
  Data,
  Task,
  Tag,
  newTask,
  uuid,
  validateTask,
  validateSchedule,
  equal,
  Recurrence,
  today,
  plusDays,
  nextDate,
  validDate,
  dateUTC,
} from "./model";
import { readTaskImage } from "./task-images";
import type { TaskImage } from "./model";
import { IconLabel } from "./TaskIcon";
import { Text, locale } from "./i18n";
import { composeTime, normalTime, timePartEdit } from "./time";
import { iconIds } from "./shared-icons";
import { marked } from "marked";
import DOMPurify from "dompurify";
export const icons = iconIds;
export function Artwork({ tag }: { tag: Tag }) {
  return (
    <span
      className="artwork"
      style={{ borderColor: tag.color }}
      title={tag.name}
    >
      {icons.includes(tag.icon) && tag.icon !== "tag" ? (
        <img src={`/category-icons/${tag.icon}.png`} alt="" />
      ) : (
        <span aria-hidden="true">◇</span>
      )}
    </span>
  );
}
export function Modal({
  title,
  children,
  footer,
  onClose,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    const previous = document.activeElement;
    d.showModal();
    return () => {
      d.close();
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "modal wide" : "modal"}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
        e.stopPropagation();
        if (e.defaultPrevented) return;
        e.preventDefault();
        if (!e.repeat) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label={
            document.documentElement.lang === "fr" ? "Fermer" : "Close"
          }
        >
          ×
        </button>
      </header>
      <div className="modal-content">{children}</div>
      {footer && <footer>{footer}</footer>}
    </dialog>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {React.Children.map(children, (child) =>
        React.isValidElement(child) &&
        ["input", "select", "textarea"].includes(String(child.type))
          ? React.cloneElement(child as React.ReactElement<{ id: string }>, {
              id,
            })
          : child,
      )}
    </div>
  );
}
export function TagChoices({
  tags,
  selected,
  onChange,
  t,
}: {
  tags: Tag[];
  selected: string[];
  onChange: (ids: string[]) => void;
  t: Text;
}) {
  return (
    <div className="chips">
      {tags.length ? (
        tags.map((tag) => (
          <button
            type="button"
            key={tag.id}
            aria-pressed={selected.includes(tag.id)}
            className={selected.includes(tag.id) ? "chip active" : "chip"}
            onClick={() =>
              onChange(
                selected.includes(tag.id)
                  ? selected.filter((id) => id !== tag.id)
                  : [...selected, tag.id],
              )
            }
          >
            <Artwork tag={tag} />
            {tag.name}
          </button>
        ))
      ) : (
        <p className="muted">{t("createTagsHint")}</p>
      )}
    </div>
  );
}
export function TimeInput({
  label,
  value,
  fallback,
  optional,
  t,
  onChange,
}: {
  label: string;
  value: string;
  fallback: string;
  optional: boolean;
  t: Text;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const split = (v: string) => (v ? v.split(":") : ["", ""]);
  const [parts, setParts] = useState(() => split(value));
  const emitted = useRef(value);
  const focused = useRef(false);
  // Only adopt outside changes while not typing: a pending save would otherwise reset the draft mid-entry.
  useEffect(() => {
    if (!focused.current && value !== emitted.current) {
      emitted.current = value;
      setParts(split(value));
    }
  }, [value]);
  const defaults = normalTime(fallback).split(":");
  const edit = (index: number, raw: string, caret: number | null) => {
    const accepted = timePartEdit(parts[index], raw, caret, index ? 59 : 23);
    if (accepted === null) return;
    const next = index ? [parts[0], accepted] : [accepted, parts[1]];
    setParts(next);
    const result = composeTime(next[0], next[1], fallback);
    if (!result && !optional) return;
    emitted.current = result;
    if (result !== value) onChange(result);
  };
  return (
    <div className="field">
      <span className="field-label" id={id}>
        {label}
      </span>
      <div
        className="time-input"
        role="group"
        aria-labelledby={id}
        onFocus={() => (focused.current = true)}
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          focused.current = false;
          setParts(split(emitted.current));
        }}
      >
        {[0, 1].map((index) => (
          <React.Fragment key={index}>
            {index === 1 && <span aria-hidden="true">:</span>}
            <input
              inputMode="numeric"
              autoComplete="off"
              aria-label={`${label}, ${t(index ? "minute" : "hour")}`}
              placeholder={defaults[index]}
              value={parts[index]}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) =>
                edit(index, e.target.value, e.target.selectionStart)
              }
            />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
function scheduleDate(date: string, language: string) {
  return new Intl.DateTimeFormat(locale(language), {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(dateUTC(date));
}
export function DateFields({
  task,
  defaultTime,
  language,
  onChange,
  t,
}: {
  task: Task;
  defaultTime: string;
  language: string;
  onChange: (patch: Partial<Task>) => void;
  t: Text;
}) {
  const id = useId();
  const rule = task.recurrence;
  const day = today();
  const setDate = (dueDate: string) => {
    if (dueDate === task.dueDate) {
      // Choosing Today again confirms the date without resetting a repeat anchor.
      if (task.rolledTo) onChange({ rolledTo: undefined });
      return;
    }
    onChange(
      dueDate
        ? { dueDate, recurrence: rule && { ...rule, anchor: dueDate } }
        : { dueDate: "", dueTime: "", recurrence: null },
    );
  };
  let following = "";
  if (
    rule &&
    validDate(task.dueDate) &&
    Number.isInteger(rule.interval) &&
    rule.interval >= 1 &&
    rule.interval <= 999
  ) {
    try {
      following = scheduleDate(nextDate(task.dueDate, rule), language);
    } catch {
      /* A recurrence may exceed the supported calendar. */
    }
  }
  return (
    <div className="schedule-editor">
      <div className="schedule-heading">
        <label htmlFor={id}>
          <IconLabel name="agenda">{t("dueDate")}</IconLabel>
        </label>
        {task.dueDate && (
          <button
            type="button"
            className="clear-date"
            onClick={() => setDate("")}
          >
            {t("clearDate")}
          </button>
        )}
      </div>
      <input
        id={id}
        type="date"
        min="0001-01-01"
        max="9999-12-31"
        value={task.dueDate}
        onChange={(e) => setDate(e.target.value)}
      />
      <div className="schedule-shortcuts">
        {[
          { key: "today", days: 0 },
          { key: "tomorrow", days: 1 },
          { key: "nextWeek", days: 7 },
        ].map(({ key, days }) => {
          const date = plusDays(day, days);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={task.dueDate === date}
              onClick={() => setDate(date)}
            >
              {t(key)}
            </button>
          );
        })}
      </div>
      {task.dueDate && (
        <>
          <label className="schedule-toggle">
            <IconLabel name="clock">{t("scheduleTime")}</IconLabel>
            <input
              type="checkbox"
              role="switch"
              checked={!!task.dueTime}
              onChange={(e) =>
                onChange({
                  dueTime: e.target.checked ? normalTime(defaultTime) : "",
                })
              }
            />
          </label>
          {task.dueTime && (
            <div className="schedule-settings">
              <TimeInput
                label={t("clockTime")}
                value={task.dueTime}
                fallback={defaultTime}
                optional={false}
                t={t}
                onChange={(dueTime) => onChange({ dueTime })}
              />
              <details className="schedule-zone">
                <summary>
                  {t("timeZone")} · {task.timeZone}
                </summary>
                <Field label={t("timeZone")}>
                  <input
                    list={id + "-zones"}
                    value={task.timeZone}
                    onChange={(e) => onChange({ timeZone: e.target.value })}
                  />
                  <datalist id={id + "-zones"}>
                    {(
                      (
                        Intl as unknown as {
                          supportedValuesOf?: (key: string) => string[];
                        }
                      ).supportedValuesOf?.("timeZone") || ["UTC"]
                    ).map((zone) => (
                      <option key={zone} value={zone} />
                    ))}
                  </datalist>
                </Field>
              </details>
            </div>
          )}
          <label className="schedule-toggle">
            <IconLabel name="repeat" off={!rule}>
              {t("recurrence")}
            </IconLabel>
            <input
              type="checkbox"
              role="switch"
              checked={!!rule}
              onChange={(e) =>
                onChange({
                  recurrence: e.target.checked
                    ? { frequency: "weekly", interval: 1, anchor: task.dueDate }
                    : null,
                })
              }
            />
          </label>
          {rule && (
            <div className="schedule-settings">
              <label className="schedule-caption" htmlFor={id + "-interval"}>
                {t("scheduleInterval")}
              </label>
              <div className="schedule-cadence">
                <input
                  id={id + "-interval"}
                  type="number"
                  min="1"
                  max="999"
                  required
                  value={rule.interval || ""}
                  onChange={(e) =>
                    onChange({
                      recurrence: { ...rule, interval: Number(e.target.value) },
                    })
                  }
                />
                <select
                  aria-label={t("repeatUnit")}
                  value={rule.frequency}
                  onChange={(e) =>
                    onChange({
                      recurrence: {
                        ...rule,
                        frequency: e.target.value as Recurrence["frequency"],
                        anchor: task.dueDate,
                      },
                    })
                  }
                >
                  {["daily", "weekly", "monthly", "yearly"].map((f) => (
                    <option key={f} value={f}>
                      {t(f + (rule.interval === 1 ? "Single" : "Plural"))}
                    </option>
                  ))}
                </select>
              </div>
              <p className="schedule-preview" aria-live="polite">
                {following
                  ? t("nextOccurrence").replace("%s", following)
                  : t(
                      rule.interval >= 1 && rule.interval <= 999
                        ? "invalidRecurrence"
                        : "repeatIntervalError",
                    )}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
const priorityPaths = [
  "M6 12h12",
  "m6 9 6 6 6-6",
  "M6 9h12M6 15h12",
  "m6 15 6-6 6 6",
  "m6 17 6-6 6 6m-12-6 6-6 6 6",
];

function PriorityScale({
  value,
  onChange,
  t,
  allowUnchanged = false,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  t: Text;
  allowUnchanged?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="priority-scale">
      <legend>{t("priority")}</legend>
      <div className="priority-value" aria-hidden="true">
        {t(value === null ? "unchanged" : `priority${value}`)}
      </div>
      <div className="priority-track">
        {priorityPaths.map((path, level) => (
          <label key={level} title={t(`priority${level}`)}>
            <input
              type="radio"
              name={name}
              value={level}
              aria-label={t(`priority${level}`)}
              checked={value === level}
              onChange={() => onChange(level)}
            />
            <span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={path} />
              </svg>
            </span>
          </label>
        ))}
      </div>
      {allowUnchanged && (
        <label className="priority-unchanged">
          <input
            type="radio"
            name={name}
            checked={value === null}
            onChange={() => onChange(null)}
          />
          {t("unchanged")}
        </label>
      )}
    </fieldset>
  );
}

function formattedNotes(value: string) {
  return { __html: DOMPurify.sanitize(marked.parse(value, { async: false })) };
}

function NotesField({
  value,
  onChange,
  startEditing,
  t,
}: {
  value: string;
  onChange: (value: string) => void;
  startEditing: boolean;
  t: Text;
}) {
  const [editing, setEditing] = useState(startEditing);
  const id = useId();
  return (
    <div className="field notes-field">
      <label
        htmlFor={editing ? id : undefined}
        onClick={() => setEditing(true)}
      >
        {t("notes")}
      </label>
      {editing ? (
        <textarea
          id={id}
          autoFocus
          maxLength={100000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
        />
      ) : (
        <div
          role="button"
          tabIndex={0}
          className="notes-preview"
          aria-label={value ? t("edit") + " · " + t("notes") : t("addNotes")}
          onClick={(e) => {
            if (
              !(e.target as Element).closest("a") &&
              !window.getSelection()?.toString()
            )
              setEditing(true);
          }}
          onKeyDown={(e) => {
            if (
              e.target === e.currentTarget &&
              (e.key === "Enter" || e.key === " ")
            ) {
              e.preventDefault();
              setEditing(true);
            }
          }}
        >
          {value ? (
            <div
              className="markdown"
              dangerouslySetInnerHTML={formattedNotes(value)}
            />
          ) : (
            t("addNotes")
          )}
        </div>
      )}
    </div>
  );
}

function ChecklistIcon({ action }: { action: "up" | "down" | "remove" }) {
  const path = {
    up: "m5 14 7-7 7 7",
    down: "m5 10 7 7 7-7",
    remove: "m6 6 12 12M18 6 6 18",
  }[action];
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
export function TaskModal({
  task,
  data,
  t,
  onClose,
  onSave,
  onDelete, deleteLabel,
}: {
  task: Task;
  data: Data;
  t: Text;
  onClose: () => void;
  onSave: (task: Task, base: Task) => Promise<Task>;
  onDelete: (id: string) => void;
  deleteLabel?: string;
}) {
  type FieldName = "title" | "notes" | "checklist" | "schedule" | "tags";
  const [active, setActive] = useState<FieldName | "new" | null>(
    task.createdAt ? null : "new",
  );
  const [draft, setDraft] = useState(task);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const [discard, setDiscard] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const stepFocus = useRef<string | null>(null);
  const trigger = useRef<FieldName | null>(null);
  const inputStart = useRef(task);
  const opening = useRef(task);
  const committed = useRef(task);
  const touched = useRef(false);
  const desired = useRef(task);
  const writer = useRef(Promise.resolve(true));
  const unsaved = useRef(false);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);
  const creating = active === "new";
  const [stepText, setStepText] = useState("");
  const [stepChecked, setStepChecked] = useState(false);
  const [entryId, setEntryId] = useState(uuid);
  const composer = useRef<HTMLInputElement>(null);
  const continueEntry = useRef(false);
  React.useLayoutEffect(() => {
    if (!continueEntry.current) return;
    continueEntry.current = false;
    const input = composer.current;
    if (!input || input.disabled) return;
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: "nearest" });
  }, [entryId]);
  const checklistHeading = useRef<HTMLHeadingElement>(null);
  const [preview, setPreview] = useState<{ image: TaskImage; label: string } | null>(null);
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageOwner = useRef("");
  const checklist = [...draft.checklist].sort((a, b) => Number(a.completed) - Number(b.completed));
  const changed = !equal(draft, opening.current) || !!stepText;
  const live = data.tasks.find((item) => item.id === task.id);
  useEffect(() => {
    if (touched.current || active || changed || !live || live.deleted || equal(live, committed.current)) return;
    opening.current = committed.current = desired.current = live;
    setDraft(live);
  }, [live, active, changed]);

  function clearEntry() {
    setStepText("");
    setStepChecked(false);
    setEntryId(uuid());
  }
  function appendEntry(items: Task["checklist"], text = stepText, completed = stepChecked) {
    return [...items, { id: entryId, title: text.trim(), completed }];
  }

  // Writes run in input order. Superseded inputs can be skipped before their transaction starts.
  function persist(value: Task) {
    desired.current = value;
    unsaved.current = true;
    const pending = writer.current.then(async () => {
      if (desired.current !== value) return true;
      const base = committed.current;
      try {
        const next = { ...value, createdAt: base.createdAt, modifiedAt: base.modifiedAt, generation: base.generation,
          title: value.title === opening.current.title ? value.title :
            value.title.trim().replace(/^./u, first => first.toUpperCase()) };
        if (value.rolledTo && !equal(value, opening.current)) next.rolledTo = undefined;
        validateTask(next);
        if (!equal(next, base)) committed.current = await onSave(next, base);
        if (desired.current === value) setError("");
        return true;
      } catch (e) {
        if (desired.current === value) setError(e instanceof Error ? e.message : "error");
        return false;
      }
    });
    writer.current = pending.then(ok => {
      if (desired.current === value) unsaved.current = !ok;
      return ok;
    });
    return writer.current;
  }
  function update(value: Task, text = stepText, checked = stepChecked) {
    touched.current = true;
    setDraft(value);
    const next = text.trim() ? { ...value, checklist: appendEntry(value.checklist, text, checked) } : value;
    if (creating) {
      desired.current = next;
      unsaved.current = !equal(next, opening.current);
      setError("");
    } else void persist(next);
  }
  function revertAll() {
    clearEntry();
    update(opening.current, "");
    inputStart.current = opening.current;
    setActive(opening.current.createdAt ? null : "new");
  }
  useEffect(() => {
    if (active === "new") {
      form.current?.querySelector<HTMLInputElement>(".title-input")?.focus();
    } else if (active) {
      const selectedStep =
        active === "checklist" && stepFocus.current
          ? Array.from(
              form.current?.querySelectorAll<HTMLInputElement>("[data-step]") ||
                [],
            ).find((input) => input.dataset.step === stepFocus.current)
          : undefined;
      (
        selectedStep ||
        form.current?.querySelector<HTMLElement>(
          '[data-editor] input[type="date"]',
        ) ||
        form.current?.querySelector<HTMLElement>(
          "[data-editor] input:not([type=checkbox]), [data-editor] textarea, [data-editor] button",
        )
      )?.focus();
    } else if (!active && trigger.current) {
      form.current
        ?.querySelector<HTMLElement>(`[data-open="${trigger.current}"]`)
        ?.focus();
    }
  }, [active]);
  const patch = (p: Partial<Task>) => update({ ...draft, ...p });
  function imageButton(step: string, owner: string) {
    return (
      <button type="button" className="attach-image" title={t("addImage")} aria-label={t("addImage") + " · " + owner}
        disabled={reading} onClick={() => { imageOwner.current = step; fileInput.current?.click(); }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m4 18 5-5 3 3 4-6 5 7"/>
        </svg>{!step && t("addImage")}
      </button>
    );
  }
  function imageStrip(step: string, owner: string) {
    if (step && !draft.images?.some(image => image.step === step)) return null;
    return <div className="task-images">
      {(draft.images ?? []).filter(i => i.step === step).map((image, index) => {
        const label = t("imageLabel").replace("%d", String(index + 1)) + " · " + owner;
        return <button type="button" className="task-thumbnail" key={image.id} onClick={() => setPreview({ image, label })}>
          <img alt={label} src={"data:image/webp;base64," + image.data}/>
        </button>;
      })}
      {!step && imageButton(step, owner)}
    </div>;
  }
  async function createTask() {
    if (reading || closing || !draft.title.trim()) return;
    setClosing(true);
    if (await persist(desired.current)) onClose();
    else setClosing(false);
  }
  async function close() {
    if (reading || closing) return;
    if (creating) {
      if (changed) setDiscard(true);
      else onClose();
      return;
    }
    setClosing(true);
    if (await persist(desired.current)) onClose();
    else {
      setClosing(false);
      setDiscard(true);
    }
  }
  function openField(field: FieldName) {
    trigger.current = field;
    setActive(field);
  }
  function updateOption(value: Partial<Task>) {
    trigger.current = null;
    patch(value);
    if (!creating) setActive(null);
  }
  const step = (id: string, p: Partial<Task["checklist"][number]>) =>
    patch({
      checklist: draft.checklist.map((s) => (s.id === id ? { ...s, ...p } : s)),
    });
  const [controls, setControls] = useState<string | null>(null);
  const drag = useRef<{ start: number; y: number; frame: number; target: number; moved: boolean } | null>(null);
  useEffect(() => () => { if (drag.current) cancelAnimationFrame(drag.current.frame); }, []);

  function move(index: number, target: number) {
    if (index === target || !checklist[target]) return;
    if (checklist[index].completed !== checklist[target].completed) return;
    const steps = [...draft.checklist];
    const position = steps.indexOf(checklist[target]);
    const [item] = steps.splice(steps.indexOf(checklist[index]), 1);
    steps.splice(position, 0, item);
    patch({ checklist: steps });
    requestAnimationFrame(() => form.current?.querySelectorAll(".step-grip")[target]?.scrollIntoView({ block: "nearest" }));
  }

  function moveControls(i: number) {
    return controls === checklist[i].id && <div className="step-actions">
      <button
        type="button"
        disabled={checklist[i - 1]?.completed !== checklist[i].completed}
        aria-label={t("moveUp")}
        onClick={() => move(i, i - 1)}
      >
        <ChecklistIcon action="up" />
      </button>
      <button
        type="button"
        disabled={checklist[i + 1]?.completed !== checklist[i].completed}
        aria-label={t("moveDown")}
        onClick={() => move(i, i + 1)}
      >
        <ChecklistIcon action="down" />
      </button>
    </div>;
  }

  function stopDrag() {
    if (drag.current) cancelAnimationFrame(drag.current.frame);
    form.current?.querySelector(".step-row.dragging")?.classList.remove("dragging");
    form.current?.querySelector("[data-drop]")?.removeAttribute("data-drop");
  }

  function grip(index: number) {
    const item = checklist[index];
    const label = t("reorderStep") + " · " + (item.title || index + 1);
    return <button type="button" className="step-grip" title={label} aria-label={label}
      aria-expanded={controls === item.id}
      onClick={e => {
        if (!e.detail || !drag.current?.moved) setControls(controls === item.id ? null : item.id);
      }}
      onKeyDown={e => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          move(index, index + (e.key === "ArrowUp" ? -1 : 1));
        }
      }}
      onPointerDown={e => {
        if (e.button !== 0 || !e.isPrimary || checklist.length < 2) return;
        const handle = e.currentTarget;
        const pane = handle.closest<HTMLElement>(".modal-content")!;
        const rows = Array.from(pane.querySelectorAll<HTMLElement>(".step-row"));
        const start = e.clientY;
        const state = { start, y: start, frame: 0, target: index, moved: false };
        drag.current = state;
        handle.setPointerCapture(e.pointerId);
        function track() {
          if (state.moved) {
            const bounds = pane.getBoundingClientRect();
            if (state.y < bounds.top + 36) pane.scrollTop -= 9;
            else if (state.y > bounds.bottom - 36) pane.scrollTop += 9;
            const target = rows.findIndex(row => row.getBoundingClientRect().bottom > state.y);
            rows[state.target].removeAttribute("data-drop");
            state.target = target < 0 ? rows.length - 1 : target;
            if (state.target !== index) rows[state.target].dataset.drop = state.target < index ? "before" : "after";
          }
          state.frame = requestAnimationFrame(track);
        }
        track();
      }}
      onPointerMove={e => {
        const state = drag.current;
        if (!state || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        if (Math.abs(state.start - e.clientY) > 3) {
          state.moved = true;
          e.currentTarget.closest(".step-row")?.classList.add("dragging");
        }
        state.y = e.clientY;
      }}
      onPointerUp={e => {
        const state = drag.current;
        if (!state || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        stopDrag();
        if (state.moved) {
          const rows = Array.from(form.current!.querySelectorAll(".step-row"));
          const target = rows.findIndex(row => row.getBoundingClientRect().bottom > e.clientY);
          move(index, target < 0 ? rows.length - 1 : target);
        }
      }}
      onLostPointerCapture={stopDrag}>
        <svg width="20" height="24" viewBox="0 0 20 24" fill="currentColor" aria-hidden="true">
        {[6,12,18].map(y => <g key={y}><circle cx="7" cy={y} r="1.6"/><circle cx="13" cy={y} r="1.6"/></g>)}
      </svg>
    </button>;
  }
  const showing = (field: FieldName) => creating || active === field;
  function opener(
    field: FieldName,
    content: React.ReactNode,
    label: string,
    stepId?: string,
  ) {
    return (
      <button
        type="button"
        className="inline-value"
        data-open={field}
        aria-label={label}
        disabled={closing}
        onClick={() => {
          stepFocus.current = stepId || null;
          openField(field);
        }}
      >
        <span className="inline-content">{content}</span>
        {field !== "checklist" && label !== t("addNotes") && (
          <svg
            className="edit-mark"
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15z" />
          </svg>
        )}
      </button>
    );
  }
  function editor(field: FieldName, children: React.ReactNode) {
    return (
      <div data-editor={active === field ? "" : undefined}>{children}</div>
    );
  }
  const editLabel = (key: string) => `${t("edit")} · ${t(key)}`;
  const scheduleSummary = [
    draft.dueDate
      ? scheduleDate(draft.dueDate, data.preferences.language)
      : t("noDate"),
    draft.dueTime && `${draft.dueTime} (${draft.timeZone})`,
    draft.recurrence &&
      t(
        draft.recurrence.frequency +
          (draft.recurrence.interval === 1 ? "Once" : "Multiple"),
      ).replace("%d", String(draft.recurrence.interval)),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <Modal
        title={t(creating ? "newTask" : "taskDetails")}
        wide
        onClose={close}
        footer={
          <>
            {!creating && <button className="danger" disabled={closing || reading}
              onClick={async () => { if (await persist(desired.current)) onDelete(draft.id); }}>
              {deleteLabel || t("delete")}
            </button>}
            <span className="spacer" />
            {creating ? <>
              <button disabled={closing || reading} onClick={close}>{t("cancel")}</button>
              <button className="primary" disabled={closing || reading || !draft.title.trim()} onClick={createTask}>{t("createTask")}</button>
            </> : <>
              <button disabled={closing || reading || !changed} onClick={revertAll}>{t("revertAll")}</button>
              <button disabled={closing || reading} onClick={close}>{t("close")}</button>
            </>}
          </>
        }
      >
        {error && (
          <p role="alert" className="error">
            {t(error)}
          </p>
        )}
        <form
          ref={form}
          className="task-layout"
          onSubmit={(e) => {
            e.preventDefault();
            if (!creating) setActive(null);
          }}
          tabIndex={-1}
          onFocusCapture={(e) => {
            if (e.target.matches("input, textarea, select"))
              inputStart.current = draft;
          }}
          onKeyDown={(e) => {
            if (
              e.defaultPrevented ||
              e.nativeEvent.isComposing ||
              e.nativeEvent.keyCode === 229
            )
              return;
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              if (!e.repeat) form.current?.requestSubmit();
              return;
            }
            const input = e.target;
            if (!(
              input instanceof HTMLInputElement ||
              input instanceof HTMLTextAreaElement ||
              input instanceof HTMLSelectElement
            ))
              return;
            if (e.key !== "Enter" && e.key !== "Escape") return;
            if (
              e.key === "Enter" &&
              e.shiftKey &&
              input instanceof HTMLTextAreaElement
            )
              return;
            e.preventDefault();
            e.stopPropagation();
            if (e.repeat || closing) return;
            if (e.key === "Escape") {
              update(inputStart.current);
            } else {
              if (!input.reportValidity()) return;
              try {
                if (input.matches(".title-input") && !input.value.trim())
                  throw Error("invalidTitle");
                if (input.hasAttribute("data-step") && !input.value.trim())
                  throw Error("invalidChecklist");
                if (input.closest(".schedule-editor")) validateSchedule(draft);
              } catch (err) {
                setError(err instanceof Error ? err.message : "error");
                return;
              }
            }
            setError("");
            trigger.current = null;
            if (e.key === "Enter" && input.hasAttribute("data-step") && !composer.current?.disabled) {
              composer.current?.focus();
              return;
            }
            form.current?.focus({ preventScroll: true });
            if (!creating) setActive(null);
          }}
        >
          <fieldset disabled={closing || reading} className="task-body task-column">
            {showing("title") ? (
              editor(
                "title",
                <>
                  <Field label={t("title")}>
                    <input
                      aria-describedby={creating ? "task-title-hint" : undefined}
                      autoCapitalize="sentences"
                      className="title-input"
                      required
                      maxLength={16000}
                      value={draft.title}
                      onChange={(e) => patch({ title: e.target.value })}
                    />
                  </Field>
                  {creating && <small id="task-title-hint">{t("titleHint")}</small>}
                </>,
              )
            ) : (
              <h1 className="detail-title" aria-label={draft.title}>
                {opener("title", draft.title, editLabel("title"))}
              </h1>
            )}
            {!creating && (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={draft.completed}
                  onChange={(e) =>
                    updateOption({ completed: e.target.checked })
                  }
                />
                {t(draft.completed ? "completed" : "openTasks")}
              </label>
            )}
            {showing("notes") ? (
              editor(
                "notes",
                <NotesField
                  value={draft.details}
                  startEditing={!creating}
                  t={t}
                  onChange={(details) => patch({ details })}
                />,
              )
            ) : (
              <>
                <h2>
                  {draft.details
                    ? opener("notes", t("notes"), editLabel("notes"))
                    : t("notes")}
                </h2>
                {draft.details ? (
                  <div
                    className="markdown inline-markdown"
                    onClick={(e) => {
                      if (
                        !(e.target as Element).closest("a") &&
                        !window.getSelection()?.toString()
                      )
                        openField("notes");
                    }}
                    dangerouslySetInnerHTML={formattedNotes(draft.details)}
                  />
                ) : (
                  opener("notes", t("addNotes"), t("addNotes"))
                )}
              </>
            )}
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={async event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setReading(true);
              try {
                const data = await readTaskImage(file);
                patch({ images: [...(draft.images ?? []), { id: uuid(), step: imageOwner.current, data }] });
              } catch { setError("invalidImage"); }
              finally { setReading(false); }
            }}/>
            {imageStrip("", draft.title || t("title"))}
            {reading && <span role="status">{t("readingImage")}</span>}
            <h2 ref={checklistHeading} tabIndex={-1}>
              <IconLabel name="checklist">{t("checklist")}</IconLabel>
            </h2>
            {showing("checklist") ? (
              editor(
                "checklist",
                <>
                  <div className="steps">
                    {checklist.map((s, i) => (
                      <div className="step-row" key={s.id}><div className="step">
                        {grip(i)}
                        <div className="step-field">
                          <label className="step-check">
                            <input
                              type="checkbox"
                              aria-label={t(
                                s.completed ? "stepDone" : "stepTodo",
                              )}
                              checked={s.completed}
                              onChange={(e) =>
                                step(s.id, { completed: e.target.checked })
                              }
                            />
                          </label>
                          <input
                            data-step={s.id}
                            aria-label={`${t("step")} ${i + 1}`}
                            required
                            maxLength={16000}
                            value={s.title}
                            onChange={(e) =>
                              step(s.id, { title: e.target.value })
                            }
                          />
                        </div>
                        <div className="step-actions">
                          {imageButton(s.id, s.title)}
                          <button
                            type="button"
                            aria-label={t("remove")}
                            onClick={() =>
                              patch({
                                images: draft.images?.filter(image => image.step !== s.id),
                                checklist: draft.checklist.filter(
                                  (n) => n.id !== s.id,
                                ),
                              })
                            }
                          >
                            <ChecklistIcon action="remove" />
                          </button>
                        </div>
                      </div>{moveControls(i)}{imageStrip(s.id, s.title)}</div>
                    ))}
                  </div>
                </>,
              )
            ) : (
              <>
                {checklist.map((s, i) => (
                  <div className="step-row" key={s.id}><div className="inline-step">
                    {grip(i)}
                    <label className="step-check">
                      <input
                        type="checkbox"
                        aria-label={s.title}
                        checked={s.completed}
                        onChange={() =>
                          updateOption({
                            checklist: draft.checklist.map((item) =>
                              item.id === s.id
                                ? { ...item, completed: !item.completed }
                                : item,
                            ),
                          })
                        }
                      />
                    </label>
                    {opener(
                      "checklist",
                      <span className={s.completed ? "completed" : ""}>
                        {s.title}
                      </span>,
                      s.title,
                      s.id,
                    )}
                    {imageButton(s.id, s.title)}
                  </div>{moveControls(i)}{imageStrip(s.id, s.title)}</div>
                ))}
              </>
            )}
            <div className="step-field step-composer">
              <label className="step-check">
                <input
                  type="checkbox"
                  aria-label={t("newStepDone")}
                  checked={stepChecked}
                  disabled={checklist.length >= 500}
                  onChange={(e) => {
                    setStepChecked(e.target.checked);
                    update(draft, stepText, e.target.checked);
                    composer.current?.focus();
                  }}
                />
              </label>
              <input
                ref={composer}
                aria-label={t("newStep")}
                placeholder={t("newStep")}
                maxLength={16000}
                disabled={checklist.length >= 500}
                value={stepText}
                enterKeyHint="enter"
                onChange={(e) => { setStepText(e.target.value); update(draft, e.target.value); }}
                onKeyDown={(e) => {
                  if (
                    e.nativeEvent.isComposing ||
                    e.nativeEvent.keyCode === 229
                  )
                    return;
                  if (e.key !== "Enter" && e.key !== "Escape") return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.key === "Escape") {
                    clearEntry();
                    update(draft, "");
                    checklistHeading.current?.focus();
                  } else if (!stepText.trim() && !e.repeat) {
                    form.current?.focus({ preventScroll: true });
                  } else if (stepText.trim() && !e.repeat) {
                    update({ ...draft, checklist: appendEntry(checklist) }, "");
                    clearEntry();
                    continueEntry.current = true;
                    if (checklist.length === 499)
                      checklistHeading.current?.focus();
                  }
                }}
              />
            </div>
          </fieldset>
          <fieldset disabled={closing || reading} className="task-meta task-column">
            <PriorityScale
              value={draft.priority}
              t={t}
              onChange={(priority) => {
                if (priority !== null) {
                  updateOption({ priority });
                }
              }}
            />

            {showing("schedule") ? (
              editor(
                "schedule",
                <>
                  <DateFields
                    task={draft}
                    language={data.preferences.language}
                    defaultTime={data.preferences.reminderTime}
                    t={t}
                    onChange={change => patch(
                      "dueDate" in change || "dueTime" in change || "timeZone" in change
                        ? { ...change, rolledTo: undefined }
                        : change
                    )}
                  />
                </>,
              )
            ) : (
              <>
                <h2>
                  <IconLabel name="agenda">{t("dueDate")}</IconLabel>
                </h2>
                {opener("schedule", scheduleSummary, editLabel("dueDate"))}
              </>
            )}
            <label className="schedule-toggle rollover-setting">
              <IconLabel name="rollover" off={!draft.rollover}>
                {t("rollover")}
              </IconLabel>
              <input
                type="checkbox"
                checked={!!draft.rollover}
                onChange={(e) => updateOption({ rollover: e.target.checked })}
              />
            </label>
            <h2>
              <IconLabel name="tags">{t("tags")}</IconLabel>
            </h2>
            {showing("tags")
              ? editor(
                  "tags",
                  <>
                    <TagChoices
                      tags={data.tags}
                      selected={draft.tags}
                      onChange={(tags) => patch({ tags })}
                      t={t}
                    />
                  </>,
                )
              : opener(
                  "tags",
                  draft.tags.length ? (
                    <span className="chips">
                      {data.tags
                        .filter((tag) => draft.tags.includes(tag.id))
                        .map((tag) => (
                          <span className="chip" key={tag.id}>
                            <Artwork tag={tag} />
                            {tag.name}
                          </span>
                        ))}
                    </span>
                  ) : (
                    t("untagged")
                  ),
                  editLabel("tags"),
                )}
          </fieldset>
        </form>
      </Modal>
      {preview && <Modal title={preview.label} onClose={() => setPreview(null)} footer={<>
        <button className="danger" onClick={() => {
          patch({ images: draft.images?.filter(i => i.id !== preview.image.id) });
          setPreview(null);
        }}>{t("removeImage")}</button>
        <button onClick={() => setPreview(null)}>{t("close")}</button>
      </>}>
        <img className="task-image-preview" alt={preview.label} src={"data:image/webp;base64," + preview.image.data}/>
      </Modal>}
      {discard && (
        <Modal
          title={t("discardTitle")}
          onClose={() => setDiscard(false)}
          footer={
            <>
              <button onClick={() => setDiscard(false)}>
                {t("keepEditing")}
              </button>
              <button className="danger" onClick={onClose}>
                {t("discard")}
              </button>
            </>
          }
        >
          <p>{t("discardBody")}</p>
        </Modal>
      )}
    </>
  );
}
export function TagModal({
  workspace, connected,
  tag,
  hiddenFromAgenda,
  t,
  onClose,
  onSave,
}: {
  workspace:string; connected:boolean;
  tag?: Tag;
  hiddenFromAgenda: boolean;
  t: Text;
  onClose: () => void;
  onSave: (tag: Tag, hiddenFromAgenda?: boolean) => Promise<void>;
}) {
  const [draft, setDraft] = useState(
      tag || { id: uuid(), name: "", color: "#3877B8", icon: "tag" },
    ),
    [error, setError] = useState(""),
    [query, setQuery] = useState("");
  const [agendaVisibilityDraft, setAgendaVisibilityDraft] = useState<boolean>();
  const recipients = useRecipients(workspace,t);
  const [busy,setBusy] = useState(false);
  const [saved,setSaved] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <Modal
      title={t(tag ? "editTag" : "newTag")}
      onClose={()=>{if(!busy) onClose()}}
      footer={
        <>
          <button disabled={busy} onClick={onClose}>{t("cancel")}</button>
          <button
            className="primary" disabled={busy || recipients.editing}
            onClick={() => form.current?.requestSubmit()}
          >
            {t("save")}
          </button>
        </>
      }
    >
      <form
        ref={form}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || recipients.editing || !recipients.confirm()) return;
          setBusy(true);
          try {
            if (!saved) { await onSave(draft, agendaVisibilityDraft); setSaved(true); }
            if (recipients.selected.length) { await sync(); await recipients.send(draft.id); }
            onClose();
          } catch (e) {
            setError(e instanceof Error ? e.message : "invalidTag");
          } finally {setBusy(false)}
        }}
      >
        {error && (
          <p className="error" role="alert">
            {t(error)}
          </p>
        )}
        <fieldset disabled={busy || saved} className="tag-private-fields">
        {tag && (
          <div>
            <label className="toggle">
              <input
                type="checkbox"
                checked={agendaVisibilityDraft ?? hiddenFromAgenda}
                aria-describedby="tag-agenda-visibility-hint"
                onChange={(e) => setAgendaVisibilityDraft(e.target.checked)}
              />
              <IconLabel name="visibilityOff">{t("hideTagFromAgenda")}</IconLabel>
            </label>
            <p className="hint" id="tag-agenda-visibility-hint">{t("hideTagFromAgendaHint")}</p>
          </div>
        )}
        <Field label={t("tagName")}>
          <input
            autoFocus
            required
            maxLength={100}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </Field>
        <Field label={t("tagColor")}>
          <div className="color-field">
            <input
              type="color"
              aria-label={t("tagColorWheel")}
              value={draft.color}
              onChange={(e) => setDraft({ ...draft, color: e.target.value })}
            />
            <input
              pattern="#[0-9a-fA-F]{6}"
              required
              aria-label={t("tagColor")}
              value={draft.color}
              onChange={(e) => setDraft({ ...draft, color: e.target.value })}
            />
          </div>
        </Field>
        <Field label={t("iconSearch")}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </Field>
        <div className="icon-grid">
          {icons
            .filter((id) =>
              t(`categoryIcon.${id}`)
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((icon) => (
              <button
                type="button"
                key={icon}
                title={t(`categoryIcon.${icon}`)}
                aria-label={t(`categoryIcon.${icon}`)}
                aria-pressed={draft.icon === icon}
                onClick={() => setDraft({ ...draft, icon })}
              >
                <Artwork tag={{ ...draft, icon }} />
              </button>
            ))}
        </div>
        </fieldset>
        {connected && <fieldset className="tag-private-fields" disabled={busy}>{recipients.picker}</fieldset>}
      </form>
    </Modal>
  );
}
export function BulkModal({
  data,
  t,
  onClose,
  onSave,
}: {
  data: Data;
  t: Text;
  onClose: () => void;
  onSave: (apply: (task: Task) => Task) => Promise<void>;
}) {
  const [priority, setPriority] = useState(""),
    [status, setStatus] = useState(""),
    [rollover, setRollover] = useState(""),
    [dateChange, setDateChange] = useState(false),
    [draft, setDraft] = useState(newTask()),
    [mode, setMode] = useState("add"),
    [tags, setTags] = useState<string[]>([]),
    [error, setError] = useState("");
  return (
    <Modal
      title={t("bulkEdit")}
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose}>{t("cancel")}</button>
          <button
            className="primary"
            onClick={async () => {
              try {
                await onSave((t) => ({
                  ...t,
                  ...(priority !== "" ? { priority: Number(priority) } : {}),
                  ...(status !== "" ? { completed: status === "true" } : {}),
                  ...(rollover !== "" ? { rollover: rollover === "true" } : {}),
                  ...(dateChange
                    ? {
                        rolledTo: undefined,
                        dueDate: draft.dueDate,
                        dueTime: draft.dueTime,
                        timeZone: draft.timeZone,
                        recurrence: draft.recurrence,
                      }
                    : {}),
                  tags:
                    mode === "replace"
                      ? tags
                      : mode === "remove"
                        ? t.tags.filter((id) => !tags.includes(id))
                        : [...new Set([...t.tags, ...tags])],
                }));
                onClose();
              } catch (e) {
                setError(e instanceof Error ? e.message : "error");
              }
            }}
          >
            {t("apply")}
          </button>
        </>
      }
    >
      {error && (
        <p role="alert" className="error">
          {t(error)}
        </p>
      )}
      <PriorityScale
        value={priority === "" ? null : Number(priority)}
        allowUnchanged
        t={t}
        onChange={(value) => setPriority(value === null ? "" : String(value))}
      />
      {[
        [t("status"), status, setStatus, t("completed"), t("openTasks")],
        [
          t("rollover"),
          rollover,
          setRollover,
          t("rolloverOn"),
          t("rolloverOff"),
        ],
      ].map(([label, v, set, yes, no]) => (
        <Field key={String(label)} label={String(label)}>
          <select
            value={String(v)}
            onChange={(e) => (set as (s: string) => void)(e.target.value)}
          >
            <option value="">{t("unchanged")}</option>
            <option value="true">{String(yes)}</option>
            <option value="false">{String(no)}</option>
          </select>
        </Field>
      ))}
      <label className="toggle">
        <input
          type="checkbox"
          checked={dateChange}
          onChange={(e) => setDateChange(e.target.checked)}
        />
        {t("dueDate")}
      </label>
      {dateChange && (
        <>
          <p className="hint">{t("emptyClearsDate")}</p>
          <DateFields
            task={draft}
            language={data.preferences.language}
            defaultTime={data.preferences.reminderTime}
            t={t}
            onChange={(p) => setDraft({ ...draft, ...p })}
          />
        </>
      )}
      <Field label={t("tags")}>
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          {["add", "remove", "replace"].map((m) => (
            <option key={m} value={m}>
              {t(`${m}Tags`)}
            </option>
          ))}
        </select>
      </Field>
      <TagChoices tags={data.tags} selected={tags} onChange={setTags} t={t} />
    </Modal>
  );
}
