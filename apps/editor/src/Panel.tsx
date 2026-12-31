import { registry } from '@dbs/block-registry';
import type { Locale } from '@dbs/shared';
import * as Blockly from 'blockly/core';
import { fieldLabel } from './fieldLabels';

interface Props {
  block: Blockly.Block;
  locale: Locale;
  onClose: () => void;
}

export function Panel({ block, locale, onClose }: Props) {
  const ar = locale === 'ar';
  const fields = block.inputList
    .flatMap((input) => input.fieldRow)
    .filter((field) => field.name !== undefined);

  function duplicate() {
    const state = Blockly.serialization.blocks.save(block, {
      addNextBlocks: false,
      saveIds: false,
    });
    if (!state) return;
    const position = (block as Blockly.BlockSvg).getRelativeToSurfaceXY();
    Blockly.serialization.blocks.append(
      { ...state, x: position.x + 40, y: position.y + 40 },
      block.workspace,
      { recordUndo: true },
    );
  }

  return (
    <section className="panel" aria-label={ar ? 'إعدادات القطعة' : 'Block settings'}>
      <p>{registry.get(block.type)?.docs[locale]}</p>
      {fields.map((field) => {
        const name = field.name!;
        const value = String(field.getValue());
        const set = (next: string) => block.setFieldValue(next, name);
        return (
          <label key={`${block.id}-${name}`}>
            <span>{fieldLabel(name, locale)}</span>
            {field instanceof Blockly.FieldDropdown ? (
              <select value={value} onChange={(e) => set(e.target.value)}>
                {field.getOptions(false).map((option) => (
                  <option key={String(option[1])} value={String(option[1])}>
                    {String(option[0])}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={field instanceof Blockly.FieldNumber ? 'number' : 'text'}
                defaultValue={value}
                onBlur={(e) => set(e.target.value)}
              />
            )}
          </label>
        );
      })}
      <div>
        <button onClick={duplicate}>{ar ? 'نسخ' : 'Duplicate'}</button>
        <button onClick={() => block.dispose(true)}>{ar ? 'حذف' : 'Delete'}</button>
        <button onClick={onClose}>{ar ? 'إغلاق' : 'Close'}</button>
      </div>
    </section>
  );
}
