import { useState, type ChangeEvent } from 'react';
import { BarChart3, GanttChart, LayoutDashboard, List, Table2, Users, X } from 'lucide-react';
import { resolveAssignmentWindow } from '../engine/capacity';
import { PlanProvider, usePlan } from '../store/PlanContext';
import type { PlanDocument } from '../types/plan';
import { CapacityView } from '../views/CapacityView';
import { DashboardView } from '../views/DashboardView';
import { PeopleTimelineView } from '../views/PeopleTimelineView';
import { ProjectTableView } from '../views/ProjectTableView';
import { ProjectTimelineView } from '../views/ProjectTimelineView';
import { parseExport, type VisualiserExport } from './parseExport';

const views = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'timeline', label: 'Project Timeline', icon: GanttChart },
  { id: 'people', label: 'People Timeline', icon: Users },
  { id: 'capacity', label: 'Resource Capacity', icon: BarChart3 },
  { id: 'table', label: 'Project Table', icon: Table2 },
  { id: 'details', label: 'Plan Details', icon: List },
] as const;

function Workspace({ plan }: { plan: PlanDocument }) {
  const { activeView, setActiveView, selectedEntity, setSelectedEntity, setSelectedAssignmentId } = usePlan();
  const [details, setDetails] = useState(false);
  return (
    <>
      <nav aria-label="Plan views" className="shrink-0 flex gap-1 overflow-x-auto border-b p-2"
        style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-surface)' }}>
        {views.map(({ id, label, icon: Icon }) => {
          const active = id === 'details' ? details : !details && activeView === id;
          return <button key={id} type="button" onClick={() => {
            setDetails(id === 'details');
            setSelectedEntity(null);
            setSelectedAssignmentId(null);
            if (id !== 'details') setActiveView(id);
          }} aria-current={active ? 'page' : undefined}
            className={`shrink-0 flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium cursor-pointer ${active ? 'bg-blue-600 text-white' : 'hover:bg-slate-500/10'}`}>
            <Icon className="w-4 h-4" aria-hidden="true" />{label}</button>;
        })}
      </nav>
      {details ? <Details plan={plan} /> : (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {activeView === 'dashboard' && <DashboardView />}
          {activeView === 'timeline' && <ProjectTimelineView />}
          {activeView === 'people' && <PeopleTimelineView />}
          {activeView === 'capacity' && <CapacityView />}
          {activeView === 'table' && <ProjectTableView />}
          </div>
          {selectedEntity && (activeView === 'timeline' || activeView === 'people') && <AllocationInspector plan={plan} />}
        </div>
      )}
    </>
  );
}

function AllocationInspector({ plan }: { plan: PlanDocument }) {
  const { selectedEntity, setSelectedEntity, selectedAssignmentId, setSelectedAssignmentId } = usePlan();
  if (!selectedEntity) return null;
  const project = plan.projects.find((item) => item.id === selectedEntity.projectId);
  const selectedTask = selectedEntity.type === 'task' ? plan.tasks.find((item) => item.id === selectedEntity.id) : undefined;
  const assignments = plan.assignments.filter((item) =>
    item.project_id === selectedEntity.projectId &&
    (!selectedAssignmentId || item.id === selectedAssignmentId) &&
    (selectedAssignmentId || selectedEntity.type === 'project' || item.task_id === selectedEntity.id),
  );
  return (
    <aside aria-label="Allocation details" className="w-full lg:w-88 max-h-[45%] lg:max-h-none shrink-0 border-t lg:border-t-0 lg:border-l p-4 overflow-y-auto space-y-3 text-sm"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}>
      <div className="flex justify-between gap-2">
        <div><h2 className="font-semibold">Allocation details</h2>
          <p style={{ color: 'var(--text-secondary)' }}>{project?.name}{selectedTask && ` · ${selectedTask.name}`}</p></div>
        <button type="button" aria-label="Close allocation details" onClick={() => { setSelectedEntity(null); setSelectedAssignmentId(null); }}
          className="p-1 rounded hover:bg-slate-500/10 cursor-pointer"><X className="w-4 h-4" aria-hidden="true" /></button>
      </div>
      {assignments.length === 0 && <p style={{ color: 'var(--text-secondary)' }}>No assignments for this {selectedEntity.type}.</p>}
      {assignments.map((assignment) => {
        const person = plan.people.find((item) => item.id === assignment.person_id);
        const task = plan.tasks.find((item) => item.id === assignment.task_id);
        const window = resolveAssignmentWindow(assignment, project, task);
        return <div key={assignment.id} className="rounded-lg border p-3 space-y-1" style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-subtle)' }}>
          <p className="font-semibold">{person?.name ?? `${assignment.placeholder_label || 'Unassigned'} (TBD)`}</p>
          <p>{task ? `Phase: ${task.name}` : 'Whole project'}</p>
          <p>Allocation: <strong>{assignment.allocation_pct ?? 100}%</strong>{assignment.allocation_pct == null && ' (default)'}</p>
          <p>{window ? `${window.start} to ${window.end}` : 'Dates not scheduled'}</p>
        </div>;
      })}
    </aside>
  );
}

