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
import { fromEditor, parseProject, toEditor, type EditorState } from '@dbs/project-schema';
import { directionOf, otherLocale, type Locale } from '@dbs/shared';
import * as Blockly from 'blockly/core';
import * as arMessages from 'blockly/msg/ar';
import * as enMessages from 'blockly/msg/en';
import { useEffect, useRef, useState } from 'react';
import { defineBlocks, toolbox, type Category } from './blocks';
import { snap } from './sound';
import { Icon } from './Icon';
import { Guide } from './Guide';
import { Panel } from './Panel';
import { restore, store } from './storage';

const text = {
  ar: {
    switchTo: 'English',
    save: 'حفظ',
    open: 'فتح',
    undo: 'تراجع',
    redo: 'إعادة',
    search: 'ابحث عن قطعة',
  },
  en: {
    switchTo: 'العربية',
    save: 'Save',
    open: 'Open',
    undo: 'Undo',
    redo: 'Redo',
    search: 'Search blocks',
  },
};

const categories: { id: Category; ar: string; en: string }[] = [
  { id: 'all', ar: 'الكل', en: 'All' },
  { id: 'event', ar: 'متى', en: 'When' },
  { id: 'logic', ar: 'منطق', en: 'Logic' },
  { id: 'action', ar: 'افعل', en: 'Do' },
];

const systems = [
  { build: welcomeSystem, icon: '👋', ar: 'الترحيب', en: 'Welcome' },
  { build: loggingSystem, icon: '📋', ar: 'السجلات', en: 'Logging' },
  { build: moderationSystem, icon: '🛡️', ar: 'الإشراف', en: 'Moderation' },
  { build: ticketSystem, icon: '🎫', ar: 'التذاكر', en: 'Tickets' },
  { build: pollSystem, icon: '🗳️', ar: 'الاقتراحات والتصويت', en: 'Suggestions and polls' },
  { build: xpSystem, icon: '⭐', ar: 'XP والمستويات', en: 'XP and levels' },
  { build: economySystem, icon: '🪙', ar: 'الاقتصاد', en: 'Economy' },
  { build: giveawaySystem, icon: '🎁', ar: 'المسابقات', en: 'Giveaways' },
  { build: statsSystem, icon: '📊', ar: 'إحصاءات السيرفر', en: 'Server stats' },
  { build: verificationSystem, icon: '✅', ar: 'التحقق', en: 'Verification' },
];

