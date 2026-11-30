import React from 'react';
import { ActionLink, Icon, repository } from './ui';

export function Contribute() {
  return <main id="main" tabIndex={-1} className="page community-page">
    <section className="community-hero contribution">
      <div><h1>Contribute<span>.</span></h1><p>Made a component worth sharing? Submit an interaction or a documentation improvement for review on GitHub.</p>
        <ActionLink href={repository + '/compare'} external>Start a pull request</ActionLink></div>
      <div className="community-art" aria-hidden="true"><i /><b><Icon name="code" /></b></div>
    </section>
    <section className="guide"><h2>Submitting your work</h2>
      <ol>{[
        ['Prepare your component', 'Include the React source, a short preview, and any assets someone needs to run it. For a documentation change, point to the passage you want to improve.'],
        ['Describe the interaction', 'Explain the states, their triggers, and how to try them. Mention dependencies, credit the assets you used, and describe how others may reuse the work.'],
        ['Open a pull request', 'Fork the project, commit your changes on a branch, then compare your branch with the project on GitHub. Swarup reviews submissions before adding them to the library.'],
      ].map(([title, body]) => <li key={title}><div><h3>{title}</h3><p>{body}</p></div></li>)}</ol>
    </section>
  </main>;
}

export function Coffee() {
  const configured = import.meta.env.VITE_SUPPORT_URL?.trim();
  let supportUrl;
  try {
    const parsed = new URL(configured);
    if (parsed.protocol === 'https:') supportUrl = parsed.href;
  } catch { /* The support destination is optional. */ }
  return <main id="main" tabIndex={-1} className="page community-page">
    <section className="community-hero support">
      <div><h1>Buy me<br />a coffee<span>.</span></h1><p>Support Swarup’s work on Component as Code, from new motion studies to the design of the playground.</p>
        {supportUrl ? <ActionLink href={supportUrl} external>Buy me a coffee</ActionLink> :
          <><p className="support-status"><Icon name="coffee" />Donations haven’t opened yet.</p><ActionLink href="#contribute" secondary>Contribute to the project</ActionLink></>}</div>
      <div className="community-art coffee-art" aria-hidden="true"><i /><b><Icon name="coffee" /></b></div>
    </section>
  </main>;
}
