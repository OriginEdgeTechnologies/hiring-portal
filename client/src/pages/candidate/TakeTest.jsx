import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, toast } from '../../api.js';
import { Icon, LINKEDIN_URL, LinkedInBadge, Modal, Stepper, fmtTime, useIllustration } from '../../components/ui.jsx';
import CandidateHeader from '../../components/CandidateHeader.jsx';
import QuestionPalette from '../../components/QuestionPalette.jsx';

/*
  Proctored test: system check → running → done.
  The browser detects and reports; the SERVER counts violations, enforces the timer
  and decides when the test closes (see server/src/routes/exam.js).
*/
export default function TakeTest() {
  const { id } = useParams();
  const [phase, setPhase] = useState('check');
  const [info, setInfo] = useState(null); // test rules from /exam/mine
  const [cam, setCam] = useState({ stream: null, err: '' });
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState('');
  const [starting, setStarting] = useState(false);
  const [exam, setExam] = useState(null); // { test, questions, deadline, offset }
  const [result, setResult] = useState(null);

  useEffect(() => {
    api('/exam/mine').then((l) => {
      const a = l.find((x) => String(x.id) === id);
      if (!a) setErr('Test not found');
      else if (a.status !== 'invited') setResult({ status: a.status, reason: a.endReason });
      setInfo(a);
    });
  }, [id]);

  // Stop the camera if the candidate leaves the page
  useEffect(() => () => cam.stream?.getTracks().forEach((t) => t.stop()), [cam.stream]);

  const camOn = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 }, audio: false });
      setCam({ stream: s, err: '' });
    } catch (e) {
      setCam({ stream: null, err: e.name === 'NotAllowedError' ? 'Camera permission was denied. Allow it from the address bar and try again.' : `Camera unavailable: ${e.message || e.name}` });
    }
  };

  const start = async () => {
    if (starting) return; // a second click would count as "opened again" and close the test
    setErr('');
    const t = info.test;
    if (!agree) { toast('Tick "I agree to the rules" first'); return setErr('Tick "I agree to the rules" to start.'); }
    if (t.camera && !cam.stream) { toast('Turn on your camera first'); return setErr('Turn on your camera, then start.'); }
    setStarting(true);
    // Fullscreen must be requested inside the click handler
    let fs = Promise.resolve(false);
    if (t.fullscreen && document.documentElement.requestFullscreen) fs = document.documentElement.requestFullscreen().then(() => true).catch(() => false);
    try {
      const d = await api(`/exam/${id}/start`, { method: 'POST', body: { cameraOk: !!cam.stream, extendedScreen: !!window.screen?.isExtended } });
      const fsOK = await fs;
      setExam({ ...d, offset: d.serverNow - Date.now(), fsOK });
      setPhase('running');
    } catch (e) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (e.data?.status) setResult({ status: e.data.status, reason: e.message });
      else setErr(e.message);
    } finally {
      setStarting(false);
    }
  };

  const finish = useCallback((status, reason) => {
    cam.stream?.getTracks().forEach((t) => t.stop());
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setResult({ status, reason });
    setPhase('done');
  }, [cam.stream]);

  if (result) return <Done result={result} />;
  if (err && !info) return <div className="band"><div className="wrap card"><p>{err}</p><Link className="btn" to="/my-tests">Back</Link></div></div>;
  if (!info) return <div className="center">Loading…</div>;
  if (phase === 'running') return <Running id={id} exam={exam} stream={cam.stream} onEnd={finish} />;

  const t = info.test;
  const chrome = /Chrome|Chromium|Edg\//.test(navigator.userAgent) && !/Mobile/.test(navigator.userAgent);
  const needCam = !!t.camera;
  const ready = agree && (!needCam || !!cam.stream);
  const rows = [
    ['Compatible browser (Chrome)', chrome ? 'ok' : 'warn', chrome ? '' : 'Use Chrome'],
    ['Camera access', !needCam ? 'ok' : cam.stream ? 'ok' : cam.err ? 'bad' : 'pend', !needCam ? 'Not required' : cam.stream ? '' : cam.err ? 'Blocked' : 'Pending'],
    ['Fullscreen readiness', !t.fullscreen ? 'ok' : document.fullscreenEnabled ? 'ok' : 'bad', !t.fullscreen ? 'Not required' : document.fullscreenEnabled ? '' : 'Not supported'],
  ];
  return (
    <>
      <Illus />
      <CandidateHeader />
      <div className="band cand">
        <div className="wrap" style={{ maxWidth: 1180 }}>
          <h1 className="pg">Before you begin</h1>
          <p className="pgsub">Review the assessment instructions and complete the required checks.</p>
          <div className="g2 begin">
            <div className="card">
              <h2 style={{ fontSize: 24, marginBottom: 4 }}>{t.title}</h2>
              <div className="facts" style={{ margin: '0 0 14px', borderBottom: '1px solid var(--ln)', paddingBottom: 14 }}>
                <span><Icon name="file" />{t.count} questions</span>
                <span><Icon name="clock" />{t.duration} minutes</span>
              </div>
              <h3 style={{ fontSize: 20 }}>Assessment rules</h3>
              <ul className="rl">
                <li><Icon name="laptop" />Use a laptop or desktop with Chrome{needCam ? ' and a working webcam' : ''}.</li>
                <li><Icon name="expand" />{t.fullscreen ? 'Stay in fullscreen and do not switch tabs.' : 'Stay on this page and do not switch tabs.'}</li>
                {needCam && <li><Icon name="camera" />Keep your camera enabled throughout the assessment.</li>}
                <li><Icon name="ban" />Do not copy, paste or refresh during the assessment.</li>
                <li><Icon name="lock" />Once started, the assessment cannot be reopened.</li>
              </ul>
              <p className="redwarn"><Icon name="alert" />{t.maxStrikes - 1} warning{t.maxStrikes - 1 === 1 ? '' : 's'} only. Repeated rule violations will close the test automatically.</p>
              {window.screen?.isExtended && <p className="redwarn"><Icon name="alert" />Remove your second screen before you start.</p>}
              <label className="chk" style={{ marginTop: 12 }}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I agree to the assessment instructions
              </label>
            </div>
            <div className="card">
              <h2 style={{ fontSize: 24 }}>System check</h2>
              {needCam ? (
                <div className="camcard">
                  {cam.stream ? <Video stream={cam.stream} className="pv" /> : (
                    <>
                      <Icon name="camera" />
                      <p className="mut">{cam.err || 'Camera not enabled'}</p>
                      <button className="btn pri" onClick={camOn}>Enable camera</button>
                    </>
                  )}
                </div>
              ) : <p className="mut">This test does not use the camera.</p>}
              <ul className="sysrows">
                {rows.map(([label, st, note]) => (
                  <li key={label}><i className={st}>{st === 'ok' ? <Icon name="check" /> : null}</i><span>{label}</span>{note && <em className={st}>{note}</em>}</li>
                ))}
              </ul>
              {err && <p className="err" role="alert"><b>{err}</b></p>}
              <button className="btn pri big" style={{ width: '100%', marginTop: 14 }} onClick={start} disabled={starting || !ready}>{starting ? 'Starting…' : 'Start assessment'}</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function Video({ stream, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = stream || null;
    if (stream) v.play().catch(() => {});
  }, [stream]);
  return <video ref={ref} autoPlay muted playsInline {...props} />;
}

