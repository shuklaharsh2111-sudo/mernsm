import { useEffect, useState } from 'react';

// Short quotes shown in the centre of the top bar (every panel shares the Topbar, so every panel shows them).
const QUOTES = [
  { text: 'Great design is invisible until it is missing.', by: 'Unknown' },
  { text: 'Well done is better than well said.', by: 'Benjamin Franklin' },
  { text: 'Quality is not an act, it is a habit.', by: 'Aristotle' },
  { text: 'The best way to predict the future is to create it.', by: 'Peter Drucker' },
  { text: 'Small daily improvements lead to stunning results.', by: 'Robin Sharma' },
  { text: 'Done is better than perfect.', by: 'Sheryl Sandberg' },
  { text: 'Creativity takes courage.', by: 'Henri Matisse' },
  { text: 'Focus on being productive instead of busy.', by: 'Tim Ferriss' },
  { text: 'Simplicity is the ultimate sophistication.', by: 'Leonardo da Vinci' },
  { text: 'Start where you are. Use what you have. Do what you can.', by: 'Arthur Ashe' },
  { text: 'Alone we can do so little; together we can do so much.', by: 'Helen Keller' },
  { text: 'Don’t watch the clock; do what it does. Keep going.', by: 'Sam Levenson' },
];
const ROTATE_MS = 2 * 60 * 1000;
const dayIndex = () => Math.floor(Date.now() / 86400000);

export default function TopbarQuote() {
  const [i, setI] = useState(() => dayIndex() % QUOTES.length);
  const [fade, setFade] = useState(false);

  useEffect(() => {
    const t = setInterval(() => {
      setFade(true);
      setTimeout(() => { setI((v) => (v + 1) % QUOTES.length); setFade(false); }, 350);
    }, ROTATE_MS);
    return () => clearInterval(t);
  }, []);

  const q = QUOTES[i];
  return (
    <div className="top-quote" aria-live="off" title={`${q.text} — ${q.by}`}>
      <p className={fade ? 'out' : ''}>
        <span className="top-quote-text">“{q.text}”</span>
        <span className="top-quote-by">— {q.by}</span>
      </p>
    </div>
  );
}
