/* global EventSource */
(function () {
  'use strict';

  var records = new Map(); // fingerprint -> record
  var sessionSubmitted = 0;

  var els = {
    connection: document.getElementById('connection'),
    connectionLabel: document.getElementById('connection-label'),
    badgeSubmitted: document.getElementById('badge-submitted'),
    badgeReady: document.getElementById('badge-ready'),
    badgeUnacked: document.getElementById('badge-unacked'),
    badgePersisted: document.getElementById('badge-persisted'),
    badgeDlq: document.getElementById('badge-dlq'),
    nodeQueue: document.getElementById('node-queue'),
    nodeWorker: document.getElementById('node-worker'),
    nodeDb: document.getElementById('node-db'),
    nodeDlq: document.getElementById('node-dlq'),
    rows: document.getElementById('request-rows'),
    toast: document.getElementById('toast'),
  };

  // --- rendering -----------------------------------------------------------

  function setBadge(el, node, value) {
    var text = String(value);
    if (el.textContent !== text) {
      el.textContent = text;
      if (node) {
        node.classList.add('pulse');
        setTimeout(function () { node.classList.remove('pulse'); }, 600);
      }
    }
  }

  function renderQueues(queues) {
    if (!queues) return;
    setBadge(els.badgeReady, els.nodeQueue, queues.main.messagesReady);
    setBadge(els.badgeUnacked, els.nodeWorker, queues.main.messagesUnacked);
    setBadge(els.badgeDlq, els.nodeDlq, queues.dlq.messagesTotal);
  }

  function shortFp(fp) {
    return fp.slice(0, 12) + '…';
  }

  function stageCell(record) {
    var terminal = {
      PERSISTED: '<span class="chip persisted">Persisted</span>',
      FAILED_DLQ: '<span class="chip failed">Failed (DLQ)</span>',
      EXPIRED_DLQ: '<span class="chip expired">Expired (TTL)</span>',
      UNKNOWN: '<span class="chip unknown">Unknown</span>',
    };
    if (terminal[record.stage]) return terminal[record.stage];

    var steps = ['SUBMITTED', 'QUEUED', 'PROCESSING'];
    var labels = { SUBMITTED: 'Submitted', QUEUED: 'Queued', PROCESSING: 'In flight' };
    var currentIdx = steps.indexOf(record.stage);
    var html = '<span class="stepper">';
    for (var i = 0; i < steps.length; i++) {
      var cls = i < currentIdx ? 'step done' : i === currentIdx ? 'step active' : 'step';
      html += '<span class="' + cls + '">' + labels[steps[i]] + '</span>';
    }
    return html + '</span>';
  }

  function elapsedCell(record) {
    var end = isTerminal(record.stage) ? record.updatedAt : Date.now();
    var ms = end - record.submittedAt;
    return ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s';
  }

  function isTerminal(stage) {
    return stage === 'PERSISTED' || stage === 'FAILED_DLQ' || stage === 'EXPIRED_DLQ' || stage === 'UNKNOWN';
  }

  function renderTable() {
    var sorted = Array.from(records.values()).sort(function (a, b) {
      return b.submittedAt - a.submittedAt;
    }).slice(0, 200);

    if (sorted.length === 0) {
      els.rows.innerHTML =
        '<tr class="empty-row"><td colspan="6">No requests yet — click “Send one” to start.</td></tr>';
      return;
    }

    var html = '';
    for (var i = 0; i < sorted.length; i++) {
      var r = sorted[i];
      html += '<tr>' +
        '<td class="fingerprint" title="' + r.fingerprint + '">' + shortFp(r.fingerprint) + '</td>' +
        '<td>' + escapeHtml(r.payee) + '</td>' +
        '<td>$' + Number(r.amount).toFixed(2) + '</td>' +
        '<td>' + new Date(r.submittedAt).toLocaleTimeString() + '</td>' +
        '<td>' + stageCell(r) + '</td>' +
        '<td>' + elapsedCell(r) + '</td>' +
        '</tr>';
    }
    els.rows.innerHTML = html;
  }

  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function applyRecords(list, isSnapshot) {
    if (isSnapshot) {
      records.clear();
      sessionSubmitted = list.length;
    }
    for (var i = 0; i < list.length; i++) {
      if (!isSnapshot && !records.has(list[i].fingerprint)) sessionSubmitted++;
      records.set(list[i].fingerprint, list[i]);
    }
    setBadge(els.badgeSubmitted, null, sessionSubmitted);
    renderTable();
  }

  function renderPersisted(count) {
    setBadge(els.badgePersisted, els.nodeDb, count);
  }

  // --- SSE -----------------------------------------------------------------

  function connect() {
    var source = new EventSource('/dashboard/events');

    source.addEventListener('open', function () {
      els.connection.className = 'connection live';
      els.connectionLabel.textContent = 'live';
    });

    source.addEventListener('error', function () {
      els.connection.className = 'connection lost';
      els.connectionLabel.textContent = 'reconnecting…';
    });

    source.addEventListener('snapshot', function (e) {
      var data = JSON.parse(e.data);
      renderQueues(data.queues);
      applyRecords(data.records, true);
      renderPersisted(data.persistedCount);
    });

    source.addEventListener('update', function (e) {
      var data = JSON.parse(e.data);
      renderQueues(data.queues);
      applyRecords(data.changed || [], false);
      renderPersisted(data.persistedCount);
    });
  }

  // --- actions -------------------------------------------------------------

  function toast(message, isError) {
    els.toast.textContent = message;
    els.toast.className = 'toast' + (isError ? ' error' : '');
    setTimeout(function () { els.toast.classList.add('hidden'); }, 4000);
  }

  function post(button, url, body) {
    button.disabled = true;
    return fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
    })
      .then(function (res) {
        if (!res.ok) {
          return res.json().then(function (data) {
            throw new Error(data.error || ('HTTP ' + res.status));
          });
        }
        return res.json();
      })
      .catch(function (err) {
        toast(err.message, true);
      })
      .finally(function () {
        button.disabled = false;
      });
  }

  document.getElementById('btn-send').addEventListener('click', function () {
    var payee = document.getElementById('input-payee').value.trim();
    var amount = parseFloat(document.getElementById('input-amount').value);
    var body = {};
    if (payee) body.payee = payee;
    if (amount > 0) body.amount = amount;
    post(this, '/dashboard/send', body);
  });

  document.getElementById('btn-send-bulk').addEventListener('click', function () {
    var count = parseInt(document.getElementById('input-count').value, 10) || 25;
    post(this, '/dashboard/send-bulk', { count: count }).then(function () {
      toast('Sent ' + count + ' requests');
    });
  });

  document.getElementById('btn-send-fail').addEventListener('click', function () {
    post(this, '/dashboard/send-fail').then(function () {
      toast('Failing request sent — watch the DLQ');
    });
  });

  document.getElementById('btn-purge-dlq').addEventListener('click', function () {
    post(this, '/dashboard/purge-dlq').then(function () {
      toast('DLQ purged');
    });
  });

  // Re-render elapsed times for pending rows once a second.
  setInterval(function () {
    var hasPending = false;
    records.forEach(function (r) {
      if (!isTerminal(r.stage)) hasPending = true;
    });
    if (hasPending) renderTable();
  }, 1000);

  connect();
})();
