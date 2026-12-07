'use client';
import { useState } from 'react';
import { Btn } from '@/components/ui/controls';
import { applyLicense, clearLicense, useLicense } from '@/lib/license/client';

/** Shows the licence state; unlicensed exports carry a small "Made with Grapotapy" mark. */
export function LicenseBox({ what }: { what: string }) {
  const lic = useLicense(), [code, setCode] = useState(''), [msg, setMsg] = useState('');
  return (
    <div className="klic">
      {lic.ok
        ? <div className="row"><span className="lbl" data-testid="k-lic-state">Licence {lic.id}</span><Btn onClick={() => { clearLicense(); setMsg(''); }} testid="k-lic-clear">Remove</Btn></div>
        : <label className="field"><span className="lbl">Licence code<b>removes the mark from {what}</b></span><input className="txt" type="text" value={code} autoComplete="off" spellCheck={false} placeholder="Paste your code" onChange={e => setCode(e.target.value)} data-testid="k-lic-input" aria-label="Licence code" />
          {msg ? <div className="khint warn" role="alert" data-testid="k-lic-msg">{msg}</div> : null}
          <div className="row"><Btn onClick={async () => { const r = await applyLicense(code); setMsg(r.message); if (r.ok) setCode(''); }} testid="k-lic-apply" disabled={!code.trim()}>Apply</Btn></div></label>}
      {lic.ok && msg ? <div className="status" role="status" data-testid="k-lic-msg">{msg}</div> : null}
    </div>
  );
}
