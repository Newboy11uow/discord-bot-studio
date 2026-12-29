import {
  economySystem,
  giveawaySystem,
  loggingSystem,
  moderationSystem,
  pollSystem,
  statsSystem,
  ticketSystem,
  verificationSystem,
  welcomeSystem,
  xpSystem,
} from '@dbs/systems';
import { compile } from '@dbs/compiler';
import { strToU8, zipSync } from 'fflate';
import {
  emptyProject,
  fromEditor,
  parseProject,
  toEditor,
  type EditorState,
} from '@dbs/project-schema';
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
    note: 'نموذج أولي: يصدّر القطع الحالية فقط.',
  },
  en: {
    switchTo: 'العربية',
    save: 'Save',
    open: 'Open',
    undo: 'Undo',
    redo: 'Redo',
    search: 'Search blocks',
    note: 'Prototype: exports the current blocks only.',
  },
};

const systems = [
  { build: welcomeSystem, ar: 'الترحيب', en: 'Welcome' },
  { build: loggingSystem, ar: 'السجلات', en: 'Logging' },
  { build: moderationSystem, ar: 'الإشراف', en: 'Moderation' },
  { build: ticketSystem, ar: 'التذاكر', en: 'Tickets' },
  { build: pollSystem, ar: 'الاقتراحات والتصويت', en: 'Suggestions and polls' },
  { build: xpSystem, ar: 'XP والمستويات', en: 'XP and levels' },
  { build: economySystem, ar: 'الاقتصاد', en: 'Economy' },
  { build: giveawaySystem, ar: 'المسابقات', en: 'Giveaways' },
  { build: statsSystem, ar: 'إحصاءات السيرفر', en: 'Server stats' },
  { build: verificationSystem, ar: 'التحقق', en: 'Verification' },
];

export function App() {
  const [locale, setLocale] = useState<Locale>('ar');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [database, setDatabase] = useState<'sqlite' | 'postgres'>('sqlite');
  const host = useRef<HTMLDivElement>(null);
  const workspace = useRef<Blockly.WorkspaceSvg | null>(null);
  const kept = useRef<EditorState>({});
  const current = useRef(emptyProject());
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
    const project = fromEditor(
      Blockly.serialization.workspaces.save(ws) as EditorState,
      current.current,
    );
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bot-project.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportZip() {
    const state = Blockly.serialization.workspaces.save(workspace.current!) as EditorState;
    const result = compile(fromEditor(state, current.current), { database });
    if (!result.ok) {
      setError(result.errors[0]!.message[locale]);
      return;
    }
    const zip = zipSync(
      Object.fromEntries(Object.entries(result.files).map(([p, c]) => [p, strToU8(c)])),
    );
    const url = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'my-discord-bot.zip';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setError('');
  }

  function addSystem(build: () => EditorState) {
    const ws = workspace.current!;
    const blocks = build().blocks?.blocks ?? [];
    if (blocks.some((b) => ws.getBlockById(b.id!))) {
      setError(locale === 'ar' ? 'هذا النظام مضاف مسبقاً.' : 'This system is already added.');
      return;
    }
    Blockly.Events.setGroup(true);
    for (const b of blocks) Blockly.serialization.blocks.append(b, ws, { recordUndo: true });
    Blockly.Events.setGroup(false);
    setError('');
  }

  async function open(file: File) {
    const result = parseProject(await file.text());
    if (!result.ok) {
      const [first] = result.errors;
      setError(`${first!.message[locale]} ${first!.path}`);
      return;
    }
    current.current = result.project;
    const ws = workspace.current!;
    Blockly.serialization.workspaces.load(toEditor(result.project), ws);
    ws.clearUndo();
    setError('');
  }

  return (
    <main>
      <header>
        <button onClick={save}>{t.save}</button>
        <button onClick={exportZip}>ZIP</button>
        <select
          className="button"
          aria-label={locale === 'ar' ? 'قاعدة البيانات' : 'Database'}
          value={database}
          onChange={(e) => setDatabase(e.target.value === 'postgres' ? 'postgres' : 'sqlite')}
        >
          <option value="sqlite">SQLite</option>
          <option value="postgres">PostgreSQL</option>
        </select>
        <select
          className="button"
          value=""
          aria-label={locale === 'ar' ? 'أضف نظاماً' : 'Add a system'}
          onChange={(e) => {
            const system = systems[Number(e.target.value)];
            if (system) addSystem(system.build);
          }}
        >
          <option value="" disabled>
            {locale === 'ar' ? '+ أضف نظاماً' : '+ Add a system'}
          </option>
          {systems.map((system, i) => (
            <option key={system.en} value={i}>
              {system[locale]}
            </option>
          ))}
        </select>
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
