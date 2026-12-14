/* ------------------------------------------------------------
   Operations > Disaster Recovery
   DR Overview: readiness across sites, tiers and applications.
   DR Plans: per-application RTO / RPO targets, strategy and runbook.
   Replication & Backups: replication links, lag and backup jobs.
   DR Drills: drill calendar, history and a simulated failover run.
   All data is mock and lives for this browser tab only.
   ------------------------------------------------------------ */
(function () {
  const h = U.h;

  const TIERS = {
    0: { name: 'Tier 0', label: 'Mission critical', rto: 15, rpo: 0, pill: 'red' },
    1: { name: 'Tier 1', label: 'Business critical', rto: 60, rpo: 5, pill: 'amber' },
    2: { name: 'Tier 2', label: 'Business important', rto: 240, rpo: 60, pill: 'blue' },
    3: { name: 'Tier 3', label: 'Non-critical', rto: 1440, rpo: 1440, pill: '' }
  };
  const STRATEGY = { 'Active-Active': 'Both sites serve traffic; failover is a traffic shift.', 'Hot standby': 'DR stack running and in sync; promote and switch traffic.', 'Warm standby': 'DR stack scaled down; scale up, promote data, switch traffic.', 'Pilot light': 'Only data replicated; build the stack from templates at failover.', 'Backup & restore': 'Restore from the latest backup into the DR site.' };
  const READY = { Ready: 'green', 'At risk': 'amber', 'Not ready': 'red' };
  const RESULT = { Pass: 'green', Partial: 'amber', Fail: 'red', Scheduled: 'blue', Planned: 'blue' };
  const TEAMS = ['Application Operations', 'Integration Operations', 'Database Operations', 'Systems & Cloud Operations', 'SRE & Resilience'];

  function go(id) { if (location.hash === '#/app?tab=' + id) window.dispatchEvent(new HashChangeEvent('hashchange')); else App.tab(id); }
  function fmtMin(m) { const r1 = function (x) { return Math.round(x * 10) / 10; }; if (m === 0) return '0'; if (m < 60) return Math.round(m) + ' min'; if (m < 1440) return r1(m / 60) + ' h'; return r1(m / 1440) + ' d'; }

  /* ---------- state ---------- */
  if (!window.DR_STATE) {
    const r = U.seeded(2027);
    const appDefs = [
      ['Claims Portal', 0, 'Active-Active'], ['Payments Gateway', 0, 'Active-Active'], ['Accident Reporting', 0, 'Hot standby'], ['Identity & SSO', 0, 'Active-Active'],
      ['API Gateway', 0, 'Active-Active'], ['Najm Mobile App', 1, 'Hot standby'], ['Customer Portal', 1, 'Hot standby'], ['Billing API', 1, 'Hot standby'],
      ['a448-middleware', 1, 'Warm standby'], ['a448-engine', 1, 'Warm standby'], ['Notifications Hub', 1, 'Warm standby'], ['Document Service', 1, 'Warm standby'],
      ['Partner Integration', 2, 'Warm standby'], ['Reporting & BI', 2, 'Pilot light'], ['Case Management', 2, 'Pilot light'], ['Fleet Tracking', 2, 'Pilot light'],
      ['HR Self-service', 3, 'Backup & restore'], ['Internal Wiki', 3, 'Backup & restore'], ['Procurement', 2, 'Pilot light'], ['Analytics Sandbox', 3, 'Backup & restore'],
      ['Contact Center', 1, 'Hot standby'], ['Survey Engine', 3, 'Backup & restore'], ['Data Warehouse', 2, 'Pilot light'], ['Legacy Archive', 3, 'Backup & restore']
    ];
    const tested = ['12 Nov 2026', '28 Oct 2026', '15 Oct 2026', '30 Sep 2026', '17 Sep 2026', '24 Aug 2026', '06 Jul 2026', '18 May 2026'];
    const apps = appDefs.map(function (d, i) {
      const t = TIERS[d[1]];
      const res = i === 7 || i === 13 ? 'Fail' : i % 5 === 3 ? 'Partial' : 'Pass';
      const rtoAct = Math.round(t.rto * (res === 'Fail' ? 1.6 : res === 'Partial' ? 1.1 : 0.55 + r() * 0.35));
      const rpoAct = t.rpo === 0 ? 0 : Math.round(t.rpo * (res === 'Fail' ? 1.8 : 0.3 + r() * 0.5));
      const covered = i !== 22 && i !== 23;
      const ready = !covered ? 'Not ready' : res === 'Fail' ? 'Not ready' : res === 'Partial' || i === 10 ? 'At risk' : 'Ready';
      return {
        id: 'APP-' + (101 + i), name: d[0], tier: d[1], strategy: d[2], owner: TEAMS[i % TEAMS.length],
        rto: t.rto, rpo: t.rpo, rtoAct: rtoAct, rpoAct: rpoAct, lastTest: covered ? tested[i % tested.length] : 'Never', result: covered ? res : 'Fail', covered: covered, ready: ready,
        lag: d[2] === 'Backup & restore' ? null : Math.round((d[1] === 0 ? 0 : d[1] === 1 ? 12 : 140) * (0.4 + r())),
        deps: ['Identity & SSO', 'API Gateway', 'Core database', 'Message bus'].slice(0, 2 + (i % 3)),
        issue: !covered ? 'No DR plan or DR environment yet' : res === 'Fail' ? 'Last drill missed RTO; database promotion took too long' : res === 'Partial' ? 'Last drill passed with manual steps that are not in the runbook' : i === 10 ? 'Replication lag above RPO three times this month' : ''
      };
    });
    const links = [
      ['Core database cluster', 'Synchronous DB replication', 0, 'Healthy', 'Primary → DR', 0], ['Claims database', 'Synchronous DB replication', 0, 'Healthy', 'Primary → DR', 1],
      ['Payments database', 'Synchronous DB replication', 0, 'Healthy', 'Primary → DR', 1], ['Customer database', 'Asynchronous DB replication', 8, 'Healthy', 'Primary → DR', 2],
      ['Billing database', 'Asynchronous DB replication', 46, 'Degraded', 'Primary → DR', 2], ['Document store', 'Storage array replication', 210, 'Healthy', 'Primary → DR', 3],
      ['Message bus', 'Topic mirroring', 4, 'Healthy', 'Primary → DR', 1], ['Cache cluster', 'Cross-site replica', 1, 'Healthy', 'Primary ↔ DR', 0],
      ['Container images', 'Registry mirror', 600, 'Healthy', 'Primary → DR', 4], ['Config & secrets', 'Git and vault mirror', 30, 'Healthy', 'Primary → DR', 5],
      ['File shares', 'Storage array replication', 900, 'Healthy', 'Primary → DR', 3], ['Reporting warehouse', 'Nightly snapshot copy', 7200, 'Healthy', 'Primary → Cloud', 6],
      ['Legacy archive', 'Backup copy', 86400, 'Stopped', 'Primary → Cloud', 6]
    ].map(function (l, i) { return { name: l[0], method: l[1], lag: l[2], status: l[3], dir: l[4], series: U.series('dr' + i, 24, 40, 30), rate: (20 + Math.round(r() * 380)) + ' MB/s', sync: (1 + Math.floor(r() * 9)) + ' s ago' }; });
    const backups = [
      ['Core databases · full', 'Daily 01:00', '01:00 today', 'Success', '2.4 TB', '35 days', true, '28 Nov 2026'],
      ['Core databases · logs', 'Every 15 min', '10 min ago', 'Success', '18 GB', '7 days', true, '28 Nov 2026'],
      ['Application servers', 'Daily 02:00', '02:00 today', 'Success', '860 GB', '30 days', true, '20 Nov 2026'],
      ['Container volumes', 'Every 6 h', '06:00 today', 'Success', '310 GB', '14 days', false, '04 Nov 2026'],
      ['Document store', 'Daily 03:00', '03:00 today', 'Warning', '5.1 TB', '90 days', true, '15 Oct 2026'],
      ['Config & secrets', 'Hourly', '42 min ago', 'Success', '2 GB', '90 days', true, '01 Dec 2026'],
      ['Reporting warehouse', 'Weekly Fri 22:00', '11 Dec 2026', 'Success', '9.8 TB', '12 weeks', false, '10 Sep 2026'],
      ['Legacy archive', 'Monthly', '01 Dec 2026', 'Failed', '—', '7 years', true, 'Never'],
      ['Endpoint & mail', 'Daily 04:00', '04:00 today', 'Success', '1.2 TB', '30 days', false, '22 Nov 2026']
    ].map(function (b) { return { name: b[0], schedule: b[1], last: b[2], status: b[3], size: b[4], retention: b[5], immutable: b[6], restore: b[7] }; });
    const drills = [
      { id: 'DRL-118', date: '18 Mar 2026', type: 'Full failover', scope: 'All Tier 0 and Tier 1', target: 60, achieved: 74, result: 'Partial', findings: 6, lead: 'user05' },
      { id: 'DRL-121', date: '18 May 2026', type: 'Backup restore', scope: 'Core databases', target: 240, achieved: 182, result: 'Pass', findings: 1, lead: 'user08' },
      { id: 'DRL-124', date: '06 Jul 2026', type: 'Partial failover', scope: 'Customer Portal, Billing API', target: 60, achieved: 41, result: 'Pass', findings: 2, lead: 'user03' },
      { id: 'DRL-126', date: '24 Aug 2026', type: 'Tabletop', scope: 'Ransomware scenario', target: null, achieved: null, result: 'Pass', findings: 4, lead: 'user02' },
      { id: 'DRL-129', date: '17 Sep 2026', type: 'Partial failover', scope: 'Payments Gateway', target: 15, achieved: 11, result: 'Pass', findings: 0, lead: 'user05' },
      { id: 'DRL-131', date: '15 Oct 2026', type: 'Partial failover', scope: 'Billing API, Reporting & BI', target: 60, achieved: 96, result: 'Fail', findings: 5, lead: 'user07' },
      { id: 'DRL-133', date: '28 Oct 2026', type: 'Backup restore', scope: 'Document store', target: 240, achieved: 205, result: 'Pass', findings: 1, lead: 'user08' },
      { id: 'DRL-135', date: '12 Nov 2026', type: 'Full failover', scope: 'All Tier 0', target: 15, achieved: 13, result: 'Pass', findings: 2, lead: 'user05' }
    ];
    const upcoming = [
      { id: 'DRL-138', date: '20 Dec 2026', type: 'Partial failover', scope: 'Billing API (retest)', target: 60, result: 'Scheduled', lead: 'user07', window: 'Sat 22:00–02:00' },
      { id: 'DRL-139', date: '17 Jan 2027', type: 'Tabletop', scope: 'Data-centre power loss', target: null, result: 'Planned', lead: 'user02', window: 'Sun 10:00–12:00' },
      { id: 'DRL-140', date: '21 Feb 2027', type: 'Full failover', scope: 'All Tier 0 and Tier 1', target: 60, result: 'Planned', lead: 'user05', window: 'Fri 23:00–05:00' },
      { id: 'DRL-141', date: '14 Mar 2027', type: 'Backup restore', scope: 'Legacy archive, Data Warehouse', target: 1440, result: 'Planned', lead: 'user08', window: 'Sat 08:00–20:00' }
    ];
    const findings = [
      { id: 'F-31', drill: 'DRL-131', title: 'Billing database promotion needs a manual lock release', owner: 'Database Operations', due: '18 Dec 2026', status: 'In progress' },
      { id: 'F-32', drill: 'DRL-131', title: 'Reporting & BI DNS record TTL is 1 h; lower to 60 s', owner: 'Systems & Cloud Operations', due: '16 Dec 2026', status: 'Done' },
      { id: 'F-33', drill: 'DRL-131', title: 'Runbook missing the cache warm-up step', owner: 'Application Operations', due: '20 Dec 2026', status: 'In progress' },
      { id: 'F-34', drill: 'DRL-135', title: 'Load balancer health checks took 4 min to mark DR pool up', owner: 'Systems & Cloud Operations', due: '05 Jan 2027', status: 'Open' },
      { id: 'F-35', drill: 'DRL-135', title: 'Two on-call engineers lacked DR site access', owner: 'IT Service Management', due: '22 Dec 2026', status: 'Done' },
      { id: 'F-36', drill: 'DRL-133', title: 'Document store restore throughput below plan', owner: 'Database Operations', due: '15 Jan 2027', status: 'Open' }
    ];
    window.DR_STATE = { apps: apps, links: links, backups: backups, drills: drills, upcoming: upcoming, findings: findings, mode: 'Normal', active: 'Primary' };
  }
  const ST = window.DR_STATE;

  /* ---------- shared bits ---------- */
  function stats() {
    const a = ST.apps, cov = a.filter(function (x) { return x.covered; });
    const rtoOk = cov.filter(function (x) { return x.rtoAct <= x.rto; }).length, rpoOk = cov.filter(function (x) { return x.rpoAct <= x.rpo; }).length;
    const ready = a.filter(function (x) { return x.ready === 'Ready'; }).length;
    return { total: a.length, covered: cov.length, ready: ready, atRisk: a.filter(function (x) { return x.ready === 'At risk'; }).length, notReady: a.filter(function (x) { return x.ready === 'Not ready'; }).length,
      rtoPct: Math.round(rtoOk / cov.length * 100), rpoPct: Math.round(rpoOk / cov.length * 100), score: Math.round(ready / a.length * 100) };
  }
  window.DR_STATS = stats;
  function header(page, title, desc, icon, actions) {
    page.appendChild(U.pageHeader({ icon: icon, label: 'Disaster Recovery', title: title, desc: desc, actions: actions }));
  }
  function nav(cur) {
    const tabs = [['dr-overview', 'Overview', 'dashboard'], ['dr-plans', 'DR Plans', 'book'], ['dr-replication', 'Replication & Backups', 'refresh'], ['dr-drills', 'DR Drills', 'play'], ['dr-reports', 'Drill Reports', 'file']];
    return U.segTabs(tabs.map(function (t) { return { id: t[0], label: t[1], icon: t[2] }; }), cur, function (id) { go(id); }, { cls: 'mb-16' });
  }
  function lagTxt(s) { if (s === null || s === undefined) return '—'; if (s < 60) return s + ' s'; if (s < 3600) return Math.round(s / 60) + ' min'; if (s < 86400) return Math.round(s / 3600) + ' h'; return Math.round(s / 86400) + ' d'; }
  function vsTarget(act, tgt) { const ok = act <= tgt; return h('span', { class: 'row gap-4 ' + (ok ? 'text-green' : 'text-red') }, U.ic(ok ? 'circlecheck' : 'alertcircle', 12), fmtMin(act)); }

  function appSheet(a) {
    const t = TIERS[a.tier];
    const steps = ['Declare the DR event and open the bridge call', 'Freeze changes on ' + a.name, a.strategy === 'Backup & restore' ? 'Restore the latest backup into the DR site' : 'Confirm replication lag is inside RPO (' + fmtMin(a.rpo) + ')',
      a.strategy === 'Active-Active' ? 'Drain traffic from the primary site' : 'Promote the DR database to primary', a.strategy === 'Warm standby' || a.strategy === 'Pilot light' ? 'Scale the DR application tier to production size' : 'Start or confirm application services on the DR site',
      'Switch DNS / global load balancer to the DR site', 'Run smoke tests and synthetic checks', 'Business validation and sign-off', 'Plan fail-back once the primary site is restored'];
    U.sheet({ title: a.name, sub: a.id + ' · ' + t.name + ' · ' + a.strategy, body: h('div', { class: 'col gap-16' },
      h('div', { class: 'row gap-8 wrap' }, U.pill(t.name + ' · ' + t.label, t.pill), U.pill(a.ready, READY[a.ready]), U.pill('Last test: ' + a.result, RESULT[a.result])),
      a.issue ? h('div', { class: 'ins-fix' }, h('div', { class: 'row gap-8 xs bold text-amber' }, U.ic('alertcircle', 12), 'OPEN ISSUE'), h('div', { class: 'small', style: { marginTop: '4px' } }, a.issue)) : null,
      h('div', { class: 'form-grid c2' }, U.kv('RTO target', fmtMin(a.rto)), U.kv('RTO achieved', a.covered ? fmtMin(a.rtoAct) : '—'), U.kv('RPO target', fmtMin(a.rpo)), U.kv('RPO achieved', a.covered ? fmtMin(a.rpoAct) : '—'),
        U.kv('Owner', a.owner), U.kv('Last tested', a.lastTest), U.kv('Replication lag', lagTxt(a.lag)), U.kv('Dependencies', a.deps.join(', '))),
      h('div', { class: 'small muted' }, STRATEGY[a.strategy]),
      h('div', null, h('div', { class: 'xs bold muted mb-8' }, 'FAILOVER RUNBOOK'), h('div', { class: 'col gap-8' }, steps.map(function (s, i) {
        return h('div', { class: 'row gap-12', style: { alignItems: 'flex-start' } }, h('span', { class: 'ins-num' }, String(i + 1)), h('div', { class: 'small', style: { lineHeight: 1.5 } }, s));
      }))),
      h('div', { class: 'row gap-8 wrap' }, U.btn('Download runbook', { icon: 'download', onClick: function () { U.download(a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-dr-runbook.txt', a.name + ' DR runbook\n\n' + steps.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n')); } }),
        U.btn('Schedule a test', { cls: 'btn-primary', icon: 'calendar', onClick: function () { scheduleDrill(a.name); } })))
    });
  }

  function scheduleDrill(scope, onDone) {
    const type = U.select(['Partial failover', 'Full failover', 'Backup restore', 'Tabletop']);
    const date = U.input({ type: 'date', value: '2027-01-10' });
    const sc = U.input({ value: scope || '', placeholder: 'Applications or scenario' });
    U.modal({ title: 'Schedule a DR drill', sub: 'Drills are added to the Release Calendar as a change freeze for the scope.', size: 'sm',
      body: h('div', { class: 'col gap-12' }, U.field('Drill type', type), U.field('Date', date), U.field('Scope', sc)),
      footer: function (close) { return [U.btn('Cancel', { onClick: close }), U.btn('Schedule', { cls: 'btn-primary', icon: 'calendar', onClick: function () {
        const v = (date.input || date).value || '2027-01-10', d = new Date(v);
        const rec = { id: 'DRL-' + (142 + ST.upcoming.length), date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), type: type.value, scope: (sc.input || sc).value || 'To be confirmed', target: type.value === 'Tabletop' ? null : 60, result: 'Scheduled', lead: (Auth.user() || {}).username || 'user01', window: 'To be confirmed' };
        ST.upcoming.push(rec); close(); U.toast('Drill ' + rec.id + ' scheduled for ' + rec.date); if (onDone) onDone();
      } })]; } });
  }

  /* ======================= OVERVIEW ======================= */
  Pages['dr-overview'] = function (page) {
    header(page, 'DR Overview', 'Recovery readiness across sites, tiers and applications, against RTO and RPO targets.', 'shieldcheck',
      [U.pill(ST.mode === 'Normal' ? 'Normal operations' : 'DR mode: running on DR site', ST.mode === 'Normal' ? 'green' : 'red'),
       U.btn('Declare DR event', { cls: 'btn-danger', icon: 'alert', perm: 'action:run-automation', onClick: declare })]);
    page.appendChild(nav('dr-overview'));
    const s = stats();
    page.appendChild(h('div', { class: 'mb-16' }, U.kpis([
      { label: 'DR readiness', value: s.score + '%', sub: s.ready + ' of ' + s.total + ' applications ready', icon: 'shieldcheck' },
      { label: 'RTO compliance', value: s.rtoPct + '%', sub: 'Last test inside target', icon: 'clock' },
      { label: 'RPO compliance', value: s.rpoPct + '%', sub: 'Data loss inside target', icon: 'database' },
      { label: 'DR coverage', value: s.covered + ' / ' + s.total, sub: (s.total - s.covered) + ' without a DR plan', subCls: s.total - s.covered ? 'text-amber' : '', icon: 'layers' },
      { label: 'Next drill', value: ST.upcoming[0].date.slice(0, 6), sub: ST.upcoming[0].type + ' · ' + ST.upcoming[0].scope, icon: 'calendar' }
    ], 5)));

    /* sites */
    const sites = U.card({ icon: 'building', title: 'Sites', sub: 'Primary data centre, DR site and cloud backup vault' });
    function site(name, role, status, kind, rows) {
      return h('div', { class: 'card', style: { boxShadow: 'none', flex: 1, minWidth: '200px' } }, h('div', { class: 'card-b col gap-8' },
        h('div', { class: 'row between' }, h('div', { class: 'row gap-8' }, U.iconTile(kind, status === 'Active' ? 'green' : status === 'Standby' ? 'blue' : '', 15), h('div', null, h('b', null, name), h('div', { class: 'xs muted' }, role))), U.statusPill(status)),
        rows.map(function (r) { return h('div', { class: 'row between xs' }, h('span', { class: 'muted' }, r[0]), h('b', null, r[1])); })));
    }
    const prim = ST.active === 'Primary';
    sites.body.appendChild(h('div', { class: 'row gap-12 wrap', style: { alignItems: 'stretch' } },
      site('DC-1 · Primary site', 'Production', prim ? 'Active' : 'Stopped', 'building', [['Applications', '24'], ['Capacity used', '68%'], ['Power & cooling', 'N+1 healthy'], ['Network', 'Dual carrier']]),
      h('div', { class: 'col', style: { justifyContent: 'center', alignItems: 'center', gap: '4px', minWidth: '90px' } }, U.ic('swap', 20), h('div', { class: 'xs muted' }, '38 km'), h('div', { class: 'xs muted' }, 'sync < 2 ms')),
      site('DC-2 · DR site', 'Recovery', prim ? 'Standby' : 'Active', 'server', [['Applications ready', stats().ready + ' / 24'], ['Capacity reserved', '75% of prod'], ['Last failover', '12 Nov 2026'], ['Replication', '12 of 13 links']]),
      site('Cloud vault', 'Backup copies', 'Active', 'cloud', [['Immutable copies', '6 of 9 jobs'], ['Retention', 'Up to 7 years'], ['Region', 'In-kingdom'], ['Last copy', '42 min ago']])));
    page.appendChild(h('div', { class: 'mb-16' }, sites));

    /* tiers + risks */
    const tiers = U.card({ icon: 'target', title: 'Readiness by tier', sub: 'Applications ready to fail over within target' });
    tiers.body.appendChild(h('div', { class: 'col gap-12' }, [0, 1, 2, 3].map(function (t) {
      const a = ST.apps.filter(function (x) { return x.tier === t; }), ok = a.filter(function (x) { return x.ready === 'Ready'; }).length, pct = Math.round(ok / a.length * 100);
      return h('div', null, h('div', { class: 'row between small' }, h('span', { class: 'row gap-8' }, U.pill(TIERS[t].name, TIERS[t].pill), h('span', { class: 'muted xs' }, TIERS[t].label + ' · RTO ' + fmtMin(TIERS[t].rto) + ' · RPO ' + fmtMin(TIERS[t].rpo))), h('b', null, ok + ' / ' + a.length)), U.progress(pct, pct < 60 ? 'amber' : pct < 85 ? '' : 'green'));
    })));
    const mix = [['Ready', s.ready, '#5dc08d'], ['At risk', s.atRisk, '#e6c068'], ['Not ready', s.notReady, '#d15d5d']];
    tiers.body.appendChild(h('div', { class: 'mt-24' }, h('div', { class: 'xs bold muted mb-8' }, 'READINESS MIX'),
      h('div', { class: 'row', style: { height: '12px', borderRadius: '999px', overflow: 'hidden', gap: '2px' } }, mix.map(function (m) { return h('i', { style: { flex: m[1], background: m[2], display: 'block', height: '100%' } }); })),
      h('div', { class: 'col gap-8 mt-12' }, mix.map(function (m) { return h('div', { class: 'row between small' }, h('span', { class: 'row gap-8' }, h('i', { class: 'leg', style: { background: m[2] } }), m[0]), h('b', null, m[1] + ' apps · ' + Math.round(m[1] / s.total * 100) + '%')); }))));
    const risks = U.card({ icon: 'alertcircle', iconKind: 'amber', title: 'Top DR risks', sub: 'Applications that would miss RTO or RPO today', bodyCls: 'flush' });
    const rk = ST.apps.filter(function (x) { return x.ready !== 'Ready'; }).sort(function (a, b) { return a.tier - b.tier; });
    risks.body.appendChild(U.table([
      { key: 'name', label: 'Application', render: function (a) { return h('a', { class: 'link', href: '#', onClick: function (e) { e.preventDefault(); appSheet(a); } }, a.name); } },
      { key: 'tier', label: 'Tier', render: function (a) { return U.pill(TIERS[a.tier].name, TIERS[a.tier].pill); } },
      { key: 'issue', label: 'Issue', render: function (a) { return h('span', { class: 'small muted' }, a.issue); } },
      { key: 'ready', label: 'Status', render: function (a) { return U.pill(a.ready, READY[a.ready]); } }
    ], rk));
    page.appendChild(h('div', { class: 'grid c2 mb-16', style: { gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.6fr)' } }, tiers, risks));

    /* drills + findings */
    const up = U.card({ icon: 'calendar', title: 'Upcoming drills', actions: [h('a', { class: 'small text-primary', href: '#/app?tab=dr-drills' }, 'All drills')] });
    up.body.appendChild(h('div', { class: 'col gap-8' }, ST.upcoming.slice(0, 4).map(function (d) {
      return h('div', { class: 'row between', style: { padding: '6px 0', borderBottom: '1px solid var(--border-2)' } }, h('div', null, h('b', { class: 'small' }, d.date + ' · ' + d.type), h('div', { class: 'xs muted' }, d.scope + ' · ' + d.window)), U.pill(d.result, RESULT[d.result]));
    })));
    const fd = U.card({ icon: 'list', title: 'Open drill findings', sub: ST.findings.filter(function (f) { return f.status !== 'Done'; }).length + ' open', bodyCls: 'flush' });
    fd.body.appendChild(U.table([{ key: 'title', label: 'Finding' }, { key: 'owner', label: 'Owner', render: function (f) { return h('span', { class: 'xs muted' }, f.owner); } }, { key: 'due', label: 'Due' }, { key: 'status', label: 'Status', render: function (f) { return U.statusPill(f.status === 'Open' ? 'Pending' : f.status === 'Done' ? 'Done' : 'In progress'); } }], ST.findings.filter(function (f) { return f.status !== 'Done'; })));
    page.appendChild(h('div', { class: 'grid c2', style: { gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.6fr)' } }, up, fd));

    function declare() {
      U.modal({ title: 'Declare a DR event', sub: 'This is a simulation. Nothing outside this browser tab changes.', size: 'sm',
        body: h('div', { class: 'col gap-12' }, h('p', { class: 'small muted', style: { margin: 0 } }, ST.mode === 'Normal' ? 'Declaring a DR event freezes all changes, pages the DR team and starts the Tier 0 failover runbooks on the DR site.' : 'End DR mode and plan the fail-back to the primary site.')),
        footer: function (close) { return [U.btn('Cancel', { onClick: close }), U.btn(ST.mode === 'Normal' ? 'Declare and fail over' : 'End DR mode', { cls: 'btn-primary', onClick: function () {
          close(); if (ST.mode === 'Normal') { ST.mode = 'DR'; ST.active = 'DR'; go('dr-drills'); setTimeout(function () { runFailover('All Tier 0', true); }, 200); } else { ST.mode = 'Normal'; ST.active = 'Primary'; U.toast('DR mode ended; fail-back scheduled'); go('dr-overview'); }
        } })]; } });
    }
  };

  /* ======================= PLANS ======================= */
  Pages['dr-plans'] = function (page) {
    header(page, 'DR Plans', 'Each application’s tier, DR strategy, RTO and RPO targets, last test and runbook.', 'book',
      [U.btn('Export CSV', { icon: 'download', onClick: function () { U.download('dr-plans.csv', U.csv(ST.apps.map(function (a) { return { id: a.id, application: a.name, tier: TIERS[a.tier].name, strategy: a.strategy, owner: a.owner, rto_target_min: a.rto, rto_achieved_min: a.covered ? a.rtoAct : '', rpo_target_min: a.rpo, rpo_achieved_min: a.covered ? a.rpoAct : '', last_test: a.lastTest, result: a.result, readiness: a.ready }; }))); } })]);
    page.appendChild(nav('dr-plans'));
    const s = stats();
    page.appendChild(h('div', { class: 'mb-16' }, U.kpis([
      { label: 'Applications', value: String(s.total), sub: s.covered + ' with a DR plan', icon: 'grid' },
      { label: 'Ready', value: String(s.ready), sub: 'Tested inside RTO and RPO', icon: 'circlecheck' },
      { label: 'At risk', value: String(s.atRisk), sub: 'Passed with gaps', subCls: 'text-amber', icon: 'alertcircle' },
      { label: 'Not ready', value: String(s.notReady), sub: 'Failed or no plan', subCls: 'text-red', icon: 'alert' }
    ], 4)));

    const strat = U.card({ icon: 'layers', title: 'DR strategies', sub: 'How each tier recovers' });
    strat.body.appendChild(h('div', { class: 'grid c3', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' } }, Object.keys(STRATEGY).map(function (k) {
      const n = ST.apps.filter(function (a) { return a.strategy === k; }).length;
      return h('div', { class: 'col gap-4', style: { padding: '12px', border: '1px solid var(--border)', borderRadius: '12px' } }, h('div', { class: 'row between' }, h('b', { class: 'small' }, k), U.pill(n + ' apps', '')), h('div', { class: 'xs muted' }, STRATEGY[k]));
    })));
    page.appendChild(h('div', { class: 'mb-16' }, strat));

    const state = { tier: 'all', ready: '', q: '' };
    const card = U.card({ icon: 'book', title: 'Application DR plans', sub: 'Click an application for its runbook', bodyCls: 'flush' });
    const tools = h('div', { class: 'row wrap gap-12 between mb-12' },
      U.segTabs([{ id: 'all', label: 'All tiers' }].concat([0, 1, 2, 3].map(function (t) { return { id: String(t), label: TIERS[t].name }; })), 'all', function (id) { state.tier = id; draw(); }, { cls: 'mb-0' }),
      h('div', { class: 'row gap-8' }, U.input({ icon: 'search', placeholder: 'Search applications…', onInput: function (e) { state.q = e.target.value.toLowerCase(); draw(); }, wrapStyle: { width: '240px', flex: 'none' } }),
        U.select([{ value: '', label: 'All readiness' }, 'Ready', 'At risk', 'Not ready'], { onChange: function (e) { state.ready = e.target.value; draw(); } })));
    page.appendChild(tools); page.appendChild(card);
    function draw() {
      const rows = ST.apps.filter(function (a) { return (state.tier === 'all' || String(a.tier) === state.tier) && (!state.ready || a.ready === state.ready) && (!state.q || (a.name + ' ' + a.owner + ' ' + a.strategy).toLowerCase().indexOf(state.q) >= 0); });
      U.clear(card.body);
      if (!rows.length) { card.body.appendChild(U.emptyState('search', 'No applications match', 'Try a different tier, readiness or search term.')); return; }
      card.body.appendChild(U.table([
        { key: 'name', label: 'Application', sortable: true, render: function (a) { return h('div', null, h('a', { class: 'link', href: '#', onClick: function (e) { e.preventDefault(); appSheet(a); } }, a.name), h('div', { class: 'xs muted' }, a.owner)); } },
        { key: 'tier', label: 'Tier', sortable: true, render: function (a) { return U.pill(TIERS[a.tier].name, TIERS[a.tier].pill); } },
        { key: 'strategy', label: 'Strategy', sortable: true },
        { key: 'rto', label: 'RTO target / last', render: function (a) { return h('div', { class: 'row gap-8 small' }, h('span', { class: 'muted' }, fmtMin(a.rto) + ' /'), a.covered ? vsTarget(a.rtoAct, a.rto) : '—'); } },
        { key: 'rpo', label: 'RPO target / last', render: function (a) { return h('div', { class: 'row gap-8 small' }, h('span', { class: 'muted' }, fmtMin(a.rpo) + ' /'), a.covered ? vsTarget(a.rpoAct, a.rpo) : '—'); } },
        { key: 'lastTest', label: 'Last test', render: function (a) { return h('div', null, h('div', { class: 'small' }, a.lastTest), U.pill(a.result, RESULT[a.result])); } },
        { key: 'ready', label: 'Readiness', sortable: true, render: function (a) { return U.pill(a.ready, READY[a.ready]); } }
      ], rows, { per: 12, pagination: rows.length > 12 }));
    }
    draw();
  };

  /* ======================= REPLICATION & BACKUPS ======================= */
  Pages['dr-replication'] = function (page) {
    header(page, 'Replication & Backups', 'Replication links from the primary site to the DR site and cloud vault, and the backup jobs behind them.', 'refresh',
      [U.pill('Synced ' + ST.links[0].sync, 'green')]);
    page.appendChild(nav('dr-replication'));
    const L = ST.links, B = ST.backups;
    const healthy = L.filter(function (l) { return l.status === 'Healthy'; }).length;
    const ok = B.filter(function (b) { return b.status === 'Success'; }).length;
    page.appendChild(h('div', { class: 'mb-16' }, U.kpis([
      { label: 'Replication links', value: healthy + ' / ' + L.length, sub: 'Healthy', icon: 'refresh' },
      { label: 'Worst DB lag', value: lagTxt(Math.max.apply(null, L.filter(function (l) { return /DB/.test(l.method); }).map(function (l) { return l.lag; }))), sub: 'Billing database · RPO 5 min', subCls: 'text-amber', icon: 'clock' },
      { label: 'Backup jobs (24 h)', value: ok + ' / ' + B.length, sub: (B.length - ok) + ' need attention', subCls: B.length - ok ? 'text-amber' : '', icon: 'database' },
      { label: 'Immutable copies', value: B.filter(function (b) { return b.immutable; }).length + ' / ' + B.length, sub: 'Ransomware-safe', icon: 'lock' },
      { label: 'Restore tested', value: '30 days', sub: 'Median since last restore test', icon: 'history' }
    ], 5)));

    const rep = U.card({ icon: 'refresh', title: 'Replication links', sub: 'Live lag and throughput', bodyCls: 'flush' });
    rep.body.appendChild(U.table([
      { key: 'name', label: 'Data set', render: function (l) { return h('div', null, h('b', { class: 'small' }, l.name), h('div', { class: 'xs muted' }, l.method)); } },
      { key: 'dir', label: 'Direction', render: function (l) { return h('span', { class: 'xs' }, l.dir); } },
      { key: 'lag', label: 'Lag', sortable: true, render: function (l) { return h('b', { class: l.status === 'Degraded' ? 'text-amber' : l.status === 'Stopped' ? 'text-red' : '' }, lagTxt(l.lag)); } },
      { key: 'series', label: 'Throughput (24 h)', render: function (l) { return h('div', { class: 'row gap-8' }, U.sparkline(l.series, { w: 110, h: 28, area: true, color: l.status === 'Degraded' ? '#cca447' : l.status === 'Stopped' ? '#d15d5d' : '#33835c' }), h('span', { class: 'xs muted' }, l.rate)); } },
      { key: 'sync', label: 'Last sync', render: function (l) { return h('span', { class: 'xs muted' }, l.status === 'Stopped' ? '11 Dec 2026' : l.sync); } },
      { key: 'status', label: 'Status', render: function (l) { return U.statusPill(l.status); } },
      { key: 'x', label: '', render: function (l) { return l.status === 'Healthy' ? null : U.btn(l.status === 'Stopped' ? 'Resume' : 'Resync', { cls: 'btn-sm', icon: 'refresh', perm: 'action:run-automation', onClick: function () { U.toast((l.status === 'Stopped' ? 'Resuming ' : 'Resyncing ') + l.name + '…'); setTimeout(function () { l.status = 'Healthy'; l.lag = Math.min(l.lag, 6); U.toast(l.name + ' is back in sync'); go('dr-replication'); }, 1400); } }); } }
    ], L));
    page.appendChild(h('div', { class: 'mb-16' }, rep));

    const bk = U.card({ icon: 'database', title: 'Backup jobs', sub: 'Schedules, retention and restore tests', bodyCls: 'flush' });
    bk.body.appendChild(U.table([
      { key: 'name', label: 'Job', render: function (b) { return h('b', { class: 'small' }, b.name); } },
      { key: 'schedule', label: 'Schedule' },
      { key: 'last', label: 'Last run' },
      { key: 'size', label: 'Size' },
      { key: 'retention', label: 'Retention' },
      { key: 'immutable', label: 'Immutable', render: function (b) { return b.immutable ? h('span', { class: 'row gap-4 text-green small' }, U.ic('lock', 12), 'Yes') : h('span', { class: 'small muted' }, 'No'); } },
      { key: 'restore', label: 'Last restore test', render: function (b) { return h('span', { class: 'small' + (b.restore === 'Never' ? ' text-red' : '') }, b.restore); } },
      { key: 'status', label: 'Status', render: function (b) { return U.statusPill(b.status); } },
      { key: 'x', label: '', render: function (b) { return U.btn('Test restore', { cls: 'btn-sm', icon: 'play', perm: 'action:run-automation', onClick: function () { U.toast('Restore test started for ' + b.name); setTimeout(function () { b.restore = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); if (b.status !== 'Success') b.status = 'Success'; U.toast('Restore test passed: ' + b.name); go('dr-replication'); }, 1600); } }); } }
    ], B));
    page.appendChild(bk);
  };

  /* ======================= DRILLS ======================= */
  function runFailover(scope, real) {
    const steps = ['Declare event, open bridge call and page the DR team', 'Freeze changes and pause batch jobs', 'Confirm replication lag inside RPO', 'Promote DR databases', 'Start application services on DC-2', 'Switch DNS and global load balancer', 'Run smoke tests and synthetic checks', 'Business validation and sign-off'];
    const list = h('div', { class: 'col gap-8' });
    const clock = h('b', { style: { fontSize: '28px' } }, '00:00');
    const status = h('div', { class: 'row between' }, h('div', null, h('div', { class: 'xs muted' }, 'ELAPSED (SIMULATED MINUTES)'), clock), U.pill('Running', 'blue'));
    const rows = steps.map(function (s) { const ico = h('span', { class: 'muted' }, U.ic('circle', 14)); const r = h('div', { class: 'row gap-12 small' }, ico, h('span', null, s)); r.ico = ico; list.appendChild(r); return r; });
    const closeSheet = U.sheet({ title: (real ? 'DR failover · ' : 'Drill simulation · ') + scope, sub: real ? 'DR event declared · simulation only' : 'Simulated failover · nothing outside this tab changes', body: h('div', { class: 'col gap-16' }, status, list) });
    let i = 0, min = 0; const durs = [1, 2, 1, 3, 3, 1, 2, 1];
    function next() {
      if (!list.isConnected) return;
      if (i > 0) { U.clear(rows[i - 1].ico).appendChild(h('span', { class: 'text-green' }, U.ic('circlecheck', 14))); }
      if (i >= steps.length) {
        const ok = min <= 15;
        status.replaceChild(U.pill(ok ? 'Completed inside RTO' : 'Completed, RTO missed', ok ? 'green' : 'amber'), status.lastChild);
        const rec = { id: 'DRL-' + (150 + ST.drills.length), date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), type: real ? 'DR event' : 'Partial failover', scope: scope, target: 15, achieved: min, result: ok ? 'Pass' : 'Partial', findings: 0, lead: (Auth.user() || {}).username || 'user01' };
        ST.drills.push(rec);
        list.appendChild(h('div', { class: 'ins-fix' }, h('div', { class: 'small' }, 'Recovered in ' + min + ' min against a 15 min RTO. Recorded as ' + rec.id + ' in the drill history.')));
        list.appendChild(h('div', { class: 'row' }, U.btn('Open report', { cls: 'btn-primary', icon: 'file', onClick: function () { closeSheet(); ST.sel = rec.id; go('dr-reports'); } }), U.btn('View drill history', { icon: 'history', onClick: function () { closeSheet(); go('dr-drills'); } })));
        return;
      }
      U.clear(rows[i].ico).appendChild(U.ic('loader', 14, 'spin'));
      min += durs[i]; const m = min;
      setTimeout(function () { clock.textContent = (m < 10 ? '0' : '') + m + ':00'; i++; next(); }, 650);
    }
    next();
  }
  window.DR_FAILOVER = runFailover;

  Pages['dr-drills'] = function (page) {
    header(page, 'DR Drills', 'Drill calendar, results against RTO, findings and a simulated failover run.', 'play',
      [U.btn('Run simulation', { icon: 'play', perm: 'action:run-automation', onClick: function () { pickAndRun(); } }), U.btn('Schedule drill', { cls: 'btn-primary', icon: 'calendar', onClick: function () { scheduleDrill('', function () { go('dr-drills'); }); } })]);
    page.appendChild(nav('dr-drills'));
    const D = ST.drills, done = D.filter(function (d) { return d.achieved !== null && d.target !== null; });
    const pass = D.filter(function (d) { return d.result === 'Pass'; }).length;
    page.appendChild(h('div', { class: 'mb-16' }, U.kpis([
      { label: 'Drills this year', value: String(D.length), sub: 'Target: 8 per year', icon: 'play' },
      { label: 'Pass rate', value: Math.round(pass / D.length * 100) + '%', sub: pass + ' passed', icon: 'circlecheck' },
      { label: 'Avg RTO achieved', value: Math.round(done.reduce(function (a, d) { return a + d.achieved / d.target; }, 0) / done.length * 100) + '%', sub: 'Of target time used', icon: 'clock' },
      { label: 'Open findings', value: String(ST.findings.filter(function (f) { return f.status !== 'Done'; }).length), sub: 'From the last 3 drills', subCls: 'text-amber', icon: 'list' },
      { label: 'Next drill', value: ST.upcoming[0].date.slice(0, 6), sub: ST.upcoming[0].scope, icon: 'calendar' }
    ], 5)));

    /* RTO chart */
    const chart = U.card({ icon: 'barchart', title: 'RTO achieved vs target', sub: 'Each failover and restore drill, as % of its target', actions: [h('div', { class: 'row gap-16 xs muted' }, h('span', { class: 'row gap-4' }, h('i', { class: 'leg g' }), 'Inside target'), h('span', { class: 'row gap-4' }, h('i', { class: 'leg r' }), 'Over target'))] });
    chart.body.appendChild(h('div', null, h('div', { class: 'bars', style: { height: '190px', position: 'relative' } }, done.map(function (d) {
      const p = Math.round(d.achieved / d.target * 100);
      return h('div', { class: 'b', title: d.id + ' · ' + d.scope + ': ' + p + '% of target' }, h('div', { class: 'xs muted', style: { textAlign: 'center' } }, p + '%'), h('i', { class: p <= 100 ? 'g' : 'r', style: { height: Math.min(170, p * 1.1) + 'px' } }));
    })), h('div', { class: 'row between xs muted', style: { marginTop: '6px' } }, done.map(function (d) { return h('span', { style: { flex: 1, textAlign: 'center' } }, d.date.slice(3, 6)); }))));
    const up = U.card({ icon: 'calendar', title: 'Upcoming drills', bodyCls: 'flush' });
    up.body.appendChild(U.table([{ key: 'date', label: 'Date', render: function (d) { return h('div', null, h('b', { class: 'small' }, d.date), h('div', { class: 'xs muted' }, d.window)); } }, { key: 'type', label: 'Drill', render: function (d) { return h('div', null, h('div', { class: 'small' }, d.type), h('div', { class: 'xs muted' }, d.scope)); } }, { key: 'result', label: '', render: function (d) { return U.pill(d.result, RESULT[d.result]); } }], ST.upcoming));
    page.appendChild(h('div', { class: 'grid c2 mb-16', style: { gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)' } }, chart, up));

    const hist = U.card({ icon: 'history', title: 'Drill history', bodyCls: 'flush' });
    hist.body.appendChild(U.table([
      { key: 'id', label: 'Drill', render: function (d) { return h('a', { class: 'link mono', href: '#', title: 'Open the drill report', onClick: function (e) { e.preventDefault(); ST.sel = d.id; go('dr-reports'); } }, d.id); } },
      { key: 'date', label: 'Date' },
      { key: 'type', label: 'Type' },
      { key: 'scope', label: 'Scope', render: function (d) { return h('span', { class: 'small' }, d.scope); } },
      { key: 'achieved', label: 'RTO (target / achieved)', render: function (d) { return d.target === null ? h('span', { class: 'muted small' }, 'Tabletop') : h('div', { class: 'row gap-8 small' }, h('span', { class: 'muted' }, fmtMin(d.target) + ' /'), vsTarget(d.achieved, d.target)); } },
      { key: 'findings', label: 'Findings' },
      { key: 'lead', label: 'Lead', render: function (d) { return h('span', { class: 'small muted' }, d.lead); } },
      { key: 'result', label: 'Result', render: function (d) { return U.pill(d.result, RESULT[d.result]); } },
      { key: 'r', label: '', render: function (d) { return U.btn('Report', { cls: 'btn-sm btn-ghost', icon: 'file', onClick: function () { ST.sel = d.id; go('dr-reports'); } }); } }
    ], D.slice().reverse()));
    page.appendChild(h('div', { class: 'mb-16' }, hist));

    const fd = U.card({ icon: 'list', title: 'Findings and actions', sub: 'Gaps found in drills, tracked to closure', bodyCls: 'flush' });
    fd.body.appendChild(U.table([
      { key: 'id', label: 'ID', render: function (f) { return h('span', { class: 'mono' }, f.id); } },
      { key: 'title', label: 'Finding' }, { key: 'drill', label: 'Drill', render: function (f) { return h('span', { class: 'mono xs' }, f.drill); } },
      { key: 'owner', label: 'Owner', render: function (f) { return h('span', { class: 'xs muted' }, f.owner); } }, { key: 'due', label: 'Due' },
      { key: 'status', label: 'Status', render: function (f) { return U.statusPill(f.status === 'Open' ? 'Pending' : f.status); } },
      { key: 'x', label: '', render: function (f) { return f.status === 'Done' ? null : U.btn('Mark done', { cls: 'btn-sm btn-ghost', icon: 'check', onClick: function () { f.status = 'Done'; U.toast(f.id + ' closed'); go('dr-drills'); } }); } }
    ], ST.findings));
    page.appendChild(fd);

    function pickAndRun() {
      const sel = U.select(['All Tier 0', 'Payments Gateway', 'Claims Portal', 'Billing API', 'Customer Portal']);
      U.modal({ title: 'Run a failover simulation', sub: 'Walks the failover runbook step by step and records the result.', size: 'sm', body: U.field('Scope', sel),
        footer: function (close) { return [U.btn('Cancel', { onClick: close }), U.btn('Start', { cls: 'btn-primary', icon: 'play', onClick: function () { close(); runFailover(sel.value, false); } })]; } });
    }
  };
})();