function Illus() {
  useIllustration();
  return null;
}

function Done({ result }) {
  const closed = result.status === 'terminated';
  return (
    <>
      <Illus />
      <CandidateHeader />
      <div className="band cand">
        <div className="card donecard">
          <span className={`bigtick ${closed ? 'warn' : ''}`}>{closed ? <Icon name="alert" /> : <Icon name="check" />}</span>
          <h1>{closed ? 'Your test has ended' : 'Assessment submitted successfully'}</h1>
          <p className="sub">{closed ? `Reason: ${result.reason || 'rules were broken'}. Your answers are saved.` : 'Thank you for participating in the OriginEdge recruitment process.'}</p>
          <span className="tag warn">Result awaited</span>
          <Stepper state="submitted" done />
          <p style={{ fontSize: 16, margin: '4px 0 0' }}>{closed ? 'Our team will review your test and connect with you soon.' : 'We have received your answers. Our team will review them and connect with you soon. All the best!'}</p>
          <div className="lnk">
            <LinkedInBadge />
            <div className="sp"><b>Stay connected with OriginEdge Technologies</b><br /><small>Follow our LinkedIn page for recruitment updates and future opportunities.</small></div>
            <a className="btn pri" href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">Follow us on LinkedIn <Icon name="ext" /></a>
          </div>
          <Link className="btn big" to="/my-tests">Back to My Recruitment</Link>
        </div>
      </div>
    </>
  );
}

