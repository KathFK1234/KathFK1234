import { Fragment, type ReactNode } from 'react';
import projectData from '../data/projects.json';
import stack from '../data/stack.json';
import { FONTS, THEMES, type FontName, type Prefs, type ThemeName } from '../prefs';
import {
  absolutePath,
  describe,
  displayPath,
  getNode,
  HOME_PATH,
  listDir,
  nameMatches,
  resolvePath,
  walk,
  type DirNode,
} from './fs';
import { safetyReplyFor, type SafetyReply } from './crisis';
import { createMoodSession, mood, MOOD_WORDS, type MoodSession } from './mood';
import { Accent, Accent2, Cmd, Dim, Link, Rows, Warn } from './ui';

export interface ShellState {
  cwd: string[];
  prevCwd: string[];
  history: string[];
  mode: 'whoami' | null;
  startedAt: number;
  mood: MoodSession;
}

export interface Ctx {
  state: ShellState;
  print: (node: ReactNode) => void;
  clear: () => void;
  prefs: Prefs;
  setPrefs: (next: Partial<Prefs>) => void;
}

type Output = ReactNode | void;
type Group = 'profile' | 'files' | 'system' | 'fun';

export interface Command {
  name: string;
  summary: string;
  group: Group;
  usage?: string;
  aliases?: string[];
  /** What Tab should offer for this command's argument. */
  completes?: 'dirs' | 'paths' | 'commands' | readonly string[];
  hidden?: boolean;
  run: (args: string[], ctx: Ctx, rest: string) => Output | Promise<Output>;
}

export const LINKS = {
  github: 'https://github.com/KathFK1234',
  linkedin: 'https://www.linkedin.com/in/katheu-kilonzo-1a260422a/',
  email: 'mailto:fkatheukilonzo@gmail.com',
  repo: 'https://github.com/KathFK1234/KathFK1234',
  moodforecast: 'https://moodforecastai-production.up.railway.app',
  kazihakika: 'https://kazi-hakika.up.railway.app',
  mindconnect: 'https://github.com/derick-macharia/mindconnect-platform',
} as const;

const EMAIL = 'fkatheukilonzo@gmail.com';

/* src/data/projects.json is rewritten from each project's repository by
   projects_sync_script.py: its latest commits, and whether its source is public. */
interface ProjectEntry {
  name: string;
  folder: string;
  private: boolean;
  url: string | null;
  team: boolean;
  started: string;
  updated: string;
  commits: number;
  recent: { date: string; subject: string }[];
}
const PROJECTS: ProjectEntry[] = projectData.projects;

/** A link to a project's source, or a note that it is private, whichever is true today. */
function sourceOf(folder: string): ReactNode {
  const project = PROJECTS.find(entry => entry.folder === folder);
  return project?.url ? <Link href={project.url} of={project.name}>source</Link> : <Dim>(source is private)</Dim>;
}

/* Skills written by hand. `skills` adds anything new that src/data/stack.json
   (refreshed from GitHub by languages_update_script.py) has found since, in the
   row that matches the category `stack` files it under.
   Grouped as on LinkedIn (2026-11-26), and only what I have built with: tools I have only studied join once
   something I built uses them. */
const CORE_SKILLS: [string, string[]][] = [
  ['languages', ['Python', 'TypeScript', 'JavaScript', 'C', 'Shell']],
  [
    'backend',
    ['FastAPI', 'Django', 'DRF', 'REST APIs', 'PostgreSQL', 'SQLAlchemy', 'MongoDB', 'auth and access control', 'ETL', 'time-series forecasting'],
  ],
  ['ai', ['LLMs', 'RAG', 'prompt engineering']],
  ['devops', ['Docker', 'AWS', 'Railway', 'Supabase', 'Git', 'GitHub Actions', 'CI/CD', 'pytest', 'Vitest', 'Linux']],
  ['frontend', ['React', 'Vite', 'Node.js']],
  ['product', ['user-centred design', 'design thinking', 'product validation', 'teaching', 'digital literacy']],
  ['psychology', ['cognitive and behavioural psychology', 'psychological first aid', 'psychological assessment', 'social-science statistics']],
];
// Names in the data file that are already covered by a hand-written entry above.
const SAME_AS: Record<string, string> = { 'Django REST Framework': 'DRF' };
// Categories in the data file that go by another name here. Any other category gets a row of its own.
const SKILL_ROW: Record<string, string> = { 'data & databases': 'backend', infrastructure: 'devops', testing: 'devops' };

function skillRows(): [string, string[]][] {
  const known = new Set(CORE_SKILLS.flatMap(([, items]) => items.map(item => item.toLowerCase())));
  const isNew = (name: string) => !known.has((SAME_AS[name] ?? name).toLowerCase());
  const rows = CORE_SKILLS.map(([label, items]): [string, string[]] => [label, [...items]]);
  rows[0][1].push(...stack.languages.map(language => language.name).filter(isNew));
  for (const tool of stack.tools.filter(tool => isNew(tool.name))) {
    const category = tool.category.toLowerCase();
    const label = SKILL_ROW[category] ?? category;
    let row = rows.find(([name]) => name === label);
    if (!row) rows.push((row = [label, []]));
    row[1].push(tool.name);
  }
  return rows;
}

export function createShellState(history: string[] = []): ShellState {
  return { cwd: [], prevCwd: [], history, mode: null, startedAt: Date.now(), mood: createMoodSession() };
}

/* ---------- rendering helpers ---------- */

function linkify(line: string, keyPrefix: string): ReactNode[] {
  return line.split(/(https?:\/\/[^\s)]+|`[^`]+`)/g).map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (/^https?:\/\//.test(part)) return <Link key={key} href={part}>{part}</Link>;
    if (/^`[^`]+`$/.test(part)) return <span key={key} className="accent2">{part.slice(1, -1)}</span>;
    return part;
  });
}

/** `from` numbers the lines, starting there. */
function FileText({ name, text, from }: { name: string; text: string; from?: number }) {
  const isProse = /\.(md|txt)$/i.test(name);
  const lines = text.replace(/\n$/, '').split('\n');
  return (
    <>
      {lines.map((line, index) => (
        <Fragment key={index}>
          {from !== undefined ? <Dim>{`${String(from + index).padStart(6)}  `}</Dim> : null}
          {isProse && /^#{1,6}\s/.test(line) ? (
            <span className="md-h">{line}</span>
          ) : (
            linkify(line, String(index))
          )}
          {'\n'}
        </Fragment>
      ))}
    </>
  );
}

const artRow = (text: string) => `│ ${text.padEnd(18)} │`;

/** The welcome block: a cat peeking over a terminal, beside a short introduction. */
export function Banner() {
  return (
    <div className="hero">
      <pre className="hero-art" aria-hidden="true">
        <span className="accent2">{'        /\\_/\\\n       ( o.o )\n'}</span>
        {' ┌──────'}
        <span className="accent2">U</span>
        {'───'}
        <span className="accent2">U</span>
        {'─────────┐\n'}
        {` ${artRow('$ whoami')}\n`}
        {[' software engineer', ' backend + AI', ' psychology graduate'].map(line => (
          <Fragment key={line}>
            {' │'}
            <span className="hero-text">{line.padEnd(20)}</span>
            {'│\n'}
          </Fragment>
        ))}
        {' │ $ '}
        <span className="cursor blink">{' '}</span>
        {`${' '.repeat(15)} │\n`}
        {` └${'─'.repeat(20)}┘`}
      </pre>
      <div>
        <div className="title">Hi, I’m Katheu Kilonzo.</div>
        <Dim>backend × AI × people first</Dim>
        {'\n\n'}
        <Rows
          rows={[
            [<Accent2>now</Accent2>, 'School Lead Educator at TechLit Africa'],
            [<Accent2>builds</Accent2>, 'backend and AI systems, starting with people'],
            [<Accent2>trained</Accent2>, 'BA Psychology · AWS Certified Cloud Practitioner'],
            [<Accent2>learning</Accent2>, 'how LLMs run underneath, at ATF AI School'],
            [<Accent2>based</Accent2>, 'Kenya (EAT) · open to backend and AI roles'],
          ]}
        />
        {'\n'}
        <Dim>type</Dim> <Cmd>help</Cmd> <Dim>to explore, or start with</Dim> <Cmd>about</Cmd>
        <Dim>,</Dim> <Cmd>projects</Cmd> <Dim>or</Dim> <Cmd>ls</Cmd>
        <Dim>.</Dim>
      </div>
    </div>
  );
}

/* ---------- small utilities ---------- */

