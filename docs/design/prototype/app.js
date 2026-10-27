/*
 * OrgDown prototype interaction layer.
 *
 * The prototype is intentionally self-contained: data.js holds a demo
 * workspace, derive.js owns every count, and this file owns routing, screen
 * rendering and the state transitions that can be tried by hand. It never
 * writes to the user's real Org files.
 */
(function () {
  'use strict';

  const D = window.ORGDOWN_DATA;
  const X = window.OrgDownDerive;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const STORAGE_KEY = 'orgdown.prototype.settings.v1';
  const OVERLAY_IDS = ['captureSheet', 'commandSheet', 'exportSheet', 'paletteSheet', 'helpSheet'];
  const VALID_TASK_LISTS = new Set(['today', 'planned', 'waiting', 'all']);
  const VALID_DOC_VIEWS = new Set(['body', 'canvas']);
  const VALID_REVIEW_VIEWS = new Set(['time', 'organise', 'discover']);

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

  const icon = (name, className = '') => (
    `<svg class="icon${className ? ` ${className}` : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`
  );

  const kbd = (value) => `<kbd>${esc(value)}</kbd>`;

  /* The approved tile from docs/design/logo, inlined so it stays sharp. The tile
   * carries its own radius and ground; no wrapper draws another one. */
  const brandTile = (className = '') => `
    <span class="brand-mark${className ? ` ${className}` : ''}" aria-hidden="true">
      <svg viewBox="0 0 1024 1024" role="presentation">
        <rect width="1024" height="1024" rx="224" fill="#2F6BE0" />
        <path fill="#F4EEE3" fill-rule="evenodd" d="M272 216H544A304 304 0 0 1 848 520H544V824H272A32 32 0 0 1 240 792V248A32 32 0 0 1 272 216Z M288 512A112 112 0 1 0 512 512A112 112 0 1 0 288 512Z" />
        <path fill="#8CB7F5" d="M544 520H848L544 824Z" />
      </svg>
    </span>
  `;

  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  const mod = isMac ? '⌘' : 'Ctrl';

  const defaultSettings = {
    onboarded: false,
    workspacePath: D.workspace.displayPath,
    startup: 'resume',
    direction: 'bottom',
    appearance: 'system',
    agent: true,
    captureBlank: `${mod}⇧I`,
    captureSelection: `${mod}⇧S`,
    lastDoc: 'limited-energy',
    lastDocSection: 'judgment',
    openDocs: ['limited-energy'],
    pinnedDocs: [],
    closedDocs: [],
    dismissedContinue: false,
    dismissedProposals: [],
    dismissedCandidates: [],
    showDone: false,
    reviewFilters: { plan: true, calendar: true, deadline: true, record: true, subscription: true },
  };

  const safeStorage = {
    read() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    },
    write(value) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      } catch {
        /* A file:// context can refuse storage; the prototype still works in memory. */
      }
    },
  };

  const savedSettings = safeStorage.read();
  const settings = {
    ...defaultSettings,
    ...savedSettings,
    reviewFilters: {
      ...defaultSettings.reviewFilters,
      ...(savedSettings.reviewFilters ?? {}),
    },
    openDocs: Array.isArray(savedSettings.openDocs) && savedSettings.openDocs.length > 0
      ? savedSettings.openDocs.filter((slug) => X.docBySlug(slug))
      : [...defaultSettings.openDocs],
    pinnedDocs: Array.isArray(savedSettings.pinnedDocs) ? savedSettings.pinnedDocs : [],
    closedDocs: Array.isArray(savedSettings.closedDocs) ? savedSettings.closedDocs : [],
    dismissedProposals: Array.isArray(savedSettings.dismissedProposals)
      ? savedSettings.dismissedProposals
      : [],
    dismissedCandidates: Array.isArray(savedSettings.dismissedCandidates)
      ? savedSettings.dismissedCandidates
      : [],
  };

  const persistSettings = () => safeStorage.write(settings);

  const state = {
    route: null,
    routeKey: '',
    scenario: '',
    forcedScenario: '',
    chatOpen: false,
    chatMode: 'ask',
    chatMessages: [],
    chatDraft: '',
    selectedRecordId: null,
    selectedRefId: null,
    focusRefId: null,
    focusParagraphId: null,
    recordFilter: 'all',
    recordEditingId: null,
    recordDraft: '',
    composerDraft: '',
    inlineWriteError: '',
    recordFloating: false,
    scrollRecordBottom: false,
    selectedTaskId: null,
    selectedCanvasNode: 'attention',
    addTaskOpen: false,
    docScroll: {},
    docViews: {},
    focusRecordId: null,
    taskRunning: false,
    taskStartedAt: 0,
    taskElapsed: 0,
    taskTimer: 0,
    reviewDay: D.today,
    reviewMonth: D.today.slice(0, 7),
    reviewShowUnused: false,
    showDone: Boolean(settings.showDone),
    captureContext: null,
    capturePrefill: '',
    commandMode: 'search',
    commandPrefilled: false,
    exportDoc: 'limited-energy',
    exportGenerated: false,
    exportFormat: 'org',
    exportPaper: 'A4',
    exportRange: 'full',
    paletteQuery: '',
    docProposals: {},
    docParagraphEditing: null,
    docContextArrival: null,
    lastFocused: null,
    lastDocMutation: null,
    toastTimer: 0,
    toastAction: null,
    mobileActionsOpen: false,
    pendingWorkspace: null,
    appearanceQuery: null,
  };

  const screenRoot = $('#screenRoot');
  const chatDock = $('#chatDock');
  const toast = $('#toast');
  const toastMessage = $('#toastMessage');
  const toastAction = $('#toastAction');

  const routeLabel = {
    welcome: '开始',
    record: '随记',
    docs: '文稿',
    doc: '文稿',
    tasks: '待办',
    reviewTime: '回看 · 时间',
    reviewOrganise: '回看 · 整理',
    reviewDiscover: '回看 · 发现',
    settings: '设置',
  };

  const parseRoute = () => {
    const raw = window.location.hash.replace(/^#/, '') || '';
    const [pathPart, queryPart] = raw.split('?');
    const params = new URLSearchParams(queryPart ?? '');
    const parts = pathPart.split('/').filter(Boolean);
    const name = parts[0] || '';
    const route = { name: 'record', params, slug: '', view: 'body', list: 'today', section: 'startup' };

    if (name === 'welcome') route.name = 'welcome';
    else if (name === 'record') route.name = 'record';
    else if (name === 'docs') route.name = 'docs';
    else if (name === 'doc') {
      route.name = 'doc';
      route.slug = parts[1] || settings.lastDoc || 'limited-energy';
      route.view = VALID_DOC_VIEWS.has(params.get('view')) ? params.get('view') : 'body';
    } else if (name === 'tasks') {
      route.name = 'tasks';
      route.list = VALID_TASK_LISTS.has(params.get('list')) ? params.get('list') : 'today';
    } else if (name === 'review') {
      const view = parts[1] || 'time';
      if (view === 'organise') route.name = 'reviewOrganise';
      else if (view === 'discover') route.name = 'reviewDiscover';
      else route.name = 'reviewTime';
      route.month = params.get('month') || state.reviewMonth;
      route.day = params.get('day') || state.reviewDay;
    } else if (name === 'settings') {
      route.name = 'settings';
      route.section = params.get('section') || 'startup';
    } else if (name === 'export') {
      route.name = 'doc';
      route.slug = params.get('doc') || settings.lastDoc || 'limited-energy';
      route.view = 'body';
      route.export = true;
    }

    return route;
  };

  const routeHash = (name, options = {}) => {
    if (name === 'welcome') return '#/welcome';
    if (name === 'record') return '#/record';
    if (name === 'docs') return '#/docs';
    if (name === 'doc') {
      const view = VALID_DOC_VIEWS.has(options.view) ? options.view : 'body';
      const query = view === 'body' ? '' : `?view=${view}`;
      return `#/doc/${encodeURIComponent(options.slug || settings.lastDoc || 'limited-energy')}${query}`;
    }
    if (name === 'tasks') return `#/tasks?list=${options.list || 'today'}`;
    if (name === 'review' || name === 'reviewTime') {
      const query = new URLSearchParams();
      if (options.month) query.set('month', options.month);
      if (options.day) query.set('day', options.day);
      const suffix = query.toString();
      return `#/review/time${suffix ? `?${suffix}` : ''}`;
    }
    if (name === 'reviewOrganise') return '#/review/organise';
    if (name === 'reviewDiscover') return '#/review/discover';
    if (name === 'settings') {
      return `#/settings?section=${encodeURIComponent(options.section || 'startup')}`;
    }
    return '#/record';
  };

  const defaultHash = () => {
    if (!settings.onboarded) return '#/welcome';
    if (settings.startup === 'resume' && settings.lastDoc && X.docBySlug(settings.lastDoc)) {
      return routeHash('doc', { slug: settings.lastDoc, view: 'body' });
    }
    return '#/record';
  };

  const navigate = (hash, { replace = false } = {}) => {
    const next = hash.startsWith('#') ? hash : `#/${hash}`;
    if (state.route?.name === 'doc' && state.route.slug) {
      state.docScroll[state.route.slug] = screenRoot.scrollTop;
      state.docViews[state.route.slug] = state.route.view;
    }
    if (window.location.hash === next) {
      render();
      return;
    }
    if (replace) {
      const url = new URL(window.location.href);
      url.hash = next;
      window.history.replaceState(null, '', url.href);
      render();
    } else {
      window.location.hash = next;
    }
  };

  const navigateRoute = (name, options = {}) => navigate(routeHash(name, options));

  const resolveAppearance = () => {
    if (settings.appearance === 'light' || settings.appearance === 'dark') {
      return settings.appearance;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  };

  const applyAppearance = () => {
    const resolved = resolveAppearance();
    document.documentElement.dataset.appearance = resolved;
    document.documentElement.dataset.appearancePreference = settings.appearance;
    const use = $('.appearance-icon use');
    if (use) use.setAttribute('href', resolved === 'dark' ? '#i-sun' : '#i-moon');
  };

  const saveSettings = () => {
    settings.workspacePath = D.workspace.displayPath;
    safeStorage.write(settings);
  };

  const docForRoute = (route = state.route) => {
    if (!route) return null;
    if (route.name === 'doc') return X.docBySlug(route.slug);
    if (settings.lastDoc) return X.docBySlug(settings.lastDoc);
    return null;
  };

  const activeDoc = () => docForRoute();

  const ensureDocOpen = (slug) => {
    if (!slug) return;
    if (!settings.openDocs.includes(slug)) settings.openDocs.push(slug);
    settings.lastDoc = slug;
    persistSettings();
  };

  const closeAllOverlays = () => {
    OVERLAY_IDS.forEach((id) => {
      const element = document.getElementById(id);
      if (element) element.hidden = true;
    });
    document.body.classList.remove('overlay-open');
    if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
      state.lastFocused.focus({ preventScroll: true });
    }
    state.lastFocused = null;
  };

  const openOverlay = (id, focusSelector) => {
    const element = document.getElementById(id);
    if (!element) return;
    if (state.lastFocused === null) state.lastFocused = document.activeElement;
    OVERLAY_IDS.forEach((other) => {
      const node = document.getElementById(other);
      if (node && other !== id) node.hidden = true;
    });
    element.hidden = false;
    document.body.classList.add('overlay-open');
    if (focusSelector) {
      window.requestAnimationFrame(() => {
        const field = $(focusSelector, element);
        if (field) field.focus({ preventScroll: true });
        if (field && field.select) field.select();
      });
    }
  };

  const showToast = (message, action = null) => {
    window.clearTimeout(state.toastTimer);
    toastMessage.textContent = message;
    state.toastAction = action;
    if (action && action.label) {
      toastAction.hidden = false;
      toastAction.textContent = action.label;
    } else {
      toastAction.hidden = true;
    }
    toast.hidden = false;
    state.toastTimer = window.setTimeout(() => {
      toast.hidden = true;
      state.toastAction = null;
    }, 4600);
  };

  toastAction.addEventListener('click', () => {
    if (state.toastAction && typeof state.toastAction.run === 'function') {
      const run = state.toastAction.run;
      toast.hidden = true;
      state.toastAction = null;
      run();
    }
  });

  /**
   * Fills the rail's week card. It summarises 回看 rather than listing it in the
   * nav, so every number here comes from derive.js and opens the same screen.
   */
  const renderReviewCard = () => {
    const count = $('#reviewCardCount');
    const week = $('#reviewCardWeek');
    const foot = $('#reviewCardFoot');
    if (!count || !week || !foot) return;

    const stats = X.weekStats(D.today);
    count.textContent = String(stats.records);

    const days = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const key = X.dateKey(X.addDays(D.today, -offset));
      days.push({ key, records: X.recordsOn(key).length, isToday: offset === 0 });
    }
    const peak = Math.max(1, ...days.map((day) => day.records));
    week.innerHTML = days.map((day) => (
      `<i class="${day.isToday ? 'today' : ''}" style="height:${Math.max(3, Math.round((day.records / peak) * 15))}px" title="${esc(day.key)} · ${day.records} 条"></i>`
    )).join('');

    foot.textContent = stats.deep ? `本周 · 深度 ${X.formatMinutes(stats.deep)}` : '本周';
  };

  const renderShell = () => {
    const route = state.route;
    const isWelcome = route.name === 'welcome';
    document.body.classList.toggle('is-welcome', isWelcome);
    document.body.classList.toggle('chat-open', state.chatOpen && !isWelcome);
    document.getElementById('offlineBanner').hidden = state.scenario !== 'offline';

    $('#railWorkspaceName').textContent = D.workspace.displayPath.split('/').filter(Boolean).pop() || 'org_bkup';
    $('#railWorkspaceMeta').textContent = `${D.workspace.orgFiles} 份 Org 文件`;

    $$('.rail-nav .nav-row').forEach((row) => {
      const nav = row.dataset.nav;
      const active = (
        (nav === 'record' && route.name === 'record')
        || (nav === 'docs' && (route.name === 'docs' || route.name === 'doc'))
        || (nav === 'tasks' && route.name === 'tasks')
      );
      row.classList.toggle('active', active);
      if (active) row.setAttribute('aria-current', 'page');
      else row.removeAttribute('aria-current');
    });

    /* 回看 is not a destination in the nav: the rail reports the week and the
     * whole card is the way in, so the card carries the active state. */
    const reviewCard = $('.review-card');
    if (reviewCard) {
      const active = route.name.startsWith('review');
      reviewCard.classList.toggle('active', active);
      if (active) reviewCard.setAttribute('aria-current', 'page');
      else reviewCard.removeAttribute('aria-current');
    }

    $$('.mobile-nav [data-nav]').forEach((row) => {
      const active = (
        (row.dataset.nav === 'record' && route.name === 'record')
        || (row.dataset.nav === 'docs' && (route.name === 'docs' || route.name === 'doc'))
        || (row.dataset.nav === 'tasks' && route.name === 'tasks')
      );
      row.classList.toggle('active', active);
    });

    renderReviewCard();

    const breadcrumbs = $('#breadcrumbs');
    if (route.name === 'doc') {
      const viewLabel = { body: '正文', canvas: '画布' }[route.view] ?? '正文';
      breadcrumbs.innerHTML = `<span>文稿</span><i>/</i><strong>${viewLabel}</strong>`;
    } else if (route.name.startsWith('review')) {
      const viewLabel = { reviewTime: '时间', reviewOrganise: '整理', reviewDiscover: '发现' }[route.name] ?? '时间';
      breadcrumbs.innerHTML = `<span>回看</span><i>/</i><strong>${viewLabel}</strong>`;
    } else if (route.name === 'settings') {
      breadcrumbs.innerHTML = '<span>设置</span>';
    } else {
      breadcrumbs.innerHTML = '';
    }

    const chatButton = $('[data-chat-toggle]');
    if (chatButton) {
      chatButton.setAttribute('aria-pressed', state.chatOpen ? 'true' : 'false');
      chatButton.setAttribute('aria-label', state.chatOpen ? '关闭对话' : '打开对话');
    }

    const dock = $('#chatDock');
    if (state.chatOpen && !isWelcome) {
      dock.hidden = false;
      renderChatDock();
    } else {
      dock.hidden = true;
      dock.innerHTML = '';
    }

    $('#mobileActions').hidden = !(state.mobileActionsOpen && state.selectedRecordId && !isWelcome);
    if (state.mobileActionsOpen && state.selectedRecordId && !isWelcome) {
      renderMobileActions();
    }

    document.title = `OrgDown · ${routeLabel[route.name] || '随记'}`;
    applyAppearance();
  };

  const layoutDocComments = () => {
    const layout = $('.doc-body-layout');
    const layer = $('#commentLayer');
    if (!layout || !layer) return;
    const cards = $$('.doc-comment', layer);
    if (cards.length === 0) {
      layer.classList.add('laid');
      return;
    }
    const layerRect = layer.getBoundingClientRect();
    const entries = cards.map((card) => {
      const paragraph = layout.querySelector(`[data-paragraph-id="${card.dataset.commentFor}"]`);
      return {
        card,
        paragraph,
        anchor: paragraph ? paragraph.getBoundingClientRect().top - layerRect.top : 0,
      };
    }).sort((a, b) => a.anchor - b.anchor);
    let cursor = 0;
    entries.forEach(({ card, anchor }) => {
      const top = Math.max(cursor, Math.max(0, anchor - 4));
      card.style.top = `${Math.round(top)}px`;
      cursor = top + card.offsetHeight + 12;
    });
    layer.style.height = `${Math.round(Math.max(layout.querySelector('#docArticle')?.offsetHeight ?? 0, cursor))}px`;
    layer.classList.add('laid');

    const links = $('#commentLinks');
    if (!links) return;
    const layoutRect = layout.getBoundingClientRect();
    const width = Math.max(1, layoutRect.width);
    const height = Math.max(1, layoutRect.height);
    links.setAttribute('viewBox', `0 0 ${width} ${height}`);
    links.innerHTML = entries.map(({ card, paragraph }) => {
      if (!paragraph) return '';
      const paragraphRect = paragraph.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const startX = paragraphRect.right - layoutRect.left - 1;
      const startY = paragraphRect.top - layoutRect.top + 14;
      const endX = cardRect.left - layoutRect.left - 7;
      const endY = cardRect.top - layoutRect.top + 18;
      if (endX <= startX + 6) return '';
      return `<path d="M ${startX} ${startY} C ${startX + 26} ${startY}, ${endX - 26} ${endY}, ${endX} ${endY}" /><circle cx="${startX}" cy="${startY}" r="2.2" />`;
    }).join('');
  };

  const focusDocComments = () => {
    if (!state.focusParagraphId && !state.focusRefId) return;
    const root = $('#screenRoot');
    const paragraph = state.focusParagraphId
      ? root?.querySelector(`[data-paragraph-id="${state.focusParagraphId}"]`)
      : null;
    const refCandidates = state.focusRefId
      ? [...(root?.querySelectorAll(`[data-ref-id="${state.focusRefId}"]`) ?? [])]
      : [];
    let ref = refCandidates.find((candidate) => candidate.offsetParent !== null) ?? null;
    if (!ref && refCandidates.length) {
      const details = refCandidates[0].closest('details');
      if (details) {
        details.open = true;
        ref = refCandidates[0];
      }
    }
    const target = paragraph ?? ref;
    if (target) {
      window.requestAnimationFrame(() => {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.classList.add('comment-focus');
        window.setTimeout(() => target.classList.remove('comment-focus'), 1400);
      });
    }
    state.focusParagraphId = null;
    state.focusRefId = null;
  };

  const syncRecordStickyTitle = () => {
    if (state.route?.name !== 'record') return;
    const screen = $('.record-screen');
    const head = $('.record-main .page-head');
    if (!screen) return;
    const threshold = (head?.offsetHeight ?? 96) - 8;
    screen.classList.toggle('scrolled', screenRoot.scrollTop > threshold);
  };

  /* The composer is the last row when the timeline reads bottom-up. Once the
   * reader leaves the bottom it detaches into an opaque bar, because a
   * see-through row over a record would be unreadable. */
  const syncComposerFloat = () => {
    if (state.route?.name !== 'record') return;
    const wrap = $('#recordComposerWrap');
    if (!wrap) return;
    const distance = screenRoot.scrollHeight - screenRoot.scrollTop - screenRoot.clientHeight;
    wrap.classList.toggle('is-floating', settings.direction === 'bottom' && distance > 120);
  };

  const afterRender = (routeChanged, previousRoute) => {
    const root = $('#screenRoot');
    if (state.route.name === 'record') {
      if (routeChanged || state.scrollRecordBottom) {
        window.requestAnimationFrame(() => {
          if (!root) return;
          root.scrollTop = settings.direction === 'bottom' ? root.scrollHeight : 0;
          syncRecordStickyTitle();
          syncComposerFloat();
        });
      } else {
        window.requestAnimationFrame(() => {
          syncRecordStickyTitle();
          syncComposerFloat();
        });
      }
      state.scrollRecordBottom = false;
    } else if (root && state.route.name === 'doc') {
      if (routeChanged) {
        const previousDoc = previousRoute?.name === 'doc' ? previousRoute.slug : null;
        const saved = previousDoc && previousDoc !== state.route.slug
          ? state.docScroll?.[state.route.slug]
          : 0;
        window.requestAnimationFrame(() => { root.scrollTop = saved || 0; });
      }
    } else if (root && routeChanged) {
      window.requestAnimationFrame(() => { root.scrollTop = 0; });
    }
    if (root && state.route.name === 'record' && state.focusRecordId) {
      const target = root.querySelector(`[data-record-id="${state.focusRecordId}"]`);
      state.focusRecordId = null;
      if (target) window.requestAnimationFrame(() => {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.classList.add('attention-flash');
        window.setTimeout(() => target.classList.remove('attention-flash'), 1200);
      });
    }
    if (root && state.route.name === 'doc') {
      layoutDocComments();
      window.requestAnimationFrame(layoutDocComments);
      focusDocComments();
    }
  };

  const render = () => {
    const route = parseRoute();
    const previousRoute = state.route;
    const routeKey = [
      route.name,
      route.slug,
      route.view,
      route.list,
      route.section,
      route.month,
      route.day,
    ].join(':');
    const routeChanged = state.routeKey !== routeKey;
    state.routeKey = routeKey;
    state.route = route;
    state.scenario = route.params.get('scenario') || state.forcedScenario || '';
    if (route.name === 'reviewTime') {
      state.reviewMonth = route.month;
      state.reviewDay = route.day;
    }
    if (route.name === 'doc' && route.slug) {
      ensureDocOpen(route.slug);
      if (state.selectedRefId === null) state.selectedRefId = 1;
    }
    if (route.name === 'record' && state.selectedRecordId === null) {
      const today = X.recordsOn(D.today);
      const visible = settings.direction === 'bottom' ? today[today.length - 1] : today[0];
      state.selectedRecordId = (visible ?? today[0] ?? X.recordsSorted('desc')[0] ?? {}).id ?? null;
    }
    if (routeChanged) state.mobileActionsOpen = false;
    renderShell();
    if (route.name === 'welcome') screenRoot.innerHTML = renderWelcome();
    else if (route.name === 'record') screenRoot.innerHTML = renderRecord();
    else if (route.name === 'docs') screenRoot.innerHTML = renderDocs();
    else if (route.name === 'doc') screenRoot.innerHTML = renderDoc(route.slug, route.view);
    else if (route.name === 'tasks') screenRoot.innerHTML = renderTasks(route.list);
    else if (route.name === 'reviewTime') screenRoot.innerHTML = renderReviewTime();
    else if (route.name === 'reviewOrganise') screenRoot.innerHTML = renderReviewOrganise();
    else if (route.name === 'reviewDiscover') screenRoot.innerHTML = renderReviewDiscover();
    else if (route.name === 'settings') screenRoot.innerHTML = renderSettings(route.section);
    else screenRoot.innerHTML = renderRecord();
    screenRoot.className = 'content-scroll';
    bindRenderedFields();
    if (state.route.export) {
      state.route.export = false;
      window.requestAnimationFrame(() => openExport(state.route.slug));
    }
    afterRender(routeChanged, previousRoute);
  };

  const bindRenderedFields = () => {
    const composer = $('#recordComposer');
    if (composer) {
      composer.value = state.composerDraft;
      /* An empty row has nothing to submit, so the action is hidden until the
       * first character arrives. */
      const composerWrap = $('#recordComposerWrap');
      const syncComposerFilled = () => {
        if (composerWrap) composerWrap.dataset.filled = composer.value.trim() ? 'true' : 'false';
      };
      syncComposerFilled();
      composer.addEventListener('input', () => {
        state.composerDraft = composer.value;
        syncComposerFilled();
        if (state.inlineWriteError) {
          state.inlineWriteError = '';
          $('#inlineWriteError')?.remove();
        }
      });
      composer.addEventListener('keydown', (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          submitInlineRecord();
        }
        if (event.key === 'Escape') {
          state.composerDraft = '';
          composer.value = '';
          composer.blur();
        }
      });
    }

    const edit = $('#recordEditor');
    if (edit) {
      edit.value = state.recordDraft;
      edit.addEventListener('input', () => { state.recordDraft = edit.value; });
      edit.addEventListener('keydown', (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          saveRecordEdit();
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          state.recordEditingId = null;
          state.recordDraft = '';
          render();
        }
      });
    }

    const paragraphEdit = $('#paragraphEditor');
    if (paragraphEdit) {
      paragraphEdit.value = state.docParagraphEditing?.draft ?? '';
      paragraphEdit.addEventListener('input', () => {
        if (state.docParagraphEditing) state.docParagraphEditing.draft = paragraphEdit.value;
      });
      paragraphEdit.addEventListener('keydown', (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          saveParagraphEdit();
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          state.docParagraphEditing = null;
          render();
        }
      });
    }

    const newDoc = $('#newDocTitle');
    if (newDoc) {
      newDoc.addEventListener('keydown', (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Enter') {
          event.preventDefault();
          createDocument(newDoc.value);
        }
      });
    }

    const newTask = $('#newTaskTitle');
    if (newTask) {
      newTask.addEventListener('keydown', (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Enter') {
          event.preventDefault();
          createTask(newTask.value);
        }
      });
    }
  };

  const setChatMode = (mode) => {
    state.chatMode = mode;
    renderChatDock();
  };

  const chatContext = () => {
    const doc = activeDoc();
    if (!doc) return [];
    const section = doc.sections.find((item) => item.id === settings.lastDocSection) ?? doc.sections[0];
    return [
      { label: doc.title, kind: 'doc' },
      ...(section ? [{ label: section.title, kind: 'section' }] : []),
    ];
  };

  const renderChatDock = () => {
    const dock = $('#chatDock');
    if (!dock) return;
    const doc = activeDoc();
    const context = chatContext();
    const disabled = !settings.agent;
    const messages = state.chatMessages;
    dock.innerHTML = `
      <header class="chat-head">
        <div>
          <span class="eyebrow">对话 · 演示</span>
          <strong>${doc ? esc(doc.title) : '工作区'}</strong>
        </div>
        <button class="icon-button" type="button" data-toggle-chat aria-label="关闭对话">${icon('close')}</button>
      </header>
      <div class="chat-context">
        ${context.map((item) => `<span class="context-chip">${esc(item.label)}</span>`).join('')}
        <button class="context-chip ghost" type="button" data-action="chat-context-add">＋ 上下文</button>
      </div>
      <div class="chat-log" id="chatLog">
        ${messages.length === 0 ? `
          <div class="chat-empty">
            <p>问这一篇，或让它提出修改。改稿会先成为提案，不会直接写入正文。</p>
            <div class="chat-suggestions">
              <button type="button" data-action="chat-suggest" data-text="这一节的论证还缺什么？">这一节还缺什么？</button>
              <button type="button" data-action="chat-suggest" data-text="把第 2 段改得更紧一些。">收紧第 2 段</button>
              <button type="button" data-action="chat-suggest" data-text="给这一段补一个反例。">补一个反例</button>
            </div>
          </div>
        ` : ''}
        ${messages.map((message) => renderChatMessage(message)).join('')}
        ${disabled ? '<div class="chat-disabled-note">本地 agent 未连接 · 对话只读。<button class="text-button" type="button" data-nav="settings" data-settings-section="intelligence">打开设置</button></div>' : ''}
      </div>
      <form class="chat-composer" id="chatForm">
        <div class="mode-tabs" role="tablist" aria-label="对话动作">
          ${['ask', 'edit', 'write'].map((mode) => `
            <button type="button" role="tab" aria-selected="${state.chatMode === mode}" class="${state.chatMode === mode ? 'active' : ''}" data-action="chat-mode" data-mode="${mode}">
              ${mode === 'ask' ? '问' : mode === 'edit' ? '改' : '写'}
            </button>
          `).join('')}
        </div>
        <label class="sr-only" for="chatInput">对文稿说话</label>
        <textarea id="chatInput" rows="2" placeholder="${state.chatMode === 'ask' ? '问一个问题…' : state.chatMode === 'edit' ? '描述要改哪里…' : '描述要写什么…'}" ${disabled ? 'disabled' : ''}>${esc(state.chatDraft)}</textarea>
        <div class="chat-composer-foot">
          <span>${state.chatMode === 'ask' ? '只读回答' : '先提案，后写入'}</span>
          <button class="primary-button compact" type="submit" ${disabled ? 'disabled' : ''}>发送 ${kbd('⌘↵')}</button>
        </div>
      </form>
    `;
    const input = $('#chatInput', dock);
    if (input) {
      input.addEventListener('input', () => { state.chatDraft = input.value; });
      input.addEventListener('keydown', (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          submitChat();
        }
      });
    }
    const form = $('#chatForm', dock);
    if (form) {
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        submitChat();
      });
    }
    const log = $('#chatLog', dock);
    if (log) log.scrollTop = log.scrollHeight;
  };

  const renderChatMessage = (message) => {
    if (message.role === 'user') {
      return `<div class="chat-message user"><p>${esc(message.text)}</p></div>`;
    }
    if (message.kind === 'proposal') {
      return `
        <div class="chat-message assistant proposal-message">
          <div class="machine-label">${icon('sparkle')} 提案 · 不会直接写入</div>
          <p>${esc(message.text)}</p>
          <div class="chat-message-actions">
            <button class="primary-button compact" type="button" data-action="accept-doc-proposal" data-id="${esc(message.proposalId)}">接受</button>
            <button class="secondary-button compact" type="button" data-action="reject-doc-proposal" data-id="${esc(message.proposalId)}">拒绝</button>
            ${message.docSlug ? `<button class="text-button" type="button" data-action="open-proposal-doc" data-slug="${esc(message.docSlug)}" data-id="${esc(message.proposalId)}">查看正文</button>` : ''}
          </div>
        </div>
      `;
    }
    const sources = (message.sources ?? []).map((source, index) => `
      <button class="source-row" type="button" data-action="open-answer-source" data-kind="${esc(source.kind)}" data-id="${esc(source.id)}">
        <span>${index + 1}</span>
        <span><strong>${esc(source.title)}</strong><small>${esc(source.detail)}</small></span>
      </button>
    `).join('');
    return `
      <div class="chat-message assistant">
        <div class="answer-rule"></div>
        <p>${esc(message.text)}</p>
        ${sources ? `<div class="answer-sources">${sources}</div>` : ''}
      </div>
    `;
  };

  const renderMobileActions = () => {
    const record = X.recordById(state.selectedRecordId);
    const box = $('#mobileActions');
    if (!record) return;
    const hasTodo = Boolean(record.todoId);
    box.innerHTML = `
      <div class="mobile-actions-head">
        <span>${esc(X.formatTime(record.at))} · ${esc(recordKindLabel(record.kind))}</span>
        <button class="icon-button" type="button" data-action="close-mobile-actions" aria-label="关闭">${icon('close')}</button>
      </div>
      <div class="mobile-actions-grid">
        <button type="button" data-action="${hasTodo ? 'open-todo' : 'promote-task'}" data-id="${esc(record.id)}">${hasTodo ? '已有待办 · 打开' : '成待办'}</button>
        <button type="button" data-action="promote-note" data-id="${esc(record.id)}">成文稿</button>
        <button type="button" data-action="add-today" data-id="${esc(record.id)}">加入今天</button>
        <button type="button" data-action="open-source" data-id="${esc(record.id)}">查看来源</button>
      </div>
    `;
    box.hidden = false;
  };

  const recordKindLabel = (kind) => ({
    idea: '想法',
    quote: '摘录',
    todo: '待办',
    log: '记录',
  })[kind] ?? '随记';

  const setRecordFilter = (filter) => {
    state.recordFilter = filter;
    render();
  };

  const submitInlineRecord = () => {
    const text = state.composerDraft.trim();
    if (!text) return;
    if (state.scenario === 'write-failure') {
      state.inlineWriteError = '没有写进去。文本还在，再按 ↵ 试一次。';
      state.scrollRecordBottom = true;
      render();
      window.requestAnimationFrame(() => {
        const composer = $('#recordComposer');
        if (!composer) return;
        composer.focus();
        composer.setSelectionRange(composer.value.length, composer.value.length);
      });
      showToast('写入失败 · 草稿还在输入框里。');
      return;
    }
    state.inlineWriteError = '';
    const record = addRecord({ text, kind: 'idea' });
    state.composerDraft = '';
    state.selectedRecordId = record.id;
    state.recordFilter = 'all';
    render();
    showToast('已记下 · 原文留在随记。');
  };

  const addRecord = ({ text, kind = 'idea', tags = [], source = null, contextLabel = '' }) => {
    const now = new Date();
    const record = {
      id: `r-new-${now.getTime()}`,
      at: now.toISOString(),
      kind,
      text,
      tags,
      ...(source ? { source } : {}),
      ...(contextLabel ? { contextLabel } : {}),
    };
    D.records.push(record);
    state.scrollRecordBottom = true;
    return record;
  };

  const focusInlineComposer = () => {
    const composer = $('#recordComposer');
    if (composer) {
      composer.focus();
      composer.setSelectionRange(composer.value.length, composer.value.length);
      return true;
    }
    return false;
  };

  const openCapture = ({ prefill = '', context = null } = {}) => {
    state.capturePrefill = prefill;
    state.captureContext = context;
    const input = $('#captureInput');
    input.value = prefill;
    const contextBox = $('#captureContext');
    if (context) {
      contextBox.hidden = false;
      contextBox.innerHTML = `
        <div>
          <span class="machine-label">${icon('source')} ${esc(context.label)}</span>
          <p>${esc(context.text)}</p>
        </div>
        <button class="icon-button" type="button" data-action="clear-capture-context" aria-label="移除来源">${icon('close')}</button>
      `;
    } else {
      contextBox.hidden = true;
      contextBox.innerHTML = '';
    }
    $('#captureDestination').textContent = context
      ? '写入随记 · 带来源 · 演示'
      : '写入随记 · 演示，不会写入文件';
    renderCaptureRecent();
    openOverlay('captureSheet', '#captureInput');
    window.requestAnimationFrame(() => {
      input.setSelectionRange(input.value.length, input.value.length);
    });
  };

  const renderCaptureRecent = () => {
    const recent = X.recordsSorted('desc').slice(0, 3);
    $('#captureRecent').innerHTML = `
      <div class="section-label">最近记下</div>
      ${recent.map((record) => `
        <div class="capture-recent-row">
          <span>${esc(X.formatTime(record.at))}</span>
          <p>${esc(record.text)}</p>
        </div>
      `).join('')}
    `;
  };

  const submitCapture = () => {
    const input = $('#captureInput');
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    if (state.scenario === 'write-failure') {
      const sheet = $('#captureSheet .sheet-body');
      let error = $('.capture-error', sheet);
      if (!error) {
        error = document.createElement('p');
        error.className = 'capture-error';
        sheet.insertBefore(error, $('#captureRecent'));
      }
      error.textContent = '没有写进去。文本还在，点“重试”或复制它。';
      return;
    }
    const record = addRecord({
      text,
      kind: 'idea',
      source: state.captureContext ? { title: state.captureContext.label, detail: state.captureContext.text } : null,
      contextLabel: state.captureContext?.label ?? '',
    });
    state.capturePrefill = '';
    state.captureContext = null;
    input.value = '';
    renderCaptureRecent();
    $('#captureDestination').textContent = '写入随记 · 演示，不会写入文件';
    $('#captureContext').hidden = true;
    if (state.route.name === 'record') {
      state.selectedRecordId = record.id;
      render();
    }
    showToast('已记下 · 撤销', {
      label: '撤销',
      run: () => {
        const index = D.records.findIndex((item) => item.id === record.id);
        if (index >= 0) D.records.splice(index, 1);
        if (state.route.name === 'record') render();
        showToast('已撤销。');
      },
    });
  };

  const openCommand = (prefill = '') => {
    const input = $('#commandInput');
    input.value = prefill;
    updateCommand(prefill);
    openOverlay('commandSheet', '#commandInput');
  };

  const commandQuestion = (value) => /[?？]$/.test(value.trim()) || /(吗|为什么|怎么|如何|哪一|是否)/.test(value);

  const updateCommand = (value) => {
    const query = value.trim();
    const results = $('#commandResults');
    const meta = $('#commandMeta');
    $('#commandAgentState').textContent = settings.agent
      ? '本地 agent · 演示连接'
      : '本地 agent 未连接 · 仅搜索';

    if (!query) {
      meta.innerHTML = '<span>最近文稿</span><span>输入问题可以直接问答</span>';
      results.innerHTML = `
        <div class="command-group">
          ${X.recentDocuments(4).map((doc) => commandDocRow(doc)).join('')}
        </div>
        <div class="command-shortcuts">
          <button type="button" data-action="open-capture-shortcut">${icon('plus')} 记一条</button>
          <button type="button" data-nav="review">${icon('clock')} 看这一周的时间</button>
          <button type="button" data-nav="settings" data-settings-section="intelligence">${icon('sparkle')} 智能设置</button>
        </div>
      `;
      return;
    }

    if (query.startsWith('>')) {
      const action = query.slice(1).trim();
      meta.innerHTML = '<span>命令</span><span>选择后执行</span>';
      const commands = [
        { id: 'settings', label: '打开设置', detail: '工作区、启动、外观、采集', icon: 'settings' },
        { id: 'export', label: '导出当前文稿', detail: '先看预览，不会覆盖文件', icon: 'export' },
        { id: 'review', label: '打开回看 · 时间', detail: '这一周的记录与时间', icon: 'clock' },
        { id: 'help', label: '快捷键', detail: '查看所有键盘动作', icon: 'command' },
      ].filter((item) => !action || item.label.includes(action) || item.id.includes(action));
      results.innerHTML = commands.map((item) => `
        <button class="command-row" type="button" data-action="run-command" data-command="${item.id}">
          <span class="command-icon">${icon(item.icon)}</span>
          <span><strong>${esc(item.label)}</strong><small>${esc(item.detail)}</small></span>
          <kbd>↵</kbd>
        </button>
      `).join('') || '<p class="command-empty">没有这条命令。</p>';
      return;
    }

    if (commandQuestion(query)) {
      if (!settings.agent) {
        meta.innerHTML = '<span>问答</span><span>未连接</span>';
        results.innerHTML = `
          <div class="command-disabled">
            <p>本地 agent 未连接。搜索仍然可用，但不会生成回答。</p>
            <button class="text-button" type="button" data-nav="settings" data-settings-section="intelligence">打开智能设置</button>
          </div>
          <div class="command-group">${searchRows(query)}</div>
        `;
        return;
      }
      meta.innerHTML = '<span>回答</span><span>带编号来源</span>';
      results.innerHTML = renderCommandAnswer(query);
      return;
    }

    meta.innerHTML = '<span>搜索结果</span><span>对象优先</span>';
    const rows = searchRows(query);
    results.innerHTML = rows || `<p class="command-empty">没有找到。换个说法，或直接记一条。</p>`;
  };

  const commandDocRow = (doc) => `
    <button class="command-row" type="button" data-action="open-doc" data-slug="${esc(doc.slug)}">
      <span class="command-icon">${icon('doc')}</span>
      <span><strong>${esc(doc.title)}</strong><small>${esc(doc.tag)} · ${esc(X.formatRelative(doc.updatedAt))} · ${doc.words.toLocaleString('en-US')} 字</small></span>
      <kbd>↵</kbd>
    </button>
  `;

  const searchRows = (query) => {
    const needle = query.toLowerCase();
    const docs = D.documents.filter((doc) => (
      `${doc.title} ${doc.lede} ${doc.tag}`.toLowerCase().includes(needle)
    )).slice(0, 4);
    const records = D.records.filter((record) => (
      `${record.text} ${record.tags.join(' ')}`.toLowerCase().includes(needle)
    )).slice(0, 5);
    const tasks = D.tasks.filter((task) => (
      `${task.title} ${task.detail}`.toLowerCase().includes(needle)
    )).slice(0, 4);
    if (docs.length + records.length + tasks.length === 0) return '';
    return `
      ${docs.length ? `<div class="command-group"><div class="command-group-label">文稿</div>${docs.map(commandDocRow).join('')}</div>` : ''}
      ${records.length ? `<div class="command-group"><div class="command-group-label">随记</div>${records.map((record) => `
        <button class="command-row" type="button" data-action="open-record" data-id="${esc(record.id)}">
          <span class="command-icon">${icon('record')}</span>
          <span><strong>${esc(record.text)}</strong><small>${esc(X.formatDate(record.at))} · ${esc(X.formatTime(record.at))}</small></span>
          <kbd>↵</kbd>
        </button>
      `).join('')}</div>` : ''}
      ${tasks.length ? `<div class="command-group"><div class="command-group-label">待办</div>${tasks.map((task) => `
        <button class="command-row" type="button" data-action="open-task" data-id="${esc(task.id)}">
          <span class="command-icon">${icon('task')}</span>
          <span><strong>${esc(task.title)}</strong><small>${esc(task.list === 'waiting' ? '等待' : task.dueLabel)}</small></span>
          <kbd>↵</kbd>
        </button>
      `).join('')}</div>` : ''}
    `;
  };

  const commandSources = () => [
    { kind: 'record', id: 'r-1042', title: '随记 · 10:42', detail: '注意力会被切换消耗，也要花时间恢复。' },
    { kind: 'record', id: 'r-0914', title: '随记 · 09:14', detail: '看到有用的材料，先记在随记里。' },
    { kind: 'doc', id: 'limited-energy', title: '有限精力，如何换来更大的产出？', detail: '第 2 段 · 注意力残留' },
  ];

  const renderCommandAnswer = (query) => {
    const sources = commandSources();
    return `
      <div class="command-answer">
        <div class="answer-rule"></div>
        <p>你的记录把“注意力”更多写成一种会被切换成本消耗的预算，而不是单纯的时间不够。第 2 段用 attention residue 解释了这个机制；第 3 段则把它推进到“完整判断”的数量。</p>
        <p class="answer-note">这是原型里的演示回答。正式版会引用真实段落与文件位置。</p>
        <div class="answer-sources">
          ${sources.map((source, index) => `
            <button class="source-row" type="button" data-action="open-answer-source" data-kind="${source.kind}" data-id="${source.id}">
              <span>${index + 1}</span>
              <span><strong>${esc(source.title)}</strong><small>${esc(source.detail)}</small></span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  };

  const openExport = (slug) => {
    state.exportDoc = slug || settings.lastDoc || 'limited-energy';
    state.exportGenerated = false;
    renderExport();
    openOverlay('exportSheet', '.export-sheet');
  };

  const renderExport = () => {
    const manifest = X.exportManifest(state.exportDoc);
    if (!manifest) {
      $('#exportBody').innerHTML = `<div class="sheet-body"><p>找不到这篇文稿。</p><button class="secondary-button" type="button" data-close-overlay>关闭</button></div>`;
      return;
    }
    const doc = manifest.doc;
    $('#exportBody').innerHTML = `
      <header class="sheet-head">
        <div>
          <p class="eyebrow">导出预览</p>
          <h2 id="exportTitle">${esc(doc.title)}</h2>
        </div>
        <button class="icon-button" type="button" data-close-overlay aria-label="关闭">${icon('close')}</button>
      </header>
      <div class="sheet-body">
        <div class="export-meta">
          <span>${doc.words.toLocaleString('en-US')} 字</span>
          <span>${manifest.references} 份来源</span>
          <span>最后编辑 ${esc(X.formatRelative(doc.updatedAt))}</span>
        </div>
        <div class="export-options">
          <div class="export-row">
            <span>格式</span>
            <div class="choice-group">
              ${['org', 'markdown', 'pdf'].map((format) => `
                <button type="button" class="${state.exportFormat === format ? 'active' : ''}" data-action="export-format" data-value="${format}">
                  ${format === 'org' ? 'Org' : format === 'markdown' ? 'Markdown' : 'PDF'}
                </button>
              `).join('')}
            </div>
          </div>
          <div class="export-row">
            <span>纸张</span>
            <div class="choice-group">
              ${['A4', 'Letter'].map((paper) => `
                <button type="button" class="${state.exportPaper === paper ? 'active' : ''}" data-action="export-paper" data-value="${paper}">${paper}</button>
              `).join('')}
            </div>
          </div>
          <div class="export-row">
            <span>范围</span>
            <div class="choice-group">
              ${['full', 'section', 'selection'].map((range) => `
                <button type="button" class="${state.exportRange === range ? 'active' : ''}" data-action="export-range" data-value="${range}">
                  ${range === 'full' ? '整篇' : range === 'section' ? '当前一节' : '选中段落'}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
        <div class="export-manifest">
          <div class="section-label">会生成</div>
          ${manifest.files.map((file) => `
            <div class="export-file">
              <span>${icon('doc')}</span>
              <span><strong>${esc(file.label)}</strong><small>${esc(file.detail)}</small></span>
            </div>
          `).join('')}
        </div>
        ${state.exportGenerated ? `
          <div class="export-result">
            <span class="machine-label">${icon('check')} 预览已生成 · 演示</span>
            <p><code>~/org_bkup/exports/${esc(doc.slug)}.${state.exportFormat === 'markdown' ? 'md' : state.exportFormat === 'pdf' ? 'pdf' : 'org'}</code></p>
            <div class="export-result-actions">
              <button class="secondary-button compact" type="button" data-action="export-copy">复制预览文本</button>
              <button class="secondary-button compact" type="button" data-action="export-reveal">在 Finder 中显示</button>
            </div>
          </div>
        ` : ''}
      </div>
      <footer class="sheet-foot">
        <span class="sheet-note">演示 · 不会写入文件</span>
        <div class="sheet-foot-actions">
          <button class="secondary-button" type="button" data-close-overlay>取消</button>
          <button class="primary-button" type="button" data-action="export-generate">生成预览</button>
        </div>
      </footer>
    `;
  };

  const openPalette = () => {
    state.paletteQuery = '';
    $('#paletteInput').value = '';
    renderPalette('');
    openOverlay('paletteSheet', '#paletteInput');
  };

  const renderPalette = (query) => {
    const needle = query.trim().toLowerCase();
    const docs = X.documentsSorted().filter((doc) => (
      !needle || `${doc.title} ${doc.tag} ${doc.lede}`.toLowerCase().includes(needle)
    ));
    $('#paletteResults').innerHTML = docs.map((doc) => `
      <button class="palette-row" type="button" data-action="open-doc" data-slug="${esc(doc.slug)}">
        <span class="palette-index">${settings.openDocs.includes(doc.slug) ? '●' : '○'}</span>
        <span><strong>${esc(doc.title)}</strong><small>${esc(doc.tag)} · ${doc.words.toLocaleString('en-US')} 字 · ${esc(X.formatRelative(doc.updatedAt))}</small></span>
        <kbd>↵</kbd>
      </button>
    `).join('') || '<p class="command-empty">没有匹配的文稿。</p>';
  };

  const openHelp = () => openOverlay('helpSheet', '.help-sheet');

  const normalizeShortcut = (value) => String(value ?? '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/CMD|COMMAND/g, '⌘')
    .replace(/CTRL|CONTROL/g, '⌘')
    .replace(/OPTION|ALT/g, '⌥')
    .replace(/SHIFT/g, '⇧');

  const shortcutMatches = (event, spec) => {
    const normalized = normalizeShortcut(spec);
    const keys = normalized.split('+');
    const key = keys.pop();
    if (!key) return false;
    const needMeta = keys.includes('⌘');
    const needShift = keys.includes('⇧');
    const needAlt = keys.includes('⌥');
    const eventKey = String(event.key || '').toUpperCase();
    if (eventKey !== key) return false;
    if (needMeta !== (event.metaKey || event.ctrlKey)) return false;
    if (needShift !== event.shiftKey) return false;
    if (needAlt !== event.altKey) return false;
    return true;
  };

  const isTypingTarget = (target) => (
    target instanceof HTMLElement && (
      target.matches('input, textarea, [contenteditable="true"]')
      || Boolean(target.closest('input, textarea, [contenteditable="true"]'))
    )
  );

  const handleGlobalKeydown = (event) => {
    if (event.key === 'Escape') {
      if (document.body.classList.contains('overlay-open')) {
        event.preventDefault();
        closeAllOverlays();
        return;
      }
      if (state.mobileActionsOpen) {
        state.mobileActionsOpen = false;
        render();
        return;
      }
      if (document.body.classList.contains('rail-open')) {
        document.body.classList.remove('rail-open');
      }
      return;
    }

    if (shortcutMatches(event, settings.captureBlank)) {
      event.preventDefault();
      if (state.route.name === 'record' && focusInlineComposer()) return;
      openCapture();
      return;
    }

    if (shortcutMatches(event, settings.captureSelection)) {
      event.preventDefault();
      const selection = String(window.getSelection()?.toString() ?? '').trim();
      const doc = activeDoc();
      openCapture({
        prefill: selection,
        context: selection ? {
          label: doc ? `来自 ${doc.title} · 选区` : '来自当前选区',
          text: selection,
        } : null,
      });
      return;
    }

    if (event.key === '?' && !isTypingTarget(event.target)) {
      event.preventDefault();
      openHelp();
      return;
    }

    if (!(event.metaKey || event.ctrlKey)) return;

    if (shortcutMatches(event, `${mod}K`)) {
      event.preventDefault();
      openCommand();
      return;
    }
    if (shortcutMatches(event, `${mod}I`)) {
      event.preventDefault();
      toggleChat();
      return;
    }
    if (shortcutMatches(event, `${mod}P`)) {
      event.preventDefault();
      openPalette();
      return;
    }
    if (shortcutMatches(event, `${mod}E`) && state.route.name === 'doc') {
      event.preventDefault();
      openExport(state.route.slug);
      return;
    }
    if (state.route.name === 'doc') {
      if (shortcutMatches(event, `${mod}1`)) {
        event.preventDefault();
        navigateRoute('doc', { slug: state.route.slug, view: 'body' });
        return;
      }
      if (shortcutMatches(event, `${mod}2`)) {
        event.preventDefault();
        navigateRoute('doc', { slug: state.route.slug, view: 'canvas' });
        return;
      }
    }
    if (event.altKey && /^[1-9]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      const slug = settings.openDocs[index];
      if (slug) {
        event.preventDefault();
        openDoc(slug, state.docViews[slug] ?? 'body');
      }
      return;
    }
    if (event.shiftKey && String(event.key).toUpperCase() === 'T') {
      const last = settings.closedDocs[settings.closedDocs.length - 1];
      if (last) {
        event.preventDefault();
        reopenDoc(last);
      }
    }
  };

  const toggleChat = () => {
    state.chatOpen = !state.chatOpen;
    renderShell();
    if (state.chatOpen) {
      window.requestAnimationFrame(() => {
        const input = $('#chatInput');
        if (input) input.focus({ preventScroll: true });
      });
    }
  };

  const submitChat = () => {
    const text = state.chatDraft.trim();
    if (!text || !settings.agent) return;
    const doc = activeDoc();
    state.chatMessages.push({ role: 'user', text });
    state.chatDraft = '';
    if (state.chatMode === 'ask') {
      state.chatMessages.push({
        role: 'assistant',
        kind: 'answer',
        text: doc
          ? '第 2 段已经把切换成本与 attention residue 连起来了。还缺的是：什么条件下切换反而有帮助？记录里有一条反例，但还没有被放进正文。'
          : '先在文稿里选一个上下文，我会只基于这些材料回答。',
        sources: doc ? commandSources() : [],
      });
    } else {
      const proposalId = `proposal-${Date.now()}`;
      const proposal = {
        id: proposalId,
        docSlug: doc?.slug ?? settings.lastDoc,
        kind: state.chatMode,
        title: state.chatMode === 'edit' ? '收紧第 2 段的论证' : '补写一小节',
        before: doc?.sections[1]?.paragraphs[0]?.text ?? '',
        after: state.chatMode === 'edit'
          ? '注意力真正稀缺的不是分钟数，而是能够容纳一次完整比较的连续段落。'
          : '换一个角度看，切换并不总是敌人：当问题已经被反复咀嚼到停滞时，离开屏幕反而可能让下一步显形。',
        text,
        status: 'open',
      };
      state.docProposals[proposalId] = proposal;
      state.chatMessages.push({
        role: 'assistant',
        kind: 'proposal',
        text: state.chatMode === 'edit'
          ? '我准备收紧第 2 段。这会替换一句话，不会改动引用。'
          : '我准备在第 3 节前补一小段，把反例放进去。',
        proposalId,
        docSlug: proposal.docSlug,
      });
      if (doc) render();
    }
    renderChatDock();
  };

  /* Window chrome: the rail and the tool strip are both collapsible. Above
   * 900px the rail is a column, below it a drawer — the same button collapses
   * one and opens the other. */
  const setRail = (open) => {
    const shell = $('#appShell');
    if (!shell) return;
    shell.dataset.rail = open ? 'open' : 'closed';
    const toggle = $('[data-toggle-rail]');
    if (!toggle) return;
    toggle.setAttribute('aria-pressed', String(!open));
    toggle.setAttribute('aria-label', open ? '收起侧栏' : '展开侧栏');
    toggle.title = open ? '收起侧栏' : '展开侧栏';
  };

  const setChrome = (open) => {
    const shell = $('#appShell');
    if (!shell) return;
    shell.dataset.chrome = open ? 'open' : 'closed';
    const toggle = $('[data-toggle-chrome]');
    if (!toggle) return;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '收起工具栏' : '展开工具栏');
  };

  const handleClick = (event) => {
    const actionElement = event.target.closest('[data-action]');
    if (actionElement) {
      if (handleAction(actionElement, event)) return;
    }

    const nav = event.target.closest('[data-nav]');
    if (nav) {
      event.preventDefault();
      document.body.classList.remove('rail-open');
      const target = nav.dataset.nav;
      if (target === 'record') navigateRoute('record');
      else if (target === 'docs') navigateRoute('docs');
      else if (target === 'tasks') navigateRoute('tasks', { list: 'today' });
      else if (target === 'review') navigateRoute('reviewTime', { month: state.reviewMonth, day: state.reviewDay });
      else if (target === 'settings') navigateRoute('settings', { section: nav.dataset.settingsSection || 'startup' });
      return;
    }

    if (event.target.closest('[data-open-capture]')) {
      event.preventDefault();
      if (state.route.name === 'record' && focusInlineComposer()) return;
      openCapture();
      return;
    }
    if (event.target.closest('[data-submit-capture]')) {
      event.preventDefault();
      submitCapture();
      return;
    }
    if (event.target.closest('[data-open-command]')) {
      event.preventDefault();
      openCommand();
      return;
    }
    if (event.target.closest('[data-toggle-chat]')) {
      event.preventDefault();
      toggleChat();
      return;
    }
    if (event.target.closest('[data-toggle-appearance]')) {
      event.preventDefault();
      settings.appearance = resolveAppearance() === 'dark' ? 'light' : 'dark';
      persistSettings();
      applyAppearance();
      return;
    }
    if (event.target.closest('[data-close-overlay]')) {
      event.preventDefault();
      closeAllOverlays();
      return;
    }
    if (event.target.closest('[data-toggle-rail]')) {
      event.preventDefault();
      const shell = $('#appShell');
      setRail(shell.dataset.rail !== 'open');
      return;
    }
    if (event.target.closest('[data-toggle-chrome]')) {
      event.preventDefault();
      const shell = $('#appShell');
      setChrome(shell.dataset.chrome !== 'open');
      return;
    }
    if (event.target.closest('[data-open-rail]')) {
      event.preventDefault();
      document.body.classList.add('rail-open');
      return;
    }
    if (event.target.closest('[data-close-rail]')) {
      event.preventDefault();
      document.body.classList.remove('rail-open');
      return;
    }
  };

  const recordTitle = (record) => {
    const text = (record?.text ?? '').replace(/\s+/g, ' ').trim();
    return text.length > 30 ? `${text.slice(0, 30)}…` : text;
  };

  const compactDate = (value) => {
    const date = X.toDate(value);
    return `${X.formatDateNumeric(date)} · 周${'日一二三四五六'[date.getDay()]}`;
  };

  const dayLabel = (key) => {
    if (key === D.today) return `${X.formatDate(key)} · 今天`;
    if (key === X.dateKey(X.addDays(D.today, -1))) return `${X.formatDate(key)} · 昨天`;
    return X.formatDate(key);
  };

  const pageHead = ({ title, subline = '', actions = '' }) => `
    <header class="page-head">
      <div>
        <h1>${esc(title)}</h1>
        ${subline ? `<p class="page-subline">${subline}</p>` : ''}
      </div>
      ${actions ? `<div class="page-head-actions">${actions}</div>` : ''}
    </header>
  `;

  const renderWelcome = () => {
    const pending = state.pendingWorkspace;
    const onboarded = settings.onboarded;
    return `
      <section class="welcome-screen">
        <div class="welcome-copy">
          <div class="welcome-brand">
            ${brandTile('large')}
            <span>OrgDown</span>
          </div>
          <p class="welcome-kicker">一条不会断的随记</p>
          <h1>先记下来。<br /><em>以后再想清楚。</em></h1>
          <p class="welcome-lede">
            你的随记、文稿和待办都留在一个本地文件夹里。没有账户，没有同步队列，
            也没有必须清空的收件箱。
          </p>
          <div class="welcome-facts">
            <div>${icon('shield')}<span><strong>文件是你的</strong><small>纯文本 Org，随时可以用别的工具打开。</small></span></div>
            <div>${icon('sparkle')}<span><strong>智能先提议</strong><small>改稿和整理都要经过你确认，不会直接写入。</small></span></div>
            <div>${icon('source')}<span><strong>每一步都有来路</strong><small>文稿和任务都能回到当初的记录。</small></span></div>
          </div>
          <div class="welcome-shortcuts">
            <span>随时按</span>${kbd(settings.captureBlank)}<span>记一条；选中文字按</span>${kbd(settings.captureSelection)}<span>连出处一起记。</span>
          </div>
        </div>

        <div class="welcome-start">
          ${onboarded ? `
            <div class="start-card ready">
              <p class="eyebrow">工作区已就绪</p>
              <h2>文件留在这个文件夹。</h2>
              <code class="workspace-path">${esc(settings.workspacePath)}</code>
              <div class="permission-list">
                <div><span>${icon('check')} 读取工作区</span><strong>已允许</strong></div>
                <div><span>${icon('check')} 写入工作区</span><strong>已允许</strong></div>
                <div><span>${icon('calendar')} 日历 / 通知</span><strong>需要时再申请</strong></div>
                <div><span>${icon('sparkle')} 本地 agent</span><strong>${settings.agent ? '已连接 · 演示' : '未连接'}</strong></div>
              </div>
              <button class="primary-button wide" type="button" data-nav="record">进入随记 ${icon('arrow')}</button>
              <button class="secondary-button wide" type="button" data-nav="settings" data-settings-section="workspace">查看工作区设置</button>
            </div>
          ` : pending ? `
            <div class="start-card ready">
              <p class="eyebrow">确认权限</p>
              <h2>让 OrgDown 读写这个文件夹。</h2>
              <code class="workspace-path">${esc(pending)}</code>
              <p class="start-note">这只会访问这个文件夹里的 Org 和 Markdown 文件。不会上传，也不会创建账户。</p>
              <p class="start-note">演示：原型不会打开系统选择器，也不会真的读写这个路径。</p>
              <div class="permission-list">
                <div><span>${icon('check')} 读取 Org / Markdown</span><strong>允许</strong></div>
                <div><span>${icon('check')} 写入同一文件夹</span><strong>允许</strong></div>
                <div><span>${icon('calendar')} 日历 / 通知</span><strong>以后可申请</strong></div>
                <div><span>${icon('sparkle')} 本地 agent</span><strong>以后可申请</strong></div>
              </div>
              <button class="primary-button wide" type="button" data-action="confirm-workspace">开始使用 ${icon('arrow')}</button>
              <button class="secondary-button wide" type="button" data-action="cancel-workspace">换一个文件夹</button>
            </div>
          ` : `
            <div class="start-card">
              <p class="eyebrow">第一次见面</p>
              <h2>你的文件留在这个文件夹。</h2>
              <p class="start-note">选择一个本地文件夹，OrgDown 只读写这里。没有云端账户，也没有隐藏的同步。</p>
              <button class="primary-button wide" type="button" data-action="choose-workspace">${icon('folder')} 选择文件夹</button>
              <button class="secondary-button wide" type="button" data-action="start-demo">打开演示工作区</button>
              <div class="start-facts">
                <span>${icon('shield')} 纯文本 Org</span>
                <span>${icon('source')} UTF-8</span>
                <span>${icon('check')} 随时可迁移</span>
              </div>
            </div>
          `}
          <p class="welcome-footnote">不会读取剪贴板，也不会在你没看见的时候写入文件。</p>
        </div>
      </section>
    `;
  };

  const recordFilterCount = (filter, records = D.records) => {
    if (filter === 'all') return records.length;
    return records.filter((record) => record.kind === filter).length;
  };

  const renderRecordMoment = (record) => {
    const selected = state.selectedRecordId === record.id;
    const editing = state.recordEditingId === record.id;
    const task = record.todoId ? X.taskById(record.todoId) : null;
    const hasTodo = Boolean(task);
    const todayTask = D.tasks.find((item) => item.sourceRecordId === record.id && item.list === 'today' && !item.done);
    const source = record.source;
    return `
      <article class="moment ${selected ? 'selected' : ''} ${hasTodo ? 'has-todo' : ''}" data-record-id="${esc(record.id)}" data-action="select-record" tabindex="0" aria-label="${esc(recordTitle(record))}">
        <div class="moment-time"><span>${esc(X.formatTime(record.at))}</span></div>
        <div class="moment-track"><i></i></div>
        <div class="moment-body">
          <div class="moment-kind">
            <span class="moment-stamp">${esc(X.formatTime(record.at))}</span>
            <span class="kind-dot"></span>
            ${esc(recordKindLabel(record.kind))}
            ${source ? `<span class="moment-source-inline">${esc(source.title)}</span>` : ''}
          </div>
          ${editing ? `
            <div class="record-editor-wrap">
              <label class="sr-only" for="recordEditor">编辑这条随记</label>
              <textarea id="recordEditor" rows="3">${esc(state.recordDraft)}</textarea>
              <div class="record-editor-actions">
                <button class="primary-button compact" type="button" data-action="save-record" data-id="${esc(record.id)}">保存 ${kbd('⌘↵')}</button>
                <button class="secondary-button compact" type="button" data-action="cancel-record">取消</button>
              </div>
            </div>
          ` : `
            ${hasTodo ? `
              <div class="moment-task ${task?.done ? 'done' : ''}">
                <button class="check-control ${task?.done ? 'checked' : ''}" type="button" data-action="task-complete" data-id="${esc(task.id)}" aria-label="${task?.done ? '取消完成' : '完成任务'}">
                  ${task?.done ? icon('check') : ''}
                </button>
                <span>${esc(task?.title ?? record.text)}</span>
                <em>${task?.minutes ? `${task.minutes} min` : ''}</em>
              </div>
              <p class="muted-prose">${esc(record.text)}</p>
            ` : `
              <p>${esc(record.text)}</p>
            `}
            ${source ? `
              <button class="source-slip" type="button" data-action="open-source" data-id="${esc(record.id)}">
                <span class="file-mark">${esc(source.format ?? 'SRC')}</span>
                <span class="source-slip-copy">
                  <strong>${esc(source.title)}${source.author ? ` · ${esc(source.author)}` : ''}</strong>
                  <small>${esc(source.detail ?? '')}</small>
                </span>
                ${icon('arrow')}
              </button>
            ` : ''}
            ${record.tags.length ? `<div class="entry-meta">${record.tags.map((tag) => `<span class="entry-tag">${esc(tag)}</span>`).join('')}</div>` : ''}
            <div class="moment-actions">
              <button type="button" data-action="${hasTodo ? 'open-todo' : 'promote-task'}" data-id="${esc(record.id)}">${hasTodo ? '已有待办 · 打开' : '成待办'}</button>
              <button type="button" data-action="promote-note" data-id="${esc(record.id)}">成文稿</button>
              <button type="button" data-action="${todayTask ? 'open-today-task' : 'add-today'}" data-id="${esc(record.id)}">${todayTask ? '已在今天' : '加入今天'}</button>
              ${record.docSlug ? `<button type="button" data-action="open-doc" data-slug="${esc(record.docSlug)}">打开文稿</button>` : ''}
            </div>
          `}
        </div>
      </article>
    `;
  };

  const renderComposer = (position) => {
    const filled = state.composerDraft.trim() ? 'true' : 'false';
    return `
      <div class="record-composer-wrap ${position === 'top' ? 'at-top' : 'at-bottom'}" id="recordComposerWrap" data-filled="${filled}">
        <div class="record-composer-time"><span>现在</span></div>
        <div class="record-composer-track"><i></i></div>
        <div class="record-composer-body">
          <div class="record-composer-label"><span class="record-composer-stamp">现在</span>新记录 <span>· 写进今天</span></div>
          <label class="sr-only" for="recordComposer">写一条随记</label>
          <textarea id="recordComposer" rows="1" placeholder="写一条…"></textarea>
          ${state.inlineWriteError ? `<p class="inline-write-error" id="inlineWriteError" role="alert">${esc(state.inlineWriteError)}</p>` : ''}
          <div class="record-composer-foot">
            <span class="composer-hint">演示 · 不会写入文件</span>
            <button class="composer-send" type="button" data-action="submit-inline">↵ 记下</button>
          </div>
        </div>
      </div>
    `;
  };

  const renderContinueCard = () => {
    if (!settings.lastDoc || settings.dismissedContinue) return '';
    const doc = X.docBySlug(settings.lastDoc);
    if (!doc) return '';
    const section = doc.sections.find((item) => item.id === settings.lastDocSection) ?? doc.sections[0];
    return `
      <section class="continue-card">
        <div class="continue-head">
          <span class="section-label">继续工作</span>
          <button class="icon-button tiny" type="button" data-action="dismiss-continue" aria-label="关闭继续工作">${icon('close')}</button>
        </div>
        <h3>${esc(doc.title)}</h3>
        <p>${esc(section?.title ?? '正文')} · ${esc(X.formatRelative(doc.updatedAt))}</p>
        <button class="text-button" type="button" data-action="open-doc" data-slug="${esc(doc.slug)}">继续 ${icon('arrow')}</button>
      </section>
    `;
  };

  const renderRecordContext = (empty = false) => {
    if (empty) {
      return `
        <aside class="record-context" aria-label="选中的记录">
          <section class="context-empty">
            <span class="section-label">选中的记录</span>
            <p>记录之后，这里会显示它和文稿、待办的关系。</p>
          </section>
        </aside>
      `;
    }
    const record = X.recordById(state.selectedRecordId);
    const task = record?.todoId ? X.taskById(record.todoId) : null;
    const doc = X.docBySlug(settings.lastDoc);
    return `
      <aside class="record-context" aria-label="选中的记录">
        ${renderContinueCard()}
        ${record ? `
          <section class="selected-record">
            <div class="context-topline"><span>选中的记录</span><span>${esc(X.formatTime(record.at))}</span></div>
            <h2>${esc(record.text)}</h2>
            <div class="context-source">随记 · ${esc(recordKindLabel(record.kind))}${record.source ? ` · ${esc(record.source.title)}` : ''}</div>
            <div class="context-actions">
              <button type="button" data-action="${task ? 'open-todo' : 'promote-task'}" data-id="${esc(record.id)}">
                <span>${icon(task ? 'task' : 'plus')}</span>
                <span><strong>${task ? '已有待办 · 打开' : '成待办'}</strong><small>${task ? '不会重复创建' : '保留原文，创建一条可执行任务'}</small></span>
              </button>
              <button type="button" data-action="promote-note" data-id="${esc(record.id)}">
                <span>${icon('doc')}</span>
                <span><strong>整理成文稿</strong><small>先看目标与纳入的记录</small></span>
              </button>
              <button type="button" data-action="add-today" data-id="${esc(record.id)}">
                <span>${icon('clock')}</span>
                <span><strong>加入今天</strong><small>把这条放进今天的小集合</small></span>
              </button>
            </div>
          </section>
          <section class="context-observation">
            <div class="machine-label">${icon('sparkle')} 机器建议 · 不会写入</div>
            <p>${esc(record.suggestion ?? (doc ? `这条记录和「${doc.title}」的第 2 段说的是同一件事，或许能补上你还没写的反例。` : '这条记录还没有和任何文稿相连。'))}</p>
            <div class="context-observation-actions">
              ${record.docSlug || doc ? `<button class="text-button" type="button" data-action="open-doc" data-slug="${esc(record.docSlug || doc.slug)}">打开相关段落 ${icon('arrow')}</button>` : ''}
              <button class="text-button quiet" type="button" data-action="dismiss-observation">先不用</button>
            </div>
          </section>
        ` : `
          <section class="context-empty">
            <span class="section-label">选中的记录</span>
            <p>点一条记录，查看它和文稿、待办的关系。</p>
          </section>
        `}
      </aside>
    `;
  };

  const renderRecord = () => {
    const empty = state.scenario === 'empty-record';
    const records = empty ? [] : X.recordsSorted(settings.direction === 'bottom' ? 'asc' : 'desc');
    const filtered = state.recordFilter === 'all'
      ? records
      : records.filter((record) => record.kind === state.recordFilter);
    const groups = new Map();
    filtered.forEach((record) => {
      const key = X.dateKey(record.at);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(record);
    });
    const weekCount = empty ? 0 : X.recordsInWeek(D.today).length;
    const todayCount = empty ? 0 : X.recordsOn(D.today).length;
    const filters = [
      { id: 'all', label: '全部', count: recordFilterCount('all', records) },
      { id: 'idea', label: '想法', count: recordFilterCount('idea', records) },
      { id: 'quote', label: '摘录', count: recordFilterCount('quote', records) },
      { id: 'todo', label: '待办', count: recordFilterCount('todo', records) },
      { id: 'log', label: '记录', count: recordFilterCount('log', records) },
    ];

    const stream = [...groups.entries()].map(([key, dayRecords]) => `
      <div class="day-divider"><span>${esc(dayLabel(key))}</span><i></i></div>
      ${dayRecords.map(renderRecordMoment).join('')}
    `).join('');

    return `
      <section class="record-screen">
        <div class="record-layout">
          <div class="record-main">
            ${pageHead({
              title: '随记',
              subline: `<span class="mono">${weekCount}</span> 条本周 · <span class="mono">${todayCount}</span> 条今天`,
              actions: empty ? '' : `
                <button class="quiet-button" type="button" data-action="toggle-direction">
                  ${icon('clock')} ${settings.direction === 'bottom' ? '最新在下' : '最新在上'}
                </button>
                <button class="quiet-button" type="button" data-action="filter-toggle">
                  ${icon('filter')} 筛选
                </button>
              `,
            })}
            ${empty ? '' : `
              <div class="record-filter-row" role="tablist" aria-label="随记类型">
                <span class="record-mini-title">随记</span>
                ${filters.map((filter) => `
                  <button type="button" role="tab" aria-selected="${state.recordFilter === filter.id}" class="${state.recordFilter === filter.id ? 'active' : ''}" data-action="filter-records" data-filter="${filter.id}">
                    ${filter.label} <span>${filter.count}</span>
                  </button>
                `).join('')}
                <span class="record-day-stamp"><strong>今天</strong>${esc(X.formatDate(D.today))}</span>
              </div>
            `}
            <div class="record-stream" id="recordStream">
              ${settings.direction === 'top' ? renderComposer('top') : ''}
              ${empty ? `
                <div class="empty-state record-empty">
                  <span class="empty-mark">${icon('record')}</span>
                  <h2>还没有记录。</h2>
                  <p>写下第一句，它会留在这里。没有分类，也没有必填项。</p>
                </div>
              ` : stream}
              ${!empty && filtered.length === 0 ? `
                <div class="empty-state inline-empty">
                  <p>这个类型还没有记录。</p>
                  <button class="text-button" type="button" data-action="filter-records" data-filter="all">看全部</button>
                </div>
              ` : ''}
              ${settings.direction === 'bottom' ? renderComposer('bottom') : ''}
            </div>
          </div>
          ${renderRecordContext(empty)}
        </div>
      </section>
    `;
  };

  const renderCandidateRows = () => {
    const candidates = D.candidates.filter((candidate) => !settings.dismissedCandidates.includes(candidate.id));
    if (candidates.length === 0) return '';
    return `
      <section class="candidate-section">
        <div class="section-heading-row">
          <div>
            <span class="section-label">可能可以开始的地方</span>
            <p>从最近的随记里提出来的，不是新任务。</p>
          </div>
        </div>
        <div class="candidate-ledger">
          ${candidates.map((candidate) => `
            <article class="candidate-row">
              <div>
                <h3>${esc(candidate.title)}</h3>
                <p>${esc(candidate.note)}</p>
                <div class="candidate-evidence">
                  ${[...new Set(X.candidateEvidence(candidate).map((record) => X.formatDateNumeric(X.toDate(record.at))))]
                    .map((date) => `<span>${esc(date)}</span>`).join('')}
                  <span>${candidate.recordIds.length} 条证据</span>
                </div>
              </div>
              <div class="candidate-actions">
                <button class="secondary-button compact" type="button" data-action="open-candidate" data-id="${esc(candidate.id)}">打开草稿</button>
                <button class="text-button quiet" type="button" data-action="dismiss-candidate" data-id="${esc(candidate.id)}">这次先不看</button>
              </div>
            </article>
          `).join('')}
        </div>
      </section>
    `;
  };

  const renderDocs = () => {
    const empty = state.scenario === 'empty-docs';
    const docs = empty ? [] : X.documentsSorted();
    const topics = [...D.documents.reduce((map, doc) => {
      map.set(doc.tag, (map.get(doc.tag) ?? 0) + 1);
      return map;
    }, new Map()).entries()].sort((left, right) => right[1] - left[1]);
    return `
      <section class="docs-screen">
        <div class="docs-layout">
          <div class="docs-main">
            ${pageHead({
              title: '文稿',
              subline: `<span class="mono">${docs.length}</span> 篇`,
              actions: `<span class="sort-label">${icon('clock')} 最近编辑</span>`,
            })}
            <form class="title-composer" id="newDocForm">
              ${icon('plus')}
              <label class="sr-only" for="newDocTitle">新文稿标题</label>
              <input id="newDocTitle" type="text" placeholder="新文稿标题，回车创建…" autocomplete="off" />
              <kbd>↵</kbd>
            </form>
            ${empty ? `
              <div class="empty-state docs-empty">
                <span class="empty-mark">${icon('doc')}</span>
                <h2>还没有文稿。</h2>
                <p>从这三条随记开始，或者直接写第一段。</p>
                ${renderCandidateRows()}
                <button class="secondary-button" type="button" data-nav="record">打开随记</button>
              </div>
            ` : `
              ${renderCandidateRows()}
              <div class="doc-ledger">
                ${docs.map((doc) => {
                  const refs = X.referencesFor(doc.slug);
                  return `
                    <article class="doc-row" tabindex="0" data-action="open-doc" data-slug="${esc(doc.slug)}">
                      <div class="doc-row-main">
                        <h2>${esc(doc.title)}</h2>
                        <p>${esc(doc.lede)}</p>
                        <div class="doc-row-meta">
                          <span>${icon('source')} ${refs.length} 份来源</span>
                          <span>${doc.words.toLocaleString('en-US')} 字</span>
                          <span>${esc(X.formatRelative(doc.updatedAt))}</span>
                          <span class="entry-tag">${esc(doc.tag)}</span>
                        </div>
                      </div>
                      <span class="doc-row-arrow">${icon('chevron-right')}</span>
                    </article>
                  `;
                }).join('')}
              </div>
            `}
          </div>
          <aside class="docs-margin" aria-label="工作区信息">
            <section class="margin-section">
              <span class="section-label">文件就是真相</span>
              <div class="file-status">
                <span class="file-status-icon">${icon('source')}</span>
                <div><strong>${D.workspace.orgFiles} 个 Org 文件</strong><small>都可以离开 OrgDown 打开</small></div>
              </div>
              <code class="workspace-path small">${esc(settings.workspacePath)}</code>
              <button class="text-button" type="button" data-nav="settings" data-settings-section="workspace">查看工作区位置 ${icon('arrow')}</button>
            </section>
            <section class="margin-section">
              <span class="section-label">主题</span>
              <div class="topic-list">
                ${topics.map(([topic, count]) => `<div><span>${esc(topic)}</span><em>${count}</em></div>`).join('')}
              </div>
              <p class="margin-note">这些主题来自文件里的标签和链接，不用另建一棵分类树。</p>
            </section>
            <section class="margin-section">
              <div class="machine-label">${icon('sparkle')} 可以补的一步</div>
              <p>「有限精力」还有 <strong>${X.unplacedReferences('limited-energy').length} 份来源</strong>没有放进正文。其中一条是反例。</p>
              <button class="text-button" type="button" data-action="open-doc" data-slug="limited-energy">去看那篇文稿 ${icon('arrow')}</button>
            </section>
          </aside>
        </div>
      </section>
    `;
  };

  const renderDocTabs = () => {
    if (settings.openDocs.length < 2) return '';
    return `
      <div class="doc-tabs" role="tablist" aria-label="打开的文稿">
        ${settings.openDocs.map((slug) => {
          const doc = X.docBySlug(slug);
          if (!doc) return '';
          const active = state.route.name === 'doc' && state.route.slug === slug;
          const pinned = settings.pinnedDocs.includes(slug);
          return `
            <div class="doc-tab ${active ? 'active' : ''}">
              <button type="button" role="tab" aria-selected="${active}" data-action="open-doc" data-slug="${esc(slug)}">
                ${pinned ? icon('pin', 'tiny-icon') : ''}<span>${esc(doc.title)}</span>
              </button>
              <button type="button" class="doc-tab-close" data-action="close-doc" data-slug="${esc(slug)}" aria-label="关闭 ${esc(doc.title)}">${icon('close')}</button>
            </div>
          `;
        }).join('')}
        ${settings.closedDocs.length ? `<button class="doc-tab-reopen" type="button" data-action="reopen-doc" title="重开最近关闭">${icon('clock')} 重开</button>` : ''}
      </div>
    `;
  };

  const renderParagraph = (paragraph, docRefs = null) => {
    const editing = state.docParagraphEditing?.slug === state.route.slug
      && state.docParagraphEditing?.paragraphId === paragraph.id;
    if (editing) {
      return `
        <div class="paragraph-editor">
          <label class="sr-only" for="paragraphEditor">编辑段落</label>
          <textarea id="paragraphEditor" rows="4">${esc(state.docParagraphEditing.draft)}</textarea>
          <div class="paragraph-editor-actions">
            <button class="primary-button compact" type="button" data-action="save-paragraph">保存 ${kbd('⌘↵')}</button>
            <button class="secondary-button compact" type="button" data-action="cancel-paragraph">取消</button>
          </div>
        </div>
      `;
    }
    const anchored = (docRefs ?? []).filter((reference) => reference.paragraphId === paragraph.id);
    const markerIds = anchored.length ? anchored.map((reference) => reference.id) : (paragraph.refs ?? []);
    const refs = markerIds.map((refId) => (
      `<button class="ref-mark" type="button" data-action="select-ref" data-id="${refId}" aria-label="查看引用 ${refId}">${refId}</button>`
    )).join('');
    const commentCount = anchored.length;
    return `
      <p class="${commentCount ? 'has-comments' : ''}" data-paragraph-id="${esc(paragraph.id)}" ${commentCount ? `data-comment-count="${commentCount}"` : ''} data-action="edit-paragraph" data-id="${esc(paragraph.id)}" title="双击编辑段落">${esc(paragraph.text)}${refs ? `<sup class="ref-marks">${refs}</sup>` : ''}</p>
      ${commentCount ? `
        <details class="inline-comments">
          <summary><span>段落旁 · ${commentCount} 份材料</span><span class="when-closed">展开</span><span class="when-open">收起</span></summary>
          <div class="inline-comment-list">${anchored.map(renderCommentRef).join('')}</div>
        </details>
      ` : ''}
    `;
  };

  const renderDocProposals = (doc) => {
    const proposals = Object.values(state.docProposals).filter((proposal) => (
      proposal.docSlug === doc.slug && proposal.status !== 'rejected'
    ));
    if (proposals.length === 0) return '';
    return proposals.map((proposal) => proposal.status === 'expired' ? `
      <div class="doc-proposal expired" data-proposal-id="${esc(proposal.id)}">
        <div class="doc-proposal-head">
          <span class="machine-label">${icon('sparkle')} 机器提案 · 已过期</span>
          <span class="proposal-kind">${proposal.kind === 'edit' ? '改' : '写'}</span>
        </div>
        <p class="doc-proposal-note">正文已经改过，这条建议不再对应当前段落。</p>
        <div class="doc-proposal-actions">
          <button class="secondary-button compact" type="button" data-action="reject-doc-proposal" data-id="${esc(proposal.id)}">移除</button>
        </div>
      </div>
    ` : `
      <div class="doc-proposal" data-proposal-id="${esc(proposal.id)}">
        <div class="doc-proposal-head">
          <span class="machine-label">${icon('sparkle')} 机器提案 · 不会直接写入</span>
          <span class="proposal-kind">${proposal.kind === 'edit' ? '改' : '写'}</span>
        </div>
        <h3>${esc(proposal.title)}</h3>
        <p class="doc-proposal-before">${esc(proposal.before)}</p>
        <p class="doc-proposal-after">${esc(proposal.after)}</p>
        <div class="doc-proposal-actions">
          <button class="primary-button compact" type="button" data-action="accept-doc-proposal" data-id="${esc(proposal.id)}">接受</button>
          <button class="secondary-button compact" type="button" data-action="reject-doc-proposal" data-id="${esc(proposal.id)}">拒绝</button>
        </div>
      </div>
    `).join('');
  };

  const commentRefsForParagraph = (doc, paragraphId) => (
    X.referencesFor(doc.slug).filter((reference) => reference.paragraphId === paragraphId)
  );

  const referenceTypeShort = (reference) => (reference.type === 'external' ? '外部资料' : '我的随记');

  const renderCommentRef = (reference) => {
    const selected = state.selectedRefId === reference.id;
    return `
      <button class="comment-ref ${selected ? 'selected' : ''}" type="button" data-action="select-ref" data-id="${reference.id}" data-ref-id="${reference.id}" aria-label="查看参考资料 ${reference.id}">
        <span class="comment-ref-top">
          <span class="ref-kind ${reference.type}">${esc(referenceTypeShort(reference))}</span>
          <span class="comment-ref-number">${String(reference.id).padStart(2, '0')}</span>
        </span>
        <strong>${esc(referenceTitle(reference))}</strong>
        <span class="comment-ref-quote">${esc(reference.quote)}</span>
        <span class="comment-ref-source">${esc(referenceDetail(reference))}</span>
      </button>
    `;
  };

  const renderDocComments = (doc) => {
    const refs = X.referencesFor(doc.slug);
    const placed = refs.filter((reference) => reference.placed && reference.paragraphId);
    const unplaced = refs.filter((reference) => !reference.placed || !reference.paragraphId);
    let paragraphNumber = 0;
    const threads = doc.sections.flatMap((section) => (
      section.paragraphs.map((paragraph) => {
        paragraphNumber += 1;
        const anchored = placed.filter((reference) => reference.paragraphId === paragraph.id);
        if (anchored.length === 0) return '';
        return `
          <article class="doc-comment" data-comment-for="${esc(paragraph.id)}">
            <div class="comment-anchor-label">
              <span>第 ${paragraphNumber} 段</span>
              <span>${anchored.length} 份材料</span>
            </div>
            <div class="comment-ref-list">${anchored.map(renderCommentRef).join('')}</div>
          </article>
        `;
      })
    )).filter(Boolean);
    return `
      <aside class="doc-comments" aria-label="段落旁的参考资料">
        <div class="comments-head">
          <span class="section-label">段落旁</span>
          <span>${placed.length} 份已锚定${unplaced.length ? ` · ${unplaced.length} 未锚定` : ''}</span>
        </div>
        <div class="comment-layer" id="commentLayer">${threads.join('')}</div>
        ${unplaced.length ? `
          <section class="comments-unplaced">
            <div class="comments-unplaced-head">
              <span>还没放进正文</span>
              <span>${unplaced.length}</span>
            </div>
            <p>这些材料还没有段落锚点。先看，或去画布一起排列。</p>
            <div class="comment-unplaced-list">
              ${unplaced.map((reference) => `
                <button class="comment-unplaced-row" type="button" data-action="select-ref" data-id="${reference.id}" data-ref-id="${reference.id}">
                  <span class="ref-kind ${reference.type}">${esc(referenceTypeShort(reference))}</span>
                  <span>${esc(referenceTitle(reference))}</span>
                </button>
              `).join('')}
            </div>
            <button class="text-button" type="button" data-action="doc-view" data-view="canvas">去画布排列 ${icon('arrow')}</button>
          </section>
        ` : ''}
      </aside>
      <svg class="comment-links" id="commentLinks" aria-hidden="true"></svg>
    `;
  };

  const renderDocBody = (doc) => {
    const hasProse = doc.sections.some((section) => section.paragraphs.some((paragraph) => paragraph.text.trim()));
    const refs = X.referencesFor(doc.slug);
    return `
      <div class="doc-body-layout ${state.chatOpen ? 'chat-open' : ''}">
        <article class="doc-article" id="docArticle">
          ${hasProse ? doc.sections.map((section, index) => `
            <section class="doc-section" id="${esc(section.id)}" data-section="${esc(section.id)}">
              <h2>${esc(section.title)}</h2>
              ${section.paragraphs.map((paragraph) => renderParagraph(paragraph, refs)).join('')}
              ${index === 0 ? renderDocProposals(doc) : ''}
            </section>
          `).join('') : `
            <div class="empty-state doc-empty">
              <span class="empty-mark">${icon('doc')}</span>
              <h2>这一篇还没有正文。</h2>
              <p>从这三条随记开始，或者直接写第一段。</p>
              ${renderCandidateRows()}
              <button class="secondary-button" type="button" data-action="focus-doc-first">写第一段</button>
            </div>
          `}
          <div class="doc-end">
            <span>${esc(doc.slug)}.org</span>
            <span>${doc.words.toLocaleString('en-US')} 字</span>
          </div>
        </article>
        ${state.chatOpen ? '' : renderDocComments(doc)}
      </div>
    `;
  };

  const referenceTitle = (reference) => {
    if (reference.type === 'record') {
      const record = X.recordById(reference.recordId);
      return record ? recordTitle(record) : reference.title;
    }
    return reference.title;
  };

  const referenceDetail = (reference) => {
    if (reference.type === 'record') {
      const record = X.recordById(reference.recordId);
      return record ? `${X.formatDate(record.at)} · ${X.formatTime(record.at)}` : '随记';
    }
    return reference.author ?? '外部资料';
  };

  const canvasGroups = (doc) => {
    const refs = X.referencesFor(doc.slug);
    const groups = doc.sections.map((section, index) => ({
      id: section.id,
      index,
      kind: 'section',
      title: section.title,
      refs: refs.filter((reference) => reference.placed && reference.section === section.id),
    }));
    groups.push({
      id: 'inbox',
      index: groups.length,
      kind: 'inbox',
      title: '还没放进正文',
      refs: refs.filter((reference) => !reference.placed || !reference.section),
    });
    return groups;
  };

  const canvasReferenceCard = (reference, selectedId) => {
    const selected = selectedId === `ref-${reference.id}`;
    return `
      <button class="canvas-ref-card ${reference.type} ${selected ? 'selected' : ''}" type="button" data-action="canvas-node" data-id="ref-${reference.id}">
        <span class="canvas-ref-top">
          <span class="ref-kind ${reference.type}">${esc(referenceTypeShort(reference))}</span>
          <span class="canvas-ref-number">${String(reference.id).padStart(2, '0')}</span>
        </span>
        <strong>${esc(referenceTitle(reference))}</strong>
        <span class="canvas-ref-quote">${esc(reference.quote)}</span>
        <span class="canvas-ref-foot">${esc(referenceDetail(reference))}${reference.placed ? '' : ' · 未锚定'}</span>
      </button>
    `;
  };

  const renderCanvas = (doc) => {
    const groups = canvasGroups(doc);
    const refs = X.referencesFor(doc.slug);
    const selectedId = refs.some((reference) => `ref-${reference.id}` === state.selectedCanvasNode)
      ? state.selectedCanvasNode
      : `ref-${refs[0]?.id ?? ''}`;
    const selected = refs.find((reference) => `ref-${reference.id}` === selectedId);
    const paragraphs = doc.sections.flatMap((section) => section.paragraphs.map((paragraph) => ({
      ...paragraph,
      sectionTitle: section.title,
    })));
    const paragraphIndex = selected?.paragraphId
      ? paragraphs.findIndex((paragraph) => paragraph.id === selected.paragraphId)
      : -1;
    const laneStart = 300;
    const laneStep = 306;
    return `
      <div class="canvas-layout">
        <div class="canvas-surface" id="canvasSurface">
          <div class="canvas-board" style="width:${laneStart + groups.length * laneStep + 24}px">
            <svg class="canvas-links" viewBox="0 0 ${laneStart + groups.length * laneStep + 24} 720" aria-hidden="true">
              ${groups.map((group) => {
                const x = laneStart + group.index * laneStep;
                return `<path d="M 252 126 C 276 126, 278 54, ${x} 54" /><circle cx="${x}" cy="54" r="2.4" />`;
              }).join('')}
            </svg>
            <section class="canvas-root-card">
              <span class="section-label">材料板</span>
              <strong>${refs.length} 份材料</strong>
              <span>按正文小节排列，未锚定的材料放在最右。</span>
              <div class="canvas-root-facts">
                <span>${refs.filter((reference) => reference.placed).length} 已锚定</span>
                <span>${refs.length - refs.filter((reference) => reference.placed).length} 未锚定</span>
              </div>
              <button class="text-button" type="button" data-action="doc-view" data-view="body">回到正文 ${icon('arrow')}</button>
            </section>
            ${groups.map((group) => `
              <section class="canvas-lane ${group.kind}" style="left:${laneStart + group.index * laneStep}px">
                <header class="canvas-lane-head">
                  <span class="canvas-lane-index">${group.kind === 'inbox' ? '·' : String(group.index + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>${esc(group.title)}</strong>
                    <span>${group.refs.length} 份材料</span>
                  </div>
                </header>
                <div class="canvas-lane-cards">
                  ${group.refs.length
                    ? group.refs.map((reference) => canvasReferenceCard(reference, selectedId)).join('')
                    : '<p class="canvas-lane-empty">这一节还没有材料。</p>'}
                </div>
              </section>
            `).join('')}
          </div>
        </div>
        <aside class="canvas-inspector">
          <span class="section-label">材料</span>
          ${selected ? `
            <div class="canvas-inspector-kind">
              <span class="ref-kind ${selected.type}">${esc(referenceTypeShort(selected))}</span>
              <span>${String(selected.id).padStart(2, '0')}</span>
            </div>
            <h3>${esc(referenceTitle(selected))}</h3>
            <blockquote>${esc(selected.quote)}</blockquote>
            <div class="canvas-inspector-meta">
              <span>${esc(referenceDetail(selected))}</span>
              <span class="${selected.placed ? 'placed' : 'unplaced'}">${selected.placed ? `锚定在第 ${paragraphIndex + 1} 段` : '还没放进正文'}</span>
            </div>
            <div class="inspector-actions">
              ${selected.placed ? `<button class="secondary-button compact" type="button" data-action="canvas-locate" data-id="${selectedId}">在正文中定位</button>` : `<button class="secondary-button compact" type="button" data-action="doc-view" data-view="body">去正文找位置</button>`}
              <button class="secondary-button compact" type="button" data-action="copy-reference" data-id="${selected.id}">复制引文</button>
              ${selected.type === 'record' && selected.recordId ? `<button class="text-button" type="button" data-action="open-record" data-id="${esc(selected.recordId)}">打开随记</button>` : ''}
            </div>
          ` : '<p class="muted-copy">还没有材料。</p>'}
          <div class="canvas-legend">
            <span><i class="dot external"></i> 外部资料</span>
            <span><i class="dot record"></i> 我的随记</span>
          </div>
          <p class="canvas-note">画布只排列已有材料，不会改动正文。</p>
        </aside>
      </div>
    `;
  };

  const renderDoc = (slug, view) => {
    if (state.scenario === 'missing-file') {
      return `
        <section class="doc-screen">
          <div class="empty-state missing-file">
            <span class="empty-mark">${icon('source')}</span>
            <h1>找不到这个文件。</h1>
            <p><code>~/org_bkup/notes/${esc(slug)}.org</code> 可能被移动或重命名了。</p>
            <div class="empty-actions">
              <button class="primary-button" type="button" data-action="relocate-file">重新定位</button>
              <button class="secondary-button" type="button" data-nav="settings" data-settings-section="workspace">打开工作区文件夹</button>
            </div>
          </div>
        </section>
      `;
    }
    const doc = X.docBySlug(slug);
    if (!doc) {
      return `<section class="doc-screen"><div class="empty-state"><h1>没有这篇文稿</h1><button class="secondary-button" data-nav="docs">回到文稿</button></div></section>`;
    }
    if (state.route.name === 'doc') {
      settings.lastDoc = doc.slug;
      settings.lastDocSection = doc.sections[1]?.id ?? doc.sections[0]?.id ?? '';
      persistSettings();
    }
    const refs = X.referencesFor(doc.slug);
    const placed = refs.filter((ref) => ref.placed).length;
    const unplaced = refs.length - placed;
    return `
      <section class="doc-screen ${view === 'canvas' ? 'view-canvas' : ''} ${state.chatOpen ? 'chat-open' : ''}">
        ${renderDocTabs()}
        <div class="doc-head">
          <div class="doc-head-main">
          <div class="doc-head-top">
            <div class="doc-meta">
              <span>${doc.words.toLocaleString('en-US')} 字</span>
              <span>最后编辑 ${esc(X.formatRelative(doc.updatedAt))}</span>
              <span>${doc.sections.length} 节</span>
            </div>
            <div class="doc-actions">
              <button class="quiet-button" type="button" data-action="toggle-chat">${icon('chat')} 和材料对话</button>
              <button class="secondary-button compact" type="button" data-action="open-export" data-slug="${esc(doc.slug)}">${icon('export')} 导出</button>
              <button class="icon-button" type="button" data-action="doc-more" aria-label="更多文稿操作">${icon('more')}</button>
            </div>
          </div>
          <h1>${esc(doc.title)}</h1>
          <p class="doc-lede">${esc(doc.lede)}</p>
          <div class="doc-viewbar">
            <div class="view-tabs" role="tablist" aria-label="文稿视图">
              ${[['body', '正文'], ['canvas', '画布']].map(([id, label]) => `
                <button type="button" role="tab" aria-selected="${view === id}" class="${view === id ? 'active' : ''}" data-action="doc-view" data-view="${id}">${label}</button>
              `).join('')}
            </div>
            <div class="doc-health">
              <span class="health-dot ${unplaced ? 'warn' : ''}"></span>
              ${refs.length} 份材料 · ${unplaced ? `${unplaced} 未锚定` : '全部锚定'}
            </div>
          </div>
          </div>
        </div>
        ${state.docContextArrival === doc.slug ? `
          <div class="context-arrival">
            <span class="machine-label">${icon('sparkle')} 来自发现</span>
            <p>「注意力预算」已经带到当前文稿，但还没有写进正文。</p>
            <button class="text-button" type="button" data-action="dismiss-context">移除</button>
          </div>
        ` : ''}
        ${view === 'body' ? renderDocBody(doc) : renderCanvas(doc)}
      </section>
    `;
  };

  const renderTaskRow = (task) => {
    const running = state.taskRunning && state.selectedTaskId === task.id;
    return `
      <div class="task-row ${task.done ? 'done' : ''} ${running ? 'running' : ''}" data-task-id="${esc(task.id)}">
        <button class="check-control ${task.done ? 'checked' : ''}" type="button" data-action="task-complete" data-id="${esc(task.id)}" aria-label="${task.done ? '取消完成' : '完成任务'}">
          ${task.done ? icon('check') : ''}
        </button>
        <div class="task-row-copy">
          <button class="task-title" type="button" data-action="select-task" data-id="${esc(task.id)}">${esc(task.title)}</button>
          <div class="task-row-meta">
            <span>${esc(task.list === 'waiting' ? '等待' : task.dueLabel)}</span>
            ${task.sourceRecordId ? `<button type="button" data-action="open-record" data-id="${esc(task.sourceRecordId)}">来自随记</button>` : ''}
            ${task.minutes ? `<span>${task.minutes} min</span>` : ''}
          </div>
        </div>
        ${running ? `<span class="task-timer" id="taskTimer">${esc(formatElapsed(state.taskElapsed))}</span>` : ''}
        <button class="icon-button tiny" type="button" data-action="${running ? 'task-stop' : 'task-start'}" data-id="${esc(task.id)}" aria-label="${running ? '停止计时' : '开始计时'}">
          ${running ? icon('stop') : icon('play')}
        </button>
      </div>
    `;
  };

  const renderTimeBars = () => {
    const stats = X.weekStats(D.today);
    const total = Math.max(1, stats.deep + stats.meeting + stats.misc);
    return `
      <div class="time-breakdown">
        <div class="time-bar-row"><span>深度</span><div><i style="width:${Math.round(stats.deep / total * 100)}%"></i></div><em>${esc(X.formatMinutes(stats.deep))}</em></div>
        <div class="time-bar-row"><span>会议</span><div><i style="width:${Math.round(stats.meeting / total * 100)}%"></i></div><em>${esc(X.formatMinutes(stats.meeting))}</em></div>
        <div class="time-bar-row"><span>杂项</span><div><i style="width:${Math.round(stats.misc / total * 100)}%"></i></div><em>${esc(X.formatMinutes(stats.misc))}</em></div>
      </div>
    `;
  };

  const renderTasks = (list) => {
    const empty = state.scenario === 'empty-tasks';
    const buckets = empty
      ? { today: [], planned: [], waiting: [], done: [], all: [] }
      : X.taskBuckets();
    const focus = !empty ? X.focusTask() : null;
    let tasks = empty ? [] : X.tasksFor(list);
    if (list === 'today' && focus) tasks = tasks.filter((task) => task.id !== focus.id);
    if (list === 'all') tasks = tasks.filter((task) => !task.done || state.showDone);
    else tasks = tasks.filter((task) => !task.done);
    const activeFocus = state.taskRunning ? X.taskById(state.selectedTaskId) ?? focus : focus;
    const counts = {
      today: buckets.today.length,
      planned: buckets.planned.length,
      waiting: buckets.waiting.length,
      all: buckets.all.length,
    };
    const doc = focus?.docSlug ? X.docBySlug(focus.docSlug) : X.docBySlug(settings.lastDoc);
    const docTasks = !empty && doc ? D.tasks.filter((task) => task.docSlug === doc.slug) : [];
    const docDone = docTasks.filter((task) => task.done).length;

    return `
      <section class="tasks-screen">
        <div class="tasks-layout">
          <div class="tasks-main">
            ${pageHead({
              title: '待办',
              subline: `<span class="mono">${X.formatDate(D.today)}</span> · 我的今天 · <span class="mono">${counts.today}</span> 件未完成`,
              actions: `<button class="secondary-button compact" type="button" data-action="add-task">${icon('plus')} 加一件</button>`,
            })}
            <div class="task-tabs" role="tablist" aria-label="待办列表">
              ${[['today', '我的今天'], ['planned', '计划'], ['waiting', '等待'], ['all', '全部']].map(([id, label]) => `
                <button type="button" role="tab" aria-selected="${list === id}" class="${list === id ? 'active' : ''}" data-action="task-filter" data-list="${id}">
                  ${label} <span>${counts[id]}</span>
                </button>
              `).join('')}
            </div>
            ${state.addTaskOpen ? `
              <div class="inline-task-form">
                <label class="sr-only" for="newTaskTitle">新待办</label>
                <input id="newTaskTitle" type="text" placeholder="加一件今天要做的事，回车创建…" autocomplete="off" />
                <button class="primary-button compact" type="button" data-action="add-task-save">加一件</button>
              </div>
            ` : ''}
            ${empty ? `
              <div class="empty-state tasks-empty">
                <span class="empty-mark">${icon('task')}</span>
                <h2>今天没有承诺。</h2>
                <p>加一件，或从随记提升一条。</p>
                <button class="secondary-button" type="button" data-nav="record">去随记</button>
              </div>
            ` : `
              ${list === 'today' && activeFocus ? `
                <section class="focus-block">
                  <div class="focus-topline"><span>现在做</span><span>${activeFocus.minutes} 分钟</span></div>
                  <h2>${esc(activeFocus.title)}</h2>
                  <p>${esc(activeFocus.detail)}</p>
                  <div class="focus-source">
                    ${activeFocus.sourceRecordId ? `<button type="button" data-action="open-record" data-id="${esc(activeFocus.sourceRecordId)}">来自 · 随记 ${esc(X.formatTime(X.recordById(activeFocus.sourceRecordId)?.at ?? new Date()))} ${icon('arrow')}</button>` : ''}
                    ${activeFocus.docSlug ? `<button type="button" data-action="open-doc" data-slug="${esc(activeFocus.docSlug)}">打开文稿 ${icon('arrow')}</button>` : ''}
                  </div>
                  <div class="focus-actions">
                    <button class="primary-button" type="button" data-action="${state.taskRunning && state.selectedTaskId === activeFocus.id ? 'task-stop' : 'task-start'}" data-id="${esc(activeFocus.id)}">
                      ${state.taskRunning && state.selectedTaskId === activeFocus.id ? `${icon('stop')} 停止 ${formatElapsed(state.taskElapsed)}` : `${icon('play')} 开始 ${activeFocus.minutes} 分钟`}
                    </button>
                    <span class="focus-note">${state.taskRunning ? '计时从真实时钟计算；原型不会写入 LOGBOOK。' : '先把这一件做完，再决定下一件。'}</span>
                  </div>
                </section>
              ` : ''}
              ${list !== 'today' || tasks.length ? `
                <section class="task-list-block">
                  <div class="task-list-heading"><span>${list === 'today' ? '接下来' : list === 'planned' ? '计划' : list === 'waiting' ? '等待' : '全部'}</span><span>${tasks.length} 件</span></div>
                  ${tasks.length ? tasks.map(renderTaskRow).join('') : '<p class="muted-copy">这个列表是空的。</p>'}
                </section>
              ` : ''}
              ${list === 'all' ? `
                <section class="done-block">
                  <button class="done-toggle" type="button" data-action="toggle-done" aria-expanded="${state.showDone}">
                    ${icon(state.showDone ? 'chevron-down' : 'chevron-right')} 已完成 · ${buckets.done.length}
                  </button>
                  ${state.showDone ? buckets.done.map(renderTaskRow).join('') : ''}
                </section>
              ` : ''}
            `}
          </div>
          <aside class="tasks-margin">
            <section class="margin-section">
              <span class="section-label">本周的重心</span>
              ${doc ? `
                <h3 class="margin-doc-title">${esc(doc.title)}</h3>
                <div class="progress-line"><i style="width:${docTasks.length ? Math.round(docDone / docTasks.length * 100) : 0}%"></i></div>
                <div class="progress-meta"><span>${docDone} / ${docTasks.length} 件</span><span>${esc(X.formatRelative(doc.updatedAt))}</span></div>
                <p class="margin-note">${esc(doc.sections[1]?.title ?? doc.sections[0]?.title ?? '正文')} 还缺一个反例与一次编辑。</p>
              ` : '<p class="muted-copy">还没有正在写的文稿。</p>'}
            </section>
            <section class="margin-section">
              <span class="section-label">时间去了哪里</span>
              ${renderTimeBars()}
              <button class="text-button" type="button" data-nav="review">看这一周的时间 ${icon('arrow')}</button>
            </section>
            <section class="margin-section">
              <div class="machine-label">${icon('sparkle')} 一个提醒 · 不会写入</div>
              <p>今天已经有一段 50 分钟的写作。下一件最好在 14:00 前开始，别把完整段落切碎。</p>
            </section>
          </aside>
        </div>
      </section>
    `;
  };

  const reviewTabs = (active) => `
    <div class="review-tabs" role="tablist" aria-label="回看视图">
      ${[['time', '时间'], ['organise', '整理'], ['discover', '发现']].map(([id, label]) => {
        const action = id === 'time' ? 'review-view-time' : id === 'organise' ? 'review-view-organise' : 'review-view-discover';
        return `<button type="button" role="tab" aria-selected="${active === id}" class="${active === id ? 'active' : ''}" data-action="${action}">${label}</button>`;
      }).join('')}
    </div>
  `;

  const renderReviewHead = (active) => {
    const stats = X.weekStats(state.reviewDay);
    return pageHead({
      title: '回看',
      subline: `<span class="mono">${esc(stats.range)}</span>`,
      actions: reviewTabs(active),
    });
  };

  const renderStatCard = (label, value, note) => `
    <article class="stat-card">
      <span>${esc(label)}</span>
      <strong>${value}</strong>
      <small>${esc(note)}</small>
    </article>
  `;

  const renderReviewTime = () => {
    const selected = X.toDate(state.reviewDay);
    const month = X.toDate(`${state.reviewMonth}-01`);
    const cells = X.monthMatrix(state.reviewMonth, state.reviewDay);
    const stats = X.weekStats(selected);
    const events = X.calendarEventsFor(selected, settings.reviewFilters);
    const windows = X.focusWindowsFor(selected);
    const recordCount = X.recordsOn(selected).length;
    const prevMonth = new Date(month.getFullYear(), month.getMonth() - 1, 1);
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

    return `
      <section class="review-screen">
        ${renderReviewHead('time')}
        <div class="stats-grid">
          ${renderStatCard('记录', `<span class="mono">${stats.records}</span>`, '本周随记')}
          ${renderStatCard('深度', `<span class="mono">${X.formatMinutes(stats.deep)}</span>`, '写作与改稿')}
          ${renderStatCard('承诺', `<span class="mono">${stats.promisesDone}/${stats.promisesTotal}</span>`, '本周到期')}
          ${renderStatCard('可用', `<span class="mono">${stats.windows.length}</span>`, '完整时间窗')}
        </div>
        <div class="time-layout">
          <div class="month-panel">
            <div class="month-head">
              <div class="month-nav">
                <button class="icon-button" type="button" data-action="review-month-prev" aria-label="上个月">${icon('chevron-left')}</button>
                <strong>${esc(X.formatMonth(month))}</strong>
                <button class="icon-button" type="button" data-action="review-month-next" aria-label="下个月">${icon('chevron-right')}</button>
              </div>
              <button class="quiet-button" type="button" data-action="review-today">今天</button>
            </div>
            <div class="weekday-row" aria-hidden="true">
              ${['一', '二', '三', '四', '五', '六', '日'].map((day) => `<span>${day}</span>`).join('')}
            </div>
            <div class="month-grid">
              ${cells.map((cell) => `
                <button type="button" class="month-cell ${cell.inMonth ? '' : 'outside'} ${cell.isToday ? 'today' : ''} ${cell.isSelected ? 'selected' : ''}" data-action="review-day" data-day="${esc(cell.key)}" aria-label="${esc(X.formatDate(cell.key))}${cell.records ? ` · ${cell.records} 条随记` : ''}">
                  <span class="cell-day">${cell.day}</span>
                  <span class="cell-dots">
                    ${cell.records ? '<i class="dot record"></i>' : ''}
                    ${cell.events ? '<i class="dot calendar"></i>' : ''}
                    ${cell.planned ? '<i class="dot plan"></i>' : ''}
                    ${cell.due ? '<i class="dot deadline"></i>' : ''}
                  </span>
                </button>
              `).join('')}
            </div>
            <div class="calendar-legend">
              <span><i class="dot record"></i> 记录</span>
              <span><i class="dot plan"></i> 计划</span>
              <span><i class="dot calendar"></i> 日程</span>
              <span><i class="dot deadline"></i> 截止</span>
            </div>
          </div>
          <aside class="day-panel">
            <div class="day-panel-head">
              <div>
                <span class="section-label">${selected.getTime() === X.toDate(D.today).getTime() ? '今天' : X.formatDate(selected)}</span>
                <h2>${esc(X.formatDate(selected))}</h2>
              </div>
              <span class="mono">${recordCount} 条记录</span>
            </div>
            <div class="source-filter" role="group" aria-label="时间来源">
              ${[['plan', '计划'], ['calendar', '日程'], ['deadline', '截止'], ['record', '记录'], ['subscription', '订阅']].map(([id, label]) => `
                <button type="button" class="${settings.reviewFilters[id] ? 'active' : ''}" data-action="review-filter" data-filter="${id}" aria-pressed="${settings.reviewFilters[id]}">${label}</button>
              `).join('')}
            </div>
            <div class="day-events">
              ${events.length ? events.map((event) => `
                <button class="day-event ${event.type === 'record' ? 'record' : ''}" type="button" data-action="${event.action}" ${event.taskId ? `data-id="${esc(event.taskId)}"` : ''} ${event.type === 'record' ? `data-day="${esc(X.dateKey(selected))}"` : ''}>
                  <span class="event-time">${esc(event.start ?? '—')}</span>
                  <span class="event-rule"></span>
                  <span class="event-copy"><strong>${esc(event.title)}</strong><small>${esc(event.meta)}</small></span>
                </button>
              `).join('') : `
                <div class="day-empty"><p>这一天还没有承诺或记录。</p><button class="text-button" type="button" data-action="review-today">回到今天</button></div>
              `}
            </div>
            <div class="window-block">
              <span class="section-label">可用时间窗</span>
              ${windows.length ? windows.map((window) => `
                <div class="window-row">
                  <div><strong>${esc(window.start)}–${esc(window.end)}</strong><span>${esc(X.formatMinutes(window.minutes))}</span></div>
                  <p>${esc(window.reason)}</p>
                </div>
              `).join('') : '<p class="muted-copy">这一天没有完整的 45 分钟以上空档。</p>'}
            </div>
            <div class="day-panel-foot">
              <span>${esc(D.calendarSubscriptions.map((item) => item.name).join(' · '))}</span>
              <button class="text-button" type="button" data-nav="settings" data-settings-section="intelligence">管理来源</button>
            </div>
          </aside>
        </div>
      </section>
    `;
  };

  const renderReviewOrganise = () => {
    const proposals = D.proposals.filter((proposal) => !settings.dismissedProposals.includes(proposal.id));
    const stats = X.weekStats(state.reviewDay);
    const unused = X.unusedRecords();
    return `
      <section class="review-screen">
        ${renderReviewHead('organise')}
        <div class="review-copy-line">
          <span><span class="mono">${stats.range}</span> · <span class="mono">${stats.records}</span> 条随记 · <span class="mono">${proposals.length}</span> 组可能相关</span>
          <span>只给可以动手的，不给“还没整理”的清单。</span>
        </div>
        ${proposals.length ? `
          <div class="proposal-ledger">
            ${proposals.map((proposal, index) => {
              const evidence = X.proposalEvidence(proposal);
              const target = X.docBySlug(proposal.targetDoc);
              return `
                <article class="proposal-row">
                  <span class="proposal-index">${String(index + 1).padStart(2, '0')}</span>
                  <div class="proposal-main">
                    <h2>${esc(proposal.title)}</h2>
                    <p>${esc(proposal.summary)}</p>
                    <div class="proposal-evidence">
                      ${evidence.map((record) => `<button type="button" data-action="open-record" data-id="${esc(record.id)}">${esc(compactDate(record.at))} · ${esc(recordTitle(record))}</button>`).join('')}
                    </div>
                    <div class="proposal-target">${target ? `目标 · ${esc(target.title)}` : '会新建一篇文稿'}</div>
                  </div>
                  <div class="proposal-actions">
                    <button class="secondary-button compact" type="button" data-action="accept-proposal" data-id="${esc(proposal.id)}">整理成文稿</button>
                    <button class="text-button quiet" type="button" data-action="dismiss-proposal" data-id="${esc(proposal.id)}">这次先不看</button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="empty-state review-empty">
            <span class="empty-mark">${icon('check')}</span>
            <h2>这周没有需要整理的东西。</h2>
            <p>没有提案就是有效结果，不会用“未整理”制造负担。</p>
            <button class="secondary-button" type="button" data-action="review-view-time">看时间</button>
          </div>
        `}
        <section class="unused-block">
          <button class="unused-toggle" type="button" data-action="toggle-unused" aria-expanded="${state.reviewShowUnused}">
            ${icon(state.reviewShowUnused ? 'chevron-down' : 'chevron-right')} 看看所有未用记录 · ${unused.length}
          </button>
          ${state.reviewShowUnused ? `
            <div class="unused-list">
              ${unused.length ? unused.map((record) => `
                <button type="button" data-action="open-record" data-id="${esc(record.id)}">
                  <span>${esc(compactDate(record.at))}</span>
                  <p>${esc(record.text)}</p>
                </button>
              `).join('') : '<p class="muted-copy">没有未用记录。</p>'}
            </div>
          ` : ''}
        </section>
      </section>
    `;
  };

  const renderReviewDiscover = () => {
    const discovery = state.scenario === 'empty-discover' ? null : D.discoveries[0];
    const stats = X.weekStats(state.reviewDay);
    return `
      <section class="review-screen">
        ${renderReviewHead('discover')}
        <div class="review-copy-line">
          <span><span class="mono">${stats.range}</span> · 最多一条有证据的线索</span>
          <span>不够 3 条记录、跨 2 天，就不显示发现。</span>
        </div>
        ${discovery ? `
          <article class="discovery">
            <div class="discovery-kicker">
              <span class="machine-label">${icon('sparkle')} 过去 30 天 · ${X.discoverySupport(discovery)} 条记录支持</span>
              <span class="discovery-days">跨 ${X.discoveryDays(discovery)} 天</span>
            </div>
            <h2>${esc(discovery.title)}</h2>
            <p class="discovery-body">${esc(discovery.body)}</p>
            <div class="evidence-chain">
              <div class="section-label">证据链</div>
              ${X.discoveryEvidence(discovery).map((record) => `
                <button class="evidence-row" type="button" data-action="open-record" data-id="${esc(record.id)}">
                  <span>${esc(compactDate(record.at))}</span>
                  <p>${esc(record.text)}</p>
                  ${icon('arrow')}
                </button>
              `).join('')}
            </div>
            <div class="discovery-actions">
              <button class="primary-button" type="button" data-action="discover-to-doc">带入文稿</button>
              <button class="secondary-button" type="button" data-action="ask-discovery">问问它</button>
            </div>
          </article>
        ` : `
          <div class="empty-state review-empty">
            <span class="empty-mark">${icon('eye')}</span>
            <h2>这周还没有足够证据形成发现。</h2>
            <p>不是每段时间都会出现新线索。没有信号时，这里就空着。</p>
            <button class="secondary-button" type="button" data-action="review-view-organise">去整理</button>
          </div>
        `}
        <p class="review-footnote">发现只基于你自己的记录，不读取外部信息；每条判断都能回到原文。</p>
      </section>
    `;
  };

  const settingsSections = [
    ['workspace', '工作区'],
    ['startup', '启动'],
    ['appearance', '外观'],
    ['timeline', '时间线'],
    ['capture', '采集'],
    ['intelligence', '智能'],
    ['data', '数据与导出'],
  ];

  const settingChoice = (key, value, label, current, note = '') => `
    <button type="button" class="${current === value ? 'active' : ''}" data-action="setting-choice" data-key="${key}" data-value="${value}">
      <strong>${label}</strong>
      ${note ? `<small>${note}</small>` : ''}
    </button>
  `;

  const renderSettings = (section) => {
    const current = settingsSections.some(([id]) => id === section) ? section : 'startup';
    const stats = X.weekStats(D.today);
    const agentLabel = settings.agent ? '已连接 · 演示' : '未连接';
    const body = (() => {
      if (current === 'workspace') {
        return `
          <section class="settings-section">
            <div class="settings-section-head"><h2>工作区</h2><p>文件在哪里，OrgDown 能看什么。</p></div>
            <div class="setting-row">
              <div><strong>文件夹</strong><p>所有随记、文稿和附件都在这里。不会上传。</p></div>
              <div class="setting-value"><code>${esc(settings.workspacePath)}</code><button class="secondary-button compact" type="button" data-action="open-workspace">打开文件夹</button></div>
            </div>
            <div class="setting-row">
              <div><strong>文件</strong><p>${D.workspace.orgFiles} 个 Org 文件，UTF-8 编码。</p></div>
              <div class="setting-value"><span class="status-text ok">演示 · 未读写</span><button class="text-button" type="button" data-action="relocate-file">重新选择</button></div>
            </div>
            <p class="settings-note">原型只展示界面，不会真的读写这个文件夹。</p>
            <div class="setting-row">
              <div><strong>索引</strong><p>本地索引只用于搜索和回答。可以随时重建。</p></div>
              <div class="setting-value"><code>${esc(D.workspace.indexPath)}</code><button class="secondary-button compact" type="button" data-action="rebuild-index">重建索引</button></div>
            </div>
          </section>
        `;
      }
      if (current === 'startup') {
        return `
          <section class="settings-section">
            <div class="settings-section-head"><h2>启动</h2><p>没有深链时，打开 OrgDown 落在哪里。</p></div>
            <div class="setting-row">
              <div><strong>打开时</strong><p>深链永远优先；这个设置只决定没有指定页面时的落点。</p></div>
              <div class="choice-group vertical">
                ${settingChoice('startup', 'resume', '恢复上次的页面', settings.startup, '有上次文稿就回到文稿与锚点；没有才回随记。')}
                ${settingChoice('startup', 'record', '进入随记', settings.startup, '总是落在随记；右侧会出现一张安静的“继续工作”卡。')}
              </div>
            </div>
          </section>
        `;
      }
      if (current === 'appearance') {
        return `
          <section class="settings-section">
            <div class="settings-section-head"><h2>外观</h2><p>系统、浅色或深色。不会改变文件。</p></div>
            <div class="setting-row">
              <div><strong>主题</strong><p>当前跟随系统时，会随系统外观切换。</p></div>
              <div class="choice-group">
                ${settingChoice('appearance', 'system', '跟随系统', settings.appearance)}
                ${settingChoice('appearance', 'light', '浅色', settings.appearance)}
                ${settingChoice('appearance', 'dark', '深色', settings.appearance)}
              </div>
            </div>
            <div class="setting-row">
              <div><strong>显示密度</strong><p>原型使用固定的编辑密度；正式版会在这里提供更紧凑的选项。</p></div>
              <div class="setting-value"><span class="muted-copy">舒适</span></div>
            </div>
          </section>
        `;
      }
      if (current === 'timeline') {
        return `
          <section class="settings-section">
            <div class="settings-section-head"><h2>时间线</h2><p>新记录出现的位置，以及旧记录在哪一边。</p></div>
            <div class="setting-row">
              <div><strong>方向</strong><p>只影响随记页。切换后，输入框会跟着移动。</p></div>
              <div class="choice-group vertical">
                ${settingChoice('direction', 'bottom', '最新在下', settings.direction, '输入框在底部；向上滚动看更早。上滚后输入框变成半透明悬浮条。')}
                ${settingChoice('direction', 'top', '最新在上', settings.direction, '输入框在顶部；向下滚动看更早。输入框会随内容滚出。')}
              </div>
            </div>
          </section>
        `;
      }
      if (current === 'capture') {
        return `
          <section class="settings-section">
            <div class="settings-section-head"><h2>采集</h2><p>不抢占其他应用的快捷键。</p></div>
            <div class="setting-row">
              <div><strong>空白采集</strong><p>随时打开一条新记录，不读取剪贴板。</p></div>
              <div class="setting-value"><input class="shortcut-field" data-shortcut="blank" value="${esc(settings.captureBlank)}" aria-label="空白采集快捷键" /><span class="shortcut-status" id="shortcutBlankStatus"></span></div>
            </div>
            <div class="setting-row">
              <div><strong>带选区采集</strong><p>把当前选区连来源一起记下。</p></div>
              <div class="setting-value"><input class="shortcut-field" data-shortcut="selection" value="${esc(settings.captureSelection)}" aria-label="带选区采集快捷键" /><span class="shortcut-status" id="shortcutSelectionStatus"></span></div>
            </div>
            <div class="setting-row">
              <div><strong>全局采集</strong><p>允许在 OrgDown 之外唤起采集。正式版会请求系统权限。</p></div>
              <div class="setting-value"><button class="switch ${settings.globalCapture !== false ? 'on' : ''}" type="button" data-action="setting-toggle" data-key="globalCapture" aria-pressed="${settings.globalCapture !== false}"><i></i><span>${settings.globalCapture !== false ? '已开启' : '已关闭'}</span></button></div>
            </div>
            <p class="settings-note">${mod}N 不会使用；它和许多应用的新建窗口冲突。</p>
          </section>
        `;
      }
      if (current === 'intelligence') {
        return `
          <section class="settings-section">
            <div class="settings-section-head"><h2>智能</h2><p>本地 agent 能看什么，什么时候写入。</p></div>
            <div class="setting-row">
              <div><strong>本地 agent</strong><p>用于搜索回答、整理建议和对话改稿。改稿永远先提案。</p></div>
              <div class="setting-value"><button class="switch ${settings.agent ? 'on' : ''}" type="button" data-action="setting-toggle" data-key="agent" aria-pressed="${settings.agent}"><i></i><span>${agentLabel}</span></button></div>
            </div>
            <div class="setting-row">
              <div><strong>网络</strong><p>原型不使用网络。正式版只有在明确开启时才会请求远端模型。</p></div>
              <div class="setting-value"><span class="status-text">关闭</span></div>
            </div>
            <div class="setting-row">
              <div><strong>可见范围</strong><p>只读取当前工作区的 Org / Markdown 文件与本地索引。</p></div>
              <div class="setting-value"><code>${esc(settings.workspacePath)}</code></div>
            </div>
            <p class="settings-note">agent 未连接时，搜索、采集、待办和时间仍然可用。</p>
          </section>
        `;
      }
      return `
        <section class="settings-section">
          <div class="settings-section-head"><h2>数据与导出</h2><p>文件是唯一真相，界面只是视图。</p></div>
          <div class="setting-row">
            <div><strong>导出</strong><p>预览格式、纸张、范围和文件清单，不覆盖原文件。</p></div>
            <div class="setting-value"><button class="secondary-button compact" type="button" data-action="open-export" data-slug="${esc(settings.lastDoc)}">打开导出预览</button></div>
          </div>
          <div class="setting-row">
            <div><strong>本周数据</strong><p>${stats.records} 条随记，${X.formatMinutesLong(stats.deep)} 深度写作。</p></div>
            <div class="setting-value"><button class="text-button" type="button" data-nav="review">看回看</button></div>
          </div>
          <div class="setting-row">
            <div><strong>重建索引</strong><p>不会改动文件内容，只重建搜索与引用关系。</p></div>
            <div class="setting-value"><button class="secondary-button compact" type="button" data-action="rebuild-index">重建</button></div>
          </div>
          <div class="setting-row">
            <div><strong>缓存</strong><p>原型没有持久缓存；正式版会显示实际占用。</p></div>
            <div class="setting-value"><button class="text-button" type="button" data-action="clear-cache">清理</button></div>
          </div>
        </section>
      `;
    })();

    return `
      <section class="settings-screen">
        ${pageHead({ title: '设置', subline: '本地工作区 · 没有账户' })}
        <div class="settings-layout">
          <nav class="settings-nav" aria-label="设置分节">
            ${settingsSections.map(([id, label]) => `
              <button type="button" class="${current === id ? 'active' : ''}" data-action="settings-section" data-section="${id}">${label}</button>
            `).join('')}
          </nav>
          <div class="settings-panel">
            ${body}
            <p class="settings-footnote">这些设置只影响这台机器上的 OrgDown 原型。文件本身仍然是纯文本。</p>
          </div>
        </div>
      </section>
    `;
  };

  const formatElapsed = (seconds) => {
    const safe = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const rest = safe % 60;
    if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
    return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  };

  const openDoc = (slug, view = 'body') => {
    const doc = X.docBySlug(slug);
    if (!doc) {
      showToast('找不到这篇文稿。');
      return;
    }
    ensureDocOpen(slug);
    settings.lastDoc = slug;
    settings.lastDocSection = doc.sections[1]?.id ?? doc.sections[0]?.id ?? '';
    persistSettings();
    state.selectedRefId = X.referencesFor(slug)[0]?.id ?? null;
    const nextView = VALID_DOC_VIEWS.has(view) ? view : 'body';
    navigateRoute('doc', { slug, view: nextView });
  };

  const createDocument = (title) => {
    const clean = String(title ?? '').trim();
    if (!clean) return;
    const now = new Date();
    const doc = {
      slug: `doc-${now.getTime()}`,
      title: clean,
      lede: '从随记里长出来的一篇。先写第一段，不用先分类。',
      tag: '未分类',
      words: 0,
      updatedAt: now.toISOString(),
      sections: [],
    };
    D.documents.unshift(doc);
    ensureDocOpen(doc.slug);
    settings.lastDoc = doc.slug;
    persistSettings();
    navigateRoute('doc', { slug: doc.slug, view: 'body' });
    showToast('已建立文稿 · 原文保留');
  };

  const createDocFromRecord = (record) => {
    const now = new Date();
    const title = recordTitle(record).replace(/[。！？]$/, '');
    const doc = {
      slug: `doc-${now.getTime()}`,
      title: title || '未命名文稿',
      lede: record.text,
      tag: record.tags[0] ?? '随记',
      words: record.text.length,
      updatedAt: now.toISOString(),
      sections: [{
        id: 'draft',
        title: '开头',
        paragraphs: [{ id: `p-${now.getTime()}`, text: record.text, refs: [] }],
      }],
    };
    D.documents.unshift(doc);
    record.docSlug = doc.slug;
    ensureDocOpen(doc.slug);
    settings.lastDoc = doc.slug;
    settings.lastDocSection = 'draft';
    persistSettings();
    navigateRoute('doc', { slug: doc.slug, view: 'body' });
    showToast('已建立文稿 · 原文保留');
  };

  const createTaskForRecord = (record) => {
    if (record.todoId) return X.taskById(record.todoId);
    const now = new Date();
    const task = {
      id: `t-${now.getTime()}`,
      title: record.text.length > 44 ? `${record.text.slice(0, 44)}…` : record.text,
      detail: record.text,
      list: 'today',
      due: D.today,
      dueLabel: '今天',
      minutes: 25,
      sourceRecordId: record.id,
      docSlug: record.docSlug ?? null,
      done: false,
      focus: false,
    };
    D.tasks.push(task);
    record.todoId = task.id;
    return task;
  };

  const promoteTask = (record) => {
    if (!record) return;
    if (record.todoId) {
      const task = X.taskById(record.todoId);
      if (task) {
        state.selectedTaskId = task.id;
        navigateRoute('tasks', { list: task.list === 'waiting' ? 'waiting' : 'today' });
        return;
      }
    }
    const task = createTaskForRecord(record);
    state.mobileActionsOpen = false;
    render();
    showToast('已建立待办 · 原文保留', {
      label: '撤销',
      run: () => {
        const index = D.tasks.findIndex((item) => item.id === task.id);
        if (index >= 0) D.tasks.splice(index, 1);
        delete record.todoId;
        render();
        showToast('已撤销。');
      },
    });
  };

  const addRecordToToday = (record) => {
    if (!record) return;
    const existing = D.tasks.find((task) => task.sourceRecordId === record.id && !task.done);
    if (existing) {
      existing.list = 'today';
      existing.due = D.today;
      existing.dueLabel = '今天';
      state.mobileActionsOpen = false;
      showToast('已加入今天。');
      render();
      return;
    }
    const task = createTaskForRecord(record);
    task.list = 'today';
    state.mobileActionsOpen = false;
    showToast('已加入今天。');
    render();
  };

  const startRecordEdit = (recordId) => {
    const record = X.recordById(recordId);
    if (!record) return;
    state.selectedRecordId = record.id;
    state.recordEditingId = record.id;
    state.recordDraft = record.text;
    render();
    window.requestAnimationFrame(() => {
      const editor = $('#recordEditor');
      if (editor) {
        editor.focus();
        editor.setSelectionRange(editor.value.length, editor.value.length);
      }
    });
  };

  const saveRecordEdit = () => {
    const record = X.recordById(state.recordEditingId);
    if (!record) return;
    const next = state.recordDraft.trim();
    if (!next) {
      showToast('空记录没有保存。');
      return;
    }
    record.text = next;
    state.recordEditingId = null;
    state.recordDraft = '';
    render();
    showToast('已保存 · 时间戳没有变。');
  };

  const startParagraphEdit = (paragraphId) => {
    const doc = X.docBySlug(state.route.slug);
    if (!doc) return;
    const paragraph = doc.sections.flatMap((section) => section.paragraphs)
      .find((item) => item.id === paragraphId);
    if (!paragraph) return;
    state.docParagraphEditing = { slug: doc.slug, paragraphId, draft: paragraph.text };
    render();
    window.requestAnimationFrame(() => {
      const editor = $('#paragraphEditor');
      if (editor) {
        editor.focus();
        editor.setSelectionRange(editor.value.length, editor.value.length);
      }
    });
  };

  const expireDocProposals = (slug) => {
    Object.values(state.docProposals).forEach((proposal) => {
      if (proposal.docSlug === slug && proposal.status === 'open') proposal.status = 'expired';
    });
  };

  const saveParagraphEdit = () => {
    const editing = state.docParagraphEditing;
    if (!editing) return;
    const doc = X.docBySlug(editing.slug);
    if (!doc) return;
    const paragraph = doc.sections.flatMap((section) => section.paragraphs)
      .find((item) => item.id === editing.paragraphId);
    if (!paragraph) return;
    const previous = paragraph.text;
    paragraph.text = editing.draft.trim();
    doc.updatedAt = new Date().toISOString();
    expireDocProposals(doc.slug);
    state.docParagraphEditing = null;
    render();
    showToast('已保存正文。', {
      label: '撤销',
      run: () => {
        paragraph.text = previous;
        render();
      },
    });
  };

  const markProposalMessage = (proposalId, status) => {
    state.chatMessages.forEach((message) => {
      if (message.proposalId === proposalId) message.proposalStatus = status;
    });
  };

  const acceptDocProposal = (proposalId) => {
    const proposal = state.docProposals[proposalId];
    if (!proposal || proposal.status !== 'open') return;
    const doc = X.docBySlug(proposal.docSlug);
    if (!doc) return;
    const previous = {
      sections: JSON.parse(JSON.stringify(doc.sections)),
      words: doc.words,
      updatedAt: doc.updatedAt,
    };
    if (proposal.kind === 'edit') {
      const target = doc.sections.flatMap((section) => section.paragraphs)[1]
        ?? doc.sections.flatMap((section) => section.paragraphs)[0];
      if (target) target.text = proposal.after;
    } else {
      doc.sections.push({
        id: `supplement-${Date.now()}`,
        title: '补充',
        paragraphs: [{ id: `p-${Date.now()}`, text: proposal.after, refs: [] }],
      });
    }
    doc.words = Math.max(doc.words + 80, doc.words);
    doc.updatedAt = new Date().toISOString();
    proposal.status = 'accepted';
    markProposalMessage(proposalId, 'accepted');
    delete state.docProposals[proposalId];
    state.lastDocMutation = { doc, previous, proposal };
    render();
    showToast('已写入正文 · 可撤销', {
      label: '撤销',
      run: () => {
        doc.sections = previous.sections;
        doc.words = previous.words;
        doc.updatedAt = previous.updatedAt;
        state.docProposals[proposalId] = { ...proposal, status: 'open' };
        state.lastDocMutation = null;
        render();
        showToast('已撤销写入。');
      },
    });
  };

  const rejectDocProposal = (proposalId) => {
    const proposal = state.docProposals[proposalId];
    if (!proposal) return;
    proposal.status = 'rejected';
    markProposalMessage(proposalId, 'rejected');
    delete state.docProposals[proposalId];
    render();
    showToast('已拒绝提案，正文没有变。');
  };

  const stopTaskTimer = ({ log = true } = {}) => {
    if (!state.taskRunning) return;
    window.clearInterval(state.taskTimer);
    state.taskTimer = 0;
    const elapsed = state.taskElapsed;
    const task = X.taskById(state.selectedTaskId);
    state.taskRunning = false;
    if (log && task && elapsed >= 1) {
      const minutes = Math.max(1, Math.round(elapsed / 60));
      D.timeEntries.push({
        id: `time-${Date.now()}`,
        date: D.today,
        kind: 'deep',
        label: task.title,
        start: X.formatTime(new Date(state.taskStartedAt)),
        minutes,
        note: '计时',
      });
      showToast(`已记录 ${minutes} 分钟 · 演示`);
    }
    state.taskElapsed = 0;
    render();
  };

  const startTaskTimer = (taskId) => {
    const task = X.taskById(taskId);
    if (!task) return;
    if (state.taskRunning) stopTaskTimer({ log: false });
    state.selectedTaskId = task.id;
    state.taskRunning = true;
    state.taskStartedAt = Date.now();
    state.taskElapsed = 0;
    render();
    window.clearInterval(state.taskTimer);
    state.taskTimer = window.setInterval(() => {
      state.taskElapsed = Math.floor((Date.now() - state.taskStartedAt) / 1000);
      const timer = $('#taskTimer');
      if (timer) timer.textContent = formatElapsed(state.taskElapsed);
      const stop = $('.focus-actions [data-action="task-stop"]');
      if (stop) stop.innerHTML = `${icon('stop')} 停止 ${formatElapsed(state.taskElapsed)}`;
    }, 1000);
  };

  const toggleTask = (taskId) => {
    const task = X.taskById(taskId);
    if (!task) return;
    task.done = !task.done;
    if (task.done) task.focus = false;
    if (state.taskRunning && state.selectedTaskId === task.id) stopTaskTimer({ log: false });
    render();
    showToast(task.done ? '已完成 · 不会清零，也不会催你。' : '已恢复。');
  };

  const createTask = (title) => {
    const clean = String(title ?? '').trim();
    if (!clean) return;
    D.tasks.push({
      id: `t-${Date.now()}`,
      title: clean,
      detail: '',
      list: 'today',
      due: D.today,
      dueLabel: '今天',
      minutes: 20,
      sourceRecordId: null,
      docSlug: null,
      done: false,
      focus: false,
    });
    state.addTaskOpen = false;
    render();
    showToast('已加进今天。');
  };

  const acceptOrganiseProposal = (proposalId) => {
    const index = D.proposals.findIndex((proposal) => proposal.id === proposalId);
    if (index < 0) return;
    const proposal = D.proposals[index];
    const evidence = X.proposalEvidence(proposal);
    const target = proposal.targetDoc ? X.docBySlug(proposal.targetDoc) : null;
    let doc = target;
    let created = false;
    if (target) {
      const previousSections = JSON.parse(JSON.stringify(target.sections));
      const previousWords = target.words;
      target.sections.push({
        id: `organised-${Date.now()}`,
        title: '从随记整理',
        paragraphs: evidence.map((record, evidenceIndex) => ({
          id: `p-organised-${Date.now()}-${evidenceIndex}`,
          text: record.text,
          refs: [],
        })),
      });
      target.words += evidence.reduce((total, record) => total + record.text.length, 0);
      target.updatedAt = new Date().toISOString();
      D.proposals.splice(index, 1);
      navigateRoute('doc', { slug: target.slug, view: 'body' });
      showToast('已整理进目标文稿 · 原文保留', {
        label: '撤销',
        run: () => {
          target.sections = previousSections;
          target.words = previousWords;
          D.proposals.splice(index, 0, proposal);
          render();
        },
      });
    } else {
      const now = new Date();
      doc = {
        slug: `doc-${now.getTime()}`,
        title: proposal.title,
        lede: proposal.summary,
        tag: evidence[0]?.tags[0] ?? '整理',
        words: evidence.reduce((total, record) => total + record.text.length, 0),
        updatedAt: now.toISOString(),
        sections: [{
          id: 'organised',
          title: '从随记整理',
          paragraphs: evidence.map((record, evidenceIndex) => ({
            id: `p-${now.getTime()}-${evidenceIndex}`,
            text: record.text,
            refs: [],
          })),
        }],
      };
      D.documents.unshift(doc);
      created = true;
      D.proposals.splice(index, 1);
      navigateRoute('doc', { slug: doc.slug, view: 'body' });
      showToast('已建立文稿 · 原文保留', {
        label: '撤销',
        run: () => {
          const docIndex = D.documents.findIndex((item) => item.slug === doc.slug);
          if (docIndex >= 0) D.documents.splice(docIndex, 1);
          D.proposals.splice(index, 0, proposal);
          navigateRoute('reviewOrganise');
        },
      });
    }
    if (!created) render();
  };

  const dismissProposal = (proposalId) => {
    if (!settings.dismissedProposals.includes(proposalId)) {
      settings.dismissedProposals.push(proposalId);
      persistSettings();
    }
    render();
    showToast('这次先不看 · 不会创建任何东西。', {
      label: '撤销',
      run: () => {
        settings.dismissedProposals = settings.dismissedProposals.filter((id) => id !== proposalId);
        persistSettings();
        render();
      },
    });
  };

  const handleAction = (element, event) => {
    const action = element.dataset.action;
    const id = element.dataset.id;
    const slug = element.dataset.slug;
    const record = id ? X.recordById(id) : null;

    switch (action) {
      case 'choose-workspace':
        state.pendingWorkspace = '~/org_bkup';
        render();
        return true;
      case 'cancel-workspace':
        state.pendingWorkspace = null;
        render();
        return true;
      case 'confirm-workspace':
      case 'start-demo':
        settings.onboarded = true;
        settings.workspacePath = state.pendingWorkspace || D.workspace.displayPath;
        persistSettings();
        state.pendingWorkspace = null;
        navigateRoute('record');
        showToast('工作区已就绪 · 演示数据');
        return true;
      case 'select-record':
        if (event.target.closest('textarea, input, #recordEditor')) return true;
        state.selectedRecordId = element.dataset.recordId || id;
        state.mobileActionsOpen = window.matchMedia('(max-width: 760px)').matches;
        render();
        return true;
      case 'save-record':
        saveRecordEdit();
        return true;
      case 'cancel-record':
        state.recordEditingId = null;
        state.recordDraft = '';
        render();
        return true;
      case 'submit-inline':
        submitInlineRecord();
        return true;
      case 'promote-task':
        promoteTask(record);
        return true;
      case 'open-todo':
        promoteTask(record);
        return true;
      case 'promote-note':
        if (record) createDocFromRecord(record);
        return true;
      case 'add-today':
        addRecordToToday(record);
        return true;
      case 'open-today-task': {
        const task = D.tasks.find((item) => item.sourceRecordId === record?.id && item.list === 'today');
        if (task) {
          state.selectedTaskId = task.id;
          navigateRoute('tasks', { list: 'today' });
        }
        return true;
      }
      case 'open-source':
        state.mobileActionsOpen = false;
        if (record?.docSlug) {
          openDoc(record.docSlug);
        } else {
          showToast(record?.source ? `来源 · ${record.source.title}` : '这条记录没有外部来源。');
          renderShell();
        }
        return true;
      case 'open-doc':
        if (slug) openDoc(slug, element.closest('.doc-tab') ? (state.docViews[slug] ?? 'body') : 'body');
        return true;
      case 'close-doc':
        if (slug) closeDoc(slug);
        return true;
      case 'reopen-doc':
        reopenDoc();
        return true;
      case 'doc-view':
        navigateRoute('doc', { slug: state.route.slug, view: element.dataset.view });
        return true;
      case 'select-ref': {
        state.selectedRefId = Number(id);
        const inlineThread = element.closest('.inline-comments');
        if (inlineThread) {
          $$('.comment-ref', inlineThread).forEach((card) => {
            card.classList.toggle('selected', card === element);
          });
          return true;
        }
        if (element.classList.contains('ref-mark')) state.focusRefId = Number(id);
        render();
        return true;
      }
      case 'open-record':
        state.selectedRecordId = id;
        state.recordFilter = 'all';
        state.focusRecordId = id;
        navigateRoute('record');
        return true;
      case 'open-task': {
        const task = X.taskById(id);
        state.selectedTaskId = id;
        const list = task?.list === 'planned' ? 'planned' : task?.list === 'waiting' ? 'waiting' : 'today';
        navigateRoute('tasks', { list });
        return true;
      }
      case 'edit-paragraph':
        return true;
      case 'focus-doc-first': {
        const doc = X.docBySlug(state.route.slug);
        if (!doc) return true;
        if (doc.sections.length === 0) {
          doc.sections.push({
            id: 'draft',
            title: '开头',
            paragraphs: [{ id: `p-${Date.now()}`, text: '在这里写第一段。', refs: [] }],
          });
          render();
        }
        const first = doc.sections[0]?.paragraphs[0];
        if (first) startParagraphEdit(first.id);
        return true;
      }
      case 'save-paragraph':
        saveParagraphEdit();
        return true;
      case 'cancel-paragraph':
        state.docParagraphEditing = null;
        render();
        return true;
      case 'accept-doc-proposal':
        acceptDocProposal(id);
        return true;
      case 'reject-doc-proposal':
        rejectDocProposal(id);
        return true;
      case 'open-proposal-doc':
        if (slug) openDoc(slug);
        return true;
      case 'open-export':
        openExport(slug);
        return true;
      case 'export-format':
        state.exportFormat = element.dataset.value;
        state.exportGenerated = false;
        renderExport();
        return true;
      case 'export-paper':
        state.exportPaper = element.dataset.value;
        state.exportGenerated = false;
        renderExport();
        return true;
      case 'export-range':
        state.exportRange = element.dataset.value;
        state.exportGenerated = false;
        renderExport();
        return true;
      case 'export-generate':
        state.exportGenerated = true;
        renderExport();
        showToast('预览已生成 · 演示');
        return true;
      case 'export-copy':
        navigator.clipboard?.writeText(`# ${X.docBySlug(state.exportDoc)?.title ?? ''}\n\n（原型预览文本）`).catch(() => {});
        showToast('已复制预览文本 · 演示');
        return true;
      case 'export-reveal':
        showToast('原型不会打开 Finder。');
        return true;
      case 'doc-more':
        showToast('更多操作 · 演示', {
          label: '复制路径',
          run: () => {
            navigator.clipboard?.writeText(`${settings.workspacePath}/${state.route.slug}.org`).catch(() => {});
            showToast('路径已复制。');
          },
        });
        return true;
      case 'toggle-chat':
        toggleChat();
        return true;
      case 'canvas-node':
        state.selectedCanvasNode = id;
        render();
        return true;
      case 'canvas-locate': {
        const referenceId = Number(id?.replace('ref-', ''));
        const reference = D.references.find((item) => item.id === referenceId);
        state.selectedRefId = referenceId;
        state.focusRefId = referenceId;
        state.focusParagraphId = reference?.paragraphId ?? null;
        navigateRoute('doc', { slug: state.route.slug, view: 'body' });
        return true;
      }
      case 'canvas-remove':
        showToast('画布移除只在原型里演示，不会改动引用。');
        return true;
      case 'dismiss-context':
        state.docContextArrival = null;
        render();
        return true;
      case 'dismiss-continue':
        settings.dismissedContinue = true;
        persistSettings();
        render();
        showToast('已收起。不会写入任何东西。', {
          label: '撤销',
          run: () => {
            settings.dismissedContinue = false;
            persistSettings();
            render();
          },
        });
        return true;
      case 'dismiss-observation':
        showToast('先不处理，不会创建任何东西。');
        return true;
      case 'toggle-direction':
        settings.direction = settings.direction === 'bottom' ? 'top' : 'bottom';
        state.scrollRecordBottom = true;
        persistSettings();
        render();
        showToast(settings.direction === 'bottom' ? '最新在下 · 输入框在底部' : '最新在上 · 输入框在顶部');
        return true;
      case 'filter-records':
        setRecordFilter(element.dataset.filter);
        return true;
      case 'filter-toggle': {
        const row = $('.record-filter-row');
        if (row) {
          row.classList.add('flash');
          row.querySelector('button')?.focus();
          window.setTimeout(() => row.classList.remove('flash'), 1200);
        }
        return true;
      }
      case 'open-candidate': {
        const candidate = D.candidates.find((item) => item.id === id);
        if (candidate) openDoc(candidate.targetDoc);
        return true;
      }
      case 'dismiss-candidate':
        if (!settings.dismissedCandidates.includes(id)) {
          settings.dismissedCandidates.push(id);
          persistSettings();
        }
        render();
        showToast('这次先不看。', {
          label: '撤销',
          run: () => {
            settings.dismissedCandidates = settings.dismissedCandidates.filter((item) => item !== id);
            persistSettings();
            render();
          },
        });
        return true;
      case 'task-filter':
        navigateRoute('tasks', { list: element.dataset.list });
        return true;
      case 'task-complete':
        toggleTask(id);
        return true;
      case 'task-start':
        startTaskTimer(id);
        return true;
      case 'task-stop':
        stopTaskTimer();
        return true;
      case 'select-task':
        state.selectedTaskId = id;
        render();
        return true;
      case 'add-task':
        state.addTaskOpen = true;
        render();
        window.requestAnimationFrame(() => $('#newTaskTitle')?.focus());
        return true;
      case 'add-task-save':
        createTask($('#newTaskTitle')?.value ?? '');
        return true;
      case 'toggle-done':
        state.showDone = !state.showDone;
        settings.showDone = state.showDone;
        persistSettings();
        render();
        return true;
      case 'review-view-time':
        navigateRoute('reviewTime', { month: state.reviewMonth, day: state.reviewDay });
        return true;
      case 'review-view-organise':
        navigateRoute('reviewOrganise');
        return true;
      case 'review-view-discover':
        navigateRoute('reviewDiscover');
        return true;
      case 'review-month-prev':
      case 'review-month-next': {
        const [year, month] = state.reviewMonth.split('-').map(Number);
        const next = new Date(year, month - 1 + (action === 'review-month-next' ? 1 : -1), 1);
        const key = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
        state.reviewMonth = key;
        state.reviewDay = `${key}-01`;
        navigateRoute('reviewTime', { month: key, day: state.reviewDay });
        return true;
      }
      case 'review-today':
        state.reviewMonth = D.today.slice(0, 7);
        state.reviewDay = D.today;
        navigateRoute('reviewTime', { month: state.reviewMonth, day: state.reviewDay });
        return true;
      case 'review-day':
        state.reviewDay = element.dataset.day;
        state.reviewMonth = element.dataset.day.slice(0, 7);
        navigateRoute('reviewTime', { month: state.reviewMonth, day: state.reviewDay });
        return true;
      case 'review-filter':
        settings.reviewFilters[element.dataset.filter] = !settings.reviewFilters[element.dataset.filter];
        persistSettings();
        render();
        return true;
      case 'review-plan':
      case 'review-calendar':
      case 'review-subscription':
        showToast('演示：外部计划与日程只读，不会写回日历。');
        return true;
      case 'open-record-day':
        navigateRoute('record');
        return true;
      case 'accept-proposal':
        acceptOrganiseProposal(id);
        return true;
      case 'dismiss-proposal':
        dismissProposal(id);
        return true;
      case 'toggle-unused':
        state.reviewShowUnused = !state.reviewShowUnused;
        render();
        return true;
      case 'discover-to-doc':
        state.docContextArrival = 'limited-energy';
        navigateRoute('doc', { slug: 'limited-energy', view: 'body' });
        return true;
      case 'ask-discovery':
        openCommand('这些记录里的注意力问题，最值得先写哪一段？');
        return true;
      case 'settings-section':
        navigateRoute('settings', { section: element.dataset.section });
        return true;
      case 'setting-choice':
        settings[element.dataset.key] = element.dataset.value;
        persistSettings();
        if (element.dataset.key === 'appearance') applyAppearance();
        render();
        return true;
      case 'setting-toggle':
        if (element.dataset.key === 'agent') {
          settings.agent = !settings.agent;
          persistSettings();
          render();
          showToast(settings.agent ? '本地 agent 已连接 · 演示。' : '本地 agent 已断开 · 搜索仍可用。');
        } else if (element.dataset.key === 'globalCapture') {
          settings.globalCapture = !(settings.globalCapture ?? true);
          persistSettings();
          render();
        }
        return true;
      case 'open-workspace':
        showToast('原型不会打开 Finder。正式版会在这里打开工作区文件夹。');
        return true;
      case 'rebuild-index':
        showToast('本地索引已重建 · 演示');
        return true;
      case 'clear-cache':
        showToast('缓存已清理 · 演示');
        return true;
      case 'relocate-file':
        showToast('演示：正式版会打开文件夹选择器。');
        return true;
      case 'copy-reference': {
        const reference = D.references.find((item) => item.id === Number(id));
        if (reference) {
          navigator.clipboard?.writeText(reference.quote).catch(() => {});
          showToast('引文已复制。');
        }
        return true;
      }
      case 'run-command': {
        const command = element.dataset.command;
        closeAllOverlays();
        if (command === 'settings') navigateRoute('settings', { section: 'startup' });
        else if (command === 'export') openExport(settings.lastDoc);
        else if (command === 'review') navigateRoute('reviewTime', { month: state.reviewMonth, day: state.reviewDay });
        else if (command === 'help') openHelp();
        return true;
      }
      case 'open-capture-shortcut':
        closeAllOverlays();
        openCapture();
        return true;
      case 'open-answer-source':
        closeAllOverlays();
        if (element.dataset.kind === 'record') {
          state.selectedRecordId = element.dataset.id;
          state.focusRecordId = element.dataset.id;
          navigateRoute('record');
        } else {
          openDoc(element.dataset.id);
        }
        return true;
      case 'chat-mode':
        setChatMode(element.dataset.mode);
        return true;
      case 'chat-suggest':
        state.chatDraft = element.dataset.text ?? '';
        renderChatDock();
        window.requestAnimationFrame(() => $('#chatInput')?.focus());
        return true;
      case 'chat-context-add':
        showToast('选中文稿里的文字，会自动加入上下文。');
        return true;
      case 'clear-capture-context':
        state.captureContext = null;
        $('#captureContext').hidden = true;
        return true;
      case 'close-mobile-actions':
        state.mobileActionsOpen = false;
        render();
        return true;
      default:
        return false;
    }
  };

  const closeDoc = (slug) => {
    const index = settings.openDocs.indexOf(slug);
    if (index < 0) return;
    settings.openDocs.splice(index, 1);
    settings.closedDocs.push(slug);
    settings.closedDocs = settings.closedDocs.slice(-8);
    persistSettings();
    if (state.route.name === 'doc' && state.route.slug === slug) {
      const next = settings.openDocs[Math.max(0, index - 1)] ?? settings.openDocs[0];
      if (next) navigateRoute('doc', { slug: next, view: 'body' });
      else navigateRoute('docs');
    } else {
      render();
    }
  };

  const reopenDoc = (slug = null) => {
    const target = slug ?? settings.closedDocs[settings.closedDocs.length - 1];
    if (!target || !X.docBySlug(target)) {
      showToast('没有可以重开的文稿。');
      return;
    }
    settings.closedDocs = settings.closedDocs.filter((item) => item !== target);
    openDoc(target, state.docViews[target] ?? 'body');
  };

  document.addEventListener('click', handleClick);

  document.addEventListener('dblclick', (event) => {
    if (event.target.closest('button, a, input, textarea')) return;
    const moment = event.target.closest('.moment[data-record-id]');
    if (moment) {
      event.preventDefault();
      startRecordEdit(moment.dataset.recordId);
      return;
    }
    const paragraph = event.target.closest('.doc-article p[data-paragraph-id]');
    if (paragraph) {
      event.preventDefault();
      startParagraphEdit(paragraph.dataset.paragraphId);
    }
  });

  document.addEventListener('keydown', handleGlobalKeydown);

  const commandInput = $('#commandInput');
  commandInput.addEventListener('input', () => updateCommand(commandInput.value));
  commandInput.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = $('#commandResults .command-row');
      if (first) first.click();
    }
  });

  const paletteInput = $('#paletteInput');
  paletteInput.addEventListener('input', () => {
    state.paletteQuery = paletteInput.value;
    renderPalette(paletteInput.value);
  });
  paletteInput.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = $('#paletteResults .palette-row');
      if (first) first.click();
    }
  });

  const captureInput = $('#captureInput');
  captureInput.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submitCapture();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (captureInput.value.trim()) {
        submitCapture();
        closeAllOverlays();
      } else {
        closeAllOverlays();
      }
    }
  });

  document.addEventListener('change', (event) => {
    const field = event.target.closest('[data-shortcut]');
    if (!field) return;
    const value = normalizeShortcut(field.value);
    if (!value) {
      showToast('快捷键不能为空。');
      field.value = field.dataset.shortcut === 'blank' ? settings.captureBlank : settings.captureSelection;
      return;
    }
    field.value = value;
    if (field.dataset.shortcut === 'blank') settings.captureBlank = value;
    else settings.captureSelection = value;
    const conflict = normalizeShortcut(settings.captureBlank) === normalizeShortcut(settings.captureSelection);
    persistSettings();
    showToast(conflict ? '两个采集键相同，会互相覆盖。' : '快捷键已更新。');
  });

  screenRoot.addEventListener('scroll', () => {
    if (state.route.name !== 'record') return;
    syncRecordStickyTitle();
    syncComposerFloat();
  }, { passive: true });

  /* A thumb is a hint that the surface is moving, not permanent furniture. A
   * capture-phase listener covers every scrollport the renderer creates,
   * including the ones replaced on each route change. */
  const SCROLLPORTS = '.content-scroll, .chat-log, .ref-list, .record-context, .docs-margin, .tasks-margin, .command-results, .palette-results';
  const scrollTimers = new WeakMap();
  document.addEventListener('scroll', (event) => {
    const node = event.target;
    if (!(node instanceof Element) || !node.matches(SCROLLPORTS)) return;
    node.dataset.scrolling = 'true';
    window.clearTimeout(scrollTimers.get(node));
    scrollTimers.set(node, window.setTimeout(() => {
      delete node.dataset.scrolling;
    }, 700));
  }, true);

  const appearanceQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const onAppearanceChange = () => {
    if (settings.appearance === 'system') applyAppearance();
  };
  if (appearanceQuery.addEventListener) appearanceQuery.addEventListener('change', onAppearanceChange);
  else appearanceQuery.addListener(onAppearanceChange);

  window.addEventListener('hashchange', render);

  let commentResizeFrame = 0;
  window.addEventListener('resize', () => {
    if (state.route?.name !== 'doc') return;
    window.cancelAnimationFrame(commentResizeFrame);
    commentResizeFrame = window.requestAnimationFrame(layoutDocComments);
  });

  if (!window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${defaultHash()}`);
  }

  const validation = X.validateDataset();
  if (!validation.ok) {
    console.warn('OrgDown prototype data check:', validation.errors.join('; '));
  }

  window.OrgDownPrototype = {
    state,
    settings,
    data: D,
    derive: X,
    navigate,
    render,
    openCapture,
    openCommand,
    openExport,
    openHelp,
    openPalette,
    setScenario(name) {
      state.forcedScenario = name || '';
      if (name === 'agent-off') settings.agent = false;
      render();
    },
    clearScenario() {
      state.forcedScenario = '';
      render();
    },
  };

  render();
})();
