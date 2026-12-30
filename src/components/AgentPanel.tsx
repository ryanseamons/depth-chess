import { useEffect, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { fetchAgentLink } from '../engine/games';

function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  // The home Wi-Fi address isn't https, where browsers only allow the older way.
  const box = document.createElement('textarea');
  box.value = text;
  box.style.position = 'fixed';
  box.style.opacity = '0';
  document.body.appendChild(box);
  box.select();
  const ok = document.execCommand('copy');
  box.remove();
  return ok ? Promise.resolve() : Promise.reject(new Error('copy'));
}

/** Hands someone's chess data to the AI agent on their own computer. */
export function AgentPanel({ owner, name, gameCount, waiting }: { owner: string; name: string; gameCount: number; waiting: number }) {
  const [link, setLink] = useState<{ url: string; lastRead: number | null } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setLink(null);
    fetchAgentLink().then(setLink).catch(() => setMessage('Couldn’t get your link right now.'));
  }, [owner]);

  const prompt = link
    ? `Read ${link.url} with curl and follow the guide there. It has all my chess games and practice. Tell me honestly where I'm at with chess, what's costing me the most games (show me the moves), and what to practice this week.`
    : '';

  const copy = async () => {
    try {
      await copyText(prompt);
      setMessage('Copied. Paste it into your AI agent.');
    } catch {
      setMessage('Your browser blocked copying. Select the text and copy it yourself.');
    }
  };

  return (
    <div className="standing">
      <section>
        <h2 className="section-title">Ask your own AI how you’re doing</h2>
        <p className="page-sub">
          Paste this into Claude Code, or any AI agent that can run commands on your computer. It reads your {gameCount} {gameCount === 1 ? 'game' : 'games'} and your practice, and it can’t change anything.
        </p>
      </section>
      {link && (
        <>
          <div className="agent-prompt" tabIndex={0}>{prompt}</div>
          <div className="button-row">
            <button type="button" className="btn-primary" onClick={() => void copy()}><Copy size={15} />Copy for my agent</button>
            <a className="btn-secondary" href={`${new URL(link.url).pathname}/export.json`} download={`${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-chess.json`}><Download size={15} />Download as a file</a>
          </div>
        </>
      )}
      {message && <p className="page-sub" role="status">{message}</p>}
      {waiting > 0 && <p className="page-sub">Stockfish still has {waiting} {waiting === 1 ? 'game' : 'games'} to check. The answer will be better once it’s done.</p>}
      {link && (
        <p className="page-sub">
          The link works from any computer that can open this page. If your AI can’t (most websites and phone apps can’t), give it the file instead. Anyone with the link can read your games.{' '}
          <button
            type="button"
            className="link-btn inline"
            onClick={() => fetchAgentLink(true).then((next) => { setLink(next); setMessage('New link made. The old one has stopped working.'); }).catch(() => setMessage('Couldn’t make a new link right now.'))}
          >
            Make a new link
          </button>
        </p>
      )}
    </div>
  );
}
