import { emptyProject, parseProject, type Project } from '@dbs/project-schema';

const KEY = 'dbs-project';

// canSave خاطئ يعني وجود نسخة محفوظة لا يمكن قراءتها، فلا نكتب فوقها
export function restore(): { project: Project; canSave: boolean } {
  try {
    const saved = localStorage.getItem(KEY);
    if (!saved) return { project: emptyProject(), canSave: true };
    const result = parseProject(saved);
    return result.ok
      ? { project: result.project, canSave: true }
      : { project: emptyProject(), canSave: false };
  } catch {
    return { project: emptyProject(), canSave: false };
  }
}

export function store(project: Project): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}
