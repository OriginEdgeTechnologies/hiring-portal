import { useEffect, useState } from 'react';

// 6 x 6 numbers on a tall screen, 5 x 5 otherwise, so the list never needs scrolling.
const BIG = '(min-width: 761px) and (min-height: 700px)';
function useColumns() {
  const [big, setBig] = useState(() => window.matchMedia(BIG).matches);
  useEffect(() => {
    const m = window.matchMedia(BIG);
    const change = () => setBig(m.matches);
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, []);
  return big ? 6 : 5;
}

export default function QuestionPalette({ questions, answers, flags, idx, setIdx }) {
  const cols = useColumns();
  const size = cols * cols;
  const sets = Math.ceil(questions.length / size);
  const set = Math.floor(idx / size); // the block follows the question being shown
  const first = set * size;
  return (
    <>
      <p className="mut" style={{ margin: '0 0 8px', fontSize: 14 }}>Questions</p>
      <div className="pal" style={{ gridTemplateColumns: `repeat(${cols}, 40px)` }}>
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
        <div className="palnav" style={{ width: cols * 40 + (cols - 1) * 6 }}>
          <button className="btn sm" disabled={!set} onClick={() => setIdx(first - size)} aria-label="Previous set of questions">‹</button>
          <span>{first + 1}–{Math.min(first + size, questions.length)} of {questions.length}</span>
          <button className="btn sm" disabled={set >= sets - 1} onClick={() => setIdx(first + size)} aria-label="Next set of questions">›</button>
        </div>
      )}
      <ul className="palkey">
        <li><i className="a" />Dark = answered</li>
        <li><i className="f" />Gold ring = marked for review</li>
      </ul>
    </>
  );
}
