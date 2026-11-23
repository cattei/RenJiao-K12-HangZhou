/* 首页：统计、学科卡片、年级入口全部从 data/*.json 实时计算，不写死数量。
   2026-11-05：以线上 10 学科版本为基线重做视觉层，保留全部学科逻辑与本机盲区。
   2026-11-11：并入上游的加载重试、题库失败降级、初中语文/道法年级入口与需重测状态。
   2026-11-23：并入上游高中语文/历史/地理/生物五册入口（按数据存在判断，沿用本地 push 机制）。 */
(function () {
  'use strict';
  var raw = location.hash.replace(/^#/, '');
  try { raw = decodeURIComponent(raw); } catch (e) { /* 保持原样 */ }
  if (/^(?:cnm|cne|cnp|cnc|cns|cnd|cnh|cng|cnb|cnk)_[A-Za-z0-9]+$/.test(raw)) return;

  var CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  var KEYS = ['math', 'chinese', 'science', 'morality', 'history', 'geography', 'biology', 'chemistry', 'english', 'physics'];
  var SUBJECTS = {
    math:      { name: '数学',       color: '#2AA88C', chip: '小学 → 高中 · 十科同步',               demo: 'diagnose/?target=cnm_221&demo=1', desc: '配方法' },
    chinese:   { name: '语文',       color: '#FF7A9C', chip: '小学一至六年级 · 初中七至九年级 · 统编版',            demo: 'diagnose/?subject=chinese&grade=' + encodeURIComponent('一上') + '&demo=1', desc: '一年级上册语文' },
    science:   { name: '科学',       color: '#22B8CF', chip: '小学一至六年级 · 教科版',            demo: 'diagnose/?subject=science&grade=' + encodeURIComponent('一上') + '&demo=1', desc: '一年级上册科学' },
    morality:  { name: '道德与法治', color: '#FB8B5C', chip: '小学与初中 · 统编版',            demo: 'diagnose/?subject=morality&grade=' + encodeURIComponent('一上') + '&demo=1', desc: '一年级上册道德与法治' },
    history:   { name: '历史',       color: '#A78BFA', chip: '初中七至九年级 · 统编版',            demo: 'diagnose/?subject=history&grade=' + encodeURIComponent('七上') + '&demo=1', desc: '七年级上册历史' },
    geography: { name: '地理',       color: '#34B57A', chip: '初中七至八年级 · 人教版',            demo: 'diagnose/?subject=geography&grade=' + encodeURIComponent('七上') + '&demo=1', desc: '七年级上册地理' },
    biology:   { name: '生物',       color: '#8CC63F', chip: '初中七至八年级 · 人教版',            demo: 'diagnose/?subject=biology&grade=' + encodeURIComponent('七上') + '&demo=1', desc: '七年级上册生物' },
    chemistry: { name: '化学',       color: '#EC4899', chip: '初中九年级 · 高中必修第一、二册和选择性必修第一、二、三册 · 人教版',                 demo: 'diagnose/?subject=chemistry&grade=' + encodeURIComponent('九上') + '&demo=1', desc: '九年级上册化学' },
    english:   { name: '英语',       color: '#6C7BF2', chip: '三年级到高中 · 英语',                 demo: 'diagnose/?subject=english&grade=' + encodeURIComponent('四上') + '&demo=1', desc: '四年级上册英语' },
    physics:   { name: '物理',       color: '#F5A623', chip: '初中八、九年级 · 高中必修与选择性必修', demo: 'diagnose/?subject=physics&grade=' + encodeURIComponent('八上') + '&demo=1', desc: '八年级上册物理' }
  };
  var ID_PREFIX = { math: 'cnm_', english: 'cne_', physics: 'cnp_', chinese: 'cnc_', science: 'cns_', morality: 'cnd_', history: 'cnh_', geography: 'cng_', biology: 'cnb_', chemistry: 'cnk_' };
  var STD_PREFIX = { math: 'cms-', english: 'ces-', physics: 'cps-', chinese: 'ccs-', science: 'css-', morality: 'cds-', history: 'chs-', geography: 'cgs-', biology: 'cbs-', chemistry: 'cks-' };

  var subjectParam = new URLSearchParams(location.search).get('subject');
  var subject = SUBJECTS[subjectParam] ? subjectParam : 'math';
  var info = SUBJECTS[subject];

  function withSubject(href) {
    if (subject === 'math' || !href || href.indexOf('subject=') >= 0 || href.indexOf('http') === 0) return href;
    return href + (href.indexOf('?') >= 0 ? '&' : '?') + 'subject=' + subject;
  }
  function setText(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value;
  }
  function fail(message) {
    var box = document.getElementById('load-error');
    if (!box) return;
    box.hidden = false;
    box.textContent = message;
  }

  /* 上游 2026-11-12 合并：道法初中册次改由 data/topics.json 实时计算。
     上游本轮录入九上 21 点、九下未建，写死的「九年级未录入」已与数据不符。
     本地十科 Bento 下把这段说明放在统计说明行与学段范围里，不撑长 hero chip。 */
  function moralityJuniorSummary(topicList) {
    var vols = [
      [7, '上', '七上'], [7, '下', '七下'],
      [8, '上', '八上'], [8, '下', '八下'],
      [9, '上', '九上'], [9, '下', '九下']
    ];
    var has = {};
    (topicList || []).forEach(function (topic) {
      if (topic.grade >= 7 && topic.grade <= 9 && (topic.semester === '上' || topic.semester === '下')) {
        has[String(topic.grade) + topic.semester] = true;
      }
    });
    var present = [];
    vols.forEach(function (row) {
      if (has[String(row[0]) + row[1]]) present.push(row[2]);
    });
    var g9 = '九年级未录入';
    if (has['9上'] && has['9下']) g9 = '九年级上下册均已录入';
    else if (has['9上']) g9 = '九上已录入，九下未建';
    else if (has['9下']) g9 = '九上未录入';
    return {
      note: (present.length ? '初中现含' + present.join('、') : '初中册次尚未录入') + '；' + g9,
      has9: !!(has['9上'] || has['9下'])
    };
  }

  /* ---- 学科切换：类、标题、文案、链接、高亮卡片 ---- */
  KEYS.forEach(function (key) {
    document.body.classList.toggle('subject-' + key, key === subject && key !== 'math');
  });
  document.querySelectorAll('.subject-link').forEach(function (link) {
    var on = link.getAttribute('data-subject') === subject;
    link.classList.toggle('on', on);
    if (on) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  document.querySelectorAll('.site-nav a:not(.subject-link), a.brand').forEach(function (link) {
    var href = link.getAttribute('href');
    var next = withSubject(href);
    if (next && next !== href) link.setAttribute('href', next);
  });
  document.querySelectorAll('.subject-card[data-subject]').forEach(function (card) {
    var on = card.getAttribute('data-subject') === subject;
    card.classList.toggle('is-current', on);
    if (on) card.setAttribute('aria-current', 'true');
    else card.removeAttribute('aria-current');
  });

  document.title = (subject === 'math' ? '' : info.name + ' · ') + '孙开元学习记录';
  setText('hero-chip-text', info.chip);
  setText('current-subject-name', '当前学科 · ' + info.name);
  var currentDot = document.getElementById('current-subject-dot');
  if (currentDot) currentDot.style.background = info.color;
  var heroPrimary = document.querySelector('.hero-actions a.btn-primary');
  var heroBrowse = document.querySelector('.hero-actions a.btn:not(.btn-primary)');
  if (heroPrimary) heroPrimary.setAttribute('href', withSubject('diagnose/'));
  if (heroBrowse) heroBrowse.setAttribute('href', withSubject('explore/'));
  var demoLink = document.getElementById('demo-link');
  if (demoLink) demoLink.setAttribute('href', info.demo);
  var demoDesc = document.querySelector('.final-cta p');
  if (demoDesc) demoDesc.textContent = '先看一遍演示：' + info.desc + '。两分钟走完一次完整的答错回溯与路径生成。';

  /* ---- 本机盲区汇总（线上原有功能，原样保留） ---- */
  function renderBlindHome(allTopics) {
    var box = document.getElementById('blind-home');
    var list = document.getElementById('blind-home-list');
    var actions = document.getElementById('blind-home-actions');
    if (!box || !list || !actions || !window.CnmBlind) return;
    var nameOf = {};
    (allTopics || []).forEach(function (t) { nameOf[t.id] = t.name; });
    var rows = window.CnmBlind.list({ subject: subject, limit: 8 });
    if (!rows.length) {
      box.hidden = true;
      list.replaceChildren();
      actions.replaceChildren();
      return;
    }
    box.hidden = false;
    list.replaceChildren();
    rows.forEach(function (row) {
      var li = document.createElement('li');
      li.className = 'blind-home-item';
      var name = document.createElement('a');
      name.className = 'blind-home-name';
      name.href = window.CnmBlind.diagnoseHref([row.id], row.subject || subject);
      name.textContent = nameOf[row.id] || row.id;
      li.appendChild(name);
      var meta = document.createElement('span');
      meta.className = 'blind-home-meta';
      var bits = [row.status === 'weak' ? (row.root ? '根因' : '薄弱') : (row.status === 'retest' ? '需重测' : '不稳')];
      if (row.wrongs && row.status !== 'retest') bits.push('答错 ' + row.wrongs + ' 次');
      meta.textContent = bits.join(' · ');
      li.appendChild(meta);
      list.appendChild(li);
    });
    actions.replaceChildren();
    var cur = window.CnmChildren && window.CnmChildren.current && window.CnmChildren.current();
    var all = document.createElement('a');
    all.className = 'btn';
    all.href = window.CnmBlind.historyHref(cur && cur.id, 'children/');
    all.textContent = '查看全部盲区';
    actions.appendChild(all);
    var weakIds = rows.filter(function (r) { return r.status === 'weak'; }).slice(0, 5).map(function (r) { return r.id; });
    if (weakIds.length) {
      var re = document.createElement('a');
      re.className = 'btn btn-primary';
      re.href = window.CnmBlind.diagnoseHref(weakIds, subject);
      re.textContent = '再测本页薄弱点';
      actions.appendChild(re);
    }
  }

  /* 同 URL 最多 2 次尝试；进行中的 Promise 去重（上游 2026-11-07 弱网修复）。 */
  var fetchInflight = {};
  function fetchJsonWithRetry(url, attempts) {
    attempts = attempts || 2;
    if (fetchInflight[url]) return fetchInflight[url];
    var run = (function tryOnce(left) {
      return fetch(url).then(function (response) {
        if (!response.ok) {
          var httpErr = new Error('HTTP ' + response.status);
          httpErr.noRetry = true;
          throw httpErr;
        }
        return response.json();
      }).catch(function (err) {
        if (err && err.noRetry) throw err;
        if (left > 1) return tryOnce(left - 1);
        throw err;
      });
    })(attempts);
    fetchInflight[url] = run.then(function (payload) {
      delete fetchInflight[url];
      return payload;
    }, function (err) {
      delete fetchInflight[url];
      throw err;
    });
    return fetchInflight[url];
  }

  /* 十科卡片的题目数需要全量题库，仍一次性加载；但题库失败时只把题目数降级成 —，
     不再让统计、学科卡片和年级入口一起失败。 */
  Promise.all([
    fetchJsonWithRetry('data/topics.json', 2),
    fetchJsonWithRetry('data/dependencies.json', 2),
    fetchJsonWithRetry('data/questions.json', 2).catch(function () { return null; }),
    fetchJsonWithRetry('data/cn-curriculum-standards.json', 2)
  ]).then(function (data) {
    var allTopics = data[0];
    var allDeps = data[1];
    var allQuestions = Array.isArray(data[2]) ? data[2] : null;
    var standards = data[3];
    if (!Array.isArray(allTopics) || !Array.isArray(allDeps)) {
      throw new Error('数据格式无法识别');
    }
    var allItems = standards && Array.isArray(standards.items) ? standards.items : [];

    function subjectOfId(id) {
      id = String(id || '');
      for (var i = 0; i < KEYS.length; i++) {
        if (id.indexOf(ID_PREFIX[KEYS[i]]) === 0 && KEYS[i] !== 'math') return KEYS[i];
      }
      return 'math';
    }
    function subjectOfStd(id) {
      id = String(id || '');
      for (var i = 0; i < KEYS.length; i++) {
        if (id.indexOf(STD_PREFIX[KEYS[i]]) === 0 && KEYS[i] !== 'math') return KEYS[i];
      }
      return 'math';
    }


    /* 十科合计（stat-grid） */
    setText('n-topics', String(allTopics.length));
    setText('n-edges', String(allDeps.length));
    setText('n-questions', allQuestions ? String(allQuestions.length) : '—');
    setText('n-standards', String(allItems.length));

    /* 十张学科卡片的数字 */
    KEYS.forEach(function (key) {
      var count = allTopics.filter(function (t) { return (t.subject || subjectOfId(t.id)) === key; }).length;
      var questions = allQuestions ? allQuestions.filter(function (q) { return (q.subject || subjectOfId(q.topicId)) === key; }).length : null;
      var c = document.querySelector('[data-subject-count="' + key + '"]');
      var q = document.querySelector('[data-subject-questions="' + key + '"]');
      if (c) c.textContent = String(count);
      if (q) q.textContent = questions === null ? '—' : String(questions);
    });

    /* 当前学科统计（原有按学科筛选逻辑，保留在说明行） */
    var curTopics = allTopics.filter(function (t) { return (t.subject || subjectOfId(t.id)) === subject; });
    var curDeps = allDeps.filter(function (e) { return subjectOfId(e.topicId) === subject; });
    var curQuestions = allQuestions ? allQuestions.filter(function (q) { return subjectOfId(q.topicId) === subject; }) : [];
    var curItems = allItems.filter(function (i) { return subjectOfStd(i.id) === subject; });
    var morJunior = subject === 'morality' ? moralityJuniorSummary(curTopics) : null;
    var note = document.getElementById('stat-current');
    if (note) {
      note.textContent = '当前学科 · ' + info.name + '：' + curTopics.length + ' 个知识点 · ' +
        curDeps.length + ' 条先修边 · ' + (allQuestions ? curQuestions.length + ' 道题' : '题目数 —') +
        ' · ' + curItems.length + ' 条课标条目。' + (morJunior ? ' ' + morJunior.note + '。' : '');
    }

    /* ---- 年级入口：按小学 / 初中 / 高中三段生成，保留线上各学科范围 ---- */
    var grades = document.getElementById('grades');
    if (!grades) return;
    grades.replaceChildren();
    grades.removeAttribute('aria-busy');

    var wantPhysics = subject === 'physics';
    var wantEnglish = subject === 'english';
    var wantChinese = subject === 'chinese' || subject === 'science' || subject === 'morality';
    var wantPrimaryOnly = subject === 'science'; /* 上游 2026-11：语文与道法已录入初中 */
    var wantHistory = subject === 'history';
    var wantGeography = subject === 'geography';
    var wantBiology = subject === 'biology';
    var wantChemistry = subject === 'chemistry';
    var groups = [
      { key: 'primary', label: '小学', cards: [] },
      { key: 'junior', label: wantChemistry ? '初中化学' : (wantPhysics ? '初中物理' : '初中'), cards: [] },
      { key: 'senior', label: '高中', cards: [] }
    ];

    function push(stage, grade, title, href) {
      var count = curTopics.filter(function (topic) { return topic.grade === grade; }).length;
      if (subject === 'morality' && !count) return; /* 无数据的册次不画空卡片 */
      groups.forEach(function (group) {
        if (group.key === stage) group.cards.push({ title: title, count: count, href: href });
      });
    }
    function gradeHref(g) {
      return subject !== 'math' ? 'explore/?subject=' + subject + '&grade=' + g : 'explore/?grade=' + g;
    }
    var from = wantPhysics ? 8 : (wantEnglish ? 3 : (wantChemistry ? 9 : (wantHistory || wantGeography || wantBiology ? 7 : 1)));
    var to = wantPrimaryOnly ? 6 : (wantChemistry ? 9 : (wantGeography || wantBiology ? 8 : 9));
    for (var g = from; g <= to; g++) {
      push(g <= 6 ? 'primary' : 'junior', g, CN[g] + '年级', gradeHref(g));
    }
    /* 上游 2026-11-23：高中语文/历史/地理/生物五册已录入，按数据存在生成入口（沿用本地 push 机制，避免空卡）。 */
    var HS_BOOKS = {
      chinese:   { titles: ['必修上', '必修下', '选必上', '选必中', '选必下'], prefix: '高中语文' },
      history:   { titles: ['纲要上', '纲要下', '选必一', '选必二', '选必三'], prefix: '高中历史' },
      geography: { titles: ['必修一', '必修二', '选必一', '选必二', '选必三'], prefix: '高中地理' },
      biology:   { titles: ['必修一', '必修二', '选必一', '选必二', '选必三'], prefix: '高中生物' }
    };
    if (HS_BOOKS[subject]) {
      var hs = HS_BOOKS[subject];
      [10, 11, 12, 13, 14].forEach(function (g, idx) {
        if (curTopics.some(function (topic) { return topic.grade === g; })) {
          push('senior', g, hs.titles[idx], gradeHref(g));
        }
      });
    }
    if (wantChemistry) {
      /* 上游 2026-11-16：高中化学五册已录入，按数据存在与否生成高中入口（沿用本地 push 机制）。 */
      [[10, '必修一'], [11, '必修二'], [12, '选必一'], [13, '选必二'], [14, '选必三']]
        .forEach(function (pair) {
          if (curTopics.some(function (topic) { return topic.grade === pair[0]; })) {
            push('senior', pair[0], pair[1], gradeHref(pair[0]));
          }
        });
    } else if (wantPhysics) {
      [[10, '必修一'], [11, '必修二'], [12, '必修三'], [13, '选必一'], [14, '选必二'], [15, '选必三']]
        .forEach(function (pair) { push('senior', pair[0], pair[1], gradeHref(pair[0])); });
    } else if (wantEnglish) {
      [[10, '必修一'], [11, '必修二'], [12, '必修三'], [13, '选必一'], [14, '选必二'], [15, '选必三'], [16, '选必四']]
        .forEach(function (pair) { push('senior', pair[0], pair[1], gradeHref(pair[0])); });
    } else if (!wantChinese && !wantHistory && !wantGeography && !wantBiology && !wantChemistry) {
      [[10, '高一'], [11, '高二'], [12, '选必一'], [13, '选必二'], [14, '选必三']]
        .forEach(function (pair) { push('senior', pair[0], pair[1], gradeHref(pair[0])); });
    }

    var RANGE = {
      primary: wantEnglish ? '三 – 六年级' : '一 – 六年级',
      junior: subject === 'morality'
        ? (morJunior && morJunior.has9 ? '七 – 九年级（九上已录入）' : '七 – 八年级（九年级未录入）')
        : (wantChemistry ? '九年级' : (wantPhysics ? '八 – 九年级' : (wantGeography || wantBiology ? '七 – 八年级' : '七 – 九年级'))),
      senior: '必修 + 选必'
    };
    groups.forEach(function (group) {
      if (!group.cards.length) return;
      var total = group.cards.reduce(function (sum, card) { return sum + card.count; }, 0);
      var wrap = document.createElement('div');
      wrap.className = 'grade-group grade-group--' + group.key;
      wrap.setAttribute('data-stage', group.key);
      var label = document.createElement('div');
      label.className = 'grade-group__label';
      var badge = document.createElement('span');
      badge.className = 'grade-group__badge';
      badge.textContent = group.label;
      var range = document.createElement('span');
      range.className = 'grade-group__range';
      range.textContent = RANGE[group.key] + ' · ' + total + ' 个知识点';
      label.append(badge, range);
      var cards = document.createElement('div');
      cards.className = 'grade-group__cards';
      group.cards.forEach(function (card) {
        var link = document.createElement('a');
        link.className = 'grade-card';
        link.href = card.href;
        link.textContent = card.title + ' · ' + card.count;
        cards.append(link);
      });
      wrap.append(label, cards);
      grades.append(wrap);
    });

    /* 学段筛选（纯展示层交互，不改变数据） */
    document.querySelectorAll('.stage-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var stage = chip.getAttribute('data-stage');
        document.querySelectorAll('.stage-chip').forEach(function (item) {
          item.classList.toggle('on', item === chip);
        });
        document.querySelectorAll('.grade-group').forEach(function (group) {
          group.hidden = stage !== 'all' && group.getAttribute('data-stage') !== stage;
        });
      });
    });

    renderBlindHome(allTopics);
  }).catch(function (error) {
    fail('数据没有加载成功（' + (error && error.message ? error.message : error) + '）。请在项目根目录运行 python3 -m http.server 8000，再用浏览器打开，不要直接双击 html 文件。');
  });
})();
