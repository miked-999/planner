import type {
  BackupInfo,
  CheckpointDetail,
  CheckpointKind,
  CheckpointSummary,
  PlanDocument,
} from '../types/plan';

let planEtag: string | null = null;
let planWriteQueue: Promise<void> = Promise.resolve();

function enqueuePlanWrite<T>(operation: () => Promise<T>): Promise<T> {
  const write = planWriteQueue.then(operation);
  planWriteQueue = write.then(
    () => undefined,
    () => undefined,
  );
  return write;
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      detail = data.detail || JSON.stringify(data);
    } catch {
      detail = await res.text();
    }
    throw new Error(detail);
  }
  const etag = res.headers.get('ETag');
  if (etag) planEtag = etag;
  return res.json() as Promise<T>;
}

export const api = {
  getPlan(): Promise<PlanDocument> {
    return fetch('/api/plan').then((r) => handleJson<PlanDocument>(r));
  },

  savePlan(plan: PlanDocument): Promise<PlanDocument> {
    return enqueuePlanWrite(async () => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (planEtag) headers['If-Match'] = planEtag;
      const response = await fetch('/api/plan', {
        method: 'PUT',
        headers,
        body: JSON.stringify(plan),
      });
      return handleJson<PlanDocument>(response);
    });
  },

  seedSamplePlan(): Promise<PlanDocument> {
    return enqueuePlanWrite(() =>
      fetch('/api/plan/seed', { method: 'POST' }).then((r) =>
        handleJson<PlanDocument>(r),
      ),
    );
  },

  clearPlan(): Promise<PlanDocument> {
    return enqueuePlanWrite(() =>
      fetch('/api/plan/clear', { method: 'POST' }).then((r) =>
        handleJson<PlanDocument>(r),
      ),
    );
  },

  importJson(payload: unknown): Promise<PlanDocument> {
    return enqueuePlanWrite(() =>
      fetch('/api/import/json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => handleJson<PlanDocument>(r)),
    );
  },

  importProjectsCsv(
    csvText: string,
    mode: 'merge' | 'replace',
  ): Promise<{ imported_count: number; created_people: string[]; plan: PlanDocument }> {
    return enqueuePlanWrite(() =>
      fetch('/api/import/csv/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv_text: csvText, mode }),
      }).then((r) =>
        handleJson<{ imported_count: number; created_people: string[]; plan: PlanDocument }>(r),
      ),
    );
  },

  listBackups(): Promise<BackupInfo[]> {
    return fetch('/api/backups').then((r) => handleJson<BackupInfo[]>(r));
  },

  createBackup(label: string): Promise<BackupInfo> {
    return fetch('/api/backups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    }).then((r) => handleJson<BackupInfo>(r));
  },

  restoreBackup(filename: string): Promise<PlanDocument> {
    return enqueuePlanWrite(() =>
      fetch(`/api/backups/${encodeURIComponent(filename)}/restore`, {
        method: 'POST',
      }).then((r) => handleJson<PlanDocument>(r)),
    );
  },

  deleteBackup(filename: string): Promise<void> {
    return fetch(`/api/backups/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    }).then((r) => {
      if (!r.ok) throw new Error('Failed to delete backup');
    });
  },

  listCheckpoints(): Promise<CheckpointSummary[]> {
    return fetch('/api/checkpoints').then((r) => handleJson<CheckpointSummary[]>(r));
  },

  getCheckpoint(checkpointId: string): Promise<CheckpointDetail> {
    return fetch(`/api/checkpoints/${encodeURIComponent(checkpointId)}`).then((r) =>
      handleJson<CheckpointDetail>(r),
    );
  },

  createCheckpoint(payload: {
    label: string;
    note?: string;
    kind?: CheckpointKind;
    plan?: PlanDocument;
  }): Promise<CheckpointSummary> {
    return fetch('/api/checkpoints', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then((r) => handleJson<CheckpointSummary>(r));
  },

  updateCheckpoint(
    checkpointId: string,
    payload: { label?: string; note?: string },
  ): Promise<CheckpointSummary> {
    return fetch(`/api/checkpoints/${encodeURIComponent(checkpointId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then((r) => handleJson<CheckpointSummary>(r));
  },

  restoreCheckpoint(checkpointId: string): Promise<PlanDocument> {
    return enqueuePlanWrite(() =>
      fetch(
        `/api/checkpoints/${encodeURIComponent(checkpointId)}/restore`,
        { method: 'POST' },
      ).then((r) => handleJson<PlanDocument>(r)),
    );
  },

  deleteCheckpoint(checkpointId: string): Promise<void> {
    return fetch(`/api/checkpoints/${encodeURIComponent(checkpointId)}`, {
      method: 'DELETE',
    }).then((r) => {
      if (!r.ok) throw new Error('Failed to delete checkpoint');
    });
  },
};