export function tokenize(line: string): string[] {
  const tokens: string[] = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(line)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

/** A word as it has to be typed to be read as one word again: `my file` needs its quotes back. */
function quoted(word: string): string {
  if (/^[^\s"'|;&<>]+$/.test(word)) return word;
  return word.includes('"') ? `'${word}'` : `"${word}"`;
}

function splitFlags(args: string[]): { flags: string; operands: string[] } {
  const operands: string[] = [];
  let flags = '';
  const end = args.indexOf('--');
  args.forEach((arg, index) => {
    if (index === end) return;
    if (/^-[a-zA-Z0-9]+$/.test(arg) && (end < 0 || index < end)) flags += arg.slice(1);
    else operands.push(arg);
  });
  return { flags, operands };
}

/** Says so when a command is given an option it does not have. Skipping it would answer another question:
    `grep -v word` would list exactly the lines that were not wanted. `known` holds the letters it takes. */
function refuseOption(command: string, args: string[], known: string): ReactNode {
  const end = args.indexOf('--');
  const options = (end < 0 ? args : args.slice(0, end)).filter(arg => /^-./.test(arg));
  const unknown = options.find(arg => [...arg.slice(1)].some(letter => !known.includes(letter)));
  if (!unknown) return null;
  return (
    <>
      <Warn>{command}: {unknown}: not an option here.</Warn> <Dim>what it takes:</Dim> <Cmd>{`man ${command}`}</Cmd>
    </>
  );
}

/** The same for a second file or folder where a command reads one: leaving it out unsaid would pass for a full answer. */
function refuseExtra(command: string, args: string[], operands: string[]): ReactNode {
  if (operands.length < 2) return null;
  // The operands stand in `args` in the same order. Each one after the first is left out where it stands, not wherever
  // its word appears: the first operand or the number after -n can be the same word.
  let next = 0;
  const first = args.filter(arg => arg !== operands[next] || next++ === 0);
  return (
    <>
      <Warn>{command}: one at a time here.</Warn> <Dim>start with</Dim> <Cmd>{[command, ...first.map(quoted)].join(' ')}</Cmd>
    </>
  );
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

function environment(ctx: Ctx): Record<string, string> {
  return {
    USER: 'visitor',
    HOME: HOME_PATH,
    PWD: absolutePath(ctx.state.cwd),
    SHELL: '/bin/ksh',
    TERM: 'xterm-256color',
    EDITOR: 'curiosity',
    LANG: 'en_KE.UTF-8',
    THEME: ctx.prefs.theme,
  };
}

function uptimeText(ctx: Ctx): string {
  const seconds = Math.max(0, Math.round((Date.now() - ctx.state.startedAt) / 1000));
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Resolve a path operand to a file, or explain why it cannot be read. `again` is the command with its options. */
function readFile(command: string, cwd: string[], target: string, again = command): { name: string; text: string } | ReactNode {
  const segments = resolvePath(cwd, target);
  const node = segments && getNode(segments);
  if (!node) {
    if (/^\/|\.\.\//.test(target)) {
      return (
        <>
          <Warn>{command}: {target}: Permission denied</Warn>{'\n'}
          <Dim>That path contains secrets, unfinished thoughts, or an aggressively protected cat.</Dim>
        </>
      );
    }
    return <Warn>{command}: {target}: No such file or directory</Warn>;
  }
  if (node.type === 'dir') {
    const path = target.replace(/\/+$/, '') || (target ? '~' : '.');
    return (
      <>
        <Warn>{command}: {target}: Is a directory</Warn>{'\n'}
        <Dim>try</Dim>{' '}
        {node.children.has('README.md') ? (
          <>
            <Cmd>{`${again} ${path}/README.md`}</Cmd> <Dim>or</Dim>{' '}
          </>
        ) : null}
        <Cmd>{`ls ${path}`}</Cmd>
      </>
    );
  }
  return { name: node.name, text: node.content };
}

/** The same where a command takes one of a few names. `theme amber please` is plain enough, so only a second name is refused. */
function refuseSecond(command: string, args: string[], names: string[]): ReactNode {
  const isName = (arg: string) => names.includes(arg.toLowerCase());
  return isName(args[0] ?? '') && args.slice(1).some(isName) ? refuseExtra(command, args, args) : null;
}

function isFile(result: ReturnType<typeof readFile>): result is { name: string; text: string } {
  return typeof result === 'object' && result !== null && 'text' in result;
}

/** `-n 5`, `-n5` or `-5`. `unusable` is set to what came after `-n` when that is not a number of lines ('' for nothing at all). */
function lineCount(args: string[]): { count: number; operands: string[]; unusable?: string } {
  const operands: string[] = [];
  let count = 10;
  let unusable: string | undefined;
  const ask = (text: string) => {
    if (/^\d+$/.test(text)) count = Number(text);
    else unusable ??= text;
  };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-n') ask(args[++i] ?? '');
    else if (args[i].startsWith('-n')) ask(args[i].slice(2));
    else if (/^-\d+$/.test(args[i])) count = Number(args[i].slice(1));
    else if (args[i] !== '--') operands.push(args[i]);
  }
  return { count, operands, unusable };
}

function refuseCount(command: string, unusable: string, example: string): ReactNode {
  return (
    <>
      <Warn>{command}: {unusable ? `${unusable}: not a number of lines` : 'option requires an argument -- n'}</Warn>{'\n'}
      <Dim>say how many lines:</Dim> <Cmd>{example}</Cmd>
    </>
  );
}

const FORTUNES = [
  '“Build things that make life feel simpler, not just more technical.”',
  '“The best systems are the ones people trust enough to keep using.”',
  '“Curiosity is a better deployment strategy than perfection.”',
  '“A product that understands context will always beat a product that only computes.”',
  '“Even a system with a perfectly tuned API still needs a little human sense.”',
  '“The most useful code is often the kind that makes another person feel less stuck.”',
  '“Good systems reduce friction before they ever need to explain themselves.”',
  '“People do not remember the code; they remember how the product felt.”',
  '“The best interfaces feel invisible because they respect attention.”',
  '“A thoughtful product is a product that makes people feel seen.”',
  '“The most durable work is the kind that keeps learning from real users.”',
  '“Software is not just logic. It is also trust, tone, and timing.”',
];

const READ_ONLY = (command: string) => (
  <>
    <Warn>{command}: read-only file system</Warn>{'\n'}
    <Dim>this universe is curated. look, but do not rearrange the furniture.</Dim>
  </>
);

function hireMe(): ReactNode {
  return (
    <>
      <Dim>[sudo] password for visitor: ********</Dim>{'\n'}
      <Accent>access granted.</Accent> no password required, just interest.{'\n\n'}
      <Rows
        rows={[
          ['email', <Link href={LINKS.email}>{EMAIL}</Link>],
          ['linkedin', <Link href={LINKS.linkedin}>connect here</Link>],
          ['github', <Link href={LINKS.github}>github.com/KathFK1234</Link>],
        ]}
      />
    </>
  );
}

/* Kept in step with LinkedIn's Experience (revamped 2026-11-26): titles, types and dates
   as written there, and each note taken from that role's own bullets. */
type Role = { when: string; role: string; note?: string };
const EXPERIENCE: Role[] = [
  {
    when: 'Apr 2026 to now',
    role: 'School Lead Educator, TechLit Africa',
    note: 'Digital literacy at Murengeti Primary School. Redesigned typing practice so learners stuck on level one now move steadily up, and built the Murengeti Lab System to retire the lab’s disagreeing spreadsheets.',
  },
  {
    when: 'Feb 2026 to Apr 2026',
    role: 'Back End Developer (intern), Chakula, now Nawiri',
    note: 'Built the backend for Chema. When prompt instructions alone didn’t stop the model adding confidence scores, enforced the rule on its output instead. SARIMAX price forecasts, 20% more accurate.',
  },
  { when: 'Nov 2025 to Feb 2026', role: 'TechLeap Apprentice, Zynamis' },
  { when: 'Sep 2024 to Apr 2025', role: 'Class Representative, Kenyatta University' },
  {
    when: 'May 2024 to Sep 2024',
    role: 'Student Psychologist (intern), Mathari National Teaching & Referral Hospital',
    note: 'Psychological first aid for in- and outpatients under senior psychologists’ supervision; co-facilitated group therapy.',
  },
  {
    when: 'Mar 2024 to Aug 2024',
    role: 'Global Admissions Committee Member, Millennium Campus Network',
    note: 'Reviewed and scored 200+ applications for the Millennium Fellowship.',
  },
  { when: 'May 2023 to Jul 2023', role: 'Student Attaché (intern), KEMRI VCT centre at Kenyatta National Hospital' },
];

/* LinkedIn's Education (revamped 2026-11-26), in its order: when, where, what, a note, still going. */
type Course = { when: string; school: string; course: string; note?: string; ongoing?: boolean };
const EDUCATION: Course[] = [
  {
    when: 'Nov 2026 to Mar 2027',
    school: 'ATF AI School (African Technology Forum)',
    course: 'Building LLM-based AI Applications',
    note: 'Transformers and attention, embeddings, vector databases and RAG, agents with tools, evaluations, guardrails and red teaming. Started because building Chema made me curious about how models work underneath.',
    ongoing: true,
  },
  {
    when: 'Jun 2026 to Aug 2026',
    school: 'Dev Weekends',
    course: 'Fellowship 2026, Full-Stack AI Development',
    note: 'A free, selective mentorship fellowship: 1,072 fellows chosen from 3,000+ applicants, three months of mentored building.',
  },
  { when: 'Jan 2024 to Dec 2025', school: 'ALX Africa', course: 'ALX Software Engineering Programme' },
  {
    when: 'May 2025 to Aug 2025',
    school: 'Ajira AWS re/Start',
    course: 'Cloud Computing: AWS Certified Cloud Practitioner',
  },
  {
    when: 'May 2025 to Sep 2025',
    school: 'Dimewise Africa',
    course: 'Novus Africa Mentorship Program, Tech Entrepreneurship',
    note: 'Design thinking, product validation and investor readiness for early-stage founders. I used it to rethink MindConnect, which grew into Healing Hive.',
  },
  { when: 'Oct 2021 to Dec 2025', school: 'Kenyatta University', course: 'BA Psychology, Second Class Upper Division' },
  { when: 'Jan 2017 to Apr 2021', school: 'Alliance Girls’ High School', course: 'High School Diploma (KCSE), B+' },
];

const CERTIFICATIONS = [
  'AWS Certified Cloud Practitioner (Sep 2025, valid to Sep 2028)',
  'AWS re/Start Graduate (Sep 2025)',
  'McKinsey.org Forward Program (Jul 2025)',
  'Next Generation Tech Booster Scholarship, Udacity and Bertelsmann (Feb 2024)',
];

/* Pull requests merged in repositories that are not mine, newest first. To add one: a line here, its story in
   content/home/open-source/ (one file for each repository) and a line under "Open source" in README.md. A test
   keeps the three together. Only what was measured, and no role or title that nobody gave me. */
export const CONTRIBUTIONS: { when: string; project: string; site: string; pull: string; what: string; why?: string; story: string }[] = [
  {
    when: 'Dec 2026',
    project: 'Kanvas website',
    site: 'https://www.kanvas.new',
    pull: 'https://github.com/meshery-extensions/kanvas-site/pull/292',
    what: 'The Hugo site of Kanvas, a Meshery extension. Removed the Font Awesome rules for icons no template names, so that CSS went from 106 KB to 16 KB (23 KB to 3 KB gzipped). The 37 icons it does name look the same, compared pixel by pixel.',
    // Contributing is all it says, no role or status. Said here and in README.md only, so change both together.
    why: 'I am contributing to LFX, a Linux Foundation platform: this pull request is my contribution of 31 December 2026.',
    story: 'open-source/kanvas-site.md',
  },
];

/* ---------- command registry ---------- */

const GROUP_TITLES: Record<Group, string> = {
  profile: 'about me',
  files: 'look around',
  system: 'the terminal',
  fun: 'for the curious',
};

export const commands: Command[] = [
  /* ----- profile ----- */
  {
    name: 'about',
    summary: 'who I am and why this exists',
    group: 'profile',
    run: () => (
      <>
        Hi, I’m Katheu Kilonzo. <Accent>I build backend and AI systems by starting with people.</Accent>{'\n\n'}
        Studying psychology taught me how people think, learn and get stuck. Engineering lets me turn that into
        software they can rely on.{'\n\n'}
        <Rows
          stack
          rows={[
            [
              <Accent2>by day</Accent2>,
              <>
                I lead digital literacy at a rural primary school in Limuru with TechLit Africa. The lab’s records lived
                in spreadsheets that never agreed, so I built the <Accent>Murengeti Lab System</Accent>: FastAPI and
                React, strict role separation, privacy by default, more than 200 tests.
              </>,
            ],
            [
              <Accent2>before</Accent2>,
              <>
                At Chakula (now Nawiri) I built the backend for <Accent>Chema</Accent>: a Llama model served through
                Groq, with retrieval over agricultural datasets so its answers stay grounded in real data. Around it:
                ETL pipelines, time-series forecasting, role-based access and Docker deployments.
              </>,
            ],
            [
              <Accent2>lately</Accent2>,
              'going deeper into how AI systems run underneath: self-hosted LLM infrastructure (inference engines, RAG pipelines, agents), and ATF AI School’s course on building LLM applications, until March 2027.',
            ],
            [
              <Accent2>drawn to</Accent2>,
              'responsible AI, evaluation and safety, especially where AI meets education and young people’s mental health.',
            ],
            [
              <Accent2>care about</Accent2>,
              'privacy, accessibility, and honest software that tells you what went wrong and that your data is safe.',
            ],
            [
              <Accent2>open to</Accent2>,
              <>
                backend and AI engineering roles, in Nairobi or remote. <Cmd>contact</Cmd>
              </>,
            ],
          ]}
        />
        {'\n'}
        <Dim>most of it is Python, FastAPI and PostgreSQL. the receipts:</Dim> <Cmd>projects</Cmd>{' '}
        <Cmd>stack</Cmd>
        {'\n'}
        Type <Cmd>psychology</Cmd> if you want the deeper version.
      </>
    ),
  },
  {
    name: 'psychology',
    summary: 'why psychology shapes how I build software',
    group: 'profile',
    run: () => (
      <>
        Psychology is not a side topic in my work — it is one of the main reasons I build software the way I do.
        {'\n\n'}
        I think about motivation, friction, trust, context, and what people actually do when they are tired, confused,
        or under time pressure. That showed up in MoodForecast AI: the same weather signal means different things
        depending on context, not just on the numbers. It also shaped how I think about product design and frontend
        flow quality.{'\n\n'}
        The question is never only “can this work technically?” It is also “why would someone keep using it, trust it,
        and understand it?”{'\n\n'}
        <Dim>more in</Dim> <Cmd>ls ~/research</Cmd>
      </>
    ),
  },
  {
    name: 'thinking',
    summary: 'the mental model behind my work',
    group: 'profile',
    run: () => (
      <>
        <Accent2>
          {/* Read as one sentence by screen readers instead of slashes and lines. */}
          <span
            className="art"
            role="img"
            aria-label="Diagram: psychology leads to systems; systems connects to backend, and backend to AI; systems also leads to research, and backend to education."
          >{'psychology\n     \\\n      \\\n  systems ─── backend ─── ai\n      \\           \\\n       \\           education\n        research'}</span>
        </Accent2>
        {'\n\n'}
        I do not treat these as separate careers. They are one way of thinking: observe, form a hypothesis, build a
        small test, learn from reality, and iterate.{'\n\n'}
        Whether the subject is a student, a user flow, an API, or a model output, the same habit of mind applies:
        understand the context, design for the system, and learn from what actually happens.
      </>
    ),
  },
  {
    name: 'projects',
    summary: 'case studies and featured work',
    group: 'profile',
    run: () => (
      <>
        <Accent>MoodForecast AI</Accent> — a system exploring how environmental conditions influence mood and
        emotional wellbeing.{'\n\n'}
        <Rows
          rows={[
            [
              <Dim>Problem</Dim>,
              'weather apps report conditions; they rarely explain what those conditions mean for a person’s state, day, or habits',
            ],
            [
              <Dim>Observation</Dim>,
              'the same signal can feel reassuring, draining, or chaotic depending on context, routine, and perception',
            ],
            [
              <Dim>Solution</Dim>,
              'FastAPI backend, live weather data, and a wellbeing score from fixed, hand-set rules: a rule of thumb that explains the situation rather than just recording it, never presented as a measure of how anyone feels',
            ],
            [
              <Dim>Also</Dim>,
              'activity picks that learn from your 👍/👎, in your browser and only among what the safety rules allow, and a place found from your location or on a map',
            ],
            [
              <Dim>Links</Dim>,
              <>
                <Link href={LINKS.moodforecast} of="MoodForecast AI">live demo</Link> ·{' '}
                <Link href={`${LINKS.github}/moodforecast_ai`} of="MoodForecast AI">source</Link>{' '}
                · <Cmd>mood nairobi</Cmd>
              </>,
            ],
          ]}
        />
        {'\n'}
        <Accent>Murengeti Lab System</Accent> — a computer lab management system for schools. It replaces scattered
        spreadsheets with one connected place for students, classes, timetables, attendance, equipment, weekly
        targets, and reports, and gives each school its own private workspace. {sourceOf('murengeti-lab')}
        {'\n\n'}
        <Accent>Healing Hive</Accent> — mental-health support for young people in Kenya: therapy and peer
        counselling with vetted professionals, sessions booked around their calendars, private check-ins and
        journaling, and an AI companion whose crisis reply never depends on the AI being up. People who sign up
        agree to a privacy notice and can download their data or delete their account at any time. It began in 2025 as
        MindConnect, built with a team (<Link href={LINKS.mindconnect} of="MindConnect">v1</Link>); in October 2026 I kept building it
        on my own as v2: an API tested on every push and a twenty-six-page web app, for clients, professionals,
        institutions, and admins.{' '}
        {sourceOf('healing-hive')} · <Cmd>cat ~/projects/healing-hive/what-changed.md</Cmd>
        {'\n\n'}
        <Accent>Kazi Hakika</Accent> — a free job-application tracker, a public “Is this job real?” checker and a
        shared board of checked roles, built first for tech job seekers in Kenya (kazi hakika is Kiswahili for
        “verified work”). The checks are written rules with no AI, the same for everyone, and nothing pasted is kept.
        The app runs no AI model of its own. A person’s own AI account answers in two chats, one about the board and one
        on their tracker, where every change waits for their approval; Claude or ChatGPT can be connected with only the
        permissions they tick; and a context pack works in any chatbot. Each person’s applications stay private, enforced by the database as well as the code;
        it never applies for anyone or promises a job, and every cost has a hard cap. In early development. <Link href={LINKS.kazihakika} of="Kazi Hakika">live</Link> ·{' '}
        {sourceOf('kazi-hakika')} ·{' '}
        <Cmd>cat ~/projects/kazi-hakika/README.md</Cmd>
        {'\n\n'}
        <Accent>Chema</Accent>: a RAG backend for food-system intelligence, built at Chakula (now Nawiri) in 2026 with
        Ben and Emmanuel. A Llama model served through Groq answers from retrieval over agricultural datasets, so
        it stays grounded in real data; when prompt instructions alone couldn’t stop it adding confidence scores,
        the rule was enforced on its output instead. Around it: SARIMAX price forecasting, ETL, role-based access
        and rate limiting, shipped in Docker on Railway. <Dim>(source is private)</Dim> · <Cmd>cat ~/projects/chema-backend/README.md</Cmd>
        {'\n\n'}
        <Dim>go deeper:</Dim> <Cmd>cd ~/projects</Cmd> <Dim>then</Dim> <Cmd>ls</Cmd> <Dim>or</Dim> <Cmd>tree ~/projects</Cmd>
        {'\n'}
        <Dim>what changed lately:</Dim> <Cmd>updates</Cmd>
        {'\n'}
        <Dim>in other people’s repositories:</Dim> <Cmd>opensource</Cmd>
      </>
    ),
  },
  {
    name: 'opensource',
    summary: 'changes I have made to other people’s projects',
    group: 'profile',
    aliases: ['open-source', 'contributions', 'oss'],
    run: () => (
      <>
        <Dim>$ git log --author=katheu   # in repositories that are not mine</Dim>{'\n\n'}
        <Rows
          stack
          rows={CONTRIBUTIONS.map(({ when, project, site, pull, what, why, story }) => [
            <Dim>{when}</Dim>,
            <>
              <Accent>{project}</Accent> <Dim>[merged]</Dim>
              {'\n'}
              {what}
              {'\n'}
              {why ? `${why}\n` : null}
              <Link href={pull} of={project}>pull request #{pull.split('/').pop()}</Link> ·{' '}
              <Link href={site} of={project}>site</Link> · <Cmd>{`cat ~/${story}`}</Cmd>
            </>,
          ])}
        />
        {'\n'}
        <Dim>my own projects:</Dim> <Cmd>projects</Cmd>
      </>
    ),
  },
  {
    name: 'updates',
    summary: 'the latest work on each project, read from its repository',
    group: 'profile',
    usage: 'updates [project]',
    aliases: ['changelog'],
    completes: PROJECTS.map(project => project.folder),
    run: args => {
      const wanted = args.join(' ').toLowerCase();
      const matches = (project: ProjectEntry) =>
        project.folder.includes(wanted.replace(/\s+/g, '-')) || project.name.toLowerCase().includes(wanted);
      const shown = [...PROJECTS].filter(matches).sort((a, b) => b.updated.localeCompare(a.updated));
      if (!shown.length) {
        return (
          <>
            <Warn>updates: no project called “{args.join(' ')}”</Warn>
            {'\n'}
            <Dim>try:</Dim>{' '}
            {PROJECTS.map(project => (
              <Fragment key={project.folder}>
                <Cmd>{`updates ${project.folder}`}</Cmd>{' '}
              </Fragment>
            ))}
          </>
        );
      }
      // One project asked for by name gets its full list; the overview keeps each one short
      const limit = wanted ? Infinity : 3;
      return (
        <>
          {shown.map(project => (
            <Fragment key={project.folder}>
              <Accent>{project.name}</Accent>{' '}
              <Dim>
                — {project.commits} commits · latest {project.updated}
                {project.team ? ' · built with a team' : ''}
              </Dim>
              {'\n'}
              {project.recent.length ? (
                <Rows
                  rows={project.recent
                    .slice(0, limit)
                    .map(commit => [<Dim>{commit.date}</Dim>, commit.subject] as [ReactNode, ReactNode])}
                />
              ) : (
                <Dim>{'  the source is private, so only the dates are shown\n'}</Dim>
              )}
              {'\n'}
            </Fragment>
          ))}
          <Dim>read from each repository several times a day. one project in full:</Dim>{' '}
          <Cmd>{`updates ${shown[0].folder}`}</Cmd>
        </>
      );
    },
  },
  {
    name: 'skills',
    summary: 'stack, tools, and technical strengths',
    group: 'profile',
    run: () => (
      <>
        <Dim>the short answer:</Dim> <Accent>Python · FastAPI · PostgreSQL · LLMs/RAG · AWS · Docker</Accent>
        {'\n\n'}
        <Dim>the long answer:</Dim>{'\n'}
        <Rows rows={skillRows().map(([label, items]) => [label, <Accent2>{items.join(', ')}</Accent2>])} />
        {'\n'}
        <Dim>pending install: vector databases, self-hosted inference and friends. they join this list once I have
        shipped something with them, not before.</Dim>
        {'\n\n'}
        <Dim>the measured version, straight from my repositories:</Dim> <Cmd>stack</Cmd>
      </>
    ),
  },
  {
    name: 'stack',
    summary: 'languages and tools detected across my GitHub repos',
    group: 'profile',
    aliases: ['languages'],
    run: () => {
      const total = stack.languages.reduce((sum, language) => sum + language.bytes, 0) || 1;
      const categories = [...new Set(stack.tools.map(tool => tool.category))];
      const barWidth = 20;
      return (
        <>
          <Accent>languages</Accent> <Dim>
            — share of code across {stack.repos} {stack.includesPrivate ? '' : 'public '}repositories
          </Dim>{'\n'}
          <div className="rows rows-bars">
            {stack.languages.map(language => {
              const share = language.bytes / total;
              const filled = Math.max(1, Math.round(share * barWidth));
              return (
                <Fragment key={language.name}>
                  <span>{language.name}</span>
                  {/* The share is printed beside the bar, so screen readers skip the block characters. */}
                  <span className="art" aria-hidden="true">
                    <Accent>{'█'.repeat(filled)}</Accent>
                    <Dim>{'░'.repeat(barWidth - filled)}</Dim>
                  </span>
                  <Dim>{share < 0.01 ? '<1' : Math.round(share * 100)}%</Dim>
                </Fragment>
              );
            })}
          </div>
          {'\n'}
          <Accent>frameworks and tools</Accent> <Dim>— read from each repository’s dependency files</Dim>{'\n'}
          <Rows
            rows={categories.map(category => [
              category.toLowerCase(),
              <Accent2>
                {stack.tools
                  .filter(tool => tool.category === category)
                  .map(tool => tool.name)
                  .join(', ')}
              </Accent2>,
            ])}
          />
          {'\n'}
          <Dim>refreshed automatically from GitHub · last changed {stack.updated}</Dim>
        </>
      );
    },
  },
  {
    name: 'experience',
    summary: 'background and current work',
    group: 'profile',
    run: () => (
      <>
        <Dim>$ git log career</Dim>{'\n\n'}
        <Rows
          stack
          rows={EXPERIENCE.map(({ when, role, note }) => [
            <Dim>{when}</Dim>,
            <>
              <Accent>{role}</Accent>
              {note ? (
                <>
                  {'\n'}
                  <Dim>{note}</Dim>
                </>
              ) : null}
            </>,
          ])}
        />
        {'\n'}The common thread is practical systems thinking: design for how people actually behave, learn, and make
        decisions, then build the software to support that reality.
      </>
    ),
  },
  {
    name: 'education',
    summary: 'academic training and certifications',
    group: 'profile',
    run: () => (
      <>
        <Dim>$ ls ~/learning</Dim>{'\n\n'}
        <Rows
          stack
          rows={EDUCATION.map(({ when, school, course, note, ongoing }) => [
            <Dim>{when}</Dim>,
            <>
              <Accent>{school}</Accent> {ongoing ? <Accent2>[in progress]</Accent2> : <Dim>[done]</Dim>}
              {'\n'}
              {course}
              {note ? (
                <>
                  {'\n'}
                  <Dim>{note}</Dim>
                </>
              ) : null}
            </>,
          ])}
        />
        {'\n'}
        <Accent2>certifications</Accent2> <Dim>(the strongest; LinkedIn has the rest)</Dim>{'\n'}
        {CERTIFICATIONS.map(line => `  ✓ ${line}\n`).join('')}
        {'\n'}
        <Dim>still compiling: the ATF capstone, a digital twin agent.</Dim>
      </>
    ),
  },
  {
    name: 'volunteer',
    summary: 'community work and service',
    group: 'profile',
    run: () => (
      <>
        <Dim>$ ps --user community   # the unpaid jobs, still running in spirit</Dim>{'\n\n'}
        <Rows
          stack
          rows={[
            [
              <Dim>Nov 2024 to May 2025</Dim>,
              <>
                <Accent>Volunteer Educator, Joy-Village</Accent>
                {'\n'}
                <Dim>Designed and delivered psychological-skills lessons for 50+ teens.</Dim>
              </>,
            ],
            [
              <Dim>Nov 2024 to Dec 2024</Dim>,
              <>
                <Accent>Social Media Support, UN Volunteers East and Southern Africa</Accent>
                {'\n'}
                <Dim>International Volunteer Day 2024.</Dim>
              </>,
            ],
            [
              <Dim>Sep 2023 to Dec 2023</Dim>,
              <>
                <Accent>Millennium Fellow, Millennium Campus Network</Accent>
                {'\n'}
                <Dim>Co-led an Art Therapy Clubhouse supporting 40+ youth through creative expression and peer support.</Dim>
              </>,
            ],
          ]}
        />
        {'\n'}
        People, access, and opportunity are not side quests. They are part of the system.
      </>
    ),
  },
  {
    name: 'writing',
    summary: 'poems I have published',
    group: 'profile',
    aliases: ['poems', 'publications'],
    run: () => (
      <>
        <Dim>$ ls ~/poems   # not everything I write compiles</Dim>{'\n\n'}
        <Rows
          stack
          rows={[
            [
              <Dim>May 2024</Dim>,
              <>
                <Accent>Perhaps I am the Devil &amp; Other poems</Accent>
                {'\n'}
                <Dim>Ubwali Literary Magazine</Dim>
              </>,
            ],
            [
              <Dim>Apr 2024</Dim>,
              <>
                <Accent>Show Me Your Stars</Accent>
                {'\n'}
                <Dim>Qwani Anthology</Dim>
              </>,
            ],
          ]}
        />
        {'\n'}
        Poetry and engineering ask the same thing of me: say exactly what you mean, in as few words as it takes.
      </>
    ),
  },
  {
    name: 'resume',
    summary: 'quick professional summary',
    group: 'profile',
    aliases: ['cv'],
    run: () => (
      <>
        <Dim>$ resume --short</Dim>{'\n\n'}
        {'  '}
        <Accent>Software Engineer, Backend &amp; AI Systems</Accent>
        {'\n'}
        {'  School Lead Educator at TechLit Africa\n'}
        {'  BA Psychology · AWS Certified Cloud Practitioner\n'}
        {'  Python · FastAPI · PostgreSQL · LLMs and RAG · AWS · Docker · React · TypeScript\n'}
        {'  English and Swahili (native) · French (elementary)\n'}
        {'  open to backend and AI engineering roles, in Nairobi or remote\n\n'}
        {'  '}
        <Link href={LINKS.linkedin}>linkedin profile</Link>
        {'\n  '}
        <Link href={LINKS.github}>github</Link>
        {'\n\n'}
        <Dim>the long version:</Dim> <Cmd>experience</Cmd> <Cmd>education</Cmd> <Cmd>opensource</Cmd>{' '}
        <Cmd>volunteer</Cmd> <Cmd>writing</Cmd>
      </>
    ),
  },
  {
    name: 'contact',
    summary: 'email, GitHub, and LinkedIn',
    group: 'profile',
    run: () => (
      <>
        reach me directly:{'\n\n'}
        <Rows
          rows={[
            ['email', <Link href={LINKS.email}>{EMAIL}</Link>],
            ['github', <Link href={LINKS.github}>github.com/KathFK1234</Link>],
            ['linkedin', <Link href={LINKS.linkedin}>linkedin.com/in/katheu-kilonzo-1a260422a</Link>],
          ]}
        />
        {'\n'}or type <Cmd>sudo hire-me</Cmd> if you want the dramatic path.
      </>
    ),
  },
  {
    name: 'hire-me',
    summary: 'the less dramatic hiring path',
    group: 'profile',
    run: hireMe,
  },
  {
    name: 'whois',
    summary: 'a short record for katheu',
    group: 'profile',
    run: () => (
      <>
        <Accent>WHOIS katheu</Accent>{'\n'}
        <Rows
          rows={[
            ['Name', 'Katheu Kilonzo'],
            ['Role', 'software engineer (backend & AI systems), educator'],
            ['Interests', 'responsible AI, evaluation and safety, education, young people’s mental health'],
            ['Languages', 'English, Swahili, French (elementary)'],
            ['Status', 'open to backend and AI roles, Nairobi or remote'],
            ['Verdict', 'interesting enough to keep investigating'],
          ]}
        />
      </>
    ),
  },

  /* ----- files ----- */
  {
    name: 'ls',
    summary: 'list what is in a directory',
    usage: 'ls [-a] [-l] [path]',
    group: 'files',
    completes: 'paths',
    run: (args, ctx) => {
      const refused = refuseOption('ls', args, 'aAl1h');
      if (refused) return refused;
      const { flags, operands } = splitFlags(args);
      const extra = refuseExtra('ls', args, operands);
      if (extra) return extra;
      const target = operands[0] ?? '.';
      const segments = resolvePath(ctx.state.cwd, target);
      const node = segments && getNode(segments);
      if (!node) {
        return (
          <>
            <Warn>ls: {target}: No such file or directory</Warn>{'\n'}
            <Dim>try</Dim> <Cmd>ls ~</Cmd> <Dim>or</Dim> <Cmd>tree</Cmd>
          </>
        );
      }
      const long = flags.includes('l');
      if (node.type === 'file' && !long) return target;

      // A file on its own goes by the path that was typed
      const entries = node.type === 'file' ? [{ ...node, name: target }] : listDir(node, /a/i.test(flags));
      if (!entries.length) return <Dim>empty directory. the universe is calm for now.</Dim>;

      return (
        <div className={long ? 'rows rows-3' : 'rows'}>
          {entries.map(entry => (
            <Fragment key={entry.name}>
              {long && (
                <Dim>
                  {entry.type === 'dir'
                    ? `drwxr-xr-x ${String(listDir(entry, true).length).padStart(5)}`
                    : `-rw-r--r-- ${String(entry.content.length).padStart(5)}`}
                </Dim>
              )}
              <span className={entry.type === 'dir' ? 'accent2' : undefined}>
                {entry.name}
                {entry.type === 'dir' ? '/' : ''}
              </span>
              <Dim>{describe(entry)}</Dim>
            </Fragment>
          ))}
        </div>
      );
    },
  },
  {
    name: 'cd',
    summary: 'move into a directory (cd .. goes up, cd - goes back)',
    usage: 'cd [path]',
    group: 'files',
    completes: 'dirs',
    run: (args, ctx) => {
      const { state } = ctx;
      const operands = args.filter(arg => arg !== '--');
      const extra = refuseExtra('cd', args, operands);
      if (extra) return extra;
      const target = operands[0] ?? '~';

      if (!operands.length && state.cwd.length === 0) {
        return (
          <>
            <Dim>home, sweet home. somewhere to go:</Dim>{' '}
            {listDir(getNode([]) as DirNode)
              .filter(node => node.type === 'dir')
              .map(node => (
                <Fragment key={node.name}>
                  <Cmd>{`cd ${node.name}`}</Cmd>{' '}
                </Fragment>
              ))}
          </>
        );
      }

      if (target === '-') {
        [state.cwd, state.prevCwd] = [state.prevCwd, state.cwd];
        return <Dim>{displayPath(state.cwd)}</Dim>;
      }

      if (/^\.\.\/?$/.test(target) && state.cwd.length === 0) {
        return <Dim>you’re already at home. you’re not allowed to be curious beyond here ;)</Dim>;
      }

      const segments = resolvePath(state.cwd, target);
      const node = segments && getNode(segments);
      if (!segments || !node) {
        return (
          <>
            <Warn>cd: {target}: No such file or directory</Warn>{'\n'}
            <Dim>this path does not exist in this little universe. try</Dim> <Cmd>ls</Cmd>
          </>
        );
      }
      if (node.type === 'file') {
        return (
          <>
            <Warn>cd: {target}: Not a directory</Warn>{'\n'}
            <Dim>that is a file. read it with</Dim> <Cmd>{`cat ${target}`}</Cmd>
          </>
        );
      }

      state.prevCwd = state.cwd;
      state.cwd = segments;
    },
  },
  {
    name: 'pwd',
    summary: 'reveal the current working directory',
    group: 'files',
    run: (_args, ctx) => absolutePath(ctx.state.cwd),
  },
  {
    name: 'cat',
    summary: 'print a file (or, with no file, a very important cat)',
    usage: 'cat [-n] [file ...]',
    group: 'files',
    aliases: ['less', 'more', 'bat'],
    completes: 'paths',
    run: (args, ctx) => {
      const refused = refuseOption('cat', args, 'n');
      if (refused) return refused;
      const { flags, operands } = splitFlags(args);
      // Numbers run on from one file to the next, as they do in a real shell
      let line = 1;
      if (!operands.length) return '(=^.^=)\nhehehe\nI love cats :)';
      return operands.map((target, index) => {
        const result = readFile('cat', ctx.state.cwd, target);
        const from = flags.includes('n') ? line : undefined;
        if (isFile(result)) line += result.text.replace(/\n$/, '').split('\n').length;
        return (
          <Fragment key={index}>
            {isFile(result) ? <FileText name={result.name} text={result.text} from={from} /> : <>{result}{'\n'}</>}
          </Fragment>
        );
      });
    },
  },
  {
    name: 'head',
    summary: 'peek at the first lines of a file',
    usage: 'head [-n lines] file',
    group: 'files',
    completes: 'paths',
    run: (args, ctx) => {
      const { count, operands, unusable } = lineCount(args);
      if (unusable !== undefined) return refuseCount('head', unusable, 'head -n 3 README.md');
      const refused = refuseOption('head', operands, '');
      if (refused) return refused;
      if (!operands.length) {
        return (
          <>
            <Warn>head: missing file operand</Warn>{'\n'}
            <Dim>try</Dim> <Cmd>head ~/README.md</Cmd>
          </>
        );
      }
      const extra = refuseExtra('head', args, operands);
      if (extra) return extra;
      const result = readFile('head', ctx.state.cwd, operands[0], count !== 10 ? `head -n ${count}` : 'head');
      if (!isFile(result)) return result;
      if (!count) return;
      return <FileText name={result.name} text={result.text.split('\n').slice(0, count).join('\n')} />;
    },
  },
  {
    name: 'tail',
    summary: 'peek at the last lines of a file',
    usage: 'tail [-n lines] file',
    group: 'files',
    completes: 'paths',
    run: (args, ctx) => {
      const { count, operands, unusable } = lineCount(args);
      if (unusable !== undefined) return refuseCount('tail', unusable, 'tail -n 3 contact.txt');
      const refused = refuseOption('tail', operands, '');
      if (refused) return refused;
      if (!operands.length) {
        return (
          <>
            <Warn>tail: missing file operand</Warn>{'\n'}
            <Dim>try</Dim> <Cmd>tail ~/contact.txt</Cmd>
          </>
        );
      }
      const extra = refuseExtra('tail', args, operands);
      if (extra) return extra;
      const result = readFile('tail', ctx.state.cwd, operands[0], count !== 10 ? `tail -n ${count}` : 'tail');
      if (!isFile(result)) return result;
      if (!count) return;
      return <FileText name={result.name} text={result.text.replace(/\n$/, '').split('\n').slice(-count).join('\n')} />;
    },
  },
  {
    name: 'wc',
    summary: 'count lines, words, and characters in a file',
    usage: 'wc [-l] [-w] [-c] file',
    group: 'files',
    completes: 'paths',
    run: (args, ctx) => {
      const refused = refuseOption('wc', args, 'lwc');
      if (refused) return refused;
      const { flags, operands } = splitFlags(args);
      if (!operands.length) {
        return (
          <>
            <Warn>wc: missing file operand</Warn>{'\n'}
            <Dim>counting nothing gives nothing. try</Dim> <Cmd>wc ~/README.md</Cmd>
          </>
        );
      }
      const extra = refuseExtra('wc', args, operands);
      if (extra) return extra;
      const result = readFile('wc', ctx.state.cwd, operands[0], ['wc', ...args.filter(arg => !operands.includes(arg))].join(' '));
      if (!isFile(result)) return result;
      const lines = result.text.split('\n').length - 1;
      const words = result.text.split(/\s+/).filter(Boolean).length;
      const counts: [string, number][] = [['l', lines], ['w', words], ['c', result.text.length]];
      const asked = counts.filter(([flag]) => flags.includes(flag));
      return [...(asked.length ? asked : counts).map(([, count]) => String(count).padStart(6)), result.name].join(' ');
    },
  },
  {
    name: 'grep',
    summary: 'search every file below here for a word',
    usage: 'grep pattern [path]',
    group: 'files',
    run: (args, ctx) => {
      // What it does anyway: every file below, any case, names and line numbers, the word as it is written
      const refused = refuseOption('grep', args, 'rRinHF');
      if (refused) return refused;
      const { operands } = splitFlags(args);
      const [pattern, target = '.'] = operands;
      if (!pattern) {
        return (
          <>
            <Warn>grep: missing search pattern</Warn>{'\n'}
            <Dim>try</Dim> <Cmd>grep psychology</Cmd>
          </>
        );
      }
      if (operands.length > 2) {
        return <><Warn>grep: one word or phrase, in one place.</Warn> <Dim>quotes keep a phrase together:</Dim> <Cmd>{`grep ${quoted(operands.join(' '))}`}</Cmd></>;
      }
      const base = resolvePath(ctx.state.cwd, target);
      const baseNode = base && getNode(base);
      if (!base || !baseNode) return <Warn>grep: {target}: No such file or directory</Warn>;

      const files =
        baseNode.type === 'file'
          ? [{ node: baseNode, segments: base }]
          : walk(base).filter(entry => entry.node.type === 'file');
      const needle = pattern.toLowerCase();
      const hits: ReactNode[] = [];
      let total = 0;
      const limit = 30;
      // Each path starts with the folder or file as it was typed, so it can be read from here
      const shownAs = target.replace(/\/+$/, '') || '~';

      for (const { node, segments } of files) {
        if (node.type !== 'file') continue;
        node.content.split('\n').forEach((line, index) => {
          const at = line.toLowerCase().indexOf(needle);
          if (at < 0) return;
          total++;
          if (hits.length >= limit) return;
          const path = [shownAs, ...segments.slice(base.length)].join('/');
          hits.push(
            <Fragment key={`${path}:${index}`}>
              <Accent2>{path}</Accent2>
              <Dim>:{index + 1}:</Dim> {line.slice(0, at).trimStart()}
              <span className="match">{line.slice(at, at + pattern.length)}</span>
              {line.slice(at + pattern.length)}
              {'\n'}
            </Fragment>,
          );
        });
      }

      if (!total) {
        return (
          <>
            <Dim>no matches for “{pattern}”.</Dim>{'\n'}
            <Dim>The search went deep and came back with snacks, but no results.</Dim>
          </>
        );
      }
      return (
        <>
          {hits}
          {total > limit ? <Dim>… and {total - limit} more matches</Dim> : null}
        </>
      );
    },
  },
  {
    name: 'find',
    summary: 'find a file or folder by name',
    usage: 'find [folder] [name] [-name name] [-type d|f] [-maxdepth levels]',
    group: 'files',
    run: (args, ctx) => {
      let kind: 'dir' | 'file' | null = null;
      const names: string[] = [];
      let deepest = Infinity;
      const operands: string[] = [];
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-type') {
          const type = args[++i];
          if (type !== 'd' && type !== 'f') return <><Warn>find: -type: say d for folders or f for files.</Warn> <Cmd>find . -type d</Cmd></>;
          kind = type === 'd' ? 'dir' : 'file';
        }
        else if (args[i] === '-name' || args[i] === '-iname') {
          const option = args[i];
          const name = args[++i];
          if (!name) return <><Warn>find: {option}: say which name to look for.</Warn> <Cmd>find . -name "*.py"</Cmd></>;
          names.push(name);
        }
        else if (args[i] === '-maxdepth') {
          const levels = args[++i] ?? '';
          if (!/^\d+$/.test(levels)) return <><Warn>find: -maxdepth: say how many levels down to look.</Warn> <Cmd>find . -maxdepth 1</Cmd></>;
          deepest = Number(levels);
        }
        else if (!args[i].startsWith('-')) operands.push(args[i]);
        // Skipping an option would answer a different question: `-not -name x` would list exactly what is not wanted
        else if (args[i] !== '-print') {
          return <><Warn>find: {args[i]}: not an option here.</Warn> <Dim>it knows -name, -type and -maxdepth:</Dim> <Cmd>man find</Cmd></>;
        }
      }
      const exists = (path: string) => resolvePath(ctx.state.cwd, path) !== null;
      // As in a real shell, what comes before the options is where to look. Here a word on its own is a name:
      // `find mood` searches for it, while `find notes -type f`, `find .` and `find ~/notes` look in that folder.
      // More words narrow the name down: `find healing hive` wants both of them in it, as two -name options do.
      let folder = operands[0] ?? '.';
      if (names.length) {
        const extra = refuseExtra('find', args, operands);
        if (extra) return extra;
      } else if (operands.length) {
        const only = operands.length === 1;
        const isFolder = exists(folder) && (!only || (args[0] === folder && args.length > 1) || /^[.~]|\//.test(folder));
        names.push(...(isFolder ? operands.slice(1) : operands));
        if (!isFolder) folder = '.';
      }
      // No name here holds one of these, so "no paths matched" would pass for an answer to `[a-c]*`
      if (names.some(name => /[[\]{}\\]/.test(name))) {
        return <><Warn>find: only * and ? stand for other letters here.</Warn> <Cmd>find . -name "*.py"</Cmd></>;
      }
      const start = resolvePath(ctx.state.cwd, folder);
      const from = start && getNode(start);
      if (!start || !from) return <Warn>find: {folder}: No such file or directory</Warn>;

      const query = names.join(' ');
      const below = from.type === 'dir' ? walk(start) : [{ node: from, segments: start }];
      const matches = below.filter(entry => names.every(name => nameMatches(entry.node.name, name))
        && (!kind || entry.node.type === kind) && entry.segments.length - start.length <= deepest);
      if (!matches.length) return <Dim>{query ? `find: no paths matched “${query}”.` : 'find: nothing there to list.'}</Dim>;
      // Each path starts with the folder as it was typed, so it can be read from here
      const shownAs = folder.replace(/\/+$/, '') || '~';
      return matches.map(({ node, segments }) => (
        <Fragment key={segments.join('/')}>
          <span className={node.type === 'dir' ? 'accent2' : undefined}>{[shownAs, ...segments.slice(start.length)].join('/')}</span>
          {'\n'}
        </Fragment>
      ));
    },
  },
  {
    name: 'tree',
    summary: 'draw the directory tree',
    usage: 'tree [-a] [-L depth] [path]',
    group: 'files',
    completes: 'dirs',
    run: (args, ctx) => {
      let depth = 3;
      const rest: string[] = [];
      for (let i = 0; i < args.length; i++) {
        if (args[i].startsWith('-L')) {
          const levels = args[i].slice(2) || (args[++i] ?? '');
          if (!/^0*[1-9]\d*$/.test(levels)) return <><Warn>tree: -L: say how many levels down to draw.</Warn> <Cmd>tree -L 1</Cmd></>;
          depth = Number(levels);
        }
        else rest.push(args[i]);
      }
      const refused = refuseOption('tree', rest, 'a');
      if (refused) return refused;
      const { flags, operands } = splitFlags(rest);
      const extra = refuseExtra('tree', args, operands);
      if (extra) return extra;
      const target = operands[0] ?? '.';
      const base = resolvePath(ctx.state.cwd, target);
      const baseNode = base && getNode(base);
      if (!baseNode) return <Warn>tree: {target}: No such file or directory</Warn>;
      if (baseNode.type !== 'dir') return <Warn>tree: {target}: Not a directory</Warn>;

      const lines: ReactNode[] = [];
      let dirs = 0;
      let files = 0;
      let truncated = false;
      const draw = (dir: DirNode, prefix: string, level: number) => {
        const entries = listDir(dir, flags.includes('a'));
        entries.forEach((entry, index) => {
          const last = index === entries.length - 1;
          if (entry.type === 'dir') dirs++;
          else files++;
          lines.push(
            <Fragment key={lines.length}>
              <Dim>{prefix}{last ? '└── ' : '├── '}</Dim>
              <span className={entry.type === 'dir' ? 'accent2' : undefined}>
                {entry.name}{entry.type === 'dir' ? '/' : ''}
              </span>
              {'\n'}
            </Fragment>,
          );
          if (entry.type !== 'dir') return;
          if (level >= depth) truncated ||= entry.children.size > 0;
          else draw(entry, prefix + (last ? '    ' : '│   '), level + 1);
        });
      };
      draw(baseNode, '', 1);

      return (
        <>
          <Accent>{target === '.' ? '.' : displayPath(base!)}</Accent>{'\n'}
          <span className="art">{lines}</span>
          {'\n'}
          <Dim>
            {dirs} directories, {files} files{truncated ? ` (depth ${depth} — go deeper with tree -L ${depth + 1})` : ''}
          </Dim>
        </>
      );
    },
  },
  {
    name: 'open',
    summary: 'open a profile, a project, or a file',
    usage: `open <${Object.keys(LINKS).join('|')}|file>`,
    group: 'files',
    completes: Object.keys(LINKS),
    run: (args, ctx) => {
      const asked = (args[0] ?? '').toLowerCase();
      // The two words are the subject, not a request to open something called source
      if (args.length === 1 && asked === 'source') return findCommand('opensource')!.run([], ctx, '');
      // `kazi-hakika` and `kazi hakika` are the link kazihakika
      const target = linkNamed(asked) ?? linkNamed(args.join('')) ?? asked;
      // `open github now` is plain enough; a later word that could be opened as well is not left out unsaid
      const more = args.slice(1).some(word => linkNamed(word) || resolvePath(ctx.state.cwd, word));
      if (Object.hasOwn(LINKS, target)) {
        if (more) return refuseExtra('open', args, args);
        const url = LINKS[target as keyof typeof LINKS];
        if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
        return (
          <>
            <Accent>opening {target} ...</Accent> <Dim>if nothing happened:</Dim> <Link href={url}>{url}</Link>
          </>
        );
      }
      const segments = target ? resolvePath(ctx.state.cwd, args[0]) : null;
      const node = segments && getNode(segments);
      if (node && more) return refuseExtra('open', args, args);
      if (node?.type === 'file') return <FileText name={node.name} text={node.content} />;
      if (node?.type === 'dir') {
        return (
          <>
            <Warn>open: {args[0]} is a directory.</Warn> <Dim>step inside with</Dim> <Cmd>{`cd ${args[0]}`}</Cmd>{' '}
            <Dim>or look from here with</Dim> <Cmd>{`ls ${args[0]}`}</Cmd>
          </>
        );
      }
      return (
        <>
          <Warn>{args[0] ? `open: no link or file called “${args[0]}”` : 'open: say what to open'}</Warn>{'\n'}
          {args[0] && notesOn(args[0]) ? (
            <>
              <Dim>the project's notes:</Dim> <Cmd>{notesOn(args[0])!}</Cmd>
              {'\n'}
            </>
          ) : null}
          <Dim>try</Dim>{' '}
          {Object.keys(LINKS).map(name => (
            <Fragment key={name}><Cmd>{`open ${name}`}</Cmd> </Fragment>
          ))}
        </>
      );
    },
  },

  /* ----- system ----- */
  {
    name: 'help',
    summary: 'show this list',
    group: 'system',
    usage: 'help [command]',
    aliases: ['?', 'commands'],
    completes: 'commands',
    run: (args, ctx, rest) => args.length ? findCommand('man')!.run(args, ctx, rest) : (
      <>
        {(Object.keys(GROUP_TITLES) as Group[]).map(group => (
          <Fragment key={group}>
            <Accent>{GROUP_TITLES[group]}</Accent>{'\n'}
            <Rows
              rows={commands
                .filter(command => command.group === group && !command.hidden)
                .map(command => [<Cmd>{command.name}</Cmd>, <Dim>{command.summary}</Dim>])}
            />
            {'\n'}
          </Fragment>
        ))}
        <Dim>
          Tab completes commands and paths · Shift+Tab leaves the prompt · ↑ ↓ walk history · → accepts a suggestion · Ctrl+L clears · click any
          highlighted command to run it · man &lt;command&gt; for details
        </Dim>
      </>
    ),
  },
  {
    name: 'man',
    summary: 'read the manual for a command',
    usage: 'man <command>',
    group: 'system',
    completes: 'commands',
    run: asked => {
      // `man 1 ls`: every manual here is in section 1
      const args = /^\d$/.test(asked[0]) ? asked.slice(1) : asked;
      const name = (args[0] ?? '').toLowerCase();
      if (!name) {
        const picks = commands
          .filter(command => !command.hidden && EXAMPLES[command.name])
          .sort(() => Math.random() - 0.5)
          .slice(0, 4);
        return (
          <>
            What manual page do you want?{'\n'}
            <Dim>every command has one, and every example in it can be clicked. a few to start with:</Dim>{'\n'}
            {'  '}
            {picks.map(command => (
              <Fragment key={command.name}>
                <Cmd>{`man ${command.name}`}</Cmd>{' '}
              </Fragment>
            ))}
            <Cmd>man man</Cmd>
            {'\n'}
            <Dim>or see everything there is a manual for:</Dim> <Cmd>help</Cmd>
          </>
        );
      }

      const command = findCommand(name);
      if (!command) {
        // A word that names a link, a project or hiring is not a slip for a command
        const closest = commandsFor(name).length ? undefined : closestCommand(name);
        return (
          <>
            <Warn>No manual entry for {name}.</Warn>{'\n'}
            <Dim>The documentation team is currently staring thoughtfully at the ceiling.</Dim>
            {closest ? (
              <>
                {'\n'}
                <Dim>did you mean</Dim> <Cmd>{`man ${closest}`}</Cmd>
                <Dim>?</Dim>
              </>
            ) : null}
          </>
        );
      }

      const extra = refuseExtra('man', args, args);
      if (extra) return extra;

      // Its neighbours in `help`, so one manual leads to the next.
      const group = commands.filter(other => other.group === command.group && !other.hidden);
      const at = group.findIndex(other => other.name === command.name);
      const seeAlso = [1, 2, 3]
        .map(step => group[(at + step) % group.length])
        .filter((other, index, all) => other && other.name !== command.name && all.indexOf(other) === index);
      const note = MAN_NOTES[command.name];
      return (
        <>
          <Dim>{`${command.name.toUpperCase()}(1)        Katheu Shell Manual`}</Dim>{'\n\n'}
          <Accent>NAME</Accent>{'\n'}
          {`    ${command.name} — ${command.summary}\n\n`}
          <Accent>SYNOPSIS</Accent>{'\n'}
          {`    ${command.usage ?? command.name}\n`}
          {command.aliases?.length ? (
            <>
              {'\n'}
              <Accent>ALIASES</Accent>{'\n'}
              {`    ${command.aliases.join(', ')}\n`}
            </>
          ) : null}
          {'\n'}
          <Accent>EXAMPLES</Accent> <Dim>(click one to run it)</Dim>{'\n'}
          {(EXAMPLES[command.name] ?? [command.name]).map(example => (
            <Fragment key={example}>
              {'    '}
              <Cmd>{example}</Cmd>
              {'\n'}
            </Fragment>
          ))}
          {note ? (
            <>
              {'\n'}
              <Accent>NOTES</Accent>{'\n'}
              {`    ${note}\n`}
            </>
          ) : null}
          {seeAlso.length ? (
            <>
              {'\n'}
              <Accent>SEE ALSO</Accent>{'\n'}
              {'    '}
              {seeAlso.map(other => (
                <Fragment key={other.name}>
                  <Cmd>{`man ${other.name}`}</Cmd>{' '}
                </Fragment>
              ))}
            </>
          ) : null}
        </>
      );
    },
  },
  {
    name: 'history',
    summary: 'show the commands you have explored (history -c clears)',
    usage: 'history [-c] [how many]',
    group: 'system',
    run: (args, ctx) => {
      const refused = refuseOption('history', args, 'c');
      if (refused) return refused;
      const { flags, operands } = splitFlags(args);
      if (flags.includes('c')) {
        ctx.state.history.length = 0;
        return <Dim>history cleared. a fresh start.</Dim>;
      }
      const extra = refuseExtra('history', args, operands);
      if (extra) return extra;
      const last = operands[0] ?? '';
      if (last && !/^\d+$/.test(last)) return <><Warn>history: {last}: not a number of commands.</Warn> <Cmd>history 5</Cmd></>;
      if (!ctx.state.history.length) {
        return <Dim>history is empty. try a command and come back. bravery is a habit.</Dim>;
      }
      // `history 5` is the last five, under the numbers they have in the full list
      const from = last ? Math.max(0, ctx.state.history.length - Number(last)) : 0;
      return ctx.state.history.map((entry, index) => index < from ? null : (
        <Fragment key={index}>
          <Dim>{String(index + 1).padStart(4)}</Dim>  {entry}{'\n'}
        </Fragment>
      ));
    },
  },
  {
    name: 'clear',
    summary: 'reset the terminal (Ctrl+L)',
    group: 'system',
    aliases: ['cls'],
    run: (_args, ctx) => ctx.clear(),
  },
  {
    name: 'banner',
    summary: 'print the welcome screen again',
    group: 'system',
    run: () => <Banner />,
  },
  {
    name: 'theme',
    summary: 'change the colour scheme',
    usage: `theme [${Object.keys(THEMES).join('|')}]`,
    group: 'system',
    completes: Object.keys(THEMES),
    run: (args, ctx) => {
      const name = (args[0] ?? '').toLowerCase();
      const extra = refuseSecond('theme', args, Object.keys(THEMES));
      if (extra) return extra;
      if (Object.hasOwn(THEMES, name)) {
        ctx.setPrefs({ theme: name as ThemeName });
        return <>theme set to <Accent>{name}</Accent>. <Dim>it will be remembered on this device.</Dim></>;
      }
      return (
        <>
          {name ? <><Warn>theme: unknown theme “{name}”</Warn>{'\n'}</> : null}
          <Rows
            rows={Object.entries(THEMES).map(([key, about]) => [
              <Cmd run={`theme ${key}`}>{key}</Cmd>,
              <Dim>{about}{key === ctx.prefs.theme ? '  ← current' : ''}</Dim>,
            ])}
          />
        </>
      );
    },
  },
  {
    name: 'font',
    summary: 'change the terminal font',
    usage: `font [${Object.keys(FONTS).join('|')}]`,
    group: 'system',
    completes: Object.keys(FONTS),
    run: (args, ctx) => {
      const name = (args[0] ?? '').toLowerCase();
      const extra = refuseSecond('font', args, Object.keys(FONTS));
      if (extra) return extra;
      if (Object.hasOwn(FONTS, name)) {
        ctx.setPrefs({ font: name as FontName });
        return <>font set to <Accent>{FONTS[name as FontName].label}</Accent>.</>;
      }
      return (
        <>
          {name ? <><Warn>font: unknown font “{name}”</Warn>{'\n'}</> : null}
          <Rows
            rows={Object.entries(FONTS).map(([key, font]) => [
              <Cmd run={`font ${key}`}>{key}</Cmd>,
              <Dim>{font.label}{key === ctx.prefs.font ? '  ← current' : ''}</Dim>,
            ])}
          />
        </>
      );
    },
  },
  {
    name: 'crt',
    summary: 'toggle old-monitor scanlines',
    usage: 'crt [on|off]',
    group: 'system',
    completes: ['on', 'off'],
    run: (args, ctx) => {
      const asked = args[0]?.toLowerCase();
      if (asked && asked !== 'on' && asked !== 'off') {
        return (
          <>
            <Warn>crt: it is either on or off.</Warn> <Cmd>crt on</Cmd> <Cmd>crt off</Cmd>
          </>
        );
      }
      const extra = refuseSecond('crt', args, ['on', 'off']);
      if (extra) return extra;
      const on = asked ? asked === 'on' : !ctx.prefs.crt;
      ctx.setPrefs({ crt: on });
      return on ? <>scanlines <Accent>on</Accent>. <Dim>please do not degauss the visitor.</Dim></> : <>scanlines <Accent>off</Accent>.</>;
    },
  },
  {
    name: 'whoami',
    summary: 'tell the terminal why you are here',
    group: 'system',
    run: (_args, ctx) => {
      ctx.state.mode = 'whoami';
      return (
        <>
          <Dim>visitor profile scan started...</Dim>{'\n\n'}
          what brings you here?{'\n\n'}
          {'  '}<Cmd run="1">1. hiring</Cmd>{'\n  '}<Cmd run="2">2. collaborating</Cmd>{'\n  '}
          <Cmd run="3">3. just exploring</Cmd>
        </>
      );
    },
  },
  {
    name: 'date',
    summary: 'print the current timestamp',
    group: 'system',
    usage: 'date [-u]',
    run: args => {
      const refused = refuseOption('date', args, 'u');
      if (refused) return refused;
      const { flags, operands } = splitFlags(args);
      if (operands.length) return <><Warn>date: only the time right now here.</Warn> <Cmd>date</Cmd> <Cmd>date -u</Cmd></>;
      const now = new Date();
      return <Accent>{flags.includes('u') ? now.toUTCString() : now.toString()}</Accent>;
    },
  },
  {
    name: 'uname',
    summary: 'reveal the machine identity',
    usage: 'uname [-a]',
    group: 'system',
    run: args => refuseOption('uname', args, 'as') ?? (args.some(arg => /^-.*a/.test(arg)) ? 'Linux katheu 6.8.0-52-generic x86_64 GNU/Linux' : 'Linux'),
  },
  {
    name: 'hostname',
    summary: 'print the host name',
    group: 'system',
    hidden: true,
    run: () => 'katheu',
  },
  {
    name: 'uptime',
    summary: 'how long this session has been running',
    group: 'system',
    run: (_args, ctx) => `up ${uptimeText(ctx)}, 1 visitor, load average: curious, curious, curious`,
  },
  {
    name: 'echo',
    summary: 'make the terminal repeat you',
    usage: 'echo [text]',
    group: 'system',
    run: (args, ctx) => {
      if (!args.length) return 'echo: you said nothing, but somehow it was profound.';
      const env = environment(ctx);
      // The arguments arrive with their quotes already taken off, as a shell would hand them over.
      return args.join(' ').replace(/\$([A-Z_]+)/g, (whole, name: string) => env[name] ?? whole);
    },
  },
  {
    name: 'env',
    summary: 'print the environment',
    group: 'system',
    hidden: true,
    run: (_args, ctx) =>
      Object.entries(environment(ctx))
        .map(([key, value]) => `${key}=${value}`)
        .join('\n'),
  },
  {
    name: 'which',
    summary: 'locate a command',
    usage: 'which command ...',
    group: 'system',
    hidden: true,
    completes: 'commands',
    run: args => {
      if (!args.length) {
        return (
          <>
            <Warn>which: which what?</Warn> <Dim>try</Dim> <Cmd>which mood</Cmd>
          </>
        );
      }
      return args.map((name, index) => {
        const command = findCommand(name.toLowerCase());
        return (
          <Fragment key={index}>
            {index ? '\n' : null}
            {command ? `/usr/bin/${command.name}` : <Warn>which: no {name} in PATH</Warn>}
          </Fragment>
        );
      });
    },
  },
  {
    name: 'neofetch',
    summary: 'a tiny system summary for this strange little universe',
    group: 'system',
    run: (_args, ctx) => (
      <div className="fetch">
        <pre aria-hidden="true">{' /\\_/\\\n( o.o )\n > ^ <'}</pre>
        <div>
          <Accent>visitor</Accent>@<Accent>katheu</Accent>{'\n'}
          <Dim>---------------------</Dim>{'\n'}
          <Rows
            rows={[
              [<Accent2>OS</Accent2>, 'human-centred software'],
              [<Accent2>Host</Accent2>, 'build-with-purpose'],
              [<Accent2>Kernel</Accent2>, 'curiosity 3.0'],
              [<Accent2>Uptime</Accent2>, uptimeText(ctx)],
              [<Accent2>Shell</Accent2>, 'ksh (katheu shell)'],
              [<Accent2>Theme</Accent2>, `${ctx.prefs.theme} · ${FONTS[ctx.prefs.font].label}`],
              [<Accent2>Locale</Accent2>, 'en_KE · sw_KE · fr (elementary)'],
              [<Accent2>Stack</Accent2>, 'python + fastapi + postgres + llms + people'],
            ]}
          />
        </div>
      </div>
    ),
  },
  {
    name: 'top',
    summary: 'see what is running',
    group: 'system',
    aliases: ['ps', 'htop'],
    hidden: true,
    run: () => (
      <>
        <Dim>{'  PID USER     %CPU %MEM COMMAND'}</Dim>{'\n'}
        {'    1 katheu   42.0  8.1 curiosity\n'}
        {'  204 katheu   27.5  6.4 python (fastapi)\n'}
        {'  512 katheu   18.2  4.0 lesson-planning\n'}
        {' 1234 visitor   4.1  0.2 reading-this\n'}
        <Dim>status: thinking deeply and shipping carefully</Dim>
      </>
    ),
  },
  {
    name: 'mood',
    summary: 'ask the live MoodForecast AI service how a place feels',
    usage: 'mood <place> | week <place> | <place> vs <place> | <activity> in <place> | activities <place> | api',
    group: 'fun',
    completes: MOOD_WORDS,
    run: mood,
  },
  {
    name: 'git',
    summary: 'status and log, more or less',
    usage: 'git <status|log>',
    group: 'system',
    hidden: true,
    completes: ['status', 'log'],
    run: args => {
      if (args[0] === 'status') {
        return (
          <>
            <Accent>On branch main</Accent>{'\n'}
            {'Your branch is feeling optimistic.\n'}
            {'Changes not staged for commit:\n'}
            {'  • still building a better portfolio\n'}
            {'  • still learning how humans actually use software'}
          </>
        );
      }
      if (args[0] === 'log') {
        return (
          <>
            <Warn>c9e4d2a</Warn>  build: more curiosity, less noise{'\n'}
            <Warn>b1027aa</Warn>  fix: psychology still matters{'\n'}
            <Warn>a1980fd</Warn>  feat: became more human-centred{'\n'}
            <Dim>the real history:</Dim> <Link href={`${LINKS.repo}/commits/main`}>github.com/KathFK1234/KathFK1234</Link>
          </>
        );
      }
      return <><Dim>git: try</Dim> <Cmd>git status</Cmd> <Dim>or</Dim> <Cmd>git log</Cmd></>;
    },
  },
  {
    name: 'sudo',
    summary: 'the dramatic hiring path (sudo hire-me)',
    usage: 'sudo hire-me',
    group: 'fun',
    completes: ['hire-me'],
    run: (args, _ctx, rest) => {
      if (args[0]?.toLowerCase() === 'hire-me') return hireMe();
      if (/^rm\b/.test(rest)) {
        return <Warn>nice try. the universe has backups, and they are also read-only.</Warn>;
      }
      return (
        <>
          <Warn>visitor is not in the sudoers file. This incident will be reported.</Warn>{'\n'}
          <Dim>(to nobody. but</Dim> <Cmd>sudo hire-me</Cmd> <Dim>works.)</Dim>
        </>
      );
    },
  },
  {
    name: 'exit',
    summary: 'try to leave',
    group: 'system',
    aliases: ['logout', 'quit'],
    hidden: true,
    run: () => (
      <>
        <Dim>logout: this session is attached to your curiosity. close the tab to leave, or stay and try</Dim>{' '}
        <Cmd>fortune</Cmd>
      </>
    ),
  },

  /* ----- fun ----- */
  {
    name: 'fortune',
    summary: 'a tiny burst of wisdom',
    group: 'fun',
    run: () => <Accent2>{FORTUNES[Math.floor(Math.random() * FORTUNES.length)]}</Accent2>,
  },
  {
    name: 'coffee',
    summary: 'because every serious build needs motivation',
    group: 'fun',
    run: () => (
      <>
        <Warn>Error: coffee not found.</Warn>{'\n'}Motivation module compensating with stubborn optimism.
      </>
    ),
  },
  {
    name: 'ping',
    summary: 'check that somebody is home',
    usage: 'ping [host]',
    group: 'fun',
    hidden: true,
    run: args => {
      const host = args[0] ?? 'katheu';
      return (
        <>
          {`PING ${host}: 56 data bytes\n`}
          {`64 bytes from ${host}: icmp_seq=0 time=0.042 ms\n`}
          {`64 bytes from ${host}: icmp_seq=1 time=0.039 ms\n`}
          <Dim>2 packets transmitted, 2 received, 0% packet loss. for a real reply:</Dim> <Cmd>contact</Cmd>
        </>
      );
    },
  },
  {
    name: 'vim',
    summary: 'open an editor',
    group: 'fun',
    aliases: ['vi', 'nano', 'emacs'],
    hidden: true,
    run: () => (
      <>
        <Warn>editor disabled: nobody has ever successfully exited.</Warn>{'\n'}
        <Dim>reading is free, though:</Dim> <Cmd>cat ~/README.md</Cmd>
      </>
    ),
  },
  ...['rm', 'mkdir', 'touch', 'mv', 'cp', 'chmod'].map(
    (name): Command => ({
      name,
      summary: 'not in this universe',
      group: 'fun',
      hidden: true,
      run: () => READ_ONLY(name),
    }),
  ),
];

/* Shown by `man`, each one clickable. A test runs every line, so they stay true. */
/* Files and folders are written from ~, so an example works from whatever folder it is clicked in. */
export const EXAMPLES: Record<string, string[]> = {
  ls: ['ls -l', 'ls -a', 'ls ~/projects'],
  cd: ['cd ~/projects', 'cd ~/projects/moodforecast-ai', 'cd ..', 'cd -'],
  cat: ['cat ~/README.md', 'cat -n ~/contact.txt', 'cat ~/projects/moodforecast-ai/README.md'],
  head: ['head ~/README.md', 'head -n 3 ~/contact.txt'],
  tail: ['tail ~/contact.txt', 'tail -n 2 ~/README.md'],
  wc: ['wc ~/README.md'],
  grep: ['grep psychology', 'grep friction ~/notes'],
  find: ['find mood', 'find . -name "*.py"', 'find ~/notes -type f', 'find . -maxdepth 1'],
  tree: ['tree ~/projects', 'tree -L 1'],
  open: ['open github', 'open linkedin', 'open moodforecast'],
  man: ['man mood', 'man grep', 'man man'],
  opensource: ['opensource', 'cat ~/open-source/kanvas-site.md', 'ls ~/open-source'],
  updates: ['updates', 'updates healing-hive', 'updates moodforecast-ai'],
  date: ['date', 'date -u'],
  history: ['history', 'history 5', 'history -c'],
  theme: ['theme', 'theme amber', 'theme matrix', 'theme paper'],
  font: ['font', 'font vt323', 'font jetbrains'],
  crt: ['crt on', 'crt off'],
  uname: ['uname', 'uname -a'],
  echo: ['echo hello $USER'],
  which: ['which mood'],
  mood: [
    'mood',
    'mood nairobi',
    'mood week tokyo',
    'mood nairobi vs reykjavik',
    'mood picnic in cape town',
    'mood activities mombasa',
    'mood surprise',
    'mood api',
  ],
  git: ['git status', 'git log'],
  sudo: ['sudo hire-me'],
  ping: ['ping katheu'],
};

const MAN_NOTES: Record<string, string> = {
  man: 'the manual for the manual. it is manuals all the way down.',
  cd: 'you cannot leave home. this is a feature, and also a metaphor.',
  cat: 'run it with no file at all. go on.',
  grep: 'searches what the files say, not just what they are called. that is find.',
  mood: 'every reading is live, from a service I built; the score is a rule of thumb from hand-set rules, not a measure of anyone. try a place you have never been.',
  sudo: 'there is exactly one thing you are allowed to do as root here.',
  coffee: 'known issue. will not fix.',
  vim: 'no visitor has ever needed the exit instructions.',
  exit: 'see also: closing the tab. but why would you.',
  fortune: 'run it twice. it rarely repeats itself; neither should a good engineer.',
  history: 'your own trail through this place. ↑ and ↓ walk it too.',
  theme: 'paper is the only one that works in direct sunlight.',
  whoami: 'answers a question with a question. a psychology degree will do that to you.',
  top: 'curiosity has been the top process since boot.',
};

const SHELL_OPERATORS = new Set(['|', '||', '&&', ';', '>', '>>', '2>', '<', '&']);
// The same without a space beside them: `ls|wc`, `pwd;ls`, `cat notes&&ls`, `2>/dev/null`. A smiley is not one of these.
const JOINED_OPERATOR = /[\w./~*-](?:\|{1,2}|&&|;)[\w./~]|^\d?>{1,2}[A-Za-z0-9./~&]/;

/** Whether a line pipes, redirects or chains commands. Inside quotes these are ordinary characters: `grep "|"`. */
function hasOperator(line: string): boolean {
  const words = line.replace(/"[^"]*"|'[^']*'/g, 'quoted').split(/\s+/);
  return words.some(word => SHELL_OPERATORS.has(word) || JOINED_OPERATOR.test(word) || /[\w./~*-];$/.test(word));
}
const SHORTCUTS: Record<string, string> = { ll: 'ls -l', la: 'ls -a', '..': 'cd ..', '~': 'cd ~' };

/** The line with a shortcut at its start written out in full, keeping what follows: `ll projects` is `ls -l projects`. */
function expandShortcut(line: string): string {
  const word = /^\S*/.exec(line)![0];
  const full = word.toLowerCase();
  return Object.hasOwn(SHORTCUTS, full) ? SHORTCUTS[full] + line.slice(word.length) : line;
}

export function findCommand(name: string): Command | undefined {
  return commands.find(command => command.name === name || command.aliases?.includes(name));
}

/** Every name a visitor can type, for completion and "did you mean". */
export function commandNames(includeHidden = true): string[] {
  return commands.filter(command => includeHidden || !command.hidden).map(command => command.name);
}

function whoamiAnswer(answer: string): ReactNode {
  const text = answer.trim().toLowerCase();

  // From the start of a word: there is a "hir" in third, too
  if (/^1\b/.test(text) || /\bhir|\bjob|recruit/.test(text)) {
    return (
      <>
        <Accent>hiring profile</Accent>{'\n'}
        Katheu Kilonzo: software engineer, backend and AI systems. A psychology graduate who starts with the people
        the software is for.{'\n\n'}
        {'What I bring:\n'}
        {'  • Python, FastAPI, Django REST Framework, PostgreSQL\n'}
        {'  • LLM applications: RAG, a Llama model through Groq, rules enforced on the output\n'}
        {'  • ETL and time-series forecasting\n'}
        {'  • Docker, CI and tests on every push; AWS Certified Cloud Practitioner\n'}
        {'  • React and TypeScript when the backend needs a face\n'}
        {'  • privacy and accessibility by default\n\n'}
        {'Featured work:\n'}
        {'  • MoodForecast AI\n  • Murengeti Lab System\n  • Healing Hive\n  • Kazi Hakika\n  • Chema\n\n'}
        <Accent2>Open to backend and AI engineering roles, in Nairobi or remote.</Accent2>
        {'\n'}
        Next steps: <Cmd>resume</Cmd> <Cmd>projects</Cmd> <Cmd>contact</Cmd> or <Cmd>sudo hire-me</Cmd> for the direct
        route.
      </>
    );
  }

  if (/^2\b/.test(text) || /collab|build|partner/.test(text)) {
    return (
      <>
        <Accent>collaboration profile</Accent>{'\n'}
        I enjoy building with people who care about quality, clarity, and thoughtful product decisions.{'\n\n'}
        {'Current interests:\n'}
        {'  • responsible AI: evaluation and safety\n'}
        {'  • where AI meets education and young people’s mental health\n'}
        {'  • self-hosted LLM infrastructure: inference, RAG pipelines, agents (learning it now)\n'}
        {'  • backend architecture and APIs\n\n'}
        Best next move: <Cmd>projects</Cmd> <Cmd>skills</Cmd> <Cmd>contact</Cmd>
      </>
    );
  }

  return (
    <>
      <Accent>explorer mode</Accent>{'\n'}
      I like curious people. This should feel a little like a playful system, but it still points to real work.
      {'\n\n'}
      Try any of these: <Cmd>fortune</Cmd> <Cmd>thinking</Cmd> <Cmd>psychology</Cmd> <Cmd>tree</Cmd>{' '}
      <Cmd>mood surprise</Cmd> <Cmd>theme</Cmd>{'\n\n'}
      The interface rewards curiosity more than certainty.
    </>
  );
}

/** The command or alias within two edits of what was typed, for "did you mean". */
function closestCommand(name: string): string | undefined {
  const names = commands.flatMap(command => [command.name, ...(command.aliases ?? [])]);
  const closest = names
    .map(candidate => ({ candidate, distance: editDistance(name.toLowerCase(), candidate) }))
    .sort((a, b) => a.distance - b.distance)[0];
  // A one- or two-character slip is only a slip if most of the word survived it.
  const near = closest && closest.distance <= 2 && closest.distance <= Math.max(name.length, closest.candidate.length) / 2;
  return near ? closest.candidate : undefined;
}

const HIRING_WORDS = new Set(['hire', 'hiring', 'recruit', 'recruiter', 'recruiting', 'job', 'jobs', 'work', 'career', 'careers']);
const squeezed = (name: string) => name.toLowerCase().replace(/[-_]/g, '');

/** The project folder a word names, from its start: `kazi`, `kazihakika` and `kazi-hakika` all do. */
function projectNamed(word: string): string | undefined {
  const wanted = squeezed(word);
  const projects = getNode(['projects']);
  if (wanted.length < 4 || projects?.type !== 'dir') return undefined;
  return listDir(projects).find(node => node.type === 'dir' && squeezed(node.name).startsWith(wanted))?.name;
}

/** The link a word names, however it is hyphenated. Mail is the email address. */
function linkNamed(word: string): string | undefined {
  const wanted = squeezed(word) === 'mail' ? 'email' : squeezed(word);
  return Object.keys(LINKS).find(name => name === wanted);
}

/** How to read a folder: its README if it has one, otherwise what is in it. */
function lookInto(path: string): string {
  const segments = resolvePath([], `${path}/README.md`);
  return segments ? `cat ${path}/README.md` : `ls ${path}`;
}

/** What to read about the project a word names: one of mine, or one I have contributed to (`kanvas`). */
function notesOn(word: string): string | undefined {
  const project = projectNamed(word);
  if (project) return lookInto(`~/projects/${project}`);
  const wanted = squeezed(word);
  const contribution = CONTRIBUTIONS.find(({ story }) => squeezed(story.split('/').pop()!).startsWith(wanted));
  return contribution && wanted.length >= 4 ? `cat ~/${contribution.story}` : undefined;
}

/** What answers a word that is not a command but names a link, a project or a reason to be here. */
function commandsFor(word: string): string[] {
  if (HIRING_WORDS.has(word.toLowerCase())) return ['hire-me', 'experience'];
  const project = projectNamed(word);
  const link = linkNamed(word) ?? (project && Object.keys(LINKS).find(name => squeezed(project).startsWith(name)));
  const notes = notesOn(word);
  return [...(notes ? [notes] : []), ...(link ? [`open ${link}`] : [])];
}

function unknownCommand(name: string): ReactNode {
  const answers = commandsFor(name);
  if (answers.length) {
    return (
      <>
        <Warn>ksh: command not found: {name}</Warn>{'\n'}
        <Dim>did you mean</Dim>{' '}
        {answers.map((answer, index) => (
          <Fragment key={answer}>
            {index ? <Dim> or </Dim> : null}
            <Cmd>{answer}</Cmd>
          </Fragment>
        ))}
        <Dim>?</Dim>
      </>
    );
  }
  const closest = closestCommand(name);
  const hints = [
    'this interface rewards curiosity more than precision.',
    'even good explorers need a map sometimes.',
    'command rejected by the universe. it happens.',
  ];
  return (
    <>
      <Warn>ksh: command not found: {name}</Warn>{'\n'}
      {closest ? (
        <>
          <Dim>did you mean</Dim> <Cmd>{closest}</Cmd><Dim>?</Dim>
        </>
      ) : (
        <>
          <Dim>{hints[Math.floor(Math.random() * hints.length)]} type</Dim> <Cmd>help</Cmd>{' '}
          <Dim>for the map.</Dim>
        </>
      )}
    </>
  );
}

/* What a shared ?cmd= link may run: commands that only read, so a link cannot put its own words on the page
   with echo, change a visitor's theme or history, or open a window. */
const DEEP_LINK_COMMANDS = new Set([
  'about', 'psychology', 'thinking', 'projects', 'opensource', 'updates', 'skills', 'stack', 'experience', 'education', 'volunteer',
  'writing', 'resume', 'contact', 'hire-me', 'whois', 'ls', 'cat', 'head', 'tail', 'wc', 'grep', 'find', 'tree', 'help', 'man',
  'mood',
]);

export function canDeepLink(line: string): boolean {
  const trimmed = line.trim();
  const name = tokenize(expandShortcut(trimmed))[0]?.toLowerCase();
  const command = name ? findCommand(name) : undefined;
  return !!command && DEEP_LINK_COMMANDS.has(command.name);
}

function safetyReply({ kind, lines }: SafetyReply): ReactNode {
  return (
    <>
      {kind === 'danger' ? (
        <>
          I'm really sorry this is happening to you. It is not your fault, and you deserve to be safe. This terminal
          cannot help with that, but people can, right now:
        </>
      ) : (
        <>
          It sounds like you may be going through something really painful. This terminal cannot help with that, but
          people can, right now:
        </>
      )}
      {'\n\n'}
      {lines.map(line => (
        <Fragment key={line.phone}>
          {'  '}
          <Link href={telHref(line.phone)}>{line.phone}</Link>
          {line.also ? (
            <>
              {' or '}
              <Link href={telHref(line.also)}>{line.also}</Link>
            </>
          ) : null}
          {'  '}
          {line.who}
          {'\n'}
        </Fragment>
      ))}
      {'\n'}
      Outside Kenya, <Link href="https://findahelpline.com">findahelpline.com</Link> lists free lines in your
      country.{' '}
      {kind === 'danger'
        ? 'If you can, get somewhere you feel safer or tell someone you trust.'
        : 'If you can, tell someone near you how you are feeling.'}
      {'\n'}
      <Dim>what you typed was not sent anywhere or kept in this terminal's history.</Dim>
    </>
  );
}

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Run one line. Output goes through `ctx.print`; the caller echoes the line itself. */
export async function execute(line: string, ctx: Ctx): Promise<void> {
  // A last semicolon ends the command and starts no other
  const trimmed = line.trim().replace(/([^\s;])\s*;$/, '$1');
  if (!trimmed) return;

  // Before anything else, so the words are never sent to a service or taken for a place.
  const safety = safetyReplyFor(trimmed);
  if (safety) {
    ctx.state.mode = null;
    ctx.print(safetyReply(safety));
    return;
  }

  if (ctx.state.mode === 'whoami') {
    ctx.state.mode = null;
    // A real command (typed, clicked in the nav, or a shortcut such as ll) cancels the question instead of answering it.
    const first = tokenize(expandShortcut(trimmed))[0]?.toLowerCase() ?? '';
    if (!findCommand(first) || first === 'hire-me') {
      ctx.print(whoamiAnswer(trimmed));
      return;
    }
  }

  const expanded = expandShortcut(trimmed);
  const [name, ...args] = tokenize(expanded);
  if (hasOperator(expanded)) {
    // What comes before the operator is the command to start with; a line that starts with one names none.
    const start = name.split(/[|;&<>]/)[0];
    ctx.print(
      <>
        <Warn>ksh: pipes, redirects and chains are not wired up in this universe.</Warn>{'\n'}
        <Dim>one command at a time. it is more mindful that way. start with</Dim>{' '}
        <Cmd>{start || 'help'}</Cmd>
      </>,
    );
    return;
  }
  const command = findCommand(name.toLowerCase());
  if (!command) {
    ctx.print(unknownCommand(name));
    return;
  }

  const rest = expanded.slice(expanded.indexOf(name) + name.length).trim();
  try {
    // Asked for help, a command answers with its manual instead of reading --help as a file or a place
    const manual = args[0] === '--help' && command.name !== 'echo' ? findCommand('man') : undefined;
    const output = await (manual ?? command).run(manual ? [command.name] : args, ctx, rest);
    if (output !== undefined && output !== null) ctx.print(output);
  } catch {
    ctx.print(<Warn>{command.name}: something went wrong. the universe apologises.</Warn>);
  }
}
