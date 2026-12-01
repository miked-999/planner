import type { PlanDocument } from '../types/plan';

export interface VisualiserExport {
  plan: PlanDocument;
  checkpoints: { label: string; createdAt: string; createdBy: string; kind: string; note: string; plan: PlanDocument }[];
}

type RecordValue = Record<string, unknown>;

function object(value: unknown, where: string): RecordValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${where} must be an object.`);
  }
  return value as RecordValue;
}

function text(value: unknown, where: string, fallback?: string): string {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'string' || (fallback === undefined && !value.trim())) {
    throw new Error(`${where} must be a non-empty string.`);
  }
  return value;
}

function number(value: unknown, where: string, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${where} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function date(value: unknown, where: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${where} must be a valid YYYY-MM-DD date.`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error(`${where} must be a valid YYYY-MM-DD date.`);
  }
  return value;
}

function optionalText(value: unknown, where: string): string | null {
  return value === undefined || value === null ? null : text(value, where);
}

function choice<T extends string>(value: unknown, where: string, choices: readonly T[], fallback: T): T {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !choices.some((item) => item === value)) {
    throw new Error(`${where} has an unsupported value.`);
  }
  return value as T;
}

function items(raw: RecordValue, key: string): RecordValue[] {
  const value = raw[key] ?? [];
  if (!Array.isArray(value)) throw new Error(`${key} must be an array.`);
  return value.map((item, index) => object(item, `${key}[${index}]`));
}

function dates(raw: RecordValue, where: string) {
  const expected_start = date(raw.expected_start, `${where}.expected_start`);
  const expected_end = date(raw.expected_end, `${where}.expected_end`);
  if (Boolean(expected_start) !== Boolean(expected_end) || (expected_start && expected_end && expected_end < expected_start)) {
    throw new Error(`${where} must have a valid start and end date, or neither.`);
  }
  return {
    expected_start,
    expected_end,
    actual_start: date(raw.actual_start, `${where}.actual_start`),
    actual_end: date(raw.actual_end, `${where}.actual_end`),
    original_expected_end: date(raw.original_expected_end, `${where}.original_expected_end`) ?? expected_end,
    required_by: date(raw.required_by, `${where}.required_by`),
  };
}

