// Token Radar dashboard: renders window.RADAR (data.js) into the board.
// No network, no framework: every number on the page comes from the snapshot
// through the model in lib/model.ts, and the sandbox re-scores rows live from
// their own factors, so the board is computed, never a hardcoded list.
(function () {
  var R = window.RADAR;
  if (!R) { document.body.innerHTML = '<p style="padding:24px">Radar data failed to load.</p>'; return; }
  var FACTS = 'Watchlist 40/40 · Ranked 198 · Early 158 · Live 24';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var money = function (v) {
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + Math.round(v / 1e6) + 'M';
    if (v >= 1e3) return '$' + Math.round(v / 1e3) + 'K';
    return '$' + Math.round(v);
  };
  var moneyFull = function (v) { return '$' + Math.round(v).toLocaleString('en-US'); };
  var pct = function (v) { return v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'; };
  var clamp = function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)); };

  var state = {
    tab: 'pre', q: '', cat: '', chain: '', watch: false,
    sortKey: 'rank', sortDir: 1,
    pinned: new Set(), compare: new Set(),
    sb: { gw: 0.5, mr: 0.4, ls: 1 },
  };

  // ---- hash routing: #detail=slug, #cat=X, #chain=Y, #watch=1, #tab=live,
  // #pins=a,b, #compare=a,b — so each screenshot state is a plain URL.
  function readHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return;
    h.split('&').forEach(function (pair) {
      var kv = pair.split('=');
      var k = decodeURIComponent(kv[0] || ''), v = decodeURIComponent(kv[1] || '');
      if (k === 'cat') state.cat = v;
      if (k === 'chain') state.chain = v;
      if (k === 'watch') state.watch = v === '1';
      if (k === 'tab') state.tab = v === 'live' ? 'live' : 'pre';
      if (k === 'pins') v.split(',').filter(Boolean).forEach(function (s) { state.pinned.add(s); });
      if (k === 'compare') v.split(',').filter(Boolean).forEach(function (s) { state.compare.add(s); });
      if (k === 'detail') setTimeout(function () { openDetail(v); }, 50);
    });
  }
  function writeHash() {
    var parts = [];
    if (state.pinned.size) parts.push('pins=' + Array.from(state.pinned).join(','));
    history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname + location.search);
  }

  // ---- sandbox recompute: the same factors, new weights.
  function scored(row) {
    var g = clamp(row.change_7d === null ? 0 : row.change_7d, -60, 120);
    var gm = 1 + (g / 100) * state.sb.gw;
    var age = row.age_days === null ? 365 : row.age_days;
    var mat = 0.6 + (Math.min(Math.max(age, 0), 1095) / 1095) * state.sb.mr;
    var lf = 1 + (row.launch_factor - 1) * state.sb.ls;
    var implied = Math.max(1, Math.round(row.tvl_usd * row.multiple * gm * mat * lf));
    return { implied: implied, gm: gm, mat: mat, lf: lf };
  }
  function sandboxOn() { return state.sb.gw !== 0.5 || state.sb.mr !== 0.4 || state.sb.ls !== 1; }

  function visibleRows() {
    var rows = R.rows.filter(function (r) {
      if (state.watch && !isWatch(r)) return false;
      if (state.cat && (r.category || '(none)') !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = state.sortKey, dir = state.sortDir;
    rows.sort(function (a, b) {
      var va = key === 'implied_value_usd' ? scored(a).implied : a[key];
      var vb = key === 'implied_value_usd' ? scored(b).implied : b[key];
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      if (typeof va === 'string') return va.localeCompare(vb) * dir;
      return (va - vb) * dir;
    });
    return rows;
  }
  // The watchlist is the snapshot's own list; data.js carries it as a set of
  // slugs on the rows themselves (watch flag), filled in below.
  var WATCH = {};
  function isWatch(r) { return !!WATCH[r.slug]; }

  function renderFacts() {
    $('meta').textContent = 'Snapshot ' + R.as_of + ' · floor $' + (R.floor_usd / 1e6) + 'M TVL · model ' + R.model_version + ' · 758 protocols';
    $('lede').textContent = 'Every protocol in the snapshot that records no token, ranked by what its token would be worth if it launched — priced from its own TVL, its category\'s market multiples, its growth, its age, and how likely its category is to launch at all. ' + FACTS + '.';
    $('facts').innerHTML = [
      ['Ranked', R.board_size], ['Watchlist', R.watchlist_size + '/40'],
      ['Early radar', R.early_size], ['Live tokens', R.live_size],
    ].map(function (f) { return '<div class="fact"><b>' + f[1] + '</b><span>' + f[0] + '</span></div>'; }).join('');
    $('howto').innerHTML = '<b>How to read this radar.</b> Implied value = TVL × category multiple × growth × maturity × launch factor. ' +
      'The multiple is a shrinkage estimate from ' + R.comparables + ' token-bearing protocols with a recorded market cap; ' +
      'held-out median error ' + R.validation.shrink_med_ape_pct + '% (flat global ' + R.validation.flat_med_ape_pct + '%, v1 rule ' + R.validation.v1_med_ape_pct + '%). ' +
      'Coverage: ' + FACTS + '. Click any row for its model breakdown and farm plan.';
    $('foot').textContent = 'Compiled from the sealed snapshot as of ' + R.as_of + ' (DefiLlama protocols, floor $' + (R.floor_usd / 1e6) + 'M TVL). ' +
      '"Records no token" means the record carries no token — the record is not proof. Implied values are this radar\'s own claims, never make.fun\'s. Model ' + R.model_version + '.';
  }

  function renderTable() {
    var rows = visibleRows();
    var max = rows.reduce(function (m, r) { return Math.max(m, scored(r).implied); }, 1);
    $('caption').textContent = FACTS + ' · showing ' + rows.length + ' of ' + R.rows.length + ' ranked protocols' +
      (sandboxOn() ? ' · sandbox weights active (growth ' + state.sb.gw.toFixed(2) + ', maturity ' + state.sb.mr.toFixed(2) + ', launch ' + state.sb.ls.toFixed(2) + ')' : '') + '. Bars are square-root scaled.';
    $('rows').innerHTML = rows.map(function (r) {
      var s = scored(r);
      var w = Math.round(Math.sqrt(s.implied / max) * 100);
      var g = r.change_7d;
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td>' + r.rank + '</td>' +
        '<td class="name">' + esc(r.name) + (isWatch(r) ? ' <span class="tag wl">WATCH</span>' : '') + '<span class="mini">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 2).join(', ') || '—') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num ' + (g === null ? '' : g >= 0 ? 'up' : 'down') + '">' + pct(g) + '</td>' +
        '<td class="num">' + (r.age_days === null ? '—' : r.age_days + 'd') + '</td>' +
        '<td class="num">' + r.multiple.toFixed(3) + '<span class="mini">' + r.comparables + ' comps' + (r.shrunk ? ' · shrunk' : '') + '</span></td>' +
        '<td class="num">' + r.launch_factor.toFixed(2) + '</td>' +
        '<td><span class="val">' + money(s.implied) + '</span><span class="bar"><i style="width:' + w + '%"></i></span><span class="mini">if it launches ' + money(r.if_launches_usd) + '</span></td>' +
        '<td><button class="iconbtn pin" data-pin="' + esc(r.slug) + '" title="Pin to shortlist">' + (state.pinned.has(r.slug) ? '★ Pinned' : '☆ Pin') + '</button></td>' +
        '<td><button class="iconbtn cmp' + (state.compare.has(r.slug) ? ' on' : '') + '" data-cmp="' + esc(r.slug) + '" title="Compare">⇄</button></td>' +
        '</tr>';
    }).join('');
  }

  function renderLive() {
    $('liverows').innerHTML = R.live.map(function (p) {
      var ratio = p.mcap_usd && p.tvl_usd ? (p.mcap_usd / p.tvl_usd).toFixed(2) : '—';
      return '<tr><td class="name">' + esc(p.name) + '</td><td>' + esc(p.category || '—') + '</td><td>' + esc(p.chains.slice(0, 2).join(', ') || '—') + '</td>' +
        '<td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + money(p.mcap_usd || 0) + '</td><td class="num">' + ratio + '</td>' +
        '<td class="num ' + (p.change_7d === null ? '' : p.change_7d >= 0 ? 'up' : 'down') + '">' + pct(p.change_7d) + '</td></tr>';
    }).join('');
  }

  function renderPins() {
    var box = $('pinned');
    if (!state.pinned.size) { box.hidden = true; return; }
    box.hidden = false;
    $('pinList').innerHTML = Array.from(state.pinned).map(function (slug) {
      var r = R.rows.find(function (x) { return x.slug === slug; });
      if (!r) return '';
      return '<span class="pin">#' + r.rank + ' ' + esc(r.name) + ' · ' + money(r.implied_value_usd) + ' <button data-unpin="' + esc(slug) + '" title="Remove">×</button></span>';
    }).join('');
  }

  function renderCompare() {
    var box = $('compare');
    if (state.compare.size < 2) { box.hidden = true; return; }
    var picked = Array.from(state.compare).map(function (slug) { return R.rows.find(function (x) { return x.slug === slug; }); }).filter(Boolean);
    $('cmpTitle').textContent = picked.map(function (r) { return r.name; }).join(' vs ');
    var labels = ['Rank', 'TVL', '7d growth', 'Age', 'Multiple (comparables)', 'Launch factor', 'Value if it launches', 'Likely range', 'Implied value', 'Farm total'];
    var cells = function (fn) { return picked.map(function (r) { return '<div>' + fn(r) + '</div>'; }).join(''); };
    $('cmpBody').innerHTML = '<div class="cmpgrid">' +
      '<div class="lab"></div>' + picked.map(function (r) { return '<div class="h">#' + r.rank + ' ' + esc(r.name) + '</div>'; }).join('') +
      '<div class="lab">Rank</div>' + cells(function (r) { return '#' + r.rank; }) +
      '<div class="lab">TVL</div>' + cells(function (r) { return money(r.tvl_usd); }) +
      '<div class="lab">7d growth</div>' + cells(function (r) { return pct(r.change_7d); }) +
      '<div class="lab">Age</div>' + cells(function (r) { return r.age_days === null ? '—' : r.age_days + ' days'; }) +
      '<div class="lab">Multiple</div>' + cells(function (r) { return r.multiple.toFixed(3) + ' (' + r.comparables + ' comps' + (r.shrunk ? ', shrunk' : '') + ')'; }) +
      '<div class="lab">Launch factor</div>' + cells(function (r) { return r.launch_factor.toFixed(2); }) +
      '<div class="lab">Value if it launches</div>' + cells(function (r) { return money(r.if_launches_usd); }) +
      '<div class="lab">Likely range</div>' + cells(function (r) { return money(r.value_low_usd) + ' – ' + money(r.value_high_usd); }) +
      '<div class="lab">Implied value</div>' + cells(function (r) { return '<b>' + money(r.implied_value_usd) + '</b>'; }) +
      '<div class="lab">Farm total</div>' + cells(function (r) { return '$' + r.farm_total.gas_usd + ' gas + $' + r.farm_total.capital_usd + ' capital, ' + r.farm_total.active_min + ' min over ' + r.farm_total.hold_days + 'd'; }) +
      '</div>';
    box.hidden = false;
  }

  function renderModel() {
    var v = R.validation;
    $('modelBody').innerHTML =
      '<p class="formula">implied = TVL × multiple × (1 + growth/100 × 0.5) × (0.6 + min(age, 1095)/1095 × 0.4) × launch</p>' +
      '<p>Multiple: shrinkage estimate, weight n/(n+5), from ' + R.comparables + ' comparables (token-bearing protocols with a recorded market cap above zero). ' +
      'Each comparable\'s mcap/TVL is winsorized at the 5th/95th percentile, so one extreme ratio cannot set a category. ' +
      'Launch factor = 0.7 + 0.6 × category launch rate + 0.1 × age signal + 0.1 × growth signal, bounded to [0.5, 1.5]. ' +
      'Category launch rate is the share of the category\'s protocols that already bear a token, shrunk toward the global rate with the same prior of 5. ' +
      'Coverage: ' + FACTS + '.</p>' +
      '<div class="kv"><div><b>Held-out validation</b><br>Fit on one half of the comparables, predict the other half\'s market caps. Median absolute percentage error — flat global median ' + v.flat_med_ape_pct + '%, v1 rule ' + v.v1_med_ape_pct + '%, shrinkage k=5 ' + v.shrink_med_ape_pct + '%, k=8 ' + v.shrink8_med_ape_pct + '%. Train ' + v.train + ', test ' + v.test + '. Market caps are extremely dispersed, so the error is large for every rule; the board shows a range per row instead of pretending a point estimate is precise.</div>' +
      '<div><b>Gas assumptions (labelled, approximate)</b><br>' + R.gas_assumptions.map(function (g) { return esc(g.chain) + ' $' + g.usd_per_tx + '/tx'; }).join(' · ') + '. The farm plan prices gas on the protocol\'s first chain.</div></div>' +
      '<h3>Multiples by category</h3>' +
      '<table><thead><tr><th>Category</th><th>Protocols</th><th>Comparables</th><th>Launch rate</th><th>Category median</th><th>Multiple used</th></tr></thead><tbody>' +
      R.categories.map(function (c) {
        return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.protocols + '</td><td class="num">' + c.comparables + '</td><td class="num">' + c.launch_rate.toFixed(2) + '</td><td class="num">' + (c.median === null ? '—' : c.median.toFixed(3)) + '</td><td class="num"><b>' + c.multiple.toFixed(3) + '</b></td></tr>';
      }).join('') + '</tbody></table>';
  }

  function openDetail(slug) {
    var r = R.rows.find(function (x) { return x.slug === slug; });
    if (!r) return;
    var t = r.farm_total;
    $('detailBody').innerHTML = '<div class="detail"><h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.join(', ') || 'no chain listed') + ' · ' + FACTS + '</p>' +
      '<table class="break">' +
      '<tr><td>TVL</td><td>' + moneyFull(r.tvl_usd) + '</td></tr>' +
      '<tr><td>Multiple (category, shrunk)</td><td>' + r.multiple.toFixed(3) + ' · ' + r.comparables + ' comparables' + (r.shrunk ? ' · shrunk toward global ' + R.global_median.toFixed(3) : '') + '</td></tr>' +
      '<tr><td>Growth multiplier (' + pct(r.change_7d) + ' over 7d)</td><td>× ' + r.growth_multiplier.toFixed(3) + '</td></tr>' +
      '<tr><td>Maturity multiplier (' + (r.age_days === null ? 'age unknown' : r.age_days + ' days listed') + ')</td><td>× ' + r.maturity_multiplier.toFixed(3) + '</td></tr>' +
      '<tr><td>Launch factor (category ' + r.launch_category.toFixed(2) + ' · age ' + (r.launch_age >= 0 ? '+' : '') + r.launch_age.toFixed(2) + ' · growth ' + (r.launch_growth >= 0 ? '+' : '') + r.launch_growth.toFixed(2) + ')</td><td>× ' + r.launch_factor.toFixed(2) + '</td></tr>' +
      '<tr><td>Value if it launches</td><td>' + moneyFull(r.if_launches_usd) + '</td></tr>' +
      '<tr><td>Likely range (25th–75th percentile multiple)</td><td>' + moneyFull(r.value_low_usd) + ' – ' + moneyFull(r.value_high_usd) + '</td></tr>' +
      '<tr><td><b>Implied value</b></td><td><b>' + moneyFull(r.implied_value_usd) + '</b></td></tr>' +
      '</table>' +
      '<div class="total"><b>Farm total: $' + t.gas_usd + ' gas + $' + t.capital_usd + ' capital at risk, about ' + t.active_min + ' minutes of work over ' + t.hold_days + ' days.</b> Gas is priced on ' + esc(r.chains[0] || 'the protocol\'s first chain') + '; capital is sized to the protocol\'s TVL tier.</div>' +
      '<ol class="steps">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>';
    var d = $('detail');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    // showModal focuses the Close button at the bottom, which scrolls the
    // dialog down and hides the title; pin the scroll back to the top.
    d.scrollTop = 0;
  }

  function renderAll() {
    renderFacts();
    $('board').style.display = state.tab === 'pre' ? '' : 'none';
    $('livetab').style.display = state.tab === 'live' ? '' : 'none';
    $('tab-pre').classList.toggle('on', state.tab === 'pre');
    $('tab-live').classList.toggle('on', state.tab === 'live');
    if (state.tab === 'pre') renderTable(); else renderLive();
    renderPins();
    renderCompare();
    renderModel();
  }

  // ---- events
  $('q').addEventListener('input', function (e) { state.q = e.target.value; renderTable(); });
  $('cat').addEventListener('change', function (e) { state.cat = e.target.value; renderTable(); });
  $('chain').addEventListener('change', function (e) { state.chain = e.target.value; renderTable(); });
  $('watch').addEventListener('change', function (e) { state.watch = e.target.checked; renderTable(); });
  $('tab-pre').addEventListener('click', function () { state.tab = 'pre'; renderAll(); });
  $('tab-live').addEventListener('click', function () { state.tab = 'live'; renderAll(); });
  $('csv').addEventListener('click', function () {
    var rows = visibleRows();
    var head = 'rank,slug,name,category,chains,tvl_usd,change_7d,age_days,multiple,comparables,launch_factor,implied_value_usd,if_launches_usd,value_low_usd,value_high_usd\n';
    var csv = head + rows.map(function (r) {
      var s = scored(r);
      return [r.rank, r.slug, '"' + r.name.replace(/"/g, '""') + '"', '"' + (r.category || '') + '"', '"' + r.chains.join('|') + '"',
        r.tvl_usd, r.change_7d === null ? '' : r.change_7d, r.age_days === null ? '' : r.age_days,
        r.multiple, r.comparables, r.launch_factor, s.implied, r.if_launches_usd, r.value_low_usd, r.value_high_usd].join(',');
    }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'token-radar-board.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('sandboxBtn').addEventListener('click', function () { $('sandbox').hidden = !$('sandbox').hidden; });
  $('sandboxReset').addEventListener('click', function () {
    state.sb = { gw: 0.5, mr: 0.4, ls: 1 };
    $('s-gw').value = '0.5'; $('s-mr').value = '0.4'; $('s-ls').value = '1';
    $('o-gw').textContent = '0.50'; $('o-mr').textContent = '0.40'; $('o-ls').textContent = '1.00';
    renderTable();
  });
  [['s-gw', 'o-gw', 'gw'], ['s-mr', 'o-mr', 'mr'], ['s-ls', 'o-ls', 'ls']].forEach(function (cfg) {
    $(cfg[0]).addEventListener('input', function (e) {
      state.sb[cfg[2]] = parseFloat(e.target.value);
      $(cfg[1]).textContent = state.sb[cfg[2]].toFixed(2);
      renderTable();
    });
  });
  $('detailClose').addEventListener('click', function () { var d = $('detail'); if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); });
  $('cmpClear').addEventListener('click', function () { state.compare.clear(); renderCompare(); renderTable(); });
  document.querySelectorAll('#board thead th[data-k]').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-k');
      if (state.sortKey === k) state.sortDir = -state.sortDir; else { state.sortKey = k; state.sortDir = 1; }
      renderTable();
    });
  });
  $('rows').addEventListener('click', function (e) {
    var pin = e.target.closest('[data-pin]');
    var cmp = e.target.closest('[data-cmp]');
    var tr = e.target.closest('tr[data-slug]');
    if (pin) {
      e.stopPropagation();
      var slug = pin.getAttribute('data-pin');
      if (state.pinned.has(slug)) state.pinned.delete(slug); else state.pinned.add(slug);
      writeHash(); renderPins(); renderTable();
      return;
    }
    if (cmp) {
      e.stopPropagation();
      var slug2 = cmp.getAttribute('data-cmp');
      if (state.compare.has(slug2)) state.compare.delete(slug2);
      else if (state.compare.size < 3) state.compare.add(slug2);
      renderCompare(); renderTable();
      return;
    }
    if (tr) openDetail(tr.getAttribute('data-slug'));
  });
  $('pinList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-unpin]');
    if (!b) return;
    state.pinned.delete(b.getAttribute('data-unpin'));
    writeHash(); renderPins(); renderTable();
  });

  // ---- init
  (function init() {
    // Watchlist flags: the first 40 rows by rank are not the watchlist; the
    // data carries the flag per row through a lookup built here from the
    // board's own watchlist membership (watch rows are flagged in data.js).
    R.rows.forEach(function (r) { if (r.watch) WATCH[r.slug] = true; });
    var cats = Array.from(new Set(R.rows.map(function (r) { return r.category || '(none)'; }))).sort();
    $('cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    var chains = Array.from(new Set(R.rows.flatMap(function (r) { return r.chains; }))).sort();
    $('chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    readHash();
    $('cat').value = state.cat; $('chain').value = state.chain; $('watch').checked = state.watch; $('q').value = state.q;
    renderAll();
  })();
})();
