import { registry, type BlockDefinition, type Message } from '@dbs/block-registry';
import { emitters, type Emit } from '@dbs/compiler';

// الإضافة كود موثوق داخل المستودع، ولا تُحمَّل من ملف يرفعه المستخدم
export interface PluginBlock {
  definition: BlockDefinition;
  label: Message; // %1 و%2 بترتيب الحقول
  emit: Emit;
}
export interface Plugin {
  id: string;
  blocks: PluginBlock[];
}

const installed: PluginBlock[] = [];
export const pluginBlocks = (): readonly PluginBlock[] => installed;

export function installPlugin(plugin: Plugin): void {
  // يُفحص كل شيء قبل التسجيل حتى لا تبقى إضافة نصف مثبتة
  const seen = new Set<string>();
  for (const { definition, label } of plugin.blocks) {
    const { type } = definition;
    if (!type.startsWith(`${plugin.id}_`)) throw new Error(`Block must start with ${plugin.id}_`);
    if (registry.get(type) || seen.has(type)) throw new Error(`Duplicate block: ${type}`);
    if (definition.category === 'event') throw new Error('Plugin events are not supported yet');
    const count = Object.keys(definition.fields).length;
    for (const text of [label.ar, label.en]) {
      if ((text.match(/%\d/g)?.length ?? 0) !== count) throw new Error(`Bad label: ${type}`);
    }
    seen.add(type);
  }
  for (const block of plugin.blocks) {
    registry.register(block.definition);
    emitters[block.definition.type] = block.emit;
    installed.push(block);
  }
}
