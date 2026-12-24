import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const SafetyNotice = () => (
  <aside className="safety-notice" aria-labelledby="safety-title">
    <h2 id="safety-title">
      <ShieldAlert size={18} strokeWidth={2.25} aria-hidden="true" /> Check before you apply
    </h2>
    <p>
      We review every listing, but we can't guarantee any of them. Confirm it's genuine yourself, and never pay to apply.
    </p>
    <details>
      <summary>How to spot a fake</summary>
      <ul>
        <li>Look for the same role on the company's own website or official social page. Find that page yourself.</li>
        <li>Walk away if anyone asks for money, whether for registration, training, a uniform or a "guaranteed" place.</li>
        <li>Never share a PIN, password or one-time code. No employer needs them.</li>
        <li>Don't send your Ghana Card or bank details until you have a written offer you've confirmed with the company.</li>
        <li>Be wary of high pay for little work, job offers without an interview, and pressure to decide today.</li>
      </ul>
      <p>
        Been targeted? Call or text the{' '}
        <a href="https://www.csa.gov.gh/" target="_blank" rel="noopener noreferrer">Cyber Security Authority</a> on 292.
      </p>
    </details>
  </aside>
);