function parsePlan(value: unknown): PlanDocument {
  const raw = object(value, 'Plan');
  const keys = ['projects', 'tasks', 'people', 'assignments', 'unavailabilities', 'dependencies'];
  if (!keys.some((key) => key in raw)) throw new Error('Plan does not contain any plan collections.');
  const status = ['backlog', 'planned', 'in_progress', 'on_hold', 'completed'] as const;
  const priority = ['low', 'medium', 'high'] as const;
  const common = (r: RecordValue, where: string) => ({
    id: text(r.id, `${where}.id`),
    name: text(r.name, `${where}.name`),
    description: text(r.description, `${where}.description`, ''),
    notes: text(r.notes, `${where}.notes`, ''),
    sort_order: number(r.sort_order, `${where}.sort_order`, 0, -1000000000, 1000000000),
    percent_complete: number(r.percent_complete, `${where}.percent_complete`, 0, 0, 100),
    status: choice(r.status, `${where}.status`, status, 'planned'),
    priority: choice(r.priority, `${where}.priority`, priority, 'medium'),
    ...dates(r, where),
  });
  const projects = items(raw, 'projects').map((r, i) => {
    const where = `projects[${i}]`;
    if (r.auto_progress !== undefined && typeof r.auto_progress !== 'boolean') throw new Error(`${where}.auto_progress must be a boolean.`);
    if (r.archived !== undefined && typeof r.archived !== 'boolean') throw new Error(`${where}.archived must be a boolean.`);
    return {
      ...common(r, where),
      estimated_days: r.estimated_days === null ? null : number(r.estimated_days, `${where}.estimated_days`, 10, 1, 500),
      auto_progress: r.auto_progress !== false,
      archived: r.archived === true,
      color: text(r.color, `${where}.color`, '#3b82f6'),
    };
  });
  const tasks = items(raw, 'tasks').map((r, i) => ({
    ...common(r, `tasks[${i}]`),
    project_id: text(r.project_id, `tasks[${i}].project_id`),
  }));
  const people = items(raw, 'people').map((r, i) => ({
    id: text(r.id, `people[${i}].id`),
    name: text(r.name, `people[${i}].name`),
    sort_order: number(r.sort_order, `people[${i}].sort_order`, 0, -1000000000, 1000000000),
  }));
  const assignments = items(raw, 'assignments').map((r, i) => {
    const where = `assignments[${i}]`;
    const start_date = date(r.start_date, `${where}.start_date`);
    const end_date = date(r.end_date, `${where}.end_date`);
    if (start_date && end_date && end_date < start_date) throw new Error(`${where} has reversed dates.`);
    const person_id = optionalText(r.person_id, `${where}.person_id`);
    const placeholder_label = optionalText(r.placeholder_label, `${where}.placeholder_label`);
    if (!person_id && !placeholder_label) throw new Error(`${where} must have a person or placeholder.`);
    return {
      id: text(r.id, `${where}.id`), person_id, placeholder_label,
      project_id: text(r.project_id, `${where}.project_id`),
      task_id: optionalText(r.task_id, `${where}.task_id`),
      allocation_pct: r.allocation_pct == null ? null : number(r.allocation_pct, `${where}.allocation_pct`, 100, 1, 200),
      start_date, end_date,
    };
  });
  const unavailabilities = items(raw, 'unavailabilities').map((r, i) => {
    const where = `unavailabilities[${i}]`;
    const start_date = date(r.start_date, `${where}.start_date`);
    const end_date = date(r.end_date, `${where}.end_date`);
    if (!start_date || !end_date || end_date < start_date) throw new Error(`${where} must have valid start and end dates.`);
    return {
      id: text(r.id, `${where}.id`), person_id: text(r.person_id, `${where}.person_id`),
      start_date, end_date, reason: text(r.reason, `${where}.reason`, 'Annual Leave'),
      allocation_pct: number(r.allocation_pct, `${where}.allocation_pct`, 100, 1, 100),
    };
  });
  const dependencies = items(raw, 'dependencies').map((r, i) => {
    const where = `dependencies[${i}]`;
    return {
      id: text(r.id, `${where}.id`),
      from_type: choice(r.from_type, `${where}.from_type`, ['project', 'task'] as const, 'project'),
      from_id: text(r.from_id, `${where}.from_id`),
      to_type: choice(r.to_type, `${where}.to_type`, ['project', 'task'] as const, 'project'),
      to_id: text(r.to_id, `${where}.to_id`),
    };
  });
  const projectIds = new Set(projects.map((p) => p.id));
  const personIds = new Set(people.map((p) => p.id));
  const tasksById = new Map(tasks.map((t) => [t.id, t]));
  for (const [name, list] of Object.entries({ projects, tasks, people, assignments, unavailabilities, dependencies })) {
    if (new Set(list.map((item) => item.id)).size !== list.length) throw new Error(`${name} contains duplicate IDs.`);
  }
  for (const task of tasks) if (!projectIds.has(task.project_id)) throw new Error(`Task ${task.id} references an unknown project.`);
  for (const a of assignments) {
    if (!projectIds.has(a.project_id) || (a.person_id && !personIds.has(a.person_id)) ||
        (a.task_id && tasksById.get(a.task_id)?.project_id !== a.project_id)) {
      throw new Error(`Assignment ${a.id} references an unknown or mismatched item.`);
    }
  }
  for (const u of unavailabilities) if (!personIds.has(u.person_id)) throw new Error(`Unavailability ${u.id} references an unknown person.`);
  for (const d of dependencies) {
    if (!(d.from_type === 'project' ? projectIds : tasksById).has(d.from_id) ||
        !(d.to_type === 'project' ? projectIds : tasksById).has(d.to_id)) {
      throw new Error(`Dependency ${d.id} references an unknown item.`);
    }
  }
  return { projects, tasks, people, assignments, unavailabilities, dependencies };
}

export function parseExport(value: unknown): VisualiserExport {
  const raw = object(value, 'JSON');
  if (raw.schema_version !== undefined && raw.schema_version !== 1 && raw.schema_version !== 2) {
    throw new Error('Unsupported export schema version. Export the plan again with a supported version.');
  }
  const plan = parsePlan(raw.plan === undefined ? raw : raw.plan);
  const checkpointValues = raw.checkpoints ?? [];
  if (!Array.isArray(checkpointValues)) throw new Error('checkpoints must be an array.');
  const checkpoints = checkpointValues.map((value, i) => {
    const checkpoint = object(value, `checkpoints[${i}]`);
    return {
      label: text(checkpoint.label, `checkpoints[${i}].label`),
      createdAt: text(checkpoint.created_at, `checkpoints[${i}].created_at`),
      createdBy: text(checkpoint.created_by, `checkpoints[${i}].created_by`, 'Local User'),
      kind: text(checkpoint.kind, `checkpoints[${i}].kind`, 'manual'),
      note: text(checkpoint.note, `checkpoints[${i}].note`, ''),
      plan: parsePlan(checkpoint.plan),
    };
  });
  return { plan, checkpoints };
}
