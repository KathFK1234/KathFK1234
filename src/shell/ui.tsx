// Building blocks for command output.
import { Component, createContext, Fragment, useContext, type ReactNode } from 'react';

/** Lets any command name in the output run itself when clicked or tapped. */
export const RunContext = createContext<(line: string) => void>(() => {});

export function Cmd({ children, run }: { children: string; run?: string }) {
  const runLine = useContext(RunContext);
  return (
    <button type="button" className="cmd" onClick={() => runLine(run ?? children)}>
      {children}
    </button>
  );
}

/** `of` names what a short link such as "source" belongs to, for screen readers listing links out of their sentence. */
export function Link({ href, children, of }: { href: string; children: ReactNode; of?: string }) {
  return (
    // An email address or a phone number opens the mail or phone app, not a tab.
    href.startsWith('mailto:') || href.startsWith('tel:') ? (
      <a className="link" href={href}>
        {children}
      </a>
    ) : (
      <a className="link" href={href} target="_blank" rel="noreferrer">
        {children}
        {/* Screen readers are told before a new tab takes them away from the terminal. */}
        <span className="visually-hidden">{of ? `, ${of}` : ''} (opens in a new tab)</span>
      </a>
    )
  );
}

/** Two columns: a label and its text. `stack` puts each label above its text on a narrow screen, for long text. */
export function Rows({ rows, stack = false }: { rows: [ReactNode, ReactNode][]; stack?: boolean }) {
  return (
    <div className={stack ? 'rows rows-stack' : 'rows'}>
      {rows.map(([left, right], index) => (
        <Fragment key={index}>
          <span>{left}</span>
          <span>{right}</span>
        </Fragment>
      ))}
    </div>
  );
}

export const Accent = ({ children }: { children: ReactNode }) => <span className="accent">{children}</span>;
export const Accent2 = ({ children }: { children: ReactNode }) => <span className="accent2">{children}</span>;
export const Dim = ({ children }: { children: ReactNode }) => <span className="dim">{children}</span>;
export const Warn = ({ children }: { children: ReactNode }) => <span className="warn">{children}</span>;

/** Around each piece of output: one that cannot be drawn (a service answering in a shape nobody expected) says so in
    its place, instead of taking the whole terminal down with it. */
export class Drawn extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Warn>this answer came in a form the terminal cannot show.</Warn> : this.props.children;
  }
}
