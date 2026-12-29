export const FORMAT_VERSION = 1;

// الحقول المسموحة لكل قطعة وقيمها الافتراضية
export const BLOCKS = {
  event_member_join: {},
  action_send_message: { TEXT: 'أهلاً بك' },
  condition_member: { CHECK: 'NOT_BOT' },
  action_give_role: { ROLE: 'Member' },
  action_wait: { SECONDS: 5 },
} as const;

export type BlockType = keyof typeof BLOCKS;
export type Fields = Record<string, string | number>;
export type Slot = 'next' | 'then';
export interface ProjectNode {
  id: string;
  type: BlockType;
  fields: Fields;
  x?: number;
  y?: number;
}
export interface Connection {
  from: string;
  to: string;
  slot: Slot;
}
export interface Project {
  formatVersion: typeof FORMAT_VERSION;
  nodes: ProjectNode[];
  connections: Connection[];
}

// شكل الحالة التي يقرأها ويكتبها المحرر
export interface EditorBlock {
  id?: string;
  type: string;
  x?: number;
  y?: number;
  fields?: Fields;
  inputs?: { THEN?: { block?: EditorBlock } };
  next?: { block?: EditorBlock };
}
export interface EditorState {
  blocks?: { languageVersion: number; blocks: EditorBlock[] };
}

export function fromEditor(state: EditorState): Project {
  const project: Project = { formatVersion: FORMAT_VERSION, nodes: [], connections: [] };
  const visit = (block: EditorBlock): string => {
    const { id, type, x, y } = block;
    if (!id || !(type in BLOCKS)) throw new Error(`قطعة غير معروفة: ${type}`);
    const node: ProjectNode = { id, type: type as BlockType, fields: { ...block.fields } };
    if (x !== undefined) node.x = x;
    if (y !== undefined) node.y = y;
    project.nodes.push(node);
    const children = [
      ['then', block.inputs?.THEN?.block],
      ['next', block.next?.block],
    ] as const;
    for (const [slot, child] of children) {
      if (child) project.connections.push({ from: id, to: visit(child), slot });
    }
    return id;
  };
  state.blocks?.blocks.forEach(visit);
  return project;
}

export function toEditor(project: Project): EditorState {
  const blocks = new Map<string, EditorBlock>(
    project.nodes.map(({ fields, ...node }) => [node.id, { ...node, fields: { ...fields } }]),
  );
  const children = new Set<string>();
  for (const { from, to, slot } of project.connections) {
    const parent = blocks.get(from);
    const child = blocks.get(to);
    if (!parent || !child) throw new Error('اتصال يشير إلى قطعة غير موجودة');
    if (slot === 'then') parent.inputs = { THEN: { block: child } };
    else parent.next = { block: child };
    children.add(to);
  }
  const roots = [...blocks.values()].filter((b) => !children.has(b.id as string));
  return { blocks: { languageVersion: 0, blocks: roots } };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseProject(json: string): Project {
  const fail = (): never => {
    throw new Error('ملف المشروع تالف أو غير مدعوم');
  };
  const data: unknown = JSON.parse(json);
  if (!isObject(data) || data.formatVersion !== FORMAT_VERSION) return fail();
  const { nodes, connections } = data;
  if (!Array.isArray(nodes) || !Array.isArray(connections)) return fail();

  const types = new Map<string, BlockType>();
  for (const n of nodes as unknown[]) {
    if (!isObject(n) || typeof n.id !== 'string' || typeof n.type !== 'string') return fail();
    if (!Object.hasOwn(BLOCKS, n.type) || types.has(n.id) || !isObject(n.fields)) return fail();
    const defaults: Fields = BLOCKS[n.type as BlockType];
    const fields = Object.entries(n.fields);
    if (fields.some(([k, v]) => !Object.hasOwn(defaults, k) || typeof v !== typeof defaults[k]))
      return fail();
    if ([n.x, n.y].some((v) => v !== undefined && typeof v !== 'number')) return fail();
    types.set(n.id, n.type as BlockType);
  }

  const parentOf = new Map<string, string>();
  const usedSlots = new Set<string>();
  for (const c of connections as unknown[]) {
    if (!isObject(c) || typeof c.from !== 'string' || typeof c.to !== 'string') return fail();
    const from = types.get(c.from);
    const to = types.get(c.to);
    const key = JSON.stringify([c.from, c.slot]);
    if (!from || !to || to === 'event_member_join' || parentOf.has(c.to)) return fail();
    if (c.slot !== 'next' && !(c.slot === 'then' && from === 'condition_member')) return fail();
    if (usedSlots.has(key)) return fail();
    // منع الحلقات
    for (let id: string | undefined = c.from; id; id = parentOf.get(id)) {
      if (id === c.to) return fail();
    }
    usedSlots.add(key);
    parentOf.set(c.to, c.from);
  }
  return data as unknown as Project;
}
