import { fromEditor, parseProject, toEditor, type EditorState } from '@dbs/project-schema';
import { directionOf, otherLocale, type Locale } from '@dbs/shared';
import * as Blockly from 'blockly/core';
import * as arMessages from 'blockly/msg/ar';
import * as enMessages from 'blockly/msg/en';
import { useEffect, useRef, useState } from 'react';
import { defineBlocks, toolbox } from './blocks';

const text = {
  ar: {
    switchTo: 'English',
    save: 'حفظ',
    open: 'فتح',
    undo: 'تراجع',
    redo: 'إعادة',
    search: 'ابحث عن قطعة',
    note: 'نموذج أولي: لا يولد بوتاً بعد.',
  },
  en: {
    switchTo: 'العربية',
    save: 'Save',
    open: 'Open',
    undo: 'Undo',
    redo: 'Redo',
    search: 'Search blocks',
    note: 'Prototype: it does not generate a bot yet.',
  },
};

export function App() {
  const [locale, setLocale] = useState<Locale>('ar');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const workspace = useRef<Blockly.WorkspaceSvg | null>(null);
  const kept = useRef<EditorState>({});
  const t = text[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
    const messages = locale === 'ar' ? arMessages : enMessages;
    Blockly.setLocale(messages as unknown as Record<string, string>);
    defineBlocks(locale);
    const ws = Blockly.inject(host.current!, {
      toolbox: toolbox(locale, ''),
      rtl: locale === 'ar',
      renderer: 'zelos',
      horizontalLayout: true,
      toolboxPosition: 'end',
      trashcan: true,
      zoom: { controls: true, wheel: true, pinch: true, startScale: 0.8 },
      move: { scrollbars: true, drag: true, wheel: true },
    });
    Blockly.serialization.workspaces.load(kept.current, ws);
    ws.clearUndo();
    workspace.current = ws;
    const observer = new ResizeObserver(() => Blockly.svgResize(ws));
    observer.observe(host.current!);
    return () => {
      kept.current = Blockly.serialization.workspaces.save(ws) as EditorState;
      observer.disconnect();
      ws.dispose();
    };
  }, [locale]);

  useEffect(() => {
    workspace.current?.updateToolbox(toolbox(locale, query));
  }, [locale, query]);

  function save() {
    const ws = workspace.current!;
    const project = fromEditor(Blockly.serialization.workspaces.save(ws) as EditorState);
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bot-project.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function open(file: File) {
    try {
      const state = toEditor(parseProject(await file.text()));
      const ws = workspace.current!;
      Blockly.serialization.workspaces.load(state, ws);
      ws.clearUndo();
      setError('');
    } catch {
      setError(locale === 'ar' ? 'تعذر فتح الملف: تالف أو غير مدعوم.' : 'Cannot open this file.');
    }
  }

  return (
    <main>
      <header>
        <button onClick={save}>{t.save}</button>
        <label className="button">
          {t.open}
          <input
            type="file"
            accept=".json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void open(file);
              e.target.value = '';
            }}
          />
        </label>
        <button onClick={() => workspace.current?.undo(false)}>{t.undo}</button>
        <button onClick={() => workspace.current?.undo(true)}>{t.redo}</button>
        <button onClick={() => setLocale(otherLocale(locale))}>{t.switchTo}</button>
        <input
          type="search"
          placeholder={t.search}
          aria-label={t.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </header>
      <p role="status">{error || t.note}</p>
      <div className="workspace" ref={host} />
    </main>
  );
}
