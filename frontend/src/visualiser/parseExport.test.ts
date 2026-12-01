import { describe, expect, it } from 'vitest';
import { parseExport } from './parseExport';

const plan = {
  projects: [
    { id: 'p1', name: 'Scheduled', expected_start: '2026-01-05', expected_end: '2026-01-09' },
    { id: 'p2', name: 'Backlog', status: 'backlog', archived: true },
  ],
  tasks: [{ id: 't1', project_id: 'p1', name: 'Task' }],
  people: [{ id: 'u1', name: 'Person' }],
  assignments: [{ id: 'a1', project_id: 'p1', person_id: 'u1', task_id: 't1' }],
  unavailabilities: [{ id: 'l1', person_id: 'u1', start_date: '2026-01-07', end_date: '2026-01-08' }],
  dependencies: [{ id: 'd1', from_type: 'project', from_id: 'p2', to_type: 'task', to_id: 't1' }],
};

describe('standalone JSON export parsing', () => {
  it('loads current exports and their checkpoint plans without mutating input', () => {
    const raw = { schema_version: 2, plan, checkpoints: [{ label: 'Baseline', created_at: '2026-01-01', plan }] };
    const before = JSON.stringify(raw);
    const result = parseExport(raw);
    expect(result.plan.projects).toHaveLength(2);
    expect(result.plan.projects[1].archived).toBe(true);
    expect(result.checkpoints[0].plan.tasks[0].name).toBe('Task');
    expect(JSON.stringify(raw)).toBe(before);
  });

  it('accepts legacy bare plans and fills backend defaults', () => {
    const result = parseExport({ projects: [{ id: 'p', name: 'Legacy' }] });
    expect(result.plan.projects[0]).toMatchObject({ auto_progress: true, estimated_days: 10, status: 'planned' });
    expect(result.plan.dependencies).toEqual([]);
  });

  it('rejects invalid formats, unsupported versions and broken references', () => {
    expect(() => parseExport([])).toThrow('object');
    expect(() => parseExport({ something: [] })).toThrow('collections');
    expect(() => parseExport({ schema_version: 3, plan })).toThrow('schema version');
    expect(() => parseExport({ ...plan, tasks: [{ id: 't', name: 'Bad', project_id: 'missing' }] })).toThrow('unknown project');
    expect(() => parseExport({ ...plan, assignments: [{ id: 'a', project_id: 'p1', person_id: 'u1', task_id: 'missing' }] })).toThrow('mismatched');
    expect(() => parseExport({ ...plan, people: [plan.people[0], plan.people[0]] })).toThrow('duplicate');
  });

  it('rejects malformed or reversed dates before rendering', () => {
    expect(() => parseExport({ projects: [{ id: 'p', name: 'Bad', expected_start: '2026-02-31', expected_end: '2026-03-01' }] })).toThrow('valid YYYY-MM-DD');
    expect(() => parseExport({ projects: [{ id: 'p', name: 'Bad', expected_start: '2026-03-02', expected_end: '2026-03-01' }] })).toThrow('start and end');
    expect(() => parseExport({ ...plan, unavailabilities: [{ id: 'l', person_id: 'u1', start_date: '2026-01-08', end_date: '2026-01-07' }] })).toThrow('valid start and end');
  });

  it('rejects bad checkpoint data instead of silently omitting it', () => {
    expect(() => parseExport({ schema_version: 2, plan, checkpoints: [{ label: 'Broken', created_at: '2026-01-01', plan: null }] })).toThrow('Plan must be an object');
  });
});
