import { useRef, useState } from 'react';
import { toast } from '../api.js';
import { parseCsv, readFileText, downloadCsv } from '../csv.js';
import { Icon } from './ui.jsx';

// Generic "pick a CSV, preview, import" card. `onImport(rows)` must resolve to { added, skipped, results }.
export default function CsvImport({ title, hint, sampleName, sampleText, onImport, children, bare }) {
  const input = useRef(null);
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReport(null);
    try {
      const parsed = parseCsv(await readFileText(file));
      if (!parsed.length) toast('That file has no data rows. Check it has a header row.');
      setRows(parsed.length ? parsed : null);
      setFileName(file.name);
    } catch (err) {
      toast(err.message);
    }
  };
  const reset = () => {
    setRows(null);
    setFileName('');
    if (input.current) input.current.value = '';
  };
  const run = async () => {
    setBusy(true);
    try {
      const d = await onImport(rows);
      setReport(d);
      toast(`Imported ${d.added}, skipped ${d.skipped}`);
      reset();
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  };
  const skipped = report?.results.filter((x) => x.status === 'skipped') || [];
  const noMail = report?.results.filter((x) => x.tempPassword || x.mail === 'failed') || [];

  return (
    <div className={bare ? undefined : 'card'}>
      <h2><Icon name="upload" />{title}</h2>
      <p className="mut" style={{ fontSize: 14 }}>{hint}</p>
      <div className="row" style={{ marginBottom: 8 }}>
        <button type="button" className="btn sm" onClick={() => downloadCsv(sampleName, sampleText)}>Download sample CSV</button>
      </div>
      {children}
      <div className="field">
        <label htmlFor={`csv-${sampleName}`}>CSV file</label>
        <input id={`csv-${sampleName}`} ref={input} type="file" accept=".csv,text/csv" onChange={pick} />
      </div>
      {rows && (
        <p>
          <b>{rows.length}</b> row{rows.length === 1 ? '' : 's'} found in {fileName}.{' '}
          <button type="button" className="btn sm" onClick={reset}>Clear</button>
        </p>
      )}
      <button type="button" className="btn pri" disabled={!rows || busy} onClick={run}>{busy ? 'Importing…' : 'Import CSV'}</button>
      {report && (
        <div style={{ marginTop: 12 }}>
          <p><b>{report.added}</b> added · <b>{report.skipped}</b> skipped</p>
          {skipped.length > 0 && (
            <ul className="err" style={{ fontSize: 14, paddingLeft: 18, maxHeight: 160, overflow: 'auto' }}>
              {skipped.map((x) => <li key={x.line}>Row {x.line}{x.email ? ` (${x.email})` : ''}: {x.error}</li>)}
            </ul>
          )}
          {noMail.length > 0 && (
            <>
              <p className="mut" style={{ fontSize: 14 }}>These people did not get an email. Share their temporary password yourself:</p>
              <ul style={{ fontSize: 14, paddingLeft: 18, maxHeight: 160, overflow: 'auto' }}>
                {noMail.map((x) => <li key={x.line}>{x.email}{x.tempPassword ? ` — ${x.tempPassword}` : ` — email failed: ${x.error}. Use Resend login.`}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
