import { registry, type Message, type Slot } from '@dbs/block-registry';
import { z } from 'zod';

export const FORMAT_VERSION = 2;
export type { Slot };

const id = z.string().min(1);
const bag = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));
const schema = z.object({
  formatVersion: z.literal(FORMAT_VERSION),
  metadata: z.object({ name: z.string().min(1).max(100) }),
  bot: z.object({ intents: z.array(z.string()) }),
  nodes: z.array(
    z.object({
      id,
      type: z.string(),
      version: z.number().int(),
      fields: z.record(z.string(), z.union([z.string(), z.number()])),
      x: z.number().optional(),
      y: z.number().optional(),
    }),
  ),
  connections: z.array(z.object({ from: id, to: id, slot: z.enum(['next', 'then', 'else']) })),
  variables: z.array(
    z.object({
      id,
      name: z.string().min(1),
      scope: z.enum(['flow', 'global', 'guild', 'member']),
      valueType: z.enum(['string', 'number', 'boolean']),
      initial: z.union([z.string(), z.number(), z.boolean()]),
    }),
  ),
  functions: z.array(z.object({ id, name: z.string().min(1), entry: id })),
  systems: z.array(z.object({ id, type: z.string(), version: z.number().int(), config: bag })),
  integrations: z.array(z.object({ id, type: z.string(), name: z.string(), config: bag })),
});
export type Project = z.infer<typeof schema>;
export type ProjectNode = Project['nodes'][number];
export type Fields = ProjectNode['fields'];

export const emptyProject = (): Project => ({
  formatVersion: FORMAT_VERSION,
  metadata: { name: 'bot' },
  bot: { intents: [] },
  nodes: [],
  connections: [],
  variables: [],
  functions: [],
  systems: [],
  integrations: [],
});

// شكل الحالة التي يقرأها ويكتبها المحرر
export interface EditorBlock {
  id?: string;
  type: string;
  x?: number;
  y?: number;
  collapsed?: boolean;
  fields?: Fields;
  inputs?: { THEN?: { block?: EditorBlock }; ELSE?: { block?: EditorBlock } };
  next?: { block?: EditorBlock };
}
export interface EditorState {
  blocks?: { languageVersion: number; blocks: EditorBlock[] };
}

export function fromEditor(state: EditorState, base: Project = emptyProject()): Project {
  const project: Project = { ...base, nodes: [], connections: [] };
  const intents = new Set<string>();
  const visit = (block: EditorBlock): string => {
    const { id, type, x, y } = block;
    const definition = registry.get(type);
    if (!id || !definition) throw new Error(`قطعة غير معروفة: ${type}`);
    definition.intents.forEach((i) => intents.add(i));
    const node: ProjectNode = {
      id,
      type,
      version: definition.version,
      fields: { ...block.fields },
    };
    if (x !== undefined) node.x = x;
    if (y !== undefined) node.y = y;
    project.nodes.push(node);
    const children = [
      ['then', block.inputs?.THEN?.block],
      ['else', block.inputs?.ELSE?.block],
      ['next', block.next?.block],
    ] as const;
    for (const [slot, child] of children) {
      if (child) project.connections.push({ from: id, to: visit(child), slot });
    }
    return id;
  };
  state.blocks?.blocks.forEach(visit);
  project.bot = { intents: [...intents] };
  return project;
}

export function toEditor(project: Project): EditorState {
  const blocks = new Map<string, EditorBlock>(
    project.nodes.map((n) => {
      const block: EditorBlock = { id: n.id, type: n.type, fields: { ...n.fields } };
      if (n.x !== undefined) block.x = n.x;
      if (n.y !== undefined) block.y = n.y;
      return [n.id, block];
    }),
  );
  const children = new Set<string>();
  for (const { from, to, slot } of project.connections) {
    const parent = blocks.get(from);
    const child = blocks.get(to);
    if (!parent || !child) throw new Error('اتصال يشير إلى قطعة غير موجودة');
    if (slot === 'next') parent.next = { block: child };
    else parent.inputs = { ...parent.inputs, [slot.toUpperCase()]: { block: child } };
    children.add(to);
  }
  const roots = [...blocks.values()].filter((b) => !children.has(b.id as string));
  return { blocks: { languageVersion: 0, blocks: roots } };
}