function Fields({ data }: { data: object }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2 text-sm">
      {Object.entries(data).map(([key, value]) => (
        <div key={key} className="min-w-0">
          <dt className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>{key.replaceAll('_', ' ')}</dt>
          <dd className="whitespace-pre-wrap break-words">{value === null || value === '' ? '—' : String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Details({ plan }: { plan: PlanDocument }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const filtered = plan.projects.filter((project) =>
    !q || project.name.toLowerCase().includes(q) ||
    plan.tasks.some((task) => task.project_id === project.id && task.name.toLowerCase().includes(q)),
  );
  const people = new Map(plan.people.map((p) => [p.id, p.name]));
  const projects = new Map(plan.projects.map((p) => [p.id, p.name]));
  const tasks = new Map(plan.tasks.map((t) => [t.id, t.name]));
  const name = (type: 'project' | 'task', id: string) => (type === 'project' ? projects : tasks).get(id) ?? id;
  return (
    <div className="flex-1 overflow-auto p-5 space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Plan details</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Includes unscheduled and archived projects. Expand an item to see its details.</p>
        <input aria-label="Search projects and tasks" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search projects or tasks" className="mt-3 w-full max-w-sm rounded-lg border px-3 py-2 text-sm"
          style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-surface)' }} />
      </div>
      <section>
        <h3 className="font-semibold mb-2">Projects ({filtered.length})</h3>
        {filtered.length === 0 && <p className="text-sm">No matching projects.</p>}
        <div className="space-y-2">
          {filtered.map((project) => (
            <details key={project.id} className="rounded-lg border p-3" style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-surface)' }}>
              <summary className="cursor-pointer font-medium">{project.name}{project.archived ? ' (archived)' : ''} · {project.status.replaceAll('_', ' ')}</summary>
              <div className="mt-3 space-y-4">
                <Fields data={project} />
                <div><h4 className="font-semibold text-sm mb-2">Tasks</h4>
                  {plan.tasks.filter((t) => t.project_id === project.id).map((task) => (
                    <details key={task.id} className="border-t py-2" style={{ borderColor: 'var(--border-default)' }}>
                      <summary className="cursor-pointer text-sm">{task.name}</summary><div className="pt-2"><Fields data={task} /></div>
                    </details>
                  ))}
                </div>
                <div><h4 className="font-semibold text-sm mb-2">Assignments</h4>
                  {plan.assignments.filter((a) => a.project_id === project.id).map((assignment) => (
                    <div key={assignment.id} className="border-t py-2" style={{ borderColor: 'var(--border-default)' }}>
                      <Fields data={{ ...assignment, person: assignment.person_id ? people.get(assignment.person_id) : assignment.placeholder_label, task: assignment.task_id ? tasks.get(assignment.task_id) : 'Whole project' }} />
                    </div>
                  ))}
                </div>
              </div>
            </details>
          ))}
        </div>
      </section>
      <section><h3 className="font-semibold mb-2">People and unavailability ({plan.people.length})</h3>
        <div className="space-y-2">{plan.people.map((person) => (
          <details key={person.id} className="rounded-lg border p-3" style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-surface)' }}>
            <summary className="cursor-pointer font-medium">{person.name}</summary>
            <div className="mt-3 space-y-3"><Fields data={person} />
              {plan.unavailabilities.filter((u) => u.person_id === person.id).map((u) => <Fields key={u.id} data={u} />)}
            </div>
          </details>
        ))}</div>
      </section>
      <section><h3 className="font-semibold mb-2">Dependencies ({plan.dependencies.length})</h3>
        <ul className="space-y-1 text-sm">{plan.dependencies.map((d) => (
          <li key={d.id}>{name(d.from_type, d.from_id)} ({d.from_type}) → {name(d.to_type, d.to_id)} ({d.to_type})</li>
        ))}</ul>
      </section>
    </div>
  );
}

export default function Visualiser() {
  const [loaded, setLoaded] = useState<VisualiserExport | null>(null);
  const [filename, setFilename] = useState('');
  const [error, setError] = useState('');
  const [selection, setSelection] = useState('current');
  const [generation, setGeneration] = useState(0);
  const checkpoint = loaded && selection !== 'current' ? loaded.checkpoints[Number(selection)] : undefined;
  const plan = checkpoint?.plan ?? loaded?.plan;

  const loadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const result = parseExport(parsed);
      setLoaded(result);
      setFilename(file.name);
      setSelection('current');
      setGeneration((n) => n + 1);
      setError('');
    } catch (err) {
      setError(`Could not load this file: ${err instanceof Error ? err.message : 'Invalid JSON.'}`);
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b"
        style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-surface)' }}>
        <div><h1 className="text-base font-semibold">Project &amp; Resource Plan</h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Standalone read-only visualiser {filename && `· ${filename}`}</p></div>
        <div className="flex flex-wrap gap-2 items-center">
          {loaded && loaded.checkpoints.length > 0 && <label className="text-sm">Plan: <select value={selection} onChange={(e) => setSelection(e.target.value)}
            className="rounded-md border p-2" style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-surface)' }}>
            <option value="current">Current export</option>
            {loaded.checkpoints.map((c, i) => <option key={i} value={String(i)}>{c.label} · {c.createdAt}</option>)}
          </select></label>}
          <label className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer">
            {loaded ? 'Open another JSON' : 'Open plan JSON'}
            <input type="file" accept=".json,application/json" onChange={loadFile} className="sr-only" />
          </label>
        </div>
      </header>
      {error && <div role="alert" className="px-5 py-3 bg-red-100 text-red-800 text-sm">{error}</div>}
      {checkpoint && <div className="shrink-0 px-5 py-2 text-xs border-b" style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-subtle)' }}>
        Viewing checkpoint: {checkpoint.label} · {checkpoint.kind.replaceAll('_', ' ')} · {checkpoint.createdBy} · {checkpoint.createdAt}
        {checkpoint.note && <span className="whitespace-pre-wrap"> · {checkpoint.note}</span>}
      </div>}
      {!plan ? (
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="text-center max-w-lg"><h2 className="text-xl font-semibold">Open a plan export</h2>
            <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>Choose a JSON export from the planner. The file stays in this browser and cannot be edited or saved by this visualiser.</p></div>
        </main>
      ) : (
        <>
          <PlanProvider key={`${generation}-${selection}`} standalonePlan={plan}>
            <Workspace plan={plan} />
          </PlanProvider>
        </>
      )}
    </div>
  );
}
