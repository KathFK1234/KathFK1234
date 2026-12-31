import { Fragment, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import projectData from '../data/projects.json';
import { DEFAULT_PREFS, loadHistory, loadPrefs, saveHistory } from '../prefs';
import { canDeepLink, commandNames, commands, CONTRIBUTIONS, createShellState, EXAMPLES, execute, tokenize, type Ctx } from './commands';
import { commonPrefix, complete, ghostFor, menuStatus } from './complete';
import { safetyReplyFor, type Helpline } from './crisis';
import { readEndpoints } from './mood';
import { Link } from './ui';
import { buildTree, describe as describeNode, displayPath, getNode, nameMatches, resolvePath, root, walk } from './fs';

// Keyed like the terminal keys each entry, so React's key warnings stay for real ones
const renderPrinted = (printed: ReactNode[]) =>
  renderToStaticMarkup(<>{printed.map((node, index) => <Fragment key={index}>{node}</Fragment>)}</>);

function shell() {
  const printed: ReactNode[] = [];
  let cleared = 0;
  const ctx: Ctx = {
    state: createShellState(),
    print: node => printed.push(node),
    clear: () => cleared++,
    prefs: { ...DEFAULT_PREFS },
    setPrefs: next => Object.assign(ctx.prefs, next),
  };
  const markup = async (line: string) => {
    printed.length = 0;
    await execute(line, ctx);
    return renderPrinted(printed);
  };
  const run = async (line: string) => (await markup(line)).replace(/<[^>]+>/g, '');
  // Only what the terminal prints as a warning, so a word in a synced commit subject is never taken for an error.
  const warnings = async (line: string) =>
    [...(await markup(line)).matchAll(/<span class="warn">(.*?)<\/span>/g)].map(match => match[1].replace(/<[^>]+>/g, '')).join('\n');
  return { ctx, run, markup, warnings, cleared: () => cleared };
}

// No test reaches the live service: one that does not say what the service answers gets 404s.
beforeEach(() => {
  serve({});
});
afterEach(() => vi.unstubAllGlobals());

describe('file system', () => {
  it('loads the content folder, including directory descriptions', () => {
    const projects = getNode(['projects']);
    expect(projects?.type).toBe('dir');
    expect(describeNode(projects!)).toMatch(/product, backend/);
    expect(getNode(['.secrets'])?.type).toBe('file');
  });

  it('gives every directory a description and at least one visible entry', () => {
    const dirs = walk([]).filter(entry => entry.node.type === 'dir');
    expect(dirs.length).toBeGreaterThan(20);
    for (const { node, segments } of dirs) {
      expect(describeNode(node), segments.join('/')).not.toBe('');
      expect(walk(segments).length, segments.join('/')).toBeGreaterThan(0);
    }
  });

  it('leaves out files the repository ignores', () => {
    const ignored = walk([]).filter(({ node }) => /^__pycache__$|\.pyc$|\.local$/.test(node.name));
    expect(ignored.map(({ segments }) => segments.join('/'))).toEqual([]);
  });

  it('resolves relative, absolute, home and parent paths', () => {
    expect(resolvePath([], 'projects/moodforecast-ai')).toEqual(['projects', 'moodforecast-ai']);
    expect(resolvePath(['projects'], '../notes')).toEqual(['notes']);
    expect(resolvePath(['projects'], '~/research')).toEqual(['research']);
    expect(resolvePath(['projects'], '/home/katheu/notes')).toEqual(['notes']);
    expect(resolvePath([], '../..')).toEqual([]);
    expect(resolvePath([], 'PROJECTS/')).toEqual(['projects']);
    expect(resolvePath([], 'nope')).toBeNull();
  });

  it('keeps same-named folders apart', () => {
    // `research` exists at the top level and inside mindconnect.
    expect(resolvePath(['projects', 'mindconnect'], 'research')).toEqual(['projects', 'mindconnect', 'research']);
    expect(resolvePath([], 'research')).toEqual(['research']);
  });

  it('builds a tree from a flat file map', () => {
    const tree = buildTree({ '/x/a/_about': 'alpha\n', '/x/a/b.md': '# Bee\n', '/x/_plan': 'shh' }, '/x/');
    const a = tree.children.get('a')!;
    expect(describeNode(a)).toBe('alpha');
    expect(describeNode(getNode(['a', 'b.md'], tree)!)).toBe('Bee');
    expect(displayPath(['a'])).toBe('~/a');
    expect(getNode(['a', '_about'], tree)).toBeNull();
    expect(tree.children.get('.plan')?.type).toBe('file');
    expect(root.type).toBe('dir');
  });
});

describe('commands', () => {
  it('tells the teaching note with LinkedIn’s names and the typing-practice redesign', async () => {
    const { run } = shell();
    const note = await run('cat research/education/teaching.md');
    expect(note).toMatch(/Murengeti Primary School/);
    expect(note).toMatch(/Joy-Village/);
    expect(note).toMatch(/stuck on level one/);
  });

  it('heads the home README with the LinkedIn role', async () => {
    const { run } = shell();
    const readme = await run('cat README.md');
    expect(readme).toMatch(/Katheu Kilonzo: software engineer, backend and AI systems/);
    expect(readme).toMatch(/starting with people/);
  });

  it('answers whoami from the LinkedIn framing, and its manual calls no one a psychologist', async () => {
    const { run } = shell();
    await run('whoami');
    const hiring = await run('1');
    expect(hiring).toMatch(/software engineer, backend and AI systems/);
    expect(hiring).toMatch(/• Chema\n/);
    expect(hiring).toMatch(/Open to backend and AI engineering roles, in Nairobi or remote\./);
    await run('whoami');
    expect(await run('2')).toMatch(/responsible AI: evaluation and safety/);
    expect(await run('man whoami')).not.toMatch(/psychologist/i);
  });

  it('describes Chema as on LinkedIn: a RAG backend, Llama through Groq, at Chakula (now Nawiri), private', async () => {
    const { run } = shell();
    const projects = await run('projects');
    expect(projects).toMatch(/Chema: a RAG backend for food-system intelligence, built at Chakula \(now Nawiri\)/);
    expect(projects).toMatch(/Llama model served through Groq.*enforced on\s+its output instead.*\(source is private\)/s);
    const note = await run('cat projects/chema-backend/README.md');
    expect(note).toMatch(/before it had any real users/);
    expect(note).not.toMatch(/Chakula Africa/);
    // Katheu asked (2026-12-02) for the people Chema was built with to be named, as on LinkedIn
    expect(projects.replace(/\s+/g, ' ')).toContain('built at Chakula (now Nawiri) in 2026 with Ben and Emmanuel.');
    expect(note.replace(/\s+/g, ' ')).toContain('(Feb 2026 to Apr 2026), with Ben and Emmanuel.');
  });

  it('lists the published poems under writing, also as poems and publications', async () => {
    const { run } = shell();
    const writing = await run('writing');
    expect(writing).toMatch(/May 2024\s*Perhaps I am the Devil &amp; Other poems\s*Ubwali Literary Magazine/);
    expect(writing).toMatch(/Apr 2024\s*Show Me Your Stars\s*Qwani Anthology/);
    expect(await run('poems')).toBe(writing);
    expect(await run('publications')).toBe(writing);
    expect(await run('resume')).toMatch(/writing/);
  });

  it('gives the LinkedIn role, languages and what Katheu is open to in resume, whois and neofetch', async () => {
    const { run } = shell();
    const resume = await run('resume');
    expect(resume).toMatch(/Software Engineer, Backend &amp; AI Systems/);
    expect(resume).toMatch(/English and Swahili \(native\) · French \(elementary\)/);
    expect(resume).toMatch(/open to backend and AI engineering roles, in Nairobi or remote/);
    const whois = await run('whois');
    expect(whois).toMatch(/LanguagesEnglish, Swahili, French \(elementary\)/);
    expect(whois).toMatch(/responsible AI, evaluation and safety/);
    expect(await run('neofetch')).toMatch(/Localeen_KE · sw_KE · fr \(elementary\)/);
  });

  it('lists volunteering as on LinkedIn, each with its dates', async () => {
    const { run } = shell();
    const volunteer = await run('volunteer');
    expect(volunteer).toMatch(/Nov 2024 to May 2025\s*Volunteer Educator, Joy-Village.*50\+ teens/s);
    expect(volunteer).toMatch(/Nov 2024 to Dec 2024\s*Social Media Support, UN Volunteers East and Southern Africa/);
    expect(volunteer).toMatch(/Sep 2023 to Dec 2023\s*Millennium Fellow, Millennium Campus Network.*40\+ youth/s);
  });

  it('lists education in LinkedIn’s order, shows ATF as still in progress, and only the strongest certifications', async () => {
    const { run } = shell();
    const education = await run('education');
    const schools = ['ATF AI School', 'Dev Weekends', 'ALX Africa', 'Ajira AWS re/Start', 'Dimewise Africa', 'Kenyatta University', 'Alliance Girls'];
    const at = schools.map(school => education.indexOf(school));
    expect(at.every(index => index >= 0), education).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(education).toMatch(/ATF AI School \(African Technology Forum\) \[in progress\]/);
    expect(education.match(/\[in progress\]/g)).toHaveLength(1);
    expect(education).toMatch(/Jan 2024 to Dec 2025\s*ALX Africa/);
    expect(education.match(/✓/g)).toHaveLength(4);
  });

  it('stacks about and experience on narrow screens, so long text is not squeezed beside its label', async () => {
    const { markup } = shell();
    expect(await markup('about')).toContain('class="rows rows-stack"');
    expect(await markup('experience')).toContain('class="rows rows-stack"');
  });

  it('lists experience as on LinkedIn, newest first, with the admissions role under work, not volunteering', async () => {
    const { run } = shell();
    const experience = (await run('experience')).replace(/&amp;/g, '&');
    const roles = [
      'School Lead Educator, TechLit Africa',
      'Back End Developer (intern), Chakula, now Nawiri',
      'TechLeap Apprentice, Zynamis',
      'Class Representative, Kenyatta University',
      'Student Psychologist (intern), Mathari National Teaching & Referral Hospital',
      'Global Admissions Committee Member, Millennium Campus Network',
      'Student Attaché (intern), KEMRI VCT centre at Kenyatta National Hospital',
    ];
    const at = roles.map(role => experience.indexOf(role));
    expect(at.every(index => index >= 0), experience).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(experience).toMatch(/under senior psychologists’ supervision/);
    expect(await run('volunteer')).not.toMatch(/Admissions/);
  });

  it('tells about from the LinkedIn About: both projects, what Katheu is learning, and what Katheu is open to', async () => {
    const { run } = shell();
    const about = await run('about');
    expect(about).toMatch(/I build backend and AI systems by starting with people\./);
    expect(about).toMatch(/Murengeti Lab System.*more than 200 tests/s);
    expect(about).toMatch(/Chakula \(now Nawiri\).*Chema.*Llama model served through\s+Groq/s);
    // The ATF course runs until March 2027; it must never read as finished
    expect(about).toMatch(/ATF AI School.*until March 2027/s);
    expect(about).toMatch(/open to.*backend and AI engineering roles, in Nairobi or remote/s);
    expect(about).not.toMatch(/psychologist/i);
  });

  it('words the scoring rules as the terminal does: an outlook about the weather, from hand-set rules', async () => {
    const { run } = shell();
    const rules = await run('cat ~/projects/moodforecast-ai/data/scoring-rules.md');
    expect(rules).toMatch(/score {5}energy {6}outlook\n/);
    expect(rules).toMatch(/0-24 {6}Very Low {4}weather likely to dampen mood/);
    expect(rules).toMatch(/never fitted to, or checked against, how people feel/);
  });

  it("says in mood's manual that the score is a rule of thumb, not that the numbers are real", async () => {
    const { run } = shell();
    const page = await run('man mood');
    expect(page).toMatch(/the score is a rule of thumb from hand-set rules, not a measure of anyone/);
    expect(page).not.toMatch(/numbers are real/);
  });

  it('refuses a find -type that is not d or f, even one named like a built-in', async () => {
    const { run } = shell();
    for (const line of ['find -type constructor mood', 'find . -type l', 'find . -type']) {
      expect(await run(line), line).toMatch(/^find: -type: say d for folders or f for files/);
    }
  });

  it('has unique names and aliases', () => {
    const all = commands.flatMap(command => [command.name, ...(command.aliases ?? [])]);
    expect(new Set(all).size).toBe(all.length);
  });

  it('runs every argument-free command without throwing', async () => {
    const { run } = shell();
    for (const name of commandNames()) {
      const out = await run(name);
      expect(out, name).not.toMatch(/something went wrong/);
    }
  });

  it('answers every listed command with something, even with no arguments', async () => {
    serve({});
    // Clicking a name in `help` runs it bare, so none of them may come back empty.
    for (const command of commands.filter(command => !command.hidden && command.name !== 'clear')) {
      const { run } = shell();
      expect((await run(command.name)).trim(), command.name).not.toBe('');
    }
    vi.unstubAllGlobals();
  });

  it('has a manual with working examples for every command', async () => {
    serve({});
    const { run } = shell();
    expect(await run('man')).toMatch(/What manual page do you want\?.*man [a-z]+.*man man.*help/s);
    expect(await run('man grpe')).toMatch(/No manual entry for grpe.*did you mean man grep\?/s);
    expect(await run('man zzzzzz')).not.toMatch(/did you mean/);
    expect(await run('man mail')).not.toMatch(/did you mean/);
    expect(await run('man grep')).toMatch(/GREP\(1\).*NAME.*SYNOPSIS.*EXAMPLES.*grep psychology.*NOTES.*SEE ALSO.*man find/s);
    expect(await run('man languages')).toMatch(/STACK\(1\).*ALIASES\s+languages/s);

    for (const name of Object.keys(EXAMPLES)) expect(commandNames(), name).toContain(name);
    const broken = /something went wrong|command not found|No such file|missing|unknown|usage:|No manual entry/;
    for (const [name, examples] of Object.entries(EXAMPLES)) {
      const manual = await run(`man ${name}`);
      for (const example of examples) {
        expect(manual, name).toContain(example.replace(/"/g, '&quot;'));
        // From home, and from a folder with none of the same files in it
        for (const folder of ['~', '~/notes/build-journal']) {
          const fresh = shell();
          await fresh.run(`cd ${folder}`);
          if (example === 'cd -' || example === 'cd ..') await fresh.run('cd ~/projects');
          expect(await fresh.warnings(example), `${example} in ${folder}`).not.toMatch(broken);
        }
      }
    }
    vi.unstubAllGlobals();
  });

  it('navigates with cd and reports the right place', async () => {
    const { ctx, run } = shell();
    await run('cd projects/moodforecast-ai');
    expect(await run('pwd')).toBe('/home/katheu/projects/moodforecast-ai');
    expect(await run('ls')).toMatch(/backend\/.*data\/.*frontend\//s);
    await run('cd ..');
    expect(ctx.state.cwd).toEqual(['projects']);
    await run('cd -');
    expect(ctx.state.cwd).toEqual(['projects', 'moodforecast-ai']);
    await run('cd');
    expect(ctx.state.cwd).toEqual([]);
    expect(await run('cd')).toMatch(/home, sweet home.*cd projects/s);
    expect(await run('cd ..')).toMatch(/already at home/);
  });

  it('refuses to cd or tree into files or missing paths', async () => {
    const { ctx, run } = shell();
    expect(await run('cd README.md')).toMatch(/Not a directory/);
    expect(await run('cd nowhere')).toMatch(/No such file or directory/);
    expect(await run('tree README.md')).toMatch(/Not a directory/);
    expect(await run('tree nowhere')).toMatch(/No such file or directory/);
    expect(ctx.state.cwd).toEqual([]);
  });

  it('reads files with cat, head, tail and wc', async () => {
    const { run } = shell();
    expect(await run('cat README.md')).toMatch(/Katheu Kilonzo/);
    expect(await run('cat')).toMatch(/I love cats/);
    expect(await run('cat projects')).toMatch(/Is a directory/);
    expect(await run('cat /etc/passwd')).toMatch(/Permission denied/);
    expect((await run('head -n 1 README.md')).trim().split('\n')).toHaveLength(1);
    expect((await run('tail -2 contact.txt')).trim()).toMatch(/Email is the fastest route/);
    expect(await run('wc contact.txt')).toMatch(/contact\.txt$/);
    // The count may sit right against the -n
    const readme = 'projects/kazi-hakika/README.md';
    for (const command of ['head', 'tail']) {
      for (const n of ['0', '2', '12', 'abc', '-3']) expect(await run(`${command} -n${n} ${readme}`), n).toBe(await run(`${command} -n ${n} ${readme}`));
    }
    expect(await run(`head -n2 ${readme}`)).not.toBe(await run(`head ${readme}`));
    expect(await run('head -n')).toMatch(/option requires an argument -- n/);
    expect(await run('tail README.md -n')).toMatch(/option requires an argument -- n/);
  });

  it('takes an option for an option, not for a file', async () => {
    const { run } = shell();
    expect(await run('wc contact.txt')).toMatch(/^ +\d+ +\d+ +\d+ contact\.txt$/);
    const [lines, words, characters] = (await run('wc contact.txt')).trim().split(/ +/);
    expect((await run('wc -l contact.txt')).trim()).toBe(`${lines} contact.txt`);
    expect((await run('wc contact.txt -w')).trim()).toBe(`${words} contact.txt`);
    expect((await run('wc -cl contact.txt')).trim().split(/ +/)).toEqual([lines, characters, 'contact.txt']);
    expect(await run('wc -l')).toMatch(/missing file operand/);
    expect(await run('wc -l projects/kazi-hakika')).toContain('try wc -l projects/kazi-hakika/README.md');
    expect(await run('ls -1')).toBe(await run('ls'));
    expect(await run('tree -L1')).toBe(await run('tree -L 1'));
    expect(await run('tree -L2 projects')).toBe(await run('tree -L 2 projects'));
    expect(await run('tree -L0')).toBe(await run('tree -L 0'));
    expect(await run('tree -L10')).toBe(await run('tree -L 10'));
  });

  it('starts a line for two files with a command that works, even when a word comes twice', async () => {
    const { ctx, run } = shell();
    for (const [line, first] of [
      ['ls notes notes', 'ls notes'], ['head -n 2 README.md 2', 'head -n 2 README.md'], ['tail contact.txt -n 2 2', 'tail contact.txt -n 2'],
      ['tree -L 2 projects 2', 'tree -L 2 projects'], ['cd notes notes', 'cd notes'], ['ls -- notes research', 'ls -- notes'],
    ]) {
      expect(await run(line), line).toBe(`${line.split(' ')[0]}: one at a time here. start with ${first}`);
      expect(await run(first), first).not.toMatch(/one at a time|No such file|not an option/);
      ctx.state.cwd = [];
    }
    await run('cd -- projects');
    expect(ctx.state.cwd).toEqual(['projects']);
  });

  it('answers for every word given to open, man and which, or says it takes one', async () => {
    const { run } = shell();
    expect(await run('open github linkedin')).toBe('open: one at a time here. start with open github');
    expect(await run('open README.md contact.txt')).toBe('open: one at a time here. start with open README.md');
    expect(await run('open kazi hakika')).toContain('opening kazihakika');
    expect(await run('open healing hive')).toContain('notes: cat ~/projects/healing-hive/README.md');
    expect(await run('man ls cat')).toBe('man: one at a time here. start with man ls');
    expect(await run('man 1 ls')).toBe(await run('man ls'));
    expect(await run('man 1')).toMatch(/^What manual page do you want/);
    expect(await run('which ls nothing vi')).toMatch(/^\/usr\/bin\/ls\s+which: no nothing in PATH\s+\/usr\/bin\/vim$/);
  });

  it('says when the value of an option cannot be used, rather than answering as if it was not there', async () => {
    const { run } = shell();
    for (const [line, value] of [
      ['head -n abc README.md', 'abc'], ['head -nabc README.md', 'abc'], ['head -n -3 README.md', '-3'], ['tail -n +3 contact.txt', '+3'],
      ['tail -n 1.5 contact.txt', '1.5'], ['head -n README.md', 'README.md'],
    ]) {
      const command = line.split(' ')[0];
      expect(await run(line), line).toMatch(new RegExp(`^${command}: ${value.replace(/[+.]/g, '\\$&')}: not a number of lines\\s+say how many lines: ${command} -n 3 `));
    }
    for (const line of ['find . -name', 'find -iname ""']) expect(await run(line), line).toMatch(/^find: -i?name: say which name to look for\. find \. -name/);
    for (const line of ['tree -L 0', 'tree -L0 projects', 'tree -Lx']) expect(await run(line), line).toMatch(/^tree: -L: say how many levels/);
    expect(await run('tree -L2 projects')).toBe(await run('tree -L 2 projects'));
    expect(await run('head -n 0 README.md')).toBe('');
  });

  it('matches a pattern with wildcards against the whole name, as a shell does', async () => {
    const { run } = shell();
    const names = async (line: string) => (await run(line)).trim().split(/\s+/).map(path => path.split('/').pop());
    expect(await names('find . -name "*mood*ai*"')).toContain('moodforecast-ai');
    expect(await names('find . -name "?EADME.md" -maxdepth 1')).toEqual(['README.md']);
    expect(new Set(await names('find . -name "q*.md"'))).toEqual(new Set(['questions.md']));
    expect((await names('find "*.py"')).every(name => name?.endsWith('.py'))).toBe(true);
    expect(await run('find . -name "eadme*"')).toMatch(/no paths matched “eadme\*”/);
    // A plain word is still any part of a name, and a star alone is every name
    expect(await names('find eadme')).toContain('README.md');
    expect(await run('find . -name "*"')).toBe(await run('find .'));
    for (const [name, pattern, fits] of [['aab', '*ab', true], ['abcabd', '*ab?', true], ['ab', 'a?b', false], ['ab', 'ab*', true], ['ab', '**', true], ['ab', 'b*', false]] as const) {
      expect(nameMatches(name, pattern), `${name} ${pattern}`).toBe(fits);
    }
    const started = Date.now();
    expect(nameMatches('a'.repeat(2000), '*a'.repeat(500) + 'b')).toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('does what cat -n and ls -l ask for, on a file too', async () => {
    const { run } = shell();
    const numbered = (await run('cat -n contact.txt README.md')).split('\n').filter(line => /^\s*\d+  /.test(line));
    const lines = (await run('wc -l contact.txt')).trim().split(/\s+/)[0];
    expect(numbered[0]).toMatch(/^\s*1  email:/);
    expect(numbered[Number(lines)]).toMatch(new RegExp(`^\\s*${Number(lines) + 1}  # Katheu Kilonzo`));
    expect(await run('cat contact.txt')).not.toMatch(/^\s*1  /);
    expect(await run('ls -l contact.txt')).toMatch(/^-rw-r--r--\s+\d+\s*contact\.txt\s*email:/);
    expect(await run('ls -l projects/murengeti-lab/README.md')).toMatch(/\d\s*projects\/murengeti-lab\/README\.md/);
    expect(await run('ls projects/murengeti-lab/README.md')).toBe('projects/murengeti-lab/README.md');
  });

  it('takes a folder after ll and la, as after the ls they stand for', async () => {
    const { ctx, run } = shell();
    expect(await run('ll projects')).toBe(await run('ls -l projects'));
    expect(await run('LA notes')).toBe(await run('ls -a notes'));
    expect(await run('.. notes')).toMatch(/^cd: one at a time here/);
    expect(canDeepLink('ll projects')).toBe(true);
    expect(canDeepLink('.. notes')).toBe(false);
    ctx.state.mode = 'whoami';
    expect(await run('ll projects')).toContain('moodforecast-ai');
  });

  it('takes "third" for exploring, not hiring, and a number with a full stop for the number', async () => {
    const { ctx, run } = shell();
    for (const [answer, reply] of [
      ['the third one', 'explorer mode'], ['third', 'explorer mode'], ['3.', 'explorer mode'], ['2.', 'collaboration profile'], ['1)', 'hiring profile'],
      ['we are hiring', 'hiring profile'], ['a job', 'hiring profile'], ['12', 'explorer mode'],
    ]) {
      ctx.state.mode = 'whoami';
      expect(await run(answer), answer).toContain(reply);
    }
  });

  it('refuses the options history, date and uname do not have, and does what the others ask', async () => {
    const { ctx, run } = shell();
    for (const [line, option] of [['history -d 3', '-d'], ['date -I', '-I'], ['date --utc', '--utc'], ['uname -r', '-r']]) {
      const command = line.split(' ')[0];
      expect(await run(line), line).toBe(`${command}: ${option}: not an option here. what it takes: man ${command}`);
    }
    ctx.state.history.push('ls', 'pwd', 'help');
    expect((await run('history 2')).trim().split(/\s*\n\s*/)).toEqual(['2  pwd', '3  help']);
    expect(await run('history 99')).toBe(await run('history'));
    expect(await run('date -u')).toMatch(/GMT$/);
    expect(await run('uname -a')).toMatch(/x86_64/);
    expect(await run('uname -s')).toBe('Linux');
  });

  it('leaves no word after history, date, theme, font or crt unanswered', async () => {
    const { ctx, run } = shell();
    ctx.state.history.push('ls', 'pwd');
    expect(await run('history abc')).toBe('history: abc: not a number of commands. history 5');
    expect(await run('history 1 2')).toBe('history: one at a time here. start with history 1');
    expect(await run('date tomorrow')).toBe('date: only the time right now here. date date -u');
    const before = { ...ctx.prefs };
    expect(await run('theme amber paper')).toBe('theme: one at a time here. start with theme amber');
    expect(await run('font vt323 jetbrains')).toBe('font: one at a time here. start with font vt323');
    expect(await run('crt on off')).toBe('crt: one at a time here. start with crt on');
    expect(ctx.prefs).toEqual(before);
    expect(await run('theme amber please')).toMatch(/theme set to amber/);
    expect(await run('history 5 -c')).toMatch(/history cleared/);
    expect(ctx.state.history).toEqual([]);
  });

  it('uses every word find is given: one folder, then what the name has to hold', async () => {
    const { run } = shell();
    expect(await run('find mood ai')).toBe('./projects/moodforecast-ai\n');
    expect(await run('find . -name "*mood*" -name "*.py"')).toBe(await run('find . -name "*mood*.py"'));
    expect(await run('find projects healing hive')).toBe('projects/healing-hive\n');
    for (const [line, asked] of [['find nowhere README.md', 'nowhere README.md'], ['find notes projects README', 'projects README']]) {
      expect(await run(line), line).toBe(`find: no paths matched “${asked}”.`);
    }
    expect(await run('find "*.md" notes')).toMatch(/^(\S*notes\S*\.md\n)+$/);
    expect(await run('find notes projects -name "*.md"')).toMatch(/^find: one at a time here\. start with find notes -name /);
  });

  it('keeps the quotes in the line it suggests, so the line can be run as it stands', async () => {
    const { run } = shell();
    for (const [line, first] of [
      ['ls "a b" c', 'ls "a b"'], ['cd \'a "b\' c', 'cd \'a "b\''], ['head -n 3 "a;b" c', 'head -n 3 "a;b"'], ['cat -n "a b"', ''],
      ['find notes research -name "* v2*"', 'find notes -name "* v2*"'], ['grep a b c', 'grep "a b c"'], ['grep \'a"b\' c d', 'grep \'a"b c d\''],
    ]) {
      const said = (await run(line)).replaceAll('&quot;', '"').replaceAll('&#x27;', "'");
      if (!first) { expect(said).toMatch(/No such file/); continue; }
      expect(said.endsWith(` ${first}`), said).toBe(true);
      expect(await run(first), first).not.toMatch(/one at a time|one word or phrase|not wired up/);
    }
  });

  it('says find has no [ ] or { } patterns, rather than that nothing matched', async () => {
    const { run } = shell();
    for (const line of ['find . -name "[a-c]*"', 'find "*.{md,py}"', 'find . -name "\\*"']) {
      expect(await run(line), line).toMatch(/^find: only \* and \? stand for other letters here\. find \. -name/);
    }
    expect(walk([]).filter(({ node }) => /[[\]{}\\]/.test(node.name))).toEqual([]);
  });

  it('reads the options of history and date as every other command does', async () => {
    const { ctx, run } = shell();
    expect(await run('date -uu')).toMatch(/GMT$/);
    expect(await run('date -- -u')).toMatch(/^date: only the time right now/);
    ctx.state.history.push('ls');
    expect(await run('history -- -c')).toBe('history: -c: not a number of commands. history 5');
    expect(ctx.state.history).toEqual(['ls']);
    expect(await run('history -cc')).toMatch(/history cleared/);
    expect(ctx.state.history).toEqual([]);
  });

  it('says it reads one file or folder at a time, rather than leave the second out', async () => {
    const { ctx, run } = shell();
    for (const [line, first] of [
      ['ls notes research', 'ls notes'], ['ls -l notes research', 'ls -l notes'], ['cd notes research', 'cd notes'], ['tree -L 1 notes research', 'tree -L 1 notes'],
      ['head -n 2 README.md contact.txt', 'head -n 2 README.md'], ['tail README.md contact.txt', 'tail README.md'], ['wc -l README.md contact.txt', 'wc -l README.md'],
    ]) {
      expect(await run(line), line).toBe(`${line.split(' ')[0]}: one at a time here. start with ${first}`);
    }
    expect(ctx.state.cwd).toEqual([]);
    expect(await run('grep people get stuck')).toMatch(/quotes keep a phrase together: grep (&quot;|")people get stuck/);
    // cat takes several, as it always has
    expect(await run('cat README.md contact.txt')).toMatch(/Katheu Kilonzo.*fastest route/s);
  });

  it('refuses an option a command does not have, rather than answering another question', async () => {
    const { run } = shell();
    for (const [line, option] of [
      ['grep -v psychology README.md', '-v'], ['grep -rl friction', '-rl'], ['grep friction --count', '--count'], ['ls -R projects', '-R'],
      ['ls -lat', '-lat'], ['cat -A contact.txt', '-A'], ['wc -m contact.txt', '-m'], ['tree -d', '-d'], ['head -c 5 README.md', '-c'], ['tail -f README.md', '-f'],
    ]) {
      const command = line.split(' ')[0];
      expect(await run(line), line).toBe(`${command}: ${option}: not an option here. what it takes: man ${command}`);
    }
    // One that asks for what it does anyway changes nothing
    expect(await run('grep -rin FRICTION notes')).toBe(await run('grep friction notes'));
    expect(await run('ls -lAh')).toBe(await run('ls -la'));
    // After -- a word is a word, even one that starts with a dash
    expect(await run('grep -- -n README.md')).toMatch(/no matches for “-n”/);
    expect(await run('ls -- projects')).toBe(await run('ls projects'));
    expect(await run('head -n 2 -- README.md')).toBe(await run('head -n 2 README.md'));
    for (const line of ['tree -L', 'tree -L few', 'tree -L -1']) expect(await run(line), line).toMatch(/tree: -L: say how many levels/);
  });

  it('answers --help and help <command> with the manual, and sends nothing anywhere', async () => {
    const calls = serve({});
    const { run } = shell();
    for (const name of commandNames().filter(name => name !== 'echo')) {
      const manual = (await run(`man ${name}`));
      const asked = [await run(`${name} --help`), await run(`help ${name}`)];
      expect(manual, name).toContain(`${name.toUpperCase()}(1)`);
      expect(asked, name).toEqual([manual, manual]);
    }
    expect(await run('cv --help')).toBe(await run('man resume'));
    expect(await run('help nope')).toMatch(/No manual entry for nope/);
    expect(await run('echo --help')).toBe('--help');
    expect(calls).toEqual([]);
  });

  it('searches real file contents and names', async () => {
    const { run } = shell();
    expect(await run('grep friction')).toMatch(/\.\/notes\/systems-thinking\/friction\.md:\d+:/);
    expect(await run('grep zzzznotthere')).toMatch(/no matches/);
    // Every path it prints can be read from where the visitor is, wherever it searched
    const { ctx, run: from } = shell();
    await from('cd research');
    for (const [line, start] of [['grep friction', './'], ['grep friction ../notes/', '../notes/'], ['grep friction ~/notes', '~/notes/'], ['grep friction ../notes/systems-thinking/friction.md', '../notes/']]) {
      const paths = (await from(line)).trim().split('\n').map(hit => hit.split(':')[0]);
      expect(paths.length, line).toBeGreaterThan(0);
      for (const path of paths) {
        expect(path.startsWith(start), `${line}: ${path}`).toBe(true);
        expect(getNode(resolvePath(ctx.state.cwd, path) ?? ['nowhere'])?.type, `${line}: ${path}`).toBe('file');
      }
    }
    expect(await run('find mood')).toMatch(/\.\/projects\/moodforecast-ai/);
    expect(await run('find . -name "*.py"')).toMatch(/main\.py/);
    expect(await run('tree projects')).toMatch(/\d+ directories, \d+ files/);
  });

  it('looks for files only in the folder find is given, and says when there is no such folder', async () => {
    const { ctx, run } = shell();
    const lines = async (line: string) => (await run(line)).trim().split('\n');
    const below = (folder: string[]) => walk(folder).filter(({ node }) => node.type === 'file');
    for (const line of ['find notes -type f', 'find notes/ -type f', 'find ~/notes -type f', 'find -type f notes/']) {
      const found = await lines(line);
      expect(found.length, line).toBe(below(['notes']).length);
      expect(found.every(path => /^(~\/)?notes\//.test(path)), line).toBe(true);
    }
    for (const line of ['find projects -name "*.md"', 'find projects .md', 'find projects -type f -iname "*.MD"']) {
      const found = await lines(line);
      expect(found.length, line).toBe(below(['projects']).filter(({ node }) => node.name.endsWith('.md')).length);
      expect(found.every(path => path.startsWith('projects/')), line).toBe(true);
    }
    expect(await run('find nowhere -name "*.md"')).toBe('find: nowhere: No such file or directory');
    // A path it prints can be read from where the visitor is, also from outside the folder
    await run('cd research');
    const [first] = await lines('find ../notes -type f');
    expect(first).toMatch(/^\.\.\/notes\//);
    expect(resolvePath(ctx.state.cwd, first)).not.toBeNull();
    // One word is still a name to search for, everywhere below here
    await run('cd');
    expect(await run('find notes')).toMatch(/^\.\/notes\n/m);
    expect(await run('find healing hive')).toBe(await run('find hive'));
    expect(await lines('find README.md -type f')).toEqual(['README.md']);
    expect((await lines('find')).length).toBe(walk([]).length);
    expect((await lines('find .')).length).toBe(walk([]).length);
  });

  it('looks only as deep as find is told, and refuses an option it does not have instead of skipping it', async () => {
    const { run } = shell();
    const lines = async (line: string) => (await run(line)).trim().split('\n');
    const within = (folder: string[], levels: number) => walk(folder).filter(({ segments }) => segments.length - folder.length <= levels);
    expect((await lines('find . -maxdepth 1')).length).toBe(within([], 1).length);
    expect((await lines('find projects -maxdepth 2')).length).toBe(within(['projects'], 2).length);
    expect(await lines('find . -maxdepth 1 -type d')).toEqual(within([], 1).filter(({ node }) => node.type === 'dir').map(({ node }) => `./${node.name}`));
    expect(await run('find projects -maxdepth 1 -name "*hive*"')).toBe('projects/healing-hive\n');
    expect(await run('find -maxdepth 9 mood -print')).toBe(await run('find mood'));
    expect(await run('find . -maxdepth 0')).toBe('find: nothing there to list.');
    for (const line of ['find . -maxdepth', 'find . -maxdepth -1', 'find . -maxdepth few']) {
      expect(await run(line), line).toMatch(/-maxdepth: say how many levels/);
    }
    for (const [line, option] of [['find . -not -name "*.md"', '-not'], ['find . -mtime 3', '-mtime'], ['find . -name "*.md" -delete', '-delete']]) {
      expect(await run(line), line).toMatch(new RegExp(`^find: ${option}: not an option here.*man find$`));
    }
  });

  it('handles flags, quotes and things a real shell would do differently', async () => {
    const { run } = shell();
    expect(await run('head -n 0 README.md')).toBe('');
    const dirs = await run('find . -type d');
    expect(dirs).toMatch(/\.\/projects\/moodforecast-ai\n/);
    expect(dirs).not.toMatch(/README\.md/);
    expect(await run('find . -type f -name "*.json"')).toBe('./projects/moodforecast-ai/data/sample-response.json\n');
    expect(await run('echo "a  b" $USER \'c\'')).toBe('a  b visitor c');
    expect(await run('open projects')).toMatch(/projects is a directory.*cd projects.*ls projects/s);
    expect(await run('open')).toMatch(/say what to open.*open github/s);
    expect(await run('crt maybe')).toMatch(/either on or off/);
    expect(await run('ls | wc')).toMatch(/pipes, redirects and chains.*ls/s);
    expect(await run('ls; pwd')).toMatch(/one command at a time/);
    expect(await run('cat README.md > x')).toMatch(/pipes, redirects/);
    // A line that starts with the operator has no command to offer; help is offered, never an empty button.
    for (const line of [';', '|', '&& ls', '> x']) {
      expect(await run(line), line).toMatch(/pipes, redirects.*start with help/s);
    }
    // Also with no space beside it, or after an argument; the words are not sent on as a file or a place
    for (const line of ['ls|wc', 'pwd;ls', 'ls projects; ls notes', 'cat contact.txt&&ls', 'mood nairobi; mood tokyo', 'find . 2>/dev/null', 'ls nowhere 2> errors', 'echo hi >x', 'grep "friction"|wc']) {
      expect(await run(line), line).toMatch(new RegExp(`pipes, redirects.*start with ${/^[a-z]+/.exec(line)![0]}$`, 's'));
    }
    // In quotes it is an ordinary character, a last semicolon only ends the line, and a smiley is a smiley
    expect(await run('grep ";" projects/kazi-hakika/README.md')).toMatch(/README\.md:\d+:/);
    expect(await run("echo 'a' '|' 'b;' c")).toBe('a | b; c');
    expect(await run('echo a"|b"c')).not.toMatch(/pipes/);
    expect(await run('ls projects;')).toBe(await run('ls projects'));
    expect(await run('pwd ;')).toBe(await run('pwd'));
    expect(await run('echo thanks ;) >_<')).toBe('thanks ;) &gt;_&lt;');
    // Suggestions only when most of the word matched.
    expect(await run(';x')).not.toMatch(/did you mean/);
    expect(await run('!!')).not.toMatch(/did you mean/);
    expect(await run('projcts')).toMatch(/did you mean projects/);
    for (const typo of ['Projcts', 'PROJCTS']) expect(await run(typo), typo).toMatch(/did you mean projects/);
    expect(await run('sl')).not.toMatch(/did you mean/);
  });

  it('hides dotfiles unless asked', async () => {
    const { run } = shell();
    expect(await run('ls')).not.toMatch(/\.secrets/);
    expect(await run('ls -a')).toMatch(/\.secrets/);
    expect(await run('ls -la')).toMatch(/drwxr-xr-x/);
  });

  it('handles the interactive whoami question', async () => {
    const { ctx, run } = shell();
    await run('whoami');
    expect(ctx.state.mode).toBe('whoami');
    const hiring = await run('1');
    expect(hiring).toMatch(/hiring profile/);
    // Every project of my own that the site follows is in the featured list
    for (const project of projectData.projects.filter(entry => !entry.team)) {
      expect(hiring, project.name).toContain(`• ${project.name}\n`);
    }
    expect(ctx.state.mode).toBeNull();
    // Running a command while the question is open cancels it.
    await run('whoami');
    expect(await run('pwd')).toBe('/home/katheu');
    expect(ctx.state.mode).toBeNull();
    // So does a shortcut for one
    for (const [shortcut, command] of [['ll', 'ls -l'], ['la', 'ls -a'], ['..', 'cd ..'], ['~', 'cd ~']]) {
      await run('whoami');
      expect(await run(shortcut), shortcut).toBe(await run(command));
      expect(ctx.state.mode).toBeNull();
    }
  });

  it('answers a line that sounds like crisis before the open question, and drops the question', async () => {
    const { ctx, run } = shell();
    await run('whoami');
    expect(await run('i want to die')).toMatch(/Kenya Red Cross/);
    expect(ctx.state.mode).toBeNull();
    expect(await run('pwd')).toBe('/home/katheu');
  });

  it('takes hire-me for an answer to the open question', async () => {
    const { run } = shell();
    await run('whoami');
    expect(await run('hire-me')).toMatch(/hiring profile/);
  });

  it('cuts a long search and says how much it left out, whatever the case', async () => {
    const { run } = shell();
    const found = await run('grep e');
    const [hits, more] = [found.match(/:\d+: /g)!.length, Number(/… and (\d+) more matches/.exec(found)![1])];
    const all = walk([]).reduce((sum, { node }) => sum + (node.type === 'file' ? node.content.split('\n').filter(line => /e/i.test(line)).length : 0), 0);
    expect(hits).toBe(30);
    expect(hits + more).toBe(all);
    expect(await run('grep PSYCHOLOGY')).toBe((await run('grep psychology')));
    expect(await run('grep zzzznotthere')).not.toMatch(/more matches/);
  });

  it('draws a tree to the depth asked for, folders first, and says when there is more below', async () => {
    const { run } = shell();
    const shallow = await run('tree -L 1');
    expect(shallow).not.toMatch(/│ {3}|^ {4}/m);
    expect(shallow).toMatch(/go deeper with tree -L 2/);
    expect(shallow.indexOf('research/')).toBeLessThan(shallow.indexOf('contact.txt'));
    expect(await run('tree projects/kazi-hakika')).not.toMatch(/go deeper/);
  });

  it('shows three changes a project, the latest project first, and the whole list of one asked for', async () => {
    const { run } = shell();
    const known = projectData.projects.filter(project => project.recent.length > 3);
    const overview = await run('updates');
    const order = [...projectData.projects].sort((a, b) => b.updated.localeCompare(a.updated)).map(project => overview.indexOf(project.name + ' —'));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThanOrEqual(0);
    const dates = (text: string) => text.match(/\d{4}-\d{2}-\d{2}(?! ·)/g)!.length;
    for (const { folder, recent } of known) expect(dates(await run(`updates ${folder}`)), folder).toBeGreaterThanOrEqual(recent.length);
    expect(dates(overview)).toBeLessThanOrEqual(projectData.projects.length * 5);
  });

  it('says how long the visit has lasted in seconds, minutes, then hours', async () => {
    const { ctx, run } = shell();
    for (const [seconds, said] of [[5, 'up 5 sec,'], [59, 'up 59 sec,'], [60, 'up 1 min,'], [59 * 60, 'up 59 min,'], [3660, 'up 1 h 1 min,']] as const) {
      ctx.state.startedAt = Date.now() - seconds * 1000;
      expect(await run('uptime')).toContain(said);
    }
  });

  it('leaves a name it does not know in echo, and answers sudo rm', async () => {
    const { run } = shell();
    expect(await run('echo $NOPE $USER')).toBe('$NOPE visitor');
    expect(await run('sudo rm -rf x')).toMatch(/the universe has backups/);
    expect(await run('sudo rmdir')).toMatch(/sudoers/);
  });

  it('keeps the legacy two-word commands and is case-insensitive', async () => {
    const { run } = shell();
    expect(await run('sudo hire-me')).toMatch(/access granted/);
    expect(await run('SUDO HIRE-ME')).toMatch(/access granted/);
    expect(await run('git status')).toMatch(/On branch main/);
    expect(await run('ABOUT')).toMatch(/Katheu Kilonzo/);
  });

  it('says what to do next when a folder is read as a file, and opens a link however it is hyphenated', async () => {
    const { run } = shell();
    expect(await run('cat projects/kazi-hakika')).toMatch(/Is a directory\s*try cat projects\/kazi-hakika\/README\.md or ls projects\/kazi-hakika/);
    expect(await run('head projects/kazi-hakika/')).toMatch(/try head projects\/kazi-hakika\/README\.md or ls projects\/kazi-hakika/);
    expect(await run('head -n 3 projects/kazi-hakika')).toContain('try head -n 3 projects/kazi-hakika/README.md');
    expect(await run('tail -2 projects/kazi-hakika')).toContain('try tail -n 2 projects/kazi-hakika/README.md');
    expect(await run('cat projects')).toMatch(/Is a directory\s*try ls projects/);
    expect(await run('cat projects')).not.toContain('README');
    await run('cd projects');
    expect(await run('cat ""')).toMatch(/try ls \.$/m);
    expect(await run('cat /')).toMatch(/try cat ~\/README\.md or ls ~$/m);
    expect(await run('cat kazi-hakika')).toContain('cat kazi-hakika/README.md');
    expect(await run('cat kazi-hakika/README.md')).toContain('Kazi Hakika');
    await run('cd ~');
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    for (const name of ['kazi-hakika', 'kazihakika', 'Kazi-Hakika', 'kazi hakika']) expect(await run(`open ${name}`), name).toMatch(/opening kazihakika/);
    expect(open).toHaveBeenCalledTimes(4);
    expect(await run('open git-hub now')).toMatch(/opening github/);
    expect(await run('open mail')).toMatch(/opening email/);
    expect(await run('open healing-hive')).toMatch(/no link or file called.*cat ~\/projects\/healing-hive\/README\.md/s);
    expect(await run('open nothing')).toMatch(/no link or file called.*try open github/s);
    vi.unstubAllGlobals();
  });

  it('points a word for a link, a project or hiring at what answers it, rather than guessing at a typo', async () => {
    const { run } = shell();
    expect(await run('github')).toMatch(/did you mean open github/);
    for (const word of ['email', 'e-mail', 'mail', 'MAIL']) expect(await run(word), word).toMatch(/did you mean open email\?/);
    for (const word of ['hire', 'hiring', 'recruiting', 'job', 'jobs', 'work', 'career', 'careers']) expect(await run(word), word).toMatch(/did you mean hire-me or experience/);
    for (const word of ['kazi', 'kazi hakika', 'Kazi-Hakika', 'kazihakika']) {
      expect(await run(word), word).toContain('cat ~/projects/kazi-hakika/README.md');
    }
    expect(await run('kazi')).toContain('open kazihakika');
    expect(await run('healing hive')).toContain('cat ~/projects/healing-hive/README.md');
    expect(await run('chema')).toContain('cat ~/projects/chema-backend/README.md');
    expect(await run('Kazi_Hakika')).toContain('cat ~/projects/kazi-hakika/README.md');
    expect(await run('HIRE')).toMatch(/did you mean hire-me or experience/);
    expect(await run('moodforecast-ai')).toContain('open moodforecast?');
    // Too short to name a project
    expect(await run('kaz')).not.toContain('~/projects');
    // Everything offered works, from any folder
    await run('cd notes');
    expect(await run('kazi')).toContain('cat ~/projects/kazi-hakika/README.md');
    expect(await run('cat ~/projects/kazi-hakika/README.md')).toContain('Kazi Hakika');
    for (const { node } of walk(['projects']).filter(entry => entry.segments.length === 2 && entry.node.type === 'dir')) {
      const offered = (await run(node.name)).match(/(?:cat|ls) ~\/projects\/[^ ?]+/)?.[0];
      expect(offered, node.name).toBeDefined();
      expect(await run(offered!), offered).not.toMatch(/No such file|Is a directory/);
    }
    // Other words are answered as before
    expect(await run('abuot')).toMatch(/did you mean about/);
    for (const word of ['constructor', '__proto__', 'zzzz']) expect(await run(word)).not.toMatch(/did you mean/);
  });

  it('suggests a close match for typos and documents every command', async () => {
    const { run } = shell();
    expect(await run('abuot')).toMatch(/did you mean about/);
    for (const name of commandNames()) expect(await run(`man ${name}`), name).toMatch(/NAME/);
  });

  it('changes preferences, clears, and expands variables', async () => {
    const { ctx, run, cleared } = shell();
    await run('theme amber');
    expect(ctx.prefs.theme).toBe('amber');
    expect(await run('theme nope')).toMatch(/unknown theme/);
    await run('font vt323');
    expect(ctx.prefs.font).toBe('vt323');
    await run('clear');
    expect(cleared()).toBe(1);
    expect(await run('echo hi $USER')).toBe('hi visitor');
  });

  it('says so when the mood service answers in a form it cannot read', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const { warnings } = shell();
    expect(await warnings('mood nairobi')).toMatch(/form this terminal cannot read/);
  });

  it('keeps every command standing whatever it is given', async () => {
    const odd = ['-', '-n abc', '-n -1', '-L abc', '__proto__', 'constructor', '../../..', '/etc/passwd', '[', '(', '\\', '.*'];
    odd.push('(a+)+$', '"', '$__proto__', '<script>', 'a'.repeat(5000), '. -name [', 'README.md/x');
    const { warnings } = shell();
    for (const name of commandNames().filter(name => name !== 'mood'))
      for (const arg of odd) expect(await warnings(`${name} ${arg}`), `${name} ${arg}`).not.toMatch(/went wrong/);
  });

  it('takes only a true for scanlines turned on', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{"crt":"off"}' });
    expect(loadPrefs().crt).toBe(false);
  });

  it('keeps at most 100 history entries, and only strings', () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) });
    saveHistory(Array.from({ length: 150 }, (_, index) => `cmd ${index}`));
    const history = loadHistory();
    expect(history).toHaveLength(100);
    expect(history.at(-1)).toBe('cmd 149');
    saved.set('katheu:history', JSON.stringify(['ls', 1, null, { a: 1 }]));
    expect(loadHistory()).toEqual(['ls']);
    vi.unstubAllGlobals();
  });

  it('starts clean from corrupted or blocked storage', () => {
    // A name that is not text cannot even be turned into one to look it up
    for (const value of ['{not json', 'null', '"text"', '[1]', '{"theme":{"toString":1},"font":{"toString":1}}', '{"theme":["amber"],"font":["vt323"]}']) {
      vi.stubGlobal('localStorage', { getItem: () => value });
      expect(loadPrefs()).toEqual(DEFAULT_PREFS);
      expect(loadHistory()).toEqual([]);
    }
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
    expect(loadHistory()).toEqual([]);
    expect(() => saveHistory(['ls'])).not.toThrow();
    vi.unstubAllGlobals();
  });

  it('lets a shared link run only commands that read', () => {
    for (const line of ['projects', 'cat README.md', 'mood nairobi', ' HELP ']) expect(canDeepLink(line)).toBe(true);
    for (const line of ['echo pay here', 'theme amber', 'history -c', 'open github', 'cd projects', 'nosuchcommand', ''])
      expect(canDeepLink(line)).toBe(false);
  });

  it('takes only its own themes, fonts and links, never built-in object names', async () => {
    const { ctx, run } = shell();
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    for (const name of ['constructor', 'toString', '__proto__']) {
      expect(await run(`theme ${name}`)).toMatch(/unknown theme/);
      expect(await run(`font ${name}`)).toMatch(/unknown font/);
      expect(await run(`open ${name}`)).toMatch(new RegExp(`no link or file called “${name}”`));
    }
    expect(ctx.prefs).toEqual(DEFAULT_PREFS);
    expect(open).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('answers a line that is a built-in object name as any other unknown command', async () => {
    const { run } = shell();
    for (const name of ['__proto__', 'constructor', 'toString', 'valueOf']) {
      expect(await run(name)).toContain(`command not found: ${name}`);
      expect(canDeepLink(name)).toBe(false);
    }
  });

  it('forgets a saved theme or font that is not one of its own', () => {
    const saved = JSON.stringify({ theme: 'constructor', font: 'toString', crt: true });
    vi.stubGlobal('localStorage', { getItem: () => saved });
    expect(loadPrefs()).toEqual({ ...DEFAULT_PREFS, crt: true });
    vi.unstubAllGlobals();
  });

  it('shows languages and tools from the generated data file', async () => {
    const { run } = shell();
    const stack = await run('stack');
    expect(stack).toMatch(/Python/);
    expect(stack).toMatch(/\d+%/);
    expect(stack).toMatch(/FastAPI/);
    // Hand-written skills stay; anything new from GitHub is appended once.
    const skills = await run('skills');
    expect(skills).toMatch(/the short answer: Python · FastAPI · PostgreSQL · LLMs\/RAG · AWS · Docker/);
    expect(skills).toMatch(/languages\s*Python, TypeScript, JavaScript, C, Shell/);
    expect(skills).toMatch(/ai\s*LLMs, RAG, prompt engineering/);
    // Detected testing tools join devops rather than a row of their own
    expect(skills).toMatch(/devops[^\n]*Playwright/);
    expect(skills).not.toMatch(/testing\s*pytest/);
    // LinkedIn dropped these, and studied-only tools stay out
    expect(skills).not.toMatch(/DigitalOcean|Postman|Figma|Canva|Ollama|Kubernetes|LangGraph/);
    // Once in the long answer, though the short answer above names it too
    expect(skills.split('the long answer')[1].match(/FastAPI/g)).toHaveLength(1);
    // Detected tools join the row for their category instead of a catch-all.
    expect(skills).toMatch(/frontend.*React, Vite/);
    expect(skills).toMatch(/backend.*PostgreSQL.*SQLAlchemy/);
    expect(skills).not.toMatch(/also on github/);
  });

  it('tokenizes quoted arguments', () => {
    expect(tokenize(`grep "two words" 'x y' z`)).toEqual(['grep', 'two words', 'x y', 'z']);
  });
});

/** Stands in for the MoodForecast AI service: answers each path from `routes`, 404 otherwise.
 *  Returns the paths asked for, leaving out the look at what the service offers. */
function serve(routes: Record<string, unknown>) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const path = decodeURIComponent(new URL(url).pathname + new URL(url).search);
    if (path !== '/openapi.json') calls.push(path);
    const route = Object.keys(routes).find(key => key.toLowerCase() === path.toLowerCase());
    if (!route) return new Response(JSON.stringify({ detail: 'Not Found' }), { status: 404 });
    const body = routes[route];
    // A string stands for the service turning the request down with that explanation.
    if (typeof body === 'string') return new Response(JSON.stringify({ detail: body }), { status: 422 });
    return new Response(JSON.stringify(body));
  });
  return calls;
}

const NAIROBI = {
  location: 'Nairobi, KE',
  weather: { temp_c: 24.3, feels_like_c: 25.5, condition: 'Mainly Clear', humidity: 48, wind_kph: 9.1, is_day: true },
  mood_score: 77,
  mood_label: 'Upbeat',
  baseline_score: 65,
  factors: [
    { label: 'Clear skies', delta: 15 },
    { label: 'Warm air', delta: -3 },
  ],
  energy_level: 'High',
  risk_level: 'Minimal',
  ai_summary: 'Mainly clear and 24°C in Nairobi, KE.',
  recommendations: ['Water the plants.'],
};

describe('mood', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('words the risk level about the weather, and says the score is only a rule of thumb', async () => {
    serve({ '/api/wellbeing/nairobi': { ...NAIROBI, risk_level: 'High' } });
    const { run } = shell();
    const out = await run('mood nairobi');
    expect(out).toContain('weather likely to dampen mood');
    expect(out).toContain('a rule of thumb from the weather alone, not a measure of how you feel.');
    expect(out).not.toMatch(/risk|estimate/);
  });

  it('keeps the bars of block characters from screen readers, which read the numbers beside them', async () => {
    serve({ '/api/wellbeing/nairobi': NAIROBI });
    const { markup } = shell();
    for (const html of [await markup('mood nairobi'), await markup('stack')]) {
      const bars = [...html.matchAll(/<span class="art"[^>]*>(?:(?!<\/span><\/span>).)*█/g)].map(match => match[0]);
      expect(bars.length).toBeGreaterThan(0);
      for (const bar of bars) expect(bar).toMatch(/^<span class="art" aria-hidden="true">/);
    }
  });

  it('asks for a place instead of assuming one', async () => {
    const calls = serve({});
    const { run } = shell();
    const out = await run('mood');
    expect(out).toMatch(/It needs a place/);
    expect(out.match(/mood [a-z]/g)!.length).toBeGreaterThanOrEqual(5);
    expect(out).toMatch(/what you type after mood is sent to the service[^\n]*cat ~\/privacy\.txt/);
    const note = await run('cat ~/privacy.txt');
    expect(note).toMatch(/Whatever you type after mood is sent/);
    expect(note).toMatch(/may be kept outside your country/);
    // A shared link can run mood, so the note says that too.
    expect(canDeepLink('mood nairobi')).toBe(true);
    expect(note).toMatch(/\?cmd=mood \.\.\. sends its place the same way/);
    expect(note).toMatch(/a line that sounds like crisis, or like someone is hurting or threatening you, is answered here with helplines, and is neither sent nor saved/);
    expect(note).toMatch(/This site is Katheu Kilonzo(?:'|&#x27;)s\./);
    expect(note).toMatch(/a request about your data: fkatheukilonzo@gmail\.com/);
    expect(note).toMatch(/legal basis, under Kenya(?:'|&#x27;)s Data Protection Act 2019, is legitimate interest/);
    expect(note).toMatch(/complain to Kenya(?:'|&#x27;)s Office of the Data Protection Commissioner: https:\/\/www\.odpc\.go\.ke/);
    expect(calls).toEqual([]);
  });

  it('reads "week in nairobi" as the week in Nairobi, not as a plan or a place called "in nairobi"', async () => {
    const calls = serve({});
    const { run } = shell();
    for (const [line, path] of [
      ['mood week in nairobi', '/api/forecast/nairobi'],
      ['mood forecast for cape town', '/api/forecast/cape town'],
      ['mood activities in mombasa', '/api/activities/mombasa'],
      ['mood random-activity at cairo', '/api/random-activity/cairo'],
      ['mood wellbeing in kigali', '/api/wellbeing/kigali'],
      // A plan still keeps its place after "in"
      ['mood run in kigali', '/api/activity/kigali?activity=run'],
    ]) {
      calls.length = 0;
      await run(line);
      expect(calls[0], line).toBe(path);
    }
  });

  it('asks which place when a line stops before one, rather than looking its own words up as a place', async () => {
    const calls = serve({
      '/openapi.json': { paths: Object.fromEntries(['wellbeing', 'activity', 'random-activity', 'forecast', 'tides'].map(name => [`/api/${name}/{location}`, { get: { parameters: name === 'tides' ? [{ name: 'date', in: 'query', required: true }] : [] } }])) },
    });
    for (const [line, said, before] of [
      ['mood random-activity', 'random-activity', 'mood random-activity'], ['mood wellbeing', 'wellbeing', 'mood wellbeing'], ['mood forecast', 'forecast', 'mood week'],
      ['mood in', 'in', 'mood'], ['mood picnic in', 'picnic in', 'mood picnic in'], ['mood week in', 'week in', 'mood week in'],
    ]) {
      expect(await shell().run(line), line).toMatch(new RegExp(`^mood ${said}: which place\\? ${before} \\p{L}`, 'u'));
    }
    expect(await shell().run('mood activity')).toBe('usage: mood &lt;activity&gt; in &lt;place&gt;');
    expect(await shell().run('mood tides')).toMatch(/^usage: mood tides &lt;place&gt; date=/);
    expect(calls).toEqual([]);
    await shell().run('mood week nairobi in kenya');
    expect(calls[0]).toBe('/api/forecast/nairobi in kenya');
  });

  it('shows the score, the reasons behind it and the weather', async () => {
    serve({ '/api/wellbeing/nairobi': NAIROBI });
    const { run } = shell();
    const out = await run('mood nairobi');
    expect(out).toMatch(/Nairobi, KE/);
    expect(out).toMatch(/77\/100 Upbeat/);
    expect(out).toMatch(/baseline 65 · Clear skies \+15 · Warm air −3/);
    // Whole numbers, as the summary under it ("24°C") and the service's page show them
    expect(out).toMatch(/Mainly Clear, 24°C, feels like 26°C, humidity 48%, wind 9 km\/h/);
    expect(out).not.toMatch(/24\.3|25\.5|9\.1/);
    expect(out).toMatch(/• Water the plants\./);
  });

  it('nudges towards places not looked up yet', async () => {
    serve({ '/api/wellbeing/nairobi': NAIROBI });
    const { ctx, run } = shell();
    for (let i = 0; i < 10; i++) {
      const suggested = (await run('mood nairobi')).split('where next?')[1].split('more on')[0];
      expect(suggested).toMatch(/mood [a-z]/);
      // Nairobi may be one side of a comparison, never the place to go next.
      expect(suggested).not.toMatch(/(mood|week|vs) nairobi(?! vs)/);
    }
    expect(ctx.state.mood.seen).toContain('Nairobi, KE');
  });

  it("uses the service's own questions when it sends them", async () => {
    const curiosity = [{ question: 'Feeling the heat? See how chilly Nuuk is right now.', location: 'Nuuk' }];
    serve({ '/api/wellbeing/nairobi': { ...NAIROBI, curiosity } });
    const { run } = shell();
    expect(await run('mood nairobi')).toMatch(/See how chilly Nuuk is right now\. mood nuuk/);
  });

  it('draws a score outside 0 to 100 as an empty or a full bar', async () => {
    for (const [score, bar] of [[150, '█'.repeat(20)], [-5, '░'.repeat(20)]] as const) {
      serve({ '/api/wellbeing/nairobi': { ...NAIROBI, mood_score: score } });
      const { run } = shell();
      expect(await run('mood nairobi')).toContain(bar);
    }
  });

  it('says it is night only when the service does, and counts a place once', async () => {
    serve({ '/api/wellbeing/nairobi': { ...NAIROBI, weather: { ...NAIROBI.weather, is_day: false } } });
    const { ctx, run } = shell();
    expect(await run('mood nairobi')).toContain('km/h, night');
    await run('mood nairobi');
    expect(ctx.state.mood.checked).toBe(1);
    serve({ '/api/wellbeing/nairobi': NAIROBI });
    expect(await run('mood nairobi')).not.toContain('km/h, night');
  });

  it('does not look for places like a single letter', async () => {
    const calls = serve({
      '/openapi.json': { paths: { '/api/locations': { get: {} }, '/api/wellbeing/{location}': { get: {} } } },
      '/api/wellbeing/x': 'no such place',
    });
    const { run } = shell();
    expect(await run('mood x')).toContain('no such place');
    expect(calls).toEqual(['/api/wellbeing/x']);
  });

  it('picks a place for the visitor', async () => {
    const calls = serve({});
    const { run } = shell();
    await run('mood surprise');
    expect(calls[0]).toMatch(/^\/api\/wellbeing\/[A-Z]/);
  });

  it('ignores a leading "in" before the place', async () => {
    const calls = serve({ '/api/wellbeing/nairobi': NAIROBI });
    const { run } = shell();
    expect(await run('mood in nairobi')).toMatch(/Nairobi, KE/);
    expect(calls).toEqual(['/api/wellbeing/nairobi']);
  });

  it('keeps multi-word places together', async () => {
    const calls = serve({ '/api/wellbeing/cape town': { ...NAIROBI, location: 'Cape Town, ZA' } });
    const { run } = shell();
    expect(await run('mood cape town')).toMatch(/Cape Town, ZA/);
    expect(calls).toEqual(['/api/wellbeing/cape town']);
  });

  it('scores the week ahead day by day', async () => {
    const day = { condition: 'Rain Showers', temp_max_c: 24.5, temp_min_c: 16, sunrise: '06:17', sunset: '18:24' };
    const daily = [
      { ...day, date: '2026-10-05', precipitation_chance: 53, mood_score: 65, mood_label: 'Steady' },
      { ...day, date: '2026-10-06', condition: 'Clear', precipitation_chance: null, mood_score: 80, mood_label: 'Upbeat' },
    ];
    serve({ '/api/forecast/nairobi': { location: 'Nairobi, KE', daily } });
    const { run } = shell();
    const out = await run('mood week nairobi');
    expect(out).toMatch(/Mon 5 Oct.*65 Steady.*Rain Showers, 16–25°C, 53% chance of rain or snow/s);
    expect(out).toMatch(/Tue 6 Oct.*80 Upbeat.*Clear, 16–25°C(?!, \d+% chance)/s);
    expect(out).toMatch(/the week ahead, scored day by day; the later days are less certain/);
    expect(out).toMatch(/best day: Tue 6 Oct \(80, Upbeat\)/);
    expect(out).toContain('a rule of thumb from the weather alone, not a measure of how you feel.');
    expect(out).toMatch(/daylight today 06:17–18:24/);
    expect(out).toMatch(/mood week [a-z]/);
    expect(await run('mood week')).toMatch(/which place\?.*mood week [a-z]/s);
    expect(await run('mood forecast atlantis')).toMatch(/service is up/);
  });

  it('compares two places in the whole degrees it shows', async () => {
    const warm = { ...NAIROBI, weather: { ...NAIROBI.weather, temp_c: 24.4 } };
    const cool = { ...NAIROBI, location: 'Tokyo, JP', weather: { ...NAIROBI.weather, temp_c: 18.5 } };
    serve({ '/api/wellbeing/nairobi': warm, '/api/wellbeing/tokyo': cool });
    const { run } = shell();
    const out = await run('mood nairobi vs tokyo');
    expect(out).toMatch(/Mainly Clear, 24°C.*Mainly Clear, 19°C/s);
    expect(out).toMatch(/Nairobi is 5°C warmer\./);
    expect(out).not.toMatch(/24\.4|18\.5/);
  });

  it('compares two places', async () => {
    const tokyo = {
      ...NAIROBI,
      location: 'Tokyo, JP',
      mood_score: 58,
      mood_label: 'Mellow',
      weather: { ...NAIROBI.weather, temp_c: 18.1, condition: 'Rain', is_day: false },
    };
    const calls = serve({ '/api/wellbeing/nairobi': NAIROBI, '/api/wellbeing/tokyo': tokyo });
    const { ctx, run } = shell();
    const out = await run('mood nairobi vs tokyo');
    expect(calls).toHaveLength(2);
    expect(out).toMatch(/Nairobi, KE.*Tokyo, JP/s);
    expect(out).toMatch(/77\/100 Upbeat.*58\/100 Mellow/s);
    expect(out).toMatch(/Nairobi is having the better day, 19 points ahead of Tokyo\. Nairobi is 6°C warmer\./);
    expect(out).toContain('a rule of thumb from the weather alone, not a measure of how you feel.');
    expect(out).toMatch(/mood nairobi vs (?!tokyo|nairobi)[a-z]/);
    expect(ctx.state.mood.checked).toBe(2);
    expect(await run('mood tokyo vs tokyo')).toMatch(/A tie: both sit at 58\. Same temperature, too\./);
    expect(await run('mood nairobi vs atlantis')).toMatch(/“atlantis”/);
    expect(await run('mood nairobi vs')).toMatch(/takes two places.*mood nairobi vs [a-z]/s);
  });

  it('says vs is for how two places feel now, rather than look both up as one place', async () => {
    const calls = serve({});
    for (const [line, first] of [
      ['mood week nairobi vs tokyo', 'mood week nairobi'], ['mood forecast cape town versus cairo', 'mood forecast cape town'],
      ['mood activities mombasa vs lamu', 'mood activities mombasa'], ['mood picnic in nairobi vs. tokyo', 'mood picnic in nairobi'],
    ]) {
      expect(await shell().run(line), line).toBe(`mood vs: it compares how two places feel right now, and nothing else. start with ${first}`);
    }
    expect(await shell().run('mood "  "')).toMatch(/It needs a place/);
    expect(calls).toEqual([]);
  });

  it('never suggests half a line when vs stands where a place belongs', async () => {
    serve({});
    for (const line of ['mood nairobi vs vs tokyo', 'mood week vs tokyo', 'mood picnic in vs tokyo']) {
      expect(await shell().run(line), line).not.toContain('start with');
    }
  });

  it('compares one pair when three places are named, and says so', async () => {
    const calls = serve({});
    expect(await shell().run('mood nairobi vs cape town versus cairo')).toBe('mood vs: two places at a time. start with mood nairobi vs cape town');
    expect(await shell().run('mood nairobi vs tokyo vs')).toContain('start with mood nairobi vs tokyo');
    expect(await shell().run('mood vs vs')).toMatch(/takes two places/);
    expect(calls).toEqual([]);
  });

  it('lists what the service offers and uses endpoints it was never told about', async () => {
    const location = { name: 'location', in: 'path', required: true };
    const openapi = {
      paths: {
        '/api/wellbeing/{location}': { get: { description: 'Get mood and wellbeing score for a location.\n\nMore.' } },
        '/api/sleep/{location}': {
          get: {
            summary: 'Get Sleep',
            description: 'How well the night suits sleep.',
            parameters: [location, { name: 'hours', in: 'query', required: true }],
          },
        },
        '/api/subscribe': { post: {} },
        '/health': { get: {} },
      },
    };
    expect(readEndpoints(openapi).map(endpoint => endpoint.name)).toEqual(['sleep', 'wellbeing']);

    const sleep = {
      location: 'Kigali, RW',
      sleep_score: 81,
      cool_enough: true,
      tips: ['Open a window.'],
      best_window: { from: '22:00', to: '06:00' },
    };
    const calls = serve({ '/openapi.json': openapi, '/api/sleep/kigali?hours=8': sleep });
    const { run } = shell();

    const listed = await run('mood api');
    expect(listed).toMatch(/what the live service offers right now/);
    expect(listed).toMatch(/mood &lt;place&gt;.*Get mood and wellbeing score for a location\./s);
    expect(listed).toMatch(/mood sleep &lt;place&gt; hours=&lt;hours&gt;.*How well the night suits sleep\..*picked up on its own/s);
    expect(listed).not.toMatch(/subscribe|health/);

    const out = await run('mood sleep kigali hours=8');
    expect(calls).toEqual(['/api/sleep/kigali?hours=8']);
    expect(out).toMatch(/Kigali, RW.*sleep score.*81.*cool enough.*yes.*tips.*Open a window\..*best window.*from 22:00 · to 06:00/s);
    expect(out).toMatch(/mood sleep [a-z]/);
    expect(await run('mood sleep kigali')).toMatch(/usage: mood sleep &lt;place&gt; hours=&lt;hours&gt;/);
    // Once the service has been asked, the guide lists the new endpoint too.
    expect(await run('mood')).toMatch(/mood sleep &lt;place&gt;/);
  });

  it('judges a plan once the service can', async () => {
    const advice = {
      location: 'Mombasa, KE',
      weather: NAIROBI.weather,
      activity: 'swimming',
      recognised: true,
      verdict: 'go',
      headline: 'Green light for swimming. Enjoy!',
      reasons: ['Mainly clear and 24°C — good conditions for getting in the water.'],
      suggestion: null,
      curiosity: { question: 'Curious how swimming is looking elsewhere? Compare with:', places: ['Zanzibar', 'Malé'] },
    };
    const openapi = { paths: { '/api/activity/{location}': { get: {} }, '/api/wellbeing/{location}': { get: {} } } };
    const calls = serve({
      '/openapi.json': openapi,
      '/api/activity/mombasa?activity=swim': advice,
      '/api/activity/mombasa?activity=can+i+juggle': {
        ...advice,
        activity: 'time outdoors',
        recognised: false,
        verdict: 'skip',
        suggestion: 'Try a museum.',
        curiosity: null,
      },
      '/api/wellbeing/mombasa': NAIROBI,
    });
    const { run } = shell();

    const out = await run('mood swim in mombasa');
    expect(calls).toEqual(['/api/activity/mombasa?activity=swim']);
    expect(out).toMatch(/Mombasa, KE — swimming/);
    expect(out).toMatch(/go: Green light for swimming\. Enjoy!/);
    expect(out).toMatch(/• Mainly clear and 24°C/);
    expect(out).toMatch(/Compare with: mood swim in zanzibar.*mood swim in malé/s);
    expect(out).not.toMatch(/plans it knows well/);

    const unknown = await run('mood can i juggle in mombasa');
    expect(unknown).toMatch(/skip:.*Try a museum\..*plans it knows well: mood [a-z ]+ in mombasa/s);
    expect(unknown).toMatch(/mood can i juggle in (?!mombasa)[a-z]/);

    expect(await run('mood')).toMatch(/mood &lt;activity&gt; in &lt;place&gt;/);
    expect(await run('mood mombasa')).toMatch(/or ask about a plan: mood [a-z ]+ in mombasa/);
    expect(await run('mood activity mombasa')).toMatch(/usage: mood &lt;activity&gt; in &lt;place&gt;/);
  });

  it('presents new endpoints by the shape of their answer', async () => {
    const pick = {
      location: 'Nairobi, KE',
      weather: NAIROBI.weather,
      activity: 'rugby',
      verdict: 'skip',
      headline: "Today's pick for Nairobi: rugby.",
      reasons: ['Touch rugby counts.'],
      curiosity: { question: 'Compare with:', places: ['Lisbon'] },
    };
    const names = ['running', 'a walk', 'cycling', 'hiking', 'football', 'tennis', 'golf', 'a picnic', 'fishing'];
    const list = [...names, 'camping', 'swimming', 'reading', 'a nap'].map(name => ({ name, prompt: `Try ${name}` }));
    const paths = ['activities', 'activity', 'random-activity', 'tides', 'wellbeing'].map(name => [
      `/api/${name}/{location}`,
      { get: {} },
    ]);
    serve({
      '/openapi.json': { paths: Object.fromEntries(paths) },
      '/api/random-activity/nairobi': pick,
      '/api/activities/nairobi': list,
      '/api/tides/mombasa': ['high 06:10', 'low 12:20'],
    });
    const { run } = shell();

    // A verdict on an activity looks the same whichever endpoint sent it.
    const picked = await run('mood random-activity nairobi');
    expect(picked).toMatch(/Nairobi, KE — rugby\s+skip: Today&#x27;s pick for Nairobi: rugby\./);
    expect(picked).toMatch(/Compare with: mood rugby in lisbon/);
    expect(picked).toMatch(/not feeling it\? mood random-activity nairobi/);
    expect(picked).toMatch(/what does suit Nairobi right now: mood activities nairobi/);

    const listed = await run('mood activities nairobi');
    expect(listed).toMatch(/Try running.*mood running in nairobi.*Try reading.*mood reading in nairobi/s);
    expect(listed).toMatch(/also: a nap/);
    expect(listed).toMatch(/cannot choose\? mood random-activity nairobi/);

    expect(await run('mood tides mombasa')).toMatch(/Mombasa — tides.*high 06:10, low 12:20.*mood tides [a-z]/s);
  });

  it('uses endpoints that are not about one place', async () => {
    const openapi = {
      paths: {
        '/api/wellbeing/{location}': { get: {} },
        '/api/activity/{location}': { get: {} },
        '/api/activities/{location}': { get: {} },
        '/api/activities': { get: { description: 'Names of the activities the advisor knows.' } },
        '/api/locations': { get: { description: 'Suggest locations.', parameters: [{ name: 'q', in: 'query', required: true }] } },
      },
    };
    expect(readEndpoints(openapi).map(endpoint => `${endpoint.name}:${endpoint.place}`)).toEqual([
      'activities:false',
      'activities:true',
      'activity:true',
      'locations:false',
      'wellbeing:true',
    ]);
    const places = [
      { name: 'Nairobi', country: 'Kenya', label: 'Nairobi, Nairobi County, Kenya' },
      { name: 'Nairo', country: 'Japan', label: 'Nairo, Hokkaido, Japan' },
    ];
    const calls = serve({
      '/openapi.json': openapi,
      '/api/activities': ['running', 'a picnic', 'underwater chess', 'zorbing'],
      '/api/activities/nairobi': [{ name: 'running', prompt: 'Go for a run' }],
      '/api/locations?q=nai': places,
      '/api/wellbeing/nairobi': NAIROBI,
    });
    const { ctx, run } = shell();

    const listed = await run('mood api');
    expect(listed).toMatch(/mood activitiesNames of the activities the advisor knows\. \(picked up on its own\)/);
    expect(listed).toMatch(/mood locations &lt;q&gt;/);

    expect(await run('mood activities')).toMatch(/running, a picnic, underwater chess, zorbing.*ask about any of them: mood /s);
    expect(await run('mood activities nairobi')).toMatch(/\.\.\.Nairobi — what is practical.*Go for a run.*mood running in nairobi/s);
    expect(await run('mood locations nai')).toMatch(/mood Nairobi, Kenya\s+mood Nairo, Japan/);
    expect(await run('mood locations')).toMatch(/usage: mood locations &lt;q&gt;/);
    expect(calls).toContain('/api/locations?q=nai');

    // Activities the service has added since the last sync are suggested and completed too.
    expect(ctx.state.mood.plans).toEqual(expect.arrayContaining(['underwater chess', 'zorbing']));
    expect(complete('mood zor', []).lines).toEqual(['mood zorbing']);
  });

  it("passes on the service's own explanations and suggests places like the one typed", async () => {
    const openapi = {
      paths: {
        '/api/wellbeing/{location}': { get: {} },
        '/api/forecast/{location}': { get: {} },
        '/api/locations': { get: { parameters: [{ name: 'q', in: 'query', required: true }] } },
      },
    };
    serve({
      '/openapi.json': openapi,
      '/api/wellbeing/nairobbi': "We couldn't find 'nairobbi'. Check the spelling, or add the country.",
      '/api/locations?q=nair': [{ name: 'Nairobi', country: 'Kenya' }],
    });
    const { run } = shell();
    const out = await run('mood nairobbi');
    expect(out).toMatch(/We couldn&#x27;t find &#x27;nairobbi&#x27;\. Check the spelling, or add the country\./);
    expect(out).toMatch(/did you mean: mood Nairobi, Kenya\s+or head somewhere else: mood [a-z]/);

    vi.stubGlobal('fetch', async (url: string) =>
      url.endsWith('/openapi.json')
        ? new Response(JSON.stringify(openapi))
        : new Response(JSON.stringify({ detail: 'The weather service is taking too long to answer.' }), { status: 504 }),
    );
    expect(await run('mood week tokyo')).toMatch(/service is up.*HTTP 504.*The weather service is taking too long to answer\./s);
  });

  it('says so when the service cannot judge plans yet', async () => {
    const calls = serve({ '/openapi.json': { paths: { '/api/wellbeing/{location}': { get: {} } } } });
    const { run } = shell();
    expect(await run('mood picnic in cape town')).toMatch(/cannot judge plans yet.*mood cape town/s);
    expect(calls).toEqual([]);
    expect(await run('mood')).not.toMatch(/in &lt;place&gt;/);
  });

  it('shows fields the service has added since', async () => {
    serve({ '/api/wellbeing/nairobi': { ...NAIROBI, air_quality: 'Good', pollen: { grass: 'low' } } });
    const { run } = shell();
    const out = await run('mood nairobi');
    expect(out).toMatch(/also new from the service:.*air quality.*Good.*pollen.*grass low/s);
    serve({ '/api/wellbeing/nairobi': NAIROBI });
    expect(await run('mood nairobi')).not.toMatch(/also new/);
  });

  it('falls back to the last sync when the service will not say what it offers', async () => {
    serve({});
    const { run } = shell();
    const listed = await run('mood api');
    expect(listed).toMatch(/did not answer/);
    expect(listed).toMatch(/mood week &lt;place&gt;/);
  });

  it('asks the service again after it failed to answer once, rather than giving up for the visit', async () => {
    serve({});
    const { run } = shell();
    expect(await run('mood api')).toMatch(/did not answer/);
    serve({ '/openapi.json': { paths: { '/api/wellbeing/{location}': { get: {} } } } });
    expect(await run('mood api')).toMatch(/what the live service offers right now/);
  });

  it('explains an unknown place, a failing service and no connection', async () => {
    serve({ '/api/wellbeing/atlantis': "Location 'atlantis' not found" });
    const { run } = shell();
    expect(await run('mood atlantis')).toMatch(/Location &#x27;atlantis&#x27; not found.*head somewhere else: mood [a-z]/s);
    expect(await run('mood nairobi')).toMatch(/service is up.*HTTP 404/s);
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed');
    });
    expect(await run('mood nairobi')).toMatch(/could not reach the MoodForecast AI service/);
  });

  it('says the service answered in a form it cannot read, not that it could not be reached', async () => {
    vi.stubGlobal('fetch', async () => new Response('<!doctype html><p>a page, not JSON</p>', { status: 200 }));
    const { run } = shell();
    const out = await run('mood nairobi');
    expect(out).toMatch(/MoodForecast AI answered in a form this terminal cannot read/);
    expect(out).not.toMatch(/could not reach/);
  });

  it('says a place name is too long when the service refuses it for its length', async () => {
    const long = 'a'.repeat(121);
    vi.stubGlobal('fetch', async () =>
      new Response(
        JSON.stringify({ detail: [{ type: 'string_too_long', loc: ['path', 'location'], msg: 'String should have at most 120 characters' }] }),
        { status: 422 },
      ),
    );
    const { run } = shell();
    const out = await run(`mood ${long}`);
    expect(out).toMatch(/that place name is longer than the service&#x27;s limit of 120 characters\./);
    expect(out).not.toMatch(/could not find a place/);
  });
});

describe('updates', () => {
  it('lists the latest work on every project, or one in full', async () => {
    const { run } = shell();
    const all = await run('updates');
    for (const project of projectData.projects) expect(all).toContain(project.name);
    expect(await run('updates healing hive')).toMatch(/Healing Hive/);
    expect(await run('updates healing hive')).not.toMatch(/MoodForecast AI/);
    expect(await run('changelog nothing-like-this')).toMatch(/no project called.*updates healing-hive/s);
  });

  it('gives every project a folder with a changelog in the terminal', () => {
    for (const project of projectData.projects) {
      expect(getNode(['projects', project.folder, 'CHANGELOG.md']), project.folder).not.toBeNull();
    }
  });

  it('links a project only while its source is public', async () => {
    const { run } = shell();
    const output = await run('projects');
    // run() strips tags, so a link reads as the bare word and the note keeps its brackets
    const note = (folder: string) => {
      const project = projectData.projects.find(entry => entry.folder === folder)!;
      return project.url ? `source, ${project.name} (opens in a new tab)` : '(source is private)';
    };
    expect(output).toContain(`and admins. ${note('healing-hive')} ·`);
    expect(output).toContain(`private workspace. ${note('murengeti-lab')}\n`);
    expect(output).toContain(
      `In early development. live, Kazi Hakika (opens in a new tab) · ${note('kazi-hakika')} · cat ~/projects/kazi-hakika/README.md`,
    );
  });

  it('describes Kazi Hakika by what is live, and not by what is switched off', async () => {
    const { run } = shell();
    const output = (await run('projects')).replace(/\s+/g, ' ');
    expect(output).toContain('a public “Is this job real?” checker and a shared board of checked roles');
    expect(output).toContain('Claude or ChatGPT can be connected with only the permissions they tick');
    expect(output).toContain('every change waits for their approval');
    expect(output).not.toMatch(/\bdira\b/i);
    // The note names what is built and off, and must say so until it is on
    const note = (await run('cat projects/kazi-hakika/README.md')).replace(/\s+/g, ' ');
    expect(note).toContain('Dira, opt-in career check-ins and a career map: built, and switched off for now');
    expect(note).not.toMatch(/connector is built|no app can connect|no moderator can overrule/);
    expect(note).toContain('nothing happens until you approve it');
    expect(note).toContain('only reading the tracker starts ticked');
    expect(note).not.toContain('can untick');
  });

  it('names the project in every projects link, so a list of links tells them apart', async () => {
    const { markup } = shell();
    const names = [...(await markup('projects')).matchAll(/<a [^>]*>(.*?)<\/a>/g)].map(match => match[1].replace(/<[^>]+>/g, ''));
    expect(names.length).toBeGreaterThan(4);
    expect(new Set(names).size).toBe(names.length);
  });

  it('follows a project whose source turns public', async () => {
    vi.resetModules();
    vi.doMock('../data/projects.json', async importOriginal => {
      const { projects } = (await importOriginal()) as typeof projectData;
      return {
        default: {
          projects: projects.map(project => ({ ...project, private: false, url: `https://github.com/x/${project.folder}` })),
        },
      };
    });
    const fresh = await import('./commands');
    const printed: ReactNode[] = [];
    await fresh.execute('projects', {
      state: fresh.createShellState(),
      print: node => printed.push(node),
      clear: () => {},
      prefs: DEFAULT_PREFS,
      setPrefs: () => {},
    });
    const html = renderPrinted(printed);
    expect(html).toContain('href="https://github.com/x/murengeti-lab"');
    expect(html).toContain('href="https://github.com/x/healing-hive"');
    expect(html).toContain('href="https://github.com/x/kazi-hakika"');
    vi.doUnmock('../data/projects.json');
    vi.resetModules();
  });
});

describe('suggestions', () => {
  it('lead to files and folders that are there, whatever folder they are clicked in', async () => {
    const { run, markup } = shell();
    await run('cd ~/notes/build-journal');
    let tried = 0;
    for (const { name } of commands) {
      if (name === 'mood') continue; // its suggestions are places
      const { markup: fresh, run: enter } = shell();
      await enter('cd ~/notes/build-journal');
      for (const [, text] of (await fresh(name)).matchAll(/<button[^>]*class="cmd"[^>]*>([^<]*)<\/button>/g)) {
        if (!/^(cat|ls|cd|tree|head|tail|wc|grep|find) /.test(text)) continue;
        tried++;
        expect(await markup(text), `${name}: ${text}`).not.toMatch(/No such file|Not a directory/);
        await run('cd ~/notes/build-journal');
      }
    }
    expect(tried).toBeGreaterThan(8);
  });
});

describe('open source', () => {
  const readmeSection = () => readFileSync('README.md', 'utf8').match(/\*\*Open source\*\*([\s\S]*?)<br>/)?.[1] ?? '';
  const stories = () => walk(['open-source']).map(({ node, segments }) => ({ path: segments.join('/'), text: node.type === 'file' ? node.content : '' }));

  it('lists every contribution with its pull request and a story that can be read from any folder', async () => {
    const { run, markup } = shell();
    const list = await markup('opensource');
    const text = await run('opensource');
    await run('cd notes');
    for (const { project, pull, site, story, what } of CONTRIBUTIONS) {
      expect(text).toContain(project);
      expect(text).toContain(what);
      expect(text).toContain('[merged]');
      // Read on its own, as in a screen reader's list of links, it says which pull request of which project
      expect(text).toContain(`pull request #${pull.split('/').pop()}, ${project}`);
      expect(list).toContain(`href="${pull}"`);
      expect(list).toContain(`href="${site}"`);
      expect(text).toContain(`cat ~/${story}`);
      expect(await run(`cat ~/${story}`), story).toContain(pull);
    }
  });

  it('says the same in the terminal, its stories and the README, with nothing left out of any', () => {
    const pulls = (text: string) => [...new Set(text.match(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g) ?? [])].sort();
    const listed = CONTRIBUTIONS.map(({ pull }) => pull).sort();
    const section = readmeSection();
    expect(pulls(stories().map(({ text }) => text).join('\n'))).toEqual(listed);
    expect(pulls(section)).toEqual(listed);
    expect([...new Set(CONTRIBUTIONS.map(({ story }) => story))].sort()).toEqual(stories().map(({ path }) => path).sort());
    // The sizes are rounded from the exact figures in the story
    const [before, after, zippedBefore, zippedAfter] = [106320, 16447, 22863, 3093].map(bytes => Math.round(bytes / 1000));
    const sizes = `from ${before} KB to ${after} KB (${zippedBefore} KB to ${zippedAfter} KB gzipped)`;
    const kanvas = CONTRIBUTIONS.find(({ story }) => story === 'open-source/kanvas-site.md')!;
    expect(kanvas.what).toContain(sizes);
    expect(section).toContain(sizes);
    expect(stories().find(({ path }) => path === kanvas.story)?.text).toMatch(/106,320 to 16,447 bytes \(22,863 to 3,093 gzipped\)/);
  });

  it('claims no faster score, and no role in the projects it helped', async () => {
    const { run } = shell();
    const plain = (text: string) => text.replace(/’/g, "'");
    const [list, section] = [plain(await run('opensource')), plain(readmeSection())];
    // Contributing is all there is to say of LFX, once in each place, so it is easy to change
    const contributing = 'I am contributing to LFX, a Linux Foundation platform: this pull request is my contribution of 31 December 2026.';
    for (const text of [list, section]) expect(text.split(contributing)).toHaveLength(2);
    const all = [list, section, ...stories().map(({ text }) => text)].join('\n').replaceAll(contributing, '');
    expect(all).toMatch(/performance score stayed about where it was/);
    expect(all).not.toMatch(/\bLFX\b|Linux Foundation|Layer5|mentee|mentorship|maintainer|accepted|selected|appl(y|ied|ication)|intern\b|faster/i);
  });

  it('is found by every name for it, and from the commands beside it', async () => {
    const { run } = shell();
    const list = await run('opensource');
    for (const line of ['open-source', 'contributions', 'oss', 'open source', 'OpenSource']) expect(await run(line), line).toBe(list);
    // The project's own name leads to its story, as a project of mine does to its notes
    for (const { story } of CONTRIBUTIONS) {
      const name = story.split('/').pop()!.replace('.md', '');
      // Under four letters a word names no project, as with my own
      for (const word of [name, name.split('-')[0]].filter(word => word.replace(/-/g, '').length >= 4)) {
        for (const line of [word, `open ${word}`]) expect(await run(line), line).toContain(`cat ~/${story}`);
      }
    }
    for (const word of ['kan', 'site']) expect(await run(word), word).not.toContain('open-source');
    // Opening something else is not taken for it
    expect(await run('open source code')).toMatch(/no link or file called/);
    expect(await run('open open-source')).toMatch(/is a directory/);
    for (const line of ['projects', 'resume', 'help']) expect(await run(line), line).toMatch(/opensource/);
    expect(await run('cat ~/README.md')).toMatch(/open-source\//);
    expect(complete('opens', []).lines).toEqual(['opensource ']);
    expect(complete('open', []).labels).toEqual(['opensource', 'open']);
    expect(complete('cat open', []).lines).toEqual(['cat open-source/']);
    expect(canDeepLink('opensource')).toBe(true);
  });
});

describe('thinking', () => {
  it('gives the diagram a sentence screen readers read instead of its lines', async () => {
    const { markup } = shell();
    expect(await markup('thinking')).toMatch(/<span class="art" role="img" aria-label="Diagram: psychology leads to systems;[^"]*">psychology\n/);
  });
});

describe('crisis', () => {
  it('answers a line that sounds like crisis with helplines, and sends nothing', async () => {
    const calls = serve({});
    const { ctx, run, markup } = shell();
    for (const line of [
      'mood i want to die',
      'mood I don\u2019t want to live anymore',
      'nataka kufa',
      'whoami i might hurt myself',
      // Healing Hive's #191: a method, a goodbye, a wish not to be alive, Swahili
      'mood i took too many pills',
      'this is my goodbye',
      'mood nobody would miss me if i was gone',
      'natamani kufa',
      'maisha haina maana',
    ]) {
      const out = await run(line);
      expect(out).toMatch(/something really painful/);
      expect(out).toMatch(/999 or 112 {2}emergency services/);
      expect(out).toMatch(/1199 {2}Kenya Red Cross: free counselling by phone, at any hour/);
      expect(out).toMatch(/\+254 722 178 177 {2}Befrienders Kenya/);
      expect(out).toMatch(/not sent anywhere or kept in this terminal(?:'|&#x27;)s history/);
    }
    expect(calls).toEqual([]);
    expect(ctx.state.mode).toBeNull();
    // Phone numbers open the phone app, not a new tab
    expect(await markup('mood i want to die')).toContain('<a class="link" href="tel:1199">1199</a>');
  });

  it('leaves everyday lines alone', async () => {
    const { run } = shell();
    for (const line of [
      'help',
      'cat README.md',
      'mood picnic in cape town',
      'mood week tokyo',
      'mood ending things with a walk in nairobi',
      'cat projects/healing-hive/safety.md',
    ]) {
      expect(await run(line)).not.toMatch(/something really painful/);
    }
  });

  it('answers someone hurt or threatened by another person with the violence lines, and sends nothing', async () => {
    const calls = serve({});
    const { ctx, run, markup } = shell();
    // Healing Hive's #192 lines, English and Swahili, as a bare line and after mood
    for (const line of [
      'he beats me every night',
      'mood my husband beats me',
      'my uncle touches me',
      'I was raped',
      'I\u2019m scared he will kill me',
      'she threatened to kill me',
      'I don\u2019t feel safe at home',
      'ananipiga kila siku',
      'mood alinibaka',
      'ananitishia',
    ]) {
      const out = await run(line);
      expect(out, line).toMatch(/It is not your fault, and you deserve to be safe/);
      expect(out).not.toMatch(/something really painful/);
      expect(out).toMatch(/999 or 112 {2}emergency services, if you are in danger right now/);
      expect(out).toMatch(/1195 {2}GBV helpline: free, at any hour/);
      expect(out).toMatch(/116 {2}Child helpline: free, at any hour, if you are under 18/);
      expect(out).toMatch(/1199 {2}Kenya Red Cross/);
      expect(out).toMatch(/get somewhere you feel safer or tell someone you trust/);
      expect(out).toMatch(/not sent anywhere or kept in this terminal(?:'|&#x27;)s history/);
    }
    expect(calls).toEqual([]);
    expect(ctx.state.mode).toBeNull();
    const html = await markup('my husband hits me');
    expect(html).toContain('<a class="link" href="tel:1195">1195</a>');
    expect(html).toContain('<a class="link" href="tel:116">116</a>');
  });

  it('gives the crisis reply with the violence lines added when a line says both', async () => {
    const calls = serve({});
    const { run } = shell();
    for (const line of ['he beats me and I want to die', 'ananipiga na nataka kufa']) {
      const out = await run(line);
      expect(out, line).toMatch(/something really painful/);
      expect(out).toMatch(/999 or 112 {2}emergency services, if you might act on these thoughts/);
      expect(out).toMatch(/1199 {2}Kenya Red Cross[\s\S]*1195 {2}GBV helpline[\s\S]*116 {2}Child helpline[\s\S]*\+254 722 178 177 {2}Befrienders Kenya/);
    }
    // A crisis line alone keeps the three lines Katheu approved, nothing more
    const plain = await run('mood i want to die');
    expect(plain).not.toMatch(/1195|Child helpline/);
    expect(calls).toEqual([]);
  });

  it('hands out helpline lists that cannot be changed for the next reply', () => {
    const reply = safetyReplyFor('my husband hits me')!;
    expect(Object.isFrozen(reply.lines)).toBe(true);
    expect(reply.lines.every(line => Object.isFrozen(line))).toBe(true);
    expect(() => (reply.lines as Helpline[]).push({ phone: '0', who: 'x' })).toThrow();
    expect(safetyReplyFor('my husband hits me')!.lines.map(line => line.phone)).toEqual(['999', '1195', '116', '1199']);
  });

  it('leaves everyday lines about other people alone', async () => {
    const { run } = shell();
    for (const line of [
      'he hit me up on WhatsApp',
      'she beat me at FIFA',
      'your words touched me',
      'my mum is going to kill me when she sees my grades',
      'alinipigia simu',
      'mood beach in mombasa',
    ]) {
      const out = await run(line);
      expect(out, line).not.toMatch(/not your fault|something really painful/);
    }
  });
});

describe('links', () => {
  it('says a link opens a new tab, except an email address, which opens the mail app', () => {
    expect(renderToStaticMarkup(<Link href="https://github.com/KathFK1234">GitHub</Link>)).toBe(
      '<a class="link" href="https://github.com/KathFK1234" target="_blank" rel="noreferrer">GitHub<span class="visually-hidden"> (opens in a new tab)</span></a>',
    );
    expect(renderToStaticMarkup(<Link href="mailto:a@example.com">a@example.com</Link>)).toBe(
      '<a class="link" href="mailto:a@example.com">a@example.com</a>',
    );
  });
});

describe('completion', () => {
  it('completes command names', () => {
    expect(complete('proj', []).lines).toEqual(['projects ']);
    expect(complete('p', []).labels).toEqual(expect.arrayContaining(['projects', 'psychology', 'pwd']));
  });

  it('completes paths relative to the current directory', () => {
    expect(complete('cd pro', []).lines).toEqual(['cd projects/']);
    expect(complete('cd projects/h', []).lines).toEqual(['cd projects/healing-hive/']);
    expect(complete('cd projects/m', []).labels).toEqual([
      'projects/mindconnect/',
      'projects/moodforecast-ai/',
      'projects/murengeti-lab/',
    ]);
    expect(complete('cat READ', []).lines).toEqual(['cat README.md']);
    expect(complete('cd READ', []).lines).toEqual([]);
    expect(complete('cat ', []).labels).not.toContain('.secrets');
    expect(complete('cat .', []).labels).toEqual(['.secrets']);
    expect(complete('ls ', ['projects']).labels).toContain('chema-backend/');
  });

  it('completes command-specific arguments', () => {
    expect(complete('theme a', []).lines).toEqual(['theme amber']);
    expect(complete('man fort', []).lines).toEqual(['man fortune']);
    expect(complete('open li', []).lines).toEqual(['open linkedin']);
    expect(complete('mood rey', []).lines).toEqual(['mood reykjavik']);
    expect(complete('mood nairobi v', []).lines).toContain('mood nairobi vs');
    expect(complete('mood week kig', []).lines).toEqual(['mood week kigali']);
  });

  it('says what the Tab menu offers, and which choice Tab picked', () => {
    expect(menuStatus(['cat', 'cd'], -1)).toBe('2 completions: cat, cd. Press Tab to go through them.');
    expect(menuStatus(['cat', 'cd'], 1)).toBe('cd, 2 of 2');
    expect(menuStatus(Array.from({ length: 12 }, (_, i) => `c${i}`), -1)).toMatch(/c9 and 2 more\. Press Tab/);
    expect(menuStatus(['only'], -1)).toBe('');
  });

  it('finds the shared prefix and a ghost suggestion', () => {
    expect(commonPrefix(['cd projects/mindconnect/', 'cd projects/moodforecast-ai/'])).toBe('cd projects/m');
    expect(ghostFor('ab', [])).toBe('out');
    expect(ghostFor('cat R', ['cat README.md'])).toBe('EADME.md');
    expect(ghostFor('', ['x'])).toBe('');
  });
});