export interface ProjectError {
  code: 'json' | 'version' | 'shape' | 'block' | 'field' | 'connection' | 'reference' | 'secret';
  path: string;
  message: Message;
}
export type ParseResult = { ok: true; project: Project } | { ok: false; errors: ProjectError[] };

const messages: Record<ProjectError['code'], Message> = {
  json: { ar: 'الملف ليس JSON صالحاً', en: 'The file is not valid JSON' },
  version: { ar: 'إصدار المشروع غير مدعوم', en: 'Unsupported project version' },
  shape: { ar: 'بيانات المشروع ناقصة أو خاطئة', en: 'Project data is missing or wrong' },
  block: { ar: 'قطعة أو إصدار غير مدعوم', en: 'Unsupported block or version' },
  field: { ar: 'قيمة غير صحيحة في قطعة', en: 'A block has an invalid value' },
  connection: { ar: 'اتصال غير مسموح بين القطع', en: 'These blocks cannot be connected' },
  reference: { ar: 'معرّف مكرر أو مفقود', en: 'Duplicate or missing id' },
  secret: { ar: 'لا تحفظ الأسرار داخل المشروع', en: 'Do not store secrets in the project' },
};
const error = (code: ProjectError['code'], path = ''): ProjectError => ({
  code,
  path,
  message: messages[code],
});

// كل ترحيل يرفع الإصدار درجة واحدة
const migrations: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {
  1: (old) => ({
    ...emptyProject(),
    ...old,
    formatVersion: 2,
    bot: {
      intents:
        Array.isArray(old.nodes) && old.nodes.some((n) => n?.type === 'event_member_join')
          ? ['GuildMembers']
          : [],
    },
    nodes: Array.isArray(old.nodes) ? old.nodes.map((n) => ({ ...n, version: 1 })) : old.nodes,
  }),
};

export function parseProject(json: string): ParseResult {
  const fail = (...errors: ProjectError[]): ParseResult => ({ ok: false, errors });
  let data: Record<string, unknown>;
  try {
    data = Object(JSON.parse(json)) as Record<string, unknown>;
    for (let step; (step = migrations[data.formatVersion as number]);) data = step(data);
  } catch {
    return fail(error('json'));
  }
  if (data.formatVersion !== FORMAT_VERSION) return fail(error('version'));
  const result = schema.safeParse(data);
  if (!result.success)
    return fail(...result.error.issues.map((i) => error('shape', i.path.join('.'))));
  const project = result.data;
  const errors: ProjectError[] = [];

  const types = new Map<string, string>();
  for (const node of project.nodes) {
    const definition = registry.get(node.type);
    if (types.has(node.id)) errors.push(error('reference', node.id));
    types.set(node.id, node.type);
    if (!definition || definition.version !== node.version) {
      errors.push(error('block', node.id));
      continue;
    }
    const names = new Set([...Object.keys(definition.fields), ...Object.keys(node.fields)]);
    for (const name of names) {
      // الحقل الغائب يأخذ القيمة الافتراضية في المحرر
      const value = node.fields[name];
      const valid = value === undefined || definition.fields[name]?.schema.safeParse(value).success;
      if (!valid) errors.push(error('field', `${node.id}.${name}`));
    }
  }

  const parentOf = new Map<string, string>();
  const usedSlots = new Set<string>();
  for (const { from, to, slot } of project.connections) {
    const key = JSON.stringify([from, slot]);
    let cycle = false;
    for (let at: string | undefined = from; at && !cycle; at = parentOf.get(at)) cycle = at === to;
    const allowed = registry.canConnect(types.get(from) ?? '', slot, types.get(to) ?? '');
    if (!allowed || cycle || parentOf.has(to) || usedSlots.has(key)) {
      errors.push(error('connection', `${from}>${to}`));
      continue;
    }
    usedSlots.add(key);
    parentOf.set(to, from);
  }

  for (const list of [
    project.variables,
    project.functions,
    project.systems,
    project.integrations,
  ]) {
    if (new Set(list.map((item) => item.id)).size !== list.length) errors.push(error('reference'));
  }
  for (const f of project.functions) if (!types.has(f.entry)) errors.push(error('reference', f.id));
  for (const item of [...project.systems, ...project.integrations]) {
    if (Object.keys(item.config).some((k) => /token|secret|password|api_?key/i.test(k)))
      errors.push(error('secret', item.id));
  }
  return errors.length ? fail(...errors) : { ok: true, project };
}