export function App() {
  const [locale, setLocale] = useState<Locale>('ar');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [database, setDatabase] = useState<'sqlite' | 'postgres'>('sqlite');
  const host = useRef<HTMLDivElement>(null);
  const workspace = useRef<Blockly.WorkspaceSvg | null>(null);
  const [saved] = useState(restore);
  const kept = useRef<EditorState>(toEditor(saved.project));
  const current = useRef(saved.project);
  const [library, setLibrary] = useState(true);
  const [sheet, setSheet] = useState<'systems' | 'menu' | null>(null);
  const [searching, setSearching] = useState(false);
  const [category, setCategory] = useState<Category>('all');
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [guide, setGuide] = useState(() => {
    try {
      return !localStorage.getItem('dbs-guide-done');
    } catch {
      return true;
    }
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [, setRevision] = useState(0);
  const t = text[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
    const messages = locale === 'ar' ? arMessages : enMessages;
    Blockly.setLocale(messages as unknown as Record<string, string>);
    defineBlocks(locale);
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    Blockly.utils.colour.setHsvSaturation(0.68);
    Blockly.utils.colour.setHsvValue(0.82);
    const ws = Blockly.inject(host.current!, {
      toolbox: toolbox(locale, ''),
      rtl: locale === 'ar',
      renderer: 'zelos',
      theme: Blockly.Theme.defineTheme(dark ? 'studio-dark' : 'studio-light', {
        name: dark ? 'studio-dark' : 'studio-light',
        base: Blockly.Themes.Classic,
        fontStyle: { family: 'IBM Plex Sans Arabic, sans-serif', weight: '600', size: 11 },
        componentStyles: {
          workspaceBackgroundColour: dark ? '#0f1122' : '#eef0fa',
          flyoutBackgroundColour: dark ? '#181b31' : '#ffffff',
          flyoutOpacity: 0.97,
          scrollbarColour: '#6b7194',
          insertionMarkerColour: '#ffffff',
        },
      }),
      grid: { spacing: 24, length: 2, colour: dark ? '#2c3154' : '#c6cae4', snap: true },
      horizontalLayout: true,
      toolboxPosition: 'end',
      trashcan: true,
      zoom: { controls: true, wheel: true, pinch: true, startScale: 0.8 },
      move: { scrollbars: true, drag: true, wheel: true },
    });
    Blockly.serialization.workspaces.load(kept.current, ws);
    ws.clearUndo();
    workspace.current = ws;
    setRevision((n) => n + 1);
    ws.addChangeListener((event) => {
      if (event.type === Blockly.Events.SELECTED) {
        setSelected((event as Blockly.Events.Selected).newElementId ?? null);
      }
      if (event.isUiEvent) return;
      // اهتزاز خفيف عند تركيب قطعة
      if (
        event.type === Blockly.Events.BLOCK_MOVE &&
        (event as Blockly.Events.BlockMove).reason?.includes('connect')
      ) {
        navigator.vibrate?.(15);
        if (!mutedRef.current) snap();
      }
      setRevision((n) => n + 1);
      if (saved.canSave) {
        store(
          fromEditor(Blockly.serialization.workspaces.save(ws) as EditorState, current.current),
        );
      }
    });
    const observer = new ResizeObserver(() => Blockly.svgResize(ws));
    observer.observe(host.current!);
    return () => {
      kept.current = Blockly.serialization.workspaces.save(ws) as EditorState;
      observer.disconnect();
      ws.dispose();
    };
  }, [locale, saved]);

  useEffect(() => {
    workspace.current?.updateToolbox(toolbox(locale, query, category));
    workspace.current?.getFlyout()?.setVisible(library);
  }, [locale, query, library, category]);

  const block = selected ? workspace.current?.getBlockById(selected) : null;

  // المترجم نفسه يحدد الجاهزية، فلا تختلف عن نتيجة التصدير
  const ws = workspace.current;
  const check = ws
    ? compile(
        fromEditor(Blockly.serialization.workspaces.save(ws) as EditorState, current.current),
        { database },
      )
    : undefined;
  const issue = check && !check.ok ? check.errors[0] : undefined;
  const issueNode = issue && 'nodeId' in issue ? issue.nodeId : undefined;

  function closeGuide() {
    setGuide(false);
    try {
      localStorage.setItem('dbs-guide-done', '1');
    } catch {
      // التخزين غير متاح: يظهر الدليل في المرة القادمة
    }
  }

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

  const ar = locale === 'ar';
  const toggle = (name: 'systems' | 'menu') => setSheet(sheet === name ? null : name);

  return (
    <main>
      <header className="bar">
        <span className="logo" aria-hidden="true" />
        <div className="brand">
          <strong>Bot Studio</strong>
          <small>
            {saved.canSave
              ? ar
                ? 'يُحفظ تلقائياً'
                : 'Autosaved'
              : ar
                ? 'الحفظ متوقف'
                : 'Autosave off'}
          </small>
        </div>
        <button className="tool" aria-label={t.undo} onClick={() => workspace.current?.undo(false)}>
          <Icon name="undo" />
        </button>
        <button className="tool" aria-label={t.redo} onClick={() => workspace.current?.undo(true)}>
          <Icon name="redo" />
        </button>
        <button className="primary" onClick={exportZip}>
          <Icon name="export" />
          {ar ? 'تصدير' : 'Export'}
        </button>
      </header>

      <nav className="chips">
        <button
          className="tool"
          aria-label={t.search}
          aria-pressed={searching}
          onClick={() => {
            setSearching(!searching);
            setQuery('');
          }}
        >
          <Icon name="search" />
        </button>
        {searching ? (
          <input
            type="search"
            autoFocus
            placeholder={t.search}
            aria-label={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : (
          categories.map((item) => (
            <button
              key={item.id}
              className={`chip ${item.id}`}
              aria-pressed={category === item.id}
              onClick={() => {
                setCategory(item.id);
                setLibrary(true);
              }}
            >
              {item[locale]}
            </button>
          ))
        )}
      </nav>

      <div className="stage">
        <div className="workspace" ref={host} />
        {check && (
          <button
            className={`status ${check.ok ? 'ready' : 'warn'}`}
            disabled={!issueNode}
            onClick={() => {
              workspace.current?.centerOnBlock(issueNode!);
              workspace.current?.highlightBlock(issueNode!);
              setSelected(issueNode!);
            }}
          >
            {issue
              ? issue.message[locale]
              : ar
                ? 'بوتك جاهز للتصدير'
                : 'Your bot is ready to export'}
          </button>
        )}
        {error && (
          <button className="toast" role="alert" onClick={() => setError('')}>
            {error}
          </button>
        )}
      </div>

      {sheet === 'systems' && (
        <section className="panel" aria-label={ar ? 'الأنظمة الجاهزة' : 'Systems'}>
          <h2>{ar ? 'أضف نظاماً جاهزاً' : 'Add a ready system'}</h2>
          <div className="cards">
            {systems.map((system) => (
              <button
                key={system.en}
                onClick={() => {
                  addSystem(system.build);
                  setSheet(null);
                }}
              >
                <span aria-hidden="true">{system.icon}</span>
                {system[locale]}
              </button>
            ))}
          </div>
        </section>
      )}

      {sheet === 'menu' && (
        <section className="panel menu" aria-label={ar ? 'القائمة' : 'Menu'}>
          <button
            onClick={() => {
              save();
              setSheet(null);
            }}
          >
            {ar ? 'حفظ نسخة من المشروع' : 'Save a project copy'}
          </button>
          <label className="row">
            {ar ? 'فتح مشروع' : 'Open a project'}
            <input
              type="file"
              accept=".json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void open(file);
                e.target.value = '';
                setSheet(null);
              }}
            />
          </label>
          <label className="row">
            {ar ? 'قاعدة البيانات' : 'Database'}
            <select
              value={database}
              onChange={(e) => setDatabase(e.target.value === 'postgres' ? 'postgres' : 'sqlite')}
            >
              <option value="sqlite">SQLite</option>
              <option value="postgres">PostgreSQL</option>
            </select>
          </label>
          <button
            aria-pressed={!muted}
            onClick={() => {
              mutedRef.current = !muted;
              setMuted(!muted);
            }}
          >
            {muted ? (ar ? 'الصوت مكتوم' : 'Sound off') : ar ? 'الصوت مفعّل' : 'Sound on'}
          </button>
          <button onClick={() => setLocale(otherLocale(locale))}>{t.switchTo}</button>
          <button
            onClick={() => {
              setGuide(true);
              setSheet(null);
            }}
          >
            {ar ? 'كيف أبدأ؟' : 'How to start'}
          </button>
        </section>
      )}

      {guide && (
        <Guide
          locale={locale}
          onClose={closeGuide}
          onStart={() => {
            addSystem(welcomeSystem);
            closeGuide();
          }}
        />
      )}
      {block && !sheet && !guide && (
        <Panel block={block} locale={locale} onClose={() => setSelected(null)} />
      )}

      <footer className="dock">
        <button aria-pressed={library} onClick={() => setLibrary(!library)}>
          <Icon name="blocks" />
          {ar ? 'القطع' : 'Blocks'}
        </button>
        <button aria-pressed={sheet === 'systems'} onClick={() => toggle('systems')}>
          <Icon name="systems" />
          {ar ? 'الأنظمة' : 'Systems'}
        </button>
        <button aria-pressed={sheet === 'menu'} onClick={() => toggle('menu')}>
          <Icon name="menu" />
          {ar ? 'المزيد' : 'More'}
        </button>
      </footer>
    </main>
  );
}
