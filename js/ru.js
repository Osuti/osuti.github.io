(function () {
dash.calc('ru_parties', {
  inputs: ['items', 'mentions', 'translations', 'sources'],
  title: 'Erakonnad vene keeles',
  description: 'Iga erakonna venekeelsete ja kõigi sõnavõttude arv (poliitik × tekst), venekeelsete osakaal, oma venekeelse kanali tekstid, nähtavus venekeelses inforuumis (ka tõlked ja mainimised) ning kas erakonnal on venekeelne kanal',
  fn: (items, mentions, translations, sources) => {
    const parties = ['Reformierakond', 'Eesti 200', 'Keskerakond', 'Isamaa', 'EKRE', 'SDE', 'Parempoolsed', 'ERK', 'Rohelised', 'Vasakliit', 'Vabaerakond'];
    const lang = {}, ch = {};
    items.forEach((i) => { lang[i.id] = i.lang || 'et'; ch[i.id] = i.channel; });
    const by = {};
    parties.forEach((p) => { by[p] = { ru: new Set(), all: new Set(), own: new Set(), vis: new Set() }; });
    mentions.forEach((m) => {
      const b = by[m.party]; if (!b) return;
      if (lang[m.item_id] === 'ru') b.vis.add(m.item_id);
      if (m.role !== 'kõneleja') return;
      const k = m.item_id + '|' + m.person;
      b.all.add(k);
      if (lang[m.item_id] === 'ru') { b.ru.add(k); if (ch[m.item_id] === 'erakond') b.own.add(m.item_id); }
    });
    translations.forEach((t) => { const b = by[t.party]; if (b) b.vis.add('tõlge|' + t.tid); });
    const chan = {};
    sources.filter((s) => s.channel === 'erakond' && / \(vene\)$/.test(s.source)).forEach((s) => {
      chan[s.source.replace(' (vene)', '')] = s.status === 'kogutud' ? 'on' : (s.status === 'osaliselt' ? 'osaliselt' : 'ei leitud');
    });
    return parties.map((p) => ({
      party: p,
      ru_statements: by[p].ru.size,
      all_statements: by[p].all.size,
      ru_share_pct: by[p].all.size ? Math.round(by[p].ru.size / by[p].all.size * 1000) / 10 : 0,
      own_ru_texts: by[p].own.size,
      visibility: by[p].vis.size,
      ru_channel: chan[p] || 'ei leitud'
    })).sort((a, b) => b.ru_statements - a.ru_statements || b.ru_share_pct - a.ru_share_pct || a.party.localeCompare(b.party));
  }
});

dash.calc('ru_summary', {
  inputs: ['items', 'mentions', 'translations'],
  title: 'Venekeelse inforuumi kokkuvõte',
  description: 'Venekeelsete tekstide arv (tõlked välja arvatud), neist erakondade oma kanalites, vene keeles kõnelenud poliitikute arv ja tõlgete arv',
  fn: (items, mentions, translations) => {
    const ru = items.filter((i) => i.lang === 'ru');
    const ids = new Set(ru.map((i) => i.id));
    const speakers = new Set(mentions.filter((m) => ids.has(m.item_id) && m.role === 'kõneleja' && !String(m.person).startsWith('(') && !['Parteitu', 'Teadmata'].includes(m.party)).map((m) => m.person));
    return [{ texts: ru.length, own: ru.filter((i) => i.channel === 'erakond').length, speakers: speakers.size, translations: new Set(translations.map((t) => t.tid)).size }];
  }
});

dash.calc('ru_people', {
  inputs: ['items', 'mentions'],
  title: 'Poliitikud vene keeles',
  description: 'Poliitikud, kes on kõnelejad venekeelsetes tekstides (tõlked välja arvatud): tekstide arv ja neist erakonna oma kanalis',
  fn: (items, mentions) => {
    const it = {};
    items.filter((i) => i.lang === 'ru').forEach((i) => { it[i.id] = i; });
    const by = {};
    mentions.filter((m) => it[m.item_id] && m.role === 'kõneleja' && !String(m.person).startsWith('(')).forEach((m) => {
      const b = by[m.person] || (by[m.person] = { person: m.person, party: m.party, items: new Set(), own: new Set(), last: '' });
      b.items.add(m.item_id);
      if (it[m.item_id].channel === 'erakond') b.own.add(m.item_id);
      if (m.date > b.last) b.last = m.date;
    });
    return Object.values(by).map((b) => ({ person: b.person, party: b.party, ru_statements: b.items.size, own: b.own.size, last: b.last }))
      .sort((a, b) => b.ru_statements - a.ru_statements || b.last.localeCompare(a.last) || a.person.localeCompare(b.person));
  }
});

dash.calc('ru_topics', {
  inputs: ['items', 'mentions', 'topics'],
  title: 'Teemad vene ja eesti keeles',
  description: 'Iga teema osakaal kõigist venekeelsetest ja kõigist eestikeelsetest sõnavõttudest (poliitik × tekst × teema)',
  fn: (items, mentions, topics) => {
    const lang = {};
    items.forEach((i) => { lang[i.id] = i.lang || 'et'; });
    const seen = new Set(), n = { ru: {}, et: {} }, tot = { ru: 0, et: 0 };
    mentions.filter((m) => m.role === 'kõneleja').forEach((m) => {
      const l = lang[m.item_id]; if (!l) return;
      const k = m.item_id + '|' + m.person + '|' + m.topic;
      if (seen.has(k)) return; seen.add(k);
      n[l][m.topic] = (n[l][m.topic] || 0) + 1; tot[l] += 1;
    });
    return [...topics].sort((a, b) => Number(a.order) - Number(b.order)).map((t) => ({
      topic: t.name,
      ru_n: n.ru[t.id] || 0,
      ru_pct: tot.ru ? Math.round((n.ru[t.id] || 0) / tot.ru * 1000) / 10 : 0,
      et_pct: tot.et ? Math.round((n.et[t.id] || 0) / tot.et * 1000) / 10 : 0
    })).filter((r) => r.ru_n > 0 || r.et_pct > 0).sort((a, b) => b.ru_pct - a.ru_pct || b.et_pct - a.et_pct);
  }
});

dash.calc('ru_feed', {
  inputs: ['items', 'mentions', 'translations'],
  title: 'Viimased venekeelsed tekstid',
  description: 'Venekeelsed tekstid ja tõlked, uuemad eespool, koos kõnelejatega',
  fn: (items, mentions, translations) => {
    const sp = {};
    mentions.filter((m) => m.role === 'kõneleja').forEach((m) => { (sp[m.item_id] = sp[m.item_id] || new Set()).add(m.person); });
    const out = items.filter((i) => i.lang === 'ru').map((i) => ({ key: i.id, date: i.date, source: i.source, title: i.title, url: i.url, speakers: [...(sp[i.id] || [])].join(', '), kind: i.channel === 'erakond' ? 'oma kanal' : 'meedia' }));
    const tr = {};
    translations.forEach((t) => {
      const r = tr[t.tid] || (tr[t.tid] = { key: t.tid, date: t.date, source: t.source, title: t.title, url: t.url, sp: new Set(), kind: 'tõlge' });
      if (t.role === 'kõneleja' && t.person) r.sp.add(t.person);
    });
    Object.values(tr).forEach((r) => out.push({ key: r.key, date: r.date, source: r.source, title: r.title, url: r.url, speakers: [...r.sp].join(', '), kind: r.kind }));
    return out.sort((a, b) => b.date.localeCompare(a.date) || a.source.localeCompare(b.source)).slice(0, 40);
  }
});

MM.ruEnc = (s) => String(s).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D');

MM.kpi2('ru-texts', 'ru_summary', 'texts');
MM.kpi2('ru-own', 'ru_summary', 'own');
MM.kpi2('ru-speakers', 'ru_summary', 'speakers');
MM.kpi2('ru-tr', 'ru_summary', 'translations');

MM.ruFail = (tb, cols, st) => {
  const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = cols; td.className = 'mm-muted';
  td.textContent = st === 'error' ? 'Laadimine ebaõnnestus.' : '—';
};

dash.draw('ru-top', (el) => {
  const p = dash.data('ru_parties'); if (p.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  const r = p.status === 'ok' && p.data ? p.data.find((x) => x.ru_statements > 0) : null;
  el.textContent = r ? r.party : '—';
  if (r) el.setAttribute('data-where', 'party=' + MM.ruEnc(r.party)); else el.removeAttribute('data-where');
});

dash.draw('ru-top-share', (el) => {
  const p = dash.data('ru_parties'); if (p.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  const r = p.status === 'ok' && p.data ? [...p.data].filter((x) => x.all_statements >= 5 && x.ru_statements > 0).sort((a, b) => b.ru_share_pct - a.ru_share_pct)[0] : null;
  el.textContent = r ? r.party : '—';
  if (r) el.setAttribute('data-where', 'party=' + MM.ruEnc(r.party)); else el.removeAttribute('data-where');
});

dash.draw('ru-chart', (el) => {
  const p = dash.data('ru_parties');
  if (p.status !== 'ok' || !p.data) { if (p.status !== 'loading') MM.placeholder(el, p.status, 'Joonise'); return; }
  el.replaceChildren();
  const rows = p.data.filter((r) => r.all_statements > 0).sort((a, b) => b.ru_share_pct - a.ru_share_pct || b.ru_statements - a.ru_statements);
  if (!rows.length) { MM.placeholder(el, 'ok', ''); return; }
  const W = el.clientWidth || 600, rowH = 26, top = 4, bottom = 22;
  const H = top + rows.length * rowH + bottom;
  const svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', 'Erakondade venekeelsete sõnavõttude osakaal kõigist sõnavõttudest').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`);
  const probe = svg.append('text');
  const lw = d3.max(rows, (r) => { probe.text(MM.short(r.party)); return probe.node().getComputedTextLength(); }) || 60;
  const vw = d3.max(rows, (r) => { probe.text(MM.num(r.ru_share_pct) + ' % (' + r.ru_statements + '/' + r.all_statements + ')'); return probe.node().getComputedTextLength(); }) || 80;
  probe.remove();
  const left = lw + 12, right = vw + 14;
  const max = Math.max(10, d3.max(rows, (r) => r.ru_share_pct));
  const x = d3.scaleLinear().domain([0, max]).nice().range([left, Math.max(left + 40, W - right)]);
  svg.append('g').attr('transform', `translate(0,${H - bottom})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((W - left - right) / 70))).tickFormat((d) => d + ' %'))
    .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)')).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-axis)'));
  const tip = MM.tip(el);
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    svg.append('text').attr('x', left - 8).attr('y', y + rowH / 2 + 4).attr('text-anchor', 'end').text(MM.short(r.party));
    svg.append('rect').attr('x', left).attr('y', y + 5).attr('height', rowH - 10).attr('width', Math.max(r.ru_share_pct > 0 ? 2 : 0, x(r.ru_share_pct) - left)).attr('rx', 2)
      .style('fill', MM.pcol(r.party))
      .on('mousemove', (ev) => tip.show(ev, [r.party, 'Vene keeles: ' + r.ru_statements + ' sõnavõttu ' + r.all_statements + '-st (' + MM.num(r.ru_share_pct) + ' %)', 'Oma kanali tekste: ' + r.own_ru_texts, 'Nähtavus koos tõlgetega: ' + r.visibility]))
      .on('mouseleave', () => tip.hide());
    svg.append('text').attr('x', x(r.ru_share_pct) + 6).attr('y', y + rowH / 2 + 4).text(MM.num(r.ru_share_pct) + ' % (' + r.ru_statements + '/' + r.all_statements + ')');
  });
});

dash.draw('ru-party-rows', (tb) => {
  const p = dash.data('ru_parties'); tb.replaceChildren();
  if (p.status !== 'ok' || !p.data) { MM.ruFail(tb, 7, p.status); return; }
  p.data.forEach((r) => {
    const tr = tb.insertRow(); tr.setAttribute('data-key', r.party);
    const c0 = tr.insertCell(); const dot = document.createElement('span'); dot.className = 'mm-bubdot'; dot.style.width = '10px'; dot.style.height = '10px'; dot.style.marginRight = '6px'; dot.style.background = MM.pcol(r.party); c0.append(dot, document.createTextNode(r.party));
    [r.ru_statements, r.all_statements, MM.num(r.ru_share_pct), r.own_ru_texts, r.visibility].forEach((v) => { const c = tr.insertCell(); c.className = 'mm-num'; c.textContent = String(v); });
    const c6 = tr.insertCell(); c6.className = 'mm-small'; c6.textContent = r.ru_channel;
  });
});

dash.draw('ru-people-rows', (tb) => {
  const p = dash.data('ru_people'); tb.replaceChildren();
  if (p.status !== 'ok' || !p.data) { MM.ruFail(tb, 4, p.status); return; }
  if (!p.data.length) { MM.ruFail(tb, 4, 'ok'); return; }
  p.data.slice(0, 15).forEach((r) => {
    const tr = tb.insertRow(); tr.setAttribute('data-key', r.person);
    tr.insertCell().textContent = r.person;
    const c1 = tr.insertCell(); c1.className = 'mm-small'; c1.textContent = r.party;
    [r.ru_statements, r.own].forEach((v) => { const c = tr.insertCell(); c.className = 'mm-num'; c.textContent = String(v); });
  });
});

dash.draw('ru-topic-rows', (tb) => {
  const p = dash.data('ru_topics'); tb.replaceChildren();
  if (p.status !== 'ok' || !p.data) { MM.ruFail(tb, 3, p.status); return; }
  const max = Math.max(1, d3.max(p.data, (r) => Math.max(r.ru_pct, r.et_pct)) || 1);
  p.data.forEach((r) => {
    const tr = tb.insertRow(); tr.setAttribute('data-key', r.topic);
    tr.insertCell().textContent = r.topic;
    [['ru_pct', 'var(--cds-chart-reference)'], ['et_pct', 'var(--cds-chart-muted)']].forEach(([f, col]) => {
      const c = tr.insertCell(); c.className = 'mm-num';
      const wrap = document.createElement('div'); wrap.style.display = 'flex'; wrap.style.alignItems = 'center'; wrap.style.justifyContent = 'flex-end'; wrap.style.gap = '6px';
      const bar = document.createElement('span'); bar.style.display = 'inline-block'; bar.style.height = '8px'; bar.style.borderRadius = '2px'; bar.style.background = col; bar.style.width = Math.round(r[f] / max * 60) + 'px';
      const v = document.createElement('span'); v.textContent = MM.num(r[f]); v.style.minWidth = '3ch';
      wrap.append(bar, v); c.appendChild(wrap);
    });
  });
});

dash.draw('ru-feed-rows', (tb) => {
  const p = dash.data('ru_feed'); tb.replaceChildren();
  if (p.status !== 'ok' || !p.data) { MM.ruFail(tb, 5, p.status); return; }
  p.data.forEach((r) => {
    const tr = tb.insertRow(); tr.setAttribute('data-key', r.key);
    const d = tr.insertCell(); d.className = 'mm-small'; d.style.whiteSpace = 'nowrap'; d.textContent = MM.fullDate(r.date);
    const s = tr.insertCell(); s.className = 'mm-small'; s.textContent = r.source;
    tr.insertCell().appendChild(MM.link(r.title, r.url));
    const sp = tr.insertCell(); sp.className = 'mm-small'; sp.textContent = r.speakers || '—';
    const k = tr.insertCell(); const tag = document.createElement('span'); tag.className = 'mm-tag'; tag.textContent = r.kind; k.appendChild(tag);
  });
});

if ((location.hash || '').slice(1) === 'tab-vene') MM.showTab('tab-vene');

})();
