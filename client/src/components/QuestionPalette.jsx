import { useEffect, useState } from 'react';

// 10 numbers per row on a wide screen (5 rows = 50 questions), 5 per row on a narrow one.
const WIDE = '(min-width: 1000px)';
function useColumns() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia(WIDE);
    const change = () => setWide(m.matches);
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, []);
  return wide ? 10 : 5;
}

export default function QuestionPalette({ questions, answers, flags, idx, setIdx }) {
  const cols = useColumns();
  const size = cols * 5;
  const sets = Math.ceil(questions.length / size);
  const set = Math.floor(idx / size); // the block follows the question being shown
  const first = set * size;
  return (
    <>
      <div className="pal" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {questions.slice(first, first + size).map((x, k) => {
          const j = first + k;
          return (
            <button key={x._id} onClick={() => setIdx(j)} aria-label={`Question ${j + 1}`}
              className={`${answers[x._id] != null && answers[x._id] !== '' ? 'a' : ''} ${flags.includes(x._id) ? 'f' : ''} ${j === idx ? 'c' : ''}`}>
              {j + 1}
            </button>
          );
        })}
      </div>
      {sets > 1 && (
        <div className="palnav">
          <button className="btn sm" disabled={!set} onClick={() => setIdx(first - size)} aria-label="Previous set of questions">‹</button>
          <span>{first + 1}–{Math.min(first + size, questions.length)} of {questions.length}</span>
          <button className="btn sm" disabled={set >= sets - 1} onClick={() => setIdx(first + size)} aria-label="Next set of questions">›</button>
        </div>
      )}
      <ul className="palkey">
        <li><i className="c" />Current</li>
        <li><i className="a" />Answered</li>
        <li><i className="u" />Unanswered</li>
        <li><i className="f" />Marked</li>
      </ul>
    </>
  );
}
