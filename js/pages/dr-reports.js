/* ------------------------------------------------------------
   Operations > Disaster Recovery > Drill Reports
   A formal failover report for every DR drill: summary, timeline,
   application results, findings, lessons learned and sign-off.
   Built from window.DR_STATE (js/pages/dr.js). Mock data only.
   ------------------------------------------------------------ */
(function () {
  const h = U.h;
  const ST = window.DR_STATE;
  if (!ST) return;
  const TIER_NAME = ['Tier 0', 'Tier 1', 'Tier 2', 'Tier 3'], TIER_PILL = ['red', 'amber', 'blue', ''];
  const RESULT = { Pass: 'green', Partial: 'amber', Fail: 'red' };
  function go(id) { if (location.hash === '#/app?tab=' + id) window.dispatchEvent(new HashChangeEvent('hashchange')); else App.tab(id); }
  function fmtMin(m) { const r1 = function (x) { return Math.round(x * 10) / 10; }; if (m === null || m === undefined) return '—'; if (m === 0) return '0'; if (m < 60) return Math.round(m) + ' min'; if (m < 1440) return r1(m / 60) + ' h'; return r1(m / 1440) + ' d'; }
  function hhmm(start, add) { const t = start + add; const hh = Math.floor(t / 60) % 24, mm = t % 60; return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; }

  /* ---------- report model, derived once per drill ---------- */
  if (!ST.reports) ST.reports = {};
  function appsInScope(d) {
    const sc = d.scope;
    if (/All Tier 0 and Tier 1/.test(sc)) return ST.apps.filter(function (a) { return a.tier <= 1; });
    if (/All Tier 0/.test(sc)) return ST.apps.filter(function (a) { return a.tier === 0; });
    const named = ST.apps.filter(function (a) { return sc.indexOf(a.name.replace(/ \(.*\)/, '')) >= 0 || sc.indexOf(a.name) >= 0; });
    return named;
  }
  function build(d) {
    if (ST.reports[d.id]) return ST.reports[d.id];
    const r = U.seeded(U.hash(d.id) + 3);
    const tabletop = d.type === 'Tabletop', restore = d.type === 'Backup restore';
    const target = d.target, achieved = d.achieved;
    const ratio = target ? achieved / target : 1;
    /* timeline */
    const plan = restore
      ? [['Declare drill and open bridge call', 5, 'DR coordinator'], ['Select restore point and verify catalogue', 15, 'Database Operations'], ['Provision restore target on DC-2', 30, 'Systems & Cloud Operations'], ['Restore data from backup', 0.55, 'Database Operations'], ['Integrity checks and row counts', 0.15, 'Database Operations'], ['Application read test', 0.1, 'Application Operations'], ['Business validation and sign-off', 0.1, 'Business owner']]
      : [['Declare drill and open bridge call', 0.06, 'DR coordinator'], ['Freeze changes and pause batch jobs', 0.06, 'IT Service Management'], ['Confirm replication lag inside RPO', 0.06, 'Database Operations'], ['Promote DR databases', 0.22, 'Database Operations'], ['Start application services on DC-2', 0.22, 'Application Operations'], ['Switch DNS and global load balancer', 0.1, 'Systems & Cloud Operations'], ['Smoke tests and synthetic checks', 0.14, 'SRE & Resilience'], ['Business validation and sign-off', 0.14, 'Business owner']];
    let timeline = [];
    if (!tabletop) {
      const total = target || 60; let tP = 0, tA = 0;
      const startH = /Sat|Fri/.test(d.window || '') ? 22 * 60 : 22 * 60;
      timeline = plan.map(function (p, i) {
        const pl = Math.max(1, Math.round(p[1] < 1 ? p[1] * total : p[1]));
        let slip = ratio > 1 ? (i === 3 || i === 4 ? (ratio - 1) * total * (i === 3 ? 0.6 : 0.4) : 0) : -(1 - ratio) * pl;
        const ac = Math.max(1, Math.round(pl + slip + (r() - 0.5) * 2));
        const row = { step: p[0], owner: p[2], pStart: hhmm(startH, tP), aStart: hhmm(startH, tA), planned: pl, actual: ac, offP: tP, offA: tA };
        tP += pl; tA += ac; return row;
      });
      const sum = timeline.reduce(function (a, x) { return a + x.actual; }, 0);
      if (achieved && sum !== achieved) { const last = timeline[timeline.length - 1]; last.actual = Math.max(1, last.actual + achieved - sum); }
    }
    /* application results */
    let apps = appsInScope(d);
    const datasets = restore ? d.scope.split(/,\s*/).map(function (n) { return { name: n, tier: 1 }; }) : [];
    const appRows = (restore ? datasets : apps).map(function (a, i) {
      const tgt = restore ? target : [15, 60, 240, 1440][a.tier];
      const rpoT = restore ? 1440 : [0, 5, 60, 1440][a.tier];
      const act = Math.max(1, Math.round(tgt * Math.min(1.9, ratio * (0.75 + r() * 0.4))));
      const rpoA = rpoT === 0 ? 0 : Math.round(rpoT * (0.2 + r() * 0.5));
      const smoke = act <= tgt ? 'Passed' : r() > 0.5 ? 'Passed after fix' : 'Failed';
      return { name: a.name, tier: a.tier, rto: tgt, rtoAct: act, rpo: rpoT, rpoAct: rpoA, smoke: smoke, result: act <= tgt && smoke === 'Passed' ? 'Pass' : smoke === 'Failed' ? 'Fail' : 'Partial' };
    });
    /* findings */
    let findings = ST.findings.filter(function (f) { return f.drill === d.id; });
    if (!findings.length && d.findings) {
      const pool = ['Runbook step order did not match the actual dependency chain', 'Monitoring dashboards for DC-2 were missing two services', 'Bridge call started 6 minutes late; paging list out of date', 'DNS TTL on one internal record was higher than the standard', 'Manual approval for database promotion slowed the critical path', 'Smoke test suite did not cover the partner callback flow'];
      findings = pool.slice(0, d.findings).map(function (t, i) { return { id: d.id.replace('DRL', 'F') + '-' + (i + 1), title: t, owner: ['SRE & Resilience', 'IT Service Management', 'Systems & Cloud Operations', 'Database Operations'][i % 4], due: 'Closed', status: 'Done' }; });
    }
    const lessons = tabletop
      ? ['Decision rights during a site loss are clear up to the CIO; the business communication owner needs to be named.', 'Ransomware playbook needs an isolated recovery environment step before restore.', 'Supplier contact list for the DR site should be reviewed every quarter.']
      : ratio > 1
        ? ['Database promotion is the longest step; automate it and remove the manual lock release.', 'Pre-warm caches and connection pools on DC-2 before switching traffic.', 'Retest within 30 days once the actions above are closed.']
        : ['The runbook held; keep the current automation and run order.', 'Add the timing from this drill as the baseline for the next one.', 'Extend the scope of the next drill to include dependent Tier 2 services.'];
    const signers = [['DR coordinator', d.lead, true], ['Application owners', 'Application Operations', true], ['Head of SRE & Resilience', 'user02', d.result !== 'Fail' || r() > 0.4], ['CIO', 'Approver', d.result === 'Pass']];
    const rep = { id: 'RPT-' + d.id.slice(4), drill: d, tabletop: tabletop, restore: restore, timeline: timeline, apps: appRows, findings: findings, lessons: lessons,
      signers: signers.map(function (s) { return { role: s[0], who: s[1], signed: s[2], when: s[2] ? d.date : '' }; }),
      dataLoss: tabletop ? '—' : restore ? 'None (restore point 00:00)' : '0 transactions', automated: tabletop ? null : Math.round(55 + r() * 35), people: 9 + Math.floor(r() * 18) };
    ST.reports[d.id] = rep; return rep;
  }
  function status(rep) { return rep.signers.every(function (s) { return s.signed; }) ? 'Final' : 'Awaiting sign-off'; }
  window.DR_REPORTS = { build: build, status: status, fmtMin: fmtMin };

  /* ---------- page ---------- */
  Pages['dr-reports'] = function (page) {
    const all = ST.drills.slice().reverse();
    if (!ST.sel || !all.some(function (d) { return d.id === ST.sel; })) ST.sel = all[0].id;
    page.appendChild(U.pageHeader({ icon: 'file', label: 'Disaster Recovery', title: 'Drill Reports', desc: 'Failover and restore reports for every DR drill: timeline, results against RTO and RPO, findings and sign-off.',
      actions: [U.btn('Export all (CSV)', { icon: 'download', onClick: exportAll }), U.btn('Print / PDF', { cls: 'btn-primary', icon: 'download', onClick: function () { window.print(); } })] }));
    page.appendChild(navTabs());

    const reps = all.map(build);
    const pending = reps.filter(function (x) { return status(x) !== 'Final'; }).length;
    const inside = reps.filter(function (x) { return x.drill.target && x.drill.achieved <= x.drill.target; }).length, timed = reps.filter(function (x) { return x.drill.target; }).length;
    page.appendChild(h('div', { class: 'mb-16' }, U.kpis([
      { label: 'Reports', value: String(reps.length), sub: 'One per drill', icon: 'file' },
      { label: 'Inside RTO', value: inside + ' / ' + timed, sub: 'Timed drills', icon: 'clock' },
      { label: 'Awaiting sign-off', value: String(pending), sub: pending ? 'Needs approver action' : 'All signed', subCls: pending ? 'text-amber' : '', icon: 'pencil' },
      { label: 'Findings raised', value: String(reps.reduce(function (a, x) { return a + x.findings.length; }, 0)), sub: ST.findings.filter(function (f) { return f.status !== 'Done'; }).length + ' still open', icon: 'list' }
    ], 4)));

    const state = { q: '', type: '' };
    const listCard = U.card({ icon: 'list', title: 'Reports', bodyCls: 'flush' });
    const filters = h('div', { class: 'col gap-8', style: { padding: '0 16px 12px' } },
      U.input({ icon: 'search', placeholder: 'Search drill, scope or lead…', onInput: function (e) { state.q = e.target.value.toLowerCase(); drawList(); } }),
      U.select([{ value: '', label: 'All drill types' }, 'Full failover', 'Partial failover', 'Backup restore', 'Tabletop', 'DR event'], { onChange: function (e) { state.type = e.target.value; drawList(); } }));
    const listEl = h('div', { class: 'drr-list' });
    listCard.body.append(filters, listEl);
    const doc = h('div', { class: 'drr-doc-wrap' });
    page.appendChild(h('div', { class: 'grid drr-grid' }, listCard, doc));

    function drawList() {
      U.clear(listEl);
      const rows = reps.filter(function (x) { const d = x.drill; return (!state.type || d.type === state.type) && (!state.q || (d.id + ' ' + d.scope + ' ' + d.lead + ' ' + d.type).toLowerCase().indexOf(state.q) >= 0); });
      if (!rows.length) { listEl.appendChild(U.emptyState('search', 'No reports match', 'Try another drill type or search term.')); return; }
      rows.forEach(function (x) {
        const d = x.drill;
        listEl.appendChild(h('button', { class: 'drr-item' + (d.id === ST.sel ? ' active' : ''), onClick: function () { ST.sel = d.id; drawList(); drawDoc(); } },
          h('div', { class: 'row between' }, h('b', { class: 'small' }, x.id), U.pill(d.result, RESULT[d.result] || '')),
          h('div', { class: 'small' }, d.type + ' · ' + d.date),
          h('div', { class: 'xs muted' }, d.scope),
          h('div', { class: 'row gap-8 xs muted' }, U.ic(status(x) === 'Final' ? 'circlecheck' : 'clock', 12), status(x))));
      });
    }

    function section(title, icon, body) { return h('div', { class: 'drr-sec' }, h('div', { class: 'drr-sec-h' }, U.ic(icon, 14), title), body); }
    function drawDoc() {
      const x = build(ST.drills.find(function (d) { return d.id === ST.sel; })), d = x.drill;
      const ok = d.target ? d.achieved <= d.target : null;
      const summary = x.tabletop
        ? 'A tabletop exercise walked the ' + d.scope.toLowerCase() + ' scenario with ' + x.people + ' participants from operations, security and the business. The team agreed the decision path and the recovery order, and raised ' + x.findings.length + ' improvement items.'
        : (x.restore ? 'The team restored ' + d.scope + ' from backup into the DR site. ' : 'The team failed over ' + d.scope + ' from DC-1 to the DR site (DC-2). ')
          + 'Recovery took ' + fmtMin(d.achieved) + ' against a ' + fmtMin(d.target) + ' RTO' + (ok ? ', inside target' : ', ' + Math.round((d.achieved / d.target - 1) * 100) + '% over target') + '. '
          + (x.apps.length ? x.apps.filter(function (a) { return a.result === 'Pass'; }).length + ' of ' + x.apps.length + ' ' + (x.restore ? 'data sets' : 'applications') + ' passed validation. ' : '')
          + 'Data loss: ' + x.dataLoss + '. ' + x.findings.length + ' finding' + (x.findings.length === 1 ? '' : 's') + ' raised.';

      const head = h('div', { class: 'drr-head' },
        h('div', null, h('div', { class: 'drr-eyebrow' }, 'DR DRILL REPORT · ' + x.id), h('h2', null, d.type + ': ' + d.scope), h('div', { class: 'small muted' }, d.date + (d.window ? ' · ' + d.window : '') + ' · Lead ' + d.lead + ' · ' + x.people + ' participants')),
        h('div', { class: 'col gap-8', style: { alignItems: 'flex-end' } }, U.pill(d.result, RESULT[d.result] || ''), U.pill(status(x), status(x) === 'Final' ? 'green' : 'amber')));

      const kp = x.tabletop ? null : h('div', { class: 'drr-kpis' }, [
        ['RTO target', fmtMin(d.target), ''], ['RTO achieved', fmtMin(d.achieved), ok ? 'text-green' : 'text-red'], ['Data loss', x.restore ? 'None' : '0', 'text-green'],
        [x.restore ? 'Data sets' : 'Applications', x.apps.filter(function (a) { return a.result === 'Pass'; }).length + ' / ' + x.apps.length + ' passed', ''], ['Steps automated', x.automated + '%', '']
      ].map(function (k) { return h('div', { class: 'drr-kpi' }, h('div', { class: 'xs muted' }, k[0]), h('b', { class: k[2] }, k[1])); }));

      let timeline = null;
      if (!x.tabletop) {
        const span = Math.max(x.timeline.reduce(function (a, t) { return Math.max(a, t.offA + t.actual); }, 0), x.timeline.reduce(function (a, t) { return Math.max(a, t.offP + t.planned); }, 0));
        timeline = section('Failover timeline', 'clock', h('div', { class: 'col gap-12' },
          h('div', { class: 'row gap-16 xs muted' }, h('span', { class: 'row gap-4' }, h('i', { class: 'leg', style: { background: 'var(--primary-100)' } }), 'Planned'), h('span', { class: 'row gap-4' }, h('i', { class: 'leg g' }), 'Actual, on time'), h('span', { class: 'row gap-4' }, h('i', { class: 'leg r' }), 'Actual, over plan')),
          h('div', { class: 'drr-gantt' }, x.timeline.map(function (t) {
            const late = t.actual > t.planned + 1;
            return h('div', { class: 'drr-g-row' }, h('div', { class: 'drr-g-l small' }, t.step),
              h('div', { class: 'drr-g-track' }, h('i', { class: 'p', style: { left: (t.offP / span * 100) + '%', width: (t.planned / span * 100) + '%' } }), h('i', { class: 'a ' + (late ? 'late' : ''), style: { left: (t.offA / span * 100) + '%', width: (t.actual / span * 100) + '%' } })));
          })),
          U.table([{ key: 'step', label: 'Step' }, { key: 'owner', label: 'Owner', render: function (t) { return h('span', { class: 'xs muted' }, t.owner); } },
            { key: 'aStart', label: 'Start (plan / actual)', render: function (t) { return h('span', { class: 'mono xs' }, t.pStart + ' / ' + t.aStart); } },
            { key: 'actual', label: 'Duration (plan / actual)', render: function (t) { return h('span', { class: 'small' }, fmtMin(t.planned) + ' / ', h('b', { class: t.actual > t.planned + 1 ? 'text-red' : 'text-green' }, fmtMin(t.actual))); } },
            { key: 's', label: 'Status', render: function (t) { return U.pill(t.actual > t.planned + 1 ? 'Delayed' : 'On time', t.actual > t.planned + 1 ? 'amber' : 'green'); } }], x.timeline)));
      }

      const appsSec = x.apps.length ? section(x.restore ? 'Data set results' : 'Application results', 'grid', U.table([
        { key: 'name', label: x.restore ? 'Data set' : 'Application', render: function (a) { return h('b', { class: 'small' }, a.name); } },
        { key: 'tier', label: 'Tier', render: function (a) { return x.restore ? '—' : U.pill(TIER_NAME[a.tier], TIER_PILL[a.tier]); } },
        { key: 'rto', label: 'RTO (target / actual)', render: function (a) { return h('span', { class: 'small' }, fmtMin(a.rto) + ' / ', h('b', { class: a.rtoAct <= a.rto ? 'text-green' : 'text-red' }, fmtMin(a.rtoAct))); } },
        { key: 'rpo', label: 'RPO (target / actual)', render: function (a) { return h('span', { class: 'small' }, fmtMin(a.rpo) + ' / ' + fmtMin(a.rpoAct)); } },
        { key: 'smoke', label: 'Validation', render: function (a) { return U.pill(a.smoke, a.smoke === 'Passed' ? 'green' : a.smoke === 'Failed' ? 'red' : 'amber'); } },
        { key: 'result', label: 'Result', render: function (a) { return U.pill(a.result, RESULT[a.result]); } }], x.apps)) : null;

      const findSec = section('Findings and actions', 'list', x.findings.length ? U.table([{ key: 'id', label: 'ID', render: function (f) { return h('span', { class: 'mono xs' }, f.id); } }, { key: 'title', label: 'Finding' }, { key: 'owner', label: 'Owner', render: function (f) { return h('span', { class: 'xs muted' }, f.owner); } }, { key: 'due', label: 'Due' }, { key: 'status', label: 'Status', render: function (f) { return U.statusPill(f.status === 'Open' ? 'Pending' : f.status); } }], x.findings) : h('div', { class: 'small muted' }, 'No findings raised.'));
      const lessonSec = section('Lessons learned and recommendations', 'sparkles', h('div', { class: 'col gap-8' }, x.lessons.map(function (l, i) { return h('div', { class: 'row gap-12', style: { alignItems: 'flex-start' } }, h('span', { class: 'ins-num' }, String(i + 1)), h('div', { class: 'small', style: { lineHeight: 1.5 } }, l)); })));
      const signSec = section('Sign-off', 'pencil', h('div', { class: 'drr-sign' }, x.signers.map(function (s) {
        return h('div', { class: 'drr-sign-c' }, h('div', { class: 'xs muted' }, s.role), h('b', { class: 'small' }, s.who),
          s.signed ? h('div', { class: 'row gap-4 xs text-green' }, U.ic('circlecheck', 12), 'Signed ' + s.when) : U.btn('Sign off', { cls: 'btn-sm', icon: 'pencil', perm: 'action:run-automation', onClick: function () { s.signed = true; s.when = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); U.toast(s.role + ' signed ' + x.id); drawDoc(); drawList(); } }));
      })));

      U.clear(doc).appendChild(h('div', { class: 'card drr-doc' }, h('div', { class: 'card-b col gap-24' },
        head, kp, section('Executive summary', 'file', h('p', { class: 'small', style: { margin: 0, lineHeight: 1.65 } }, summary)),
        timeline, appsSec, findSec, lessonSec, signSec,
        h('div', { class: 'row between wrap gap-8 drr-actions' }, h('span', { class: 'xs muted' }, 'Generated by OpsBridge · mock data'),
          h('div', { class: 'row gap-8' }, U.btn('Download text', { cls: 'btn-sm', icon: 'download', onClick: function () { U.download(x.id.toLowerCase() + '-' + d.id.toLowerCase() + '.txt', toText(x, summary)); } }), U.btn('Print / PDF', { cls: 'btn-sm btn-primary', icon: 'download', onClick: function () { window.print(); } }))))));
    }
    drawList(); drawDoc();

    function exportAll() {
      U.download('dr-drill-reports.csv', U.csv(reps.map(function (x) { const d = x.drill; return { report: x.id, drill: d.id, date: d.date, type: d.type, scope: d.scope, lead: d.lead, rto_target_min: d.target === null ? '' : d.target, rto_achieved_min: d.achieved === null ? '' : d.achieved, result: d.result, findings: x.findings.length, status: status(x) }; })));
    }
  };

  function toText(x, summary) {
    const d = x.drill, L = [];
    L.push('DR DRILL REPORT ' + x.id, d.type + ': ' + d.scope, d.date + ' · Lead ' + d.lead + ' · Result ' + d.result + ' · ' + status(x), '', 'EXECUTIVE SUMMARY', summary, '');
    if (x.timeline.length) { L.push('TIMELINE (planned / actual)'); x.timeline.forEach(function (t, i) { L.push((i + 1) + '. ' + t.step + ' — ' + fmtMin(t.planned) + ' / ' + fmtMin(t.actual) + ' (' + t.owner + ')'); }); L.push(''); }
    if (x.apps.length) { L.push('RESULTS'); x.apps.forEach(function (a) { L.push('- ' + a.name + ': RTO ' + fmtMin(a.rto) + ' / ' + fmtMin(a.rtoAct) + ', ' + a.result); }); L.push(''); }
    L.push('FINDINGS'); x.findings.forEach(function (f) { L.push('- ' + f.id + ' ' + f.title + ' (' + f.owner + ', ' + f.status + ')'); }); L.push('');
    L.push('LESSONS LEARNED'); x.lessons.forEach(function (l, i) { L.push((i + 1) + '. ' + l); }); L.push('');
    L.push('SIGN-OFF'); x.signers.forEach(function (s) { L.push('- ' + s.role + ' (' + s.who + '): ' + (s.signed ? 'signed ' + s.when : 'pending')); });
    return L.join('\n');
  }
  function navTabs() {
    const tabs = [['dr-overview', 'Overview', 'dashboard'], ['dr-plans', 'DR Plans', 'book'], ['dr-replication', 'Replication & Backups', 'refresh'], ['dr-drills', 'DR Drills', 'play'], ['dr-reports', 'Drill Reports', 'file']];
    return U.segTabs(tabs.map(function (t) { return { id: t[0], label: t[1], icon: t[2] }; }), 'dr-reports', function (id) { go(id); }, { cls: 'mb-16' });
  }
})();