function Running({ id, exam, stream: initialStream, onEnd }) {
  const { test, questions } = exam;
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [flags, setFlags] = useState([]);
  const [strikes, setStrikes] = useState(0);
  const [warning, setWarning] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [left, setLeft] = useState(new Date(exam.deadline) - (Date.now() + exam.offset));
  const [stream, setStream] = useState(initialStream);
  const camRef = useRef(null);
  const ended = useRef(false);
  const lastStrike = useRef(0);
  const textTimer = useRef(null);
  const latest = useRef({});
  const fd = useRef(null);

  const end = useCallback((status, reason) => {
    if (ended.current) return;
    ended.current = true;
    onEnd(status, reason);
  }, [onEnd]);

  const snap = useCallback((tag) => {
    const v = camRef.current;
    if (!v || !v.videoWidth || ended.current) return;
    const c = document.createElement('canvas');
    c.width = 160; c.height = 120;
    const x = c.getContext('2d');
    x.drawImage(v, 0, 0, 160, 120);
    // Simple covered/dark camera check
    const d = x.getImageData(0, 0, 160, 120).data;
    let s = 0, s2 = 0, n = 0;
    for (let i = 0; i < d.length; i += 16) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; s += l; s2 += l * l; n++; }
    const m = s / n, sd = Math.sqrt(s2 / n - m * m);
    if (m < 28 || sd < 7) report('flag', 'Camera looks dark or covered');
    api(`/exam/${id}/snapshot`, { method: 'POST', body: { image: c.toDataURL('image/jpeg', 0.6), tag } }).catch(() => {});
    // Face count where the browser supports it (Chrome with FaceDetector)
    if ('FaceDetector' in window) {
      try {
        fd.current = fd.current || new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
        fd.current.detect(c).then((f) => {
          if (!f.length) report('flag', 'No face visible on camera');
          else if (f.length > 1) report('violation', 'More than one person in camera view');
        }).catch(() => {});
      } catch { /* not supported */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Sends an event; for violations the server answers with the new count and whether the test is closed.
  const report = useCallback(async (kind, detail) => {
    if (ended.current) return;
    if (kind === 'violation') {
      const now = Date.now();
      if (now - lastStrike.current < 2500) return; // one action often fires blur + visibilitychange
      lastStrike.current = now;
      snap('violation');
    } else if (kind === 'blocked') toast(`${detail}. This is logged.`);
    try {
      const r = await api(`/exam/${id}/event`, { method: 'POST', body: { kind, detail } });
      setStrikes(r.strikes);
      if (r.terminated) end('terminated', `Violation limit reached (${detail})`);
      else if (r.counted) setWarning({ detail, strikes: r.strikes });
    } catch (e) {
      if (e.status === 409) end(e.data?.status || 'terminated', e.data?.endReason || e.message);
    }
  }, [id, end, snap]);

  // Proctoring listeners
  useEffect(() => {
    const offs = [];
    const on = (tg, ev, fn) => { tg.addEventListener(ev, fn); offs.push(() => tg.removeEventListener(ev, fn)); };
    on(document, 'visibilitychange', () => document.hidden && report('violation', 'Switched tab or minimised the window'));
    on(window, 'blur', () => report('violation', 'Left the test window (focus lost)'));
    on(document, 'fullscreenchange', () => {
      if (!document.fullscreenElement && exam.fsOK && !ended.current) {
        report('violation', 'Exited fullscreen');
        setWarning((w) => w || { detail: 'Exited fullscreen', strikes: null });
      }
    });
    ['copy', 'cut', 'paste', 'drop'].forEach((ev) => on(document, ev, (e) => { e.preventDefault(); report('blocked', `${ev[0].toUpperCase()}${ev.slice(1)} blocked`); }));
    on(document, 'contextmenu', (e) => { e.preventDefault(); report('blocked', 'Right-click blocked'); });
    on(document, 'keydown', (e) => {
      const k = e.key.toLowerCase(), m = e.ctrlKey || e.metaKey;
      if (e.key === 'F12' || (m && e.shiftKey && ['i', 'j', 'c'].includes(k)) || (m && k === 'u')) { e.preventDefault(); report('blocked', 'Developer tools shortcut blocked'); }
      else if (m && ['c', 'v', 'x', 'a', 'p', 's'].includes(k)) { e.preventDefault(); report('blocked', `Shortcut Ctrl+${k.toUpperCase()} blocked`); }
    });
    on(document, 'keyup', (e) => e.key === 'PrintScreen' && report('violation', 'Screenshot key pressed'));
    let lastLeave = 0;
    on(document.documentElement, 'mouseleave', () => { const n = Date.now(); if (n - lastLeave > 8000) { lastLeave = n; report('flag', 'Cursor left the test window'); } });
    const beforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    on(window, 'beforeunload', beforeUnload);

    const track = stream?.getVideoTracks()[0];
    if (track) track.onended = () => { report('violation', 'Camera turned off or disconnected'); setStream(null); };

    let lastDev = 0;
    const devtools = setInterval(() => {
      if (!document.fullscreenElement && (window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 250)) {
        const n = Date.now();
        if (n - lastDev > 30000) { lastDev = n; report('flag', 'Developer tools may be open'); }
      }
    }, 3000);
    // About 60 timed photos spread over the whole test (never closer than 15 seconds)
    const snaps = setInterval(() => snap('periodic'), Math.max(15000, test.duration * 1000));
    const first = setTimeout(() => snap('start'), 1500);
    // Heartbeat: if it stops, the server closes the test after 45 seconds
    const beat = setInterval(() => {
      api(`/exam/${id}/heartbeat`, { method: 'POST' })
        .then((r) => setStrikes(r.strikes))
        .catch((e) => e.status === 409 && end(e.data?.status || 'terminated', e.data?.endReason || 'The test was closed by the server'));
    }, 10000);

    return () => { offs.forEach((f) => f()); clearInterval(devtools); clearInterval(snaps); clearInterval(beat); clearTimeout(first); };
  }, [id, report, snap, end, stream, exam.fsOK, test.duration]);

  // Timer (synced to server time)
  useEffect(() => {
    const t = setInterval(() => {
      const l = new Date(exam.deadline) - (Date.now() + exam.offset);
      setLeft(l);
      if (l <= 0) {
        clearInterval(t);
        api(`/exam/${id}/submit`, { method: 'POST' }).catch(() => {}).finally(() => end('submitted', 'Time ran out'));
      }
    }, 1000);
    return () => clearInterval(t);
  }, [exam, id, end]);

  useEffect(() => {
    const v = camRef.current;
    if (!v) return;
    v.srcObject = stream || null;
    if (stream) v.play().catch(() => {});
  }, [stream]);

  const q = questions[idx];
  if (!q) return <div className="band"><div className="wrap card"><p>This test has no questions. Please tell the admin.</p></div></div>;
  // A weak network must not lose an answer: keep retrying, unless a newer answer replaced it.
  const save = async (qid, value) => {
    latest.current[qid] = value;
    for (let n = 0; n < 6 && latest.current[qid] === value && !ended.current; n++) {
      try {
        return await api(`/exam/${id}/answer`, { method: 'PUT', body: { questionId: qid, value } });
      } catch (e) {
        if (e.status && e.status < 500 && e.status !== 429) return toast(e.message);
        if (n === 1) toast('Internet problem. Saving your answer again…');
        await new Promise((r) => setTimeout(r, 1500 * (n + 1)));
      }
    }
  };
  const choose = (j) => { setAnswers({ ...answers, [q._id]: j }); save(q._id, j); };
  const type = (v) => {
    setAnswers({ ...answers, [q._id]: v });
    clearTimeout(textTimer.current);
    const qid = q._id;
    textTimer.current = setTimeout(() => save(qid, v), 600);
  };
  const resume = () => {
    setWarning(null);
    if (exam.fsOK && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  };
  const submit = async () => {
    clearTimeout(textTimer.current);
    if (q.type === 'text' && answers[q._id] != null) await save(q._id, answers[q._id]);
    await api(`/exam/${id}/submit`, { method: 'POST' }).catch(() => {});
    end('submitted', 'Submitted by candidate');
  };
  const unanswered = questions.filter((x) => answers[x._id] == null || answers[x._id] === '').length;

  const answeredN = questions.length - unanswered;
  const lastQ = idx === questions.length - 1;
  const clear = () => {
    clearTimeout(textTimer.current);
    setAnswers({ ...answers, [q._id]: q.type === 'mcq' ? null : '' });
    save(q._id, '');
  };
  const next = () => (lastQ ? setConfirm(true) : setIdx(idx + 1));

  return (
    <div className="ex">
      <header className="exh cand">
        <div className="brand"><img className="logo" src={`${import.meta.env.BASE_URL}logo.png`} style={{ height: 42 }} alt="OriginEdge Technologies" /></div>
        <span className="vsep" />
        <b className="sp extitle">{test.title}</b>
        <div className="pips" title="Violations">
          Violations {Array.from({ length: test.maxStrikes }, (_, i) => <i key={i} className={i < strikes ? 'on' : ''} />)}
        </div>
        <span className="vsep" />
        <div className="camlive">
          {stream ? <video id="cam" ref={camRef} autoPlay muted playsInline /> : null}
          <Icon name="camera" /><i className={stream ? 'dot on' : 'dot'} title={stream ? 'Camera on' : test.camera ? 'Camera off' : 'No camera'} />
        </div>
        <span className="vsep" />
        <div className={`tm ${left < 120000 ? 'low' : ''}`}><Icon name="clock" />{fmtTime(left)} remaining</div>
      </header>
      <div className="exb">
        <main>
          <div className="card qcard">
            <div className="row">
              <b className="sp">Question {idx + 1} of {questions.length}</b>
              <button className="linkbtn sm" onClick={() => setFlags(flags.includes(q._id) ? flags.filter((x) => x !== q._id) : [...flags, q._id])}>
                {flags.includes(q._id) ? 'Unmark review' : 'Mark for review'}
              </button>
            </div>
            <div className="prog"><i style={{ width: `${((idx + 1) / questions.length) * 100}%` }} /></div>
            <p className="qtext">{q.text}</p>
            {q.type === 'mcq' ? (
              q.options.map((o, j) => (
                <label className="opt" key={j}>
                  <input type="radio" name={`q${q._id}`} checked={answers[q._id] === j} onChange={() => choose(j)} />
                  <span className="rd" />
                  <b className="ltr">{String.fromCharCode(65 + j)}</b>
                  <span className="otx">{o}</span>
                </label>
              ))
            ) : (
              <>
                <textarea style={{ minHeight: 180, userSelect: 'text' }} placeholder="Type your answer here" value={answers[q._id] || ''} onChange={(e) => type(e.target.value)} />
                <small className="mut">Pasting is disabled.</small>
              </>
            )}
            <div className="qfoot">
              <button className="btn" disabled={!idx} onClick={() => setIdx(idx - 1)}><Icon name="chevl" />Previous</button>
              <button className="linkbtn" onClick={clear}>Clear response</button>
              <button className="btn pri big" onClick={next}>{lastQ ? 'Save & Submit' : 'Save & Next'}{!lastQ && <Icon name="chevr" />}</button>
            </div>
          </div>
        </main>
        <aside className="card navcard">
          <h2 style={{ fontSize: 24, marginBottom: 2 }}>Question navigation</h2>
          <p className="mut">{answeredN} answered · {unanswered} unanswered</p>
          <QuestionPalette questions={questions} answers={answers} flags={flags} idx={idx} setIdx={setIdx} />
          <button className="btn subm" onClick={() => setConfirm(true)}>Submit test</button>
        </aside>
      </div>

      {warning && (
        <Modal>
          <h2 style={{ color: 'var(--ac)' }}>{warning.strikes ? `Warning ${warning.strikes} of ${test.maxStrikes - 1}` : 'Return to fullscreen'}</h2>
          <p><b>{warning.detail}.</b> This is recorded.</p>
          {warning.strikes && (
            <p>{test.maxStrikes - warning.strikes === 1 ? <b>One more mistake will close your test.</b> : `${test.maxStrikes - warning.strikes} more mistakes will close your test.`}</p>
          )}
          <button className="btn pri" onClick={resume}>Go back to test</button>
        </Modal>
      )}
      {confirm && (
        <Modal onClose={() => setConfirm(false)}>
          <h2>Submit your test?</h2>
          <p>{unanswered ? `${unanswered} question${unanswered > 1 ? 's are' : ' is'} unanswered.` : 'All questions answered.'} You cannot change them after this.</p>
          <div className="row"><button className="btn" onClick={() => setConfirm(false)}>Keep working</button><button className="btn pri" onClick={submit}>Submit</button></div>
        </Modal>
      )}
    </div>
  );
}
