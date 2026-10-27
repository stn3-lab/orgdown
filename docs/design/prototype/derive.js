/*
 * Derived views over the prototype data.
 *
 * Every count shown in the interface comes from here. The functions are pure
 * reads over window.ORGDOWN_DATA, so a screen never invents a total or a
 * relationship that the dataset cannot support.
 */
(function () {
  'use strict';

  const D = window.ORGDOWN_DATA;
  const DAY = 24 * 60 * 60 * 1000;

  const pad = (value) => String(value).padStart(2, '0');

  const toDate = (value) => {
    if (value instanceof Date) return new Date(value.getTime());
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [year, month, day] = value.split('-').map(Number);
      return new Date(year, month - 1, day);
    }
    return new Date(value);
  };

  const dateKey = (value) => {
    const date = toDate(value);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  };

  const addDays = (value, days) => {
    const date = toDate(value);
    date.setDate(date.getDate() + days);
    return date;
  };

  const startOfDay = (value) => {
    const date = toDate(value);
    date.setHours(0, 0, 0, 0);
    return date;
  };

  const startOfWeek = (value) => {
    const date = startOfDay(value);
    const day = date.getDay();
    const offset = day === 0 ? -6 : 1 - day;
    return addDays(date, offset);
  };

  const endOfWeek = (value) => addDays(startOfWeek(value), 6);

  const isSameDay = (left, right) => dateKey(left) === dateKey(right);

  const formatDate = (value) => {
    const date = toDate(value);
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日 · 周${'日一二三四五六'[date.getDay()]}`;
  };

  const formatDateNumeric = (value) => {
    const date = toDate(value);
    return `${date.getMonth() + 1}.${date.getDate()}`;
  };

  const formatMonth = (value) => {
    const date = toDate(value);
    return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`;
  };

  const formatWeekRange = (value) => {
    const start = startOfWeek(value);
    const end = endOfWeek(value);
    return `${formatDateNumeric(start)} — ${formatDateNumeric(end)}`;
  };

  const formatTime = (value) => {
    const date = toDate(value);
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  const formatRelative = (value) => {
    const date = toDate(value);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    if (diff < 0) return formatDate(date);
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return '刚刚';
    if (minutes < 60) return `${minutes} 分钟前`;
    const hours = Math.floor(minutes / 60);
    if (isSameDay(date, now)) return `今天 ${formatTime(date)}`;
    if (isSameDay(date, addDays(now, -1))) return `昨天 ${formatTime(date)}`;
    if (hours < 24 * 7) return `${Math.floor(hours / 24)} 天前`;
    return formatDate(date);
  };

  const formatMinutes = (minutes) => {
    const safe = Math.max(0, Math.round(minutes));
    const hours = Math.floor(safe / 60);
    const rest = safe % 60;
    if (hours === 0) return `${rest}m`;
    if (rest === 0) return `${hours}h`;
    return `${hours}h${pad(rest)}`;
  };

  const formatMinutesLong = (minutes) => {
    const safe = Math.max(0, Math.round(minutes));
    const hours = Math.floor(safe / 60);
    const rest = safe % 60;
    if (hours === 0) return `${rest} 分钟`;
    if (rest === 0) return `${hours} 小时`;
    return `${hours} 小时 ${rest} 分钟`;
  };

  const recordsSorted = (direction = 'asc') => {
    const list = [...D.records].sort((left, right) => toDate(left.at) - toDate(right.at));
    return direction === 'desc' ? list.reverse() : list;
  };

  const recordsOn = (date) => D.records
    .filter((record) => isSameDay(record.at, date))
    .sort((left, right) => toDate(left.at) - toDate(right.at));

  const recordsInWeek = (date) => {
    const start = startOfWeek(date).getTime();
    const end = addDays(start, 7).getTime();
    return D.records.filter((record) => {
      const at = toDate(record.at).getTime();
      return at >= start && at < end;
    });
  };

  const recordById = (id) => D.records.find((record) => record.id === id) ?? null;

  const docBySlug = (slug) => D.documents.find((doc) => doc.slug === slug) ?? null;

  const documentsSorted = () => [...D.documents].sort((left, right) => (
    toDate(right.updatedAt) - toDate(left.updatedAt)
  ));

  const referencesFor = (slug) => D.references.filter((reference) => reference.docSlug === slug);

  const placedReferences = (slug) => referencesFor(slug).filter((reference) => reference.placed);

  const unplacedReferences = (slug) => referencesFor(slug).filter((reference) => !reference.placed);

  const referenceTypeLabel = (reference) => (
    reference.type === 'external' ? '外部资料' : '我的随记'
  );

  const referenceById = (reference) => (reference.type === 'record'
    ? recordById(reference.recordId)
    : null);

  const referenceGroups = (slug) => {
    const references = referencesFor(slug);
    return [
      { id: 'all', label: '全部', count: references.length },
      { id: 'external', label: '外部资料', count: references.filter((item) => item.type === 'external').length },
      { id: 'record', label: '我的随记', count: references.filter((item) => item.type === 'record').length },
      { id: 'unplaced', label: '未解决', count: references.filter((item) => !item.placed).length },
    ];
  };

  const tasksFor = (list) => {
    if (list === 'all') return [...D.tasks];
    return D.tasks.filter((task) => task.list === list);
  };

  const taskBuckets = () => ({
    today: D.tasks.filter((task) => task.list === 'today' && !task.done),
    planned: D.tasks.filter((task) => task.list === 'planned' && !task.done),
    waiting: D.tasks.filter((task) => task.list === 'waiting' && !task.done),
    done: D.tasks.filter((task) => task.done),
    all: D.tasks,
  });

  const focusTask = () => D.tasks.find((task) => task.focus && !task.done)
    ?? D.tasks.find((task) => task.list === 'today' && !task.done)
    ?? null;

  const tasksDueOn = (date) => D.tasks.filter((task) => (
    task.due === dateKey(date) && !task.done
  ));

  const timeEntriesOn = (date) => D.timeEntries.filter((entry) => entry.date === dateKey(date));

  const timeTotals = (date) => {
    const start = startOfWeek(date).getTime();
    const end = addDays(start, 7).getTime();
    const entries = D.timeEntries.filter((entry) => {
      const at = toDate(entry.date).getTime();
      return at >= start && at < end;
    });
    return entries.reduce((totals, entry) => {
      if (entry.kind === 'deep') totals.deep += entry.minutes;
      if (entry.kind === 'meeting') totals.meeting += entry.minutes;
      if (entry.kind === 'misc') totals.misc += entry.minutes;
      totals.total += entry.minutes;
      return totals;
    }, { deep: 0, meeting: 0, misc: 0, total: 0 });
  };

  const focusWindowsFor = (date) => D.focusWindows.filter((window) => window.date === dateKey(date));

  const focusWindowsInWeek = (date) => D.focusWindows.filter((window) => {
    const start = startOfWeek(date).getTime();
    const end = addDays(start, 7).getTime();
    const at = toDate(window.date).getTime();
    return at >= start && at < end;
  });

  const promisesInWeek = (date) => {
    const start = startOfWeek(date).getTime();
    const end = addDays(start, 7).getTime();
    return D.tasks.filter((task) => {
      const due = toDate(task.due).getTime();
      return due >= start && due < end;
    });
  };

  const weekStats = (date) => {
    const promises = promisesInWeek(date);
    const done = promises.filter((task) => task.done).length;
    const totals = timeTotals(date);
    return {
      records: recordsInWeek(date).length,
      deep: totals.deep,
      meeting: totals.meeting,
      misc: totals.misc,
      total: totals.total,
      promisesDone: done,
      promisesTotal: promises.length,
      windows: focusWindowsInWeek(date),
      range: formatWeekRange(date),
    };
  };

  const calendarEventsFor = (date, filters = {}) => {
    const key = dateKey(date);
    const events = [];
    const add = (event) => {
      if (filters[event.type] !== false) events.push(event);
    };

    if (filters.plan !== false) {
      D.timeEntries
        .filter((entry) => entry.date === key && entry.kind === 'plan')
        .forEach((entry) => add({
          id: entry.id,
          type: 'plan',
          start: entry.start,
          title: entry.label,
          meta: `${formatMinutesLong(entry.minutes)} · 计划`,
          action: 'review-plan',
        }));
    }

    if (filters.calendar !== false) {
      D.calendarEvents
        .filter((event) => event.date === key)
        .forEach((event) => add({
          id: event.id,
          type: 'calendar',
          start: event.start,
          end: event.end,
          title: event.title,
          meta: `${event.start}–${event.end} · ${event.source === 'team' ? '团队日历' : '个人日历'}`,
          action: 'review-calendar',
        }));
    }

    if (filters.deadline !== false) {
      tasksDueOn(date).forEach((task) => add({
        id: task.id,
        type: 'deadline',
        title: task.title,
        meta: task.dueLabel === '今天' ? '今天到期' : `${task.dueLabel} 到期`,
        action: 'open-task',
        taskId: task.id,
      }));
    }

    if (filters.record !== false) {
      const count = recordsOn(date).length;
      if (count > 0) {
        add({
          id: `records-${key}`,
          type: 'record',
          title: `${count} 条随记`,
          meta: '记录',
          action: 'open-record-day',
          count,
        });
      }
    }

    if (filters.subscription !== false) {
      D.calendarSubscriptions.forEach((subscription) => {
        const count = D.calendarEvents.filter((event) => (
          event.date === key && event.source === subscription.id.replace('cal-', '')
        )).length;
        if (count > 0) {
          add({
            id: `sub-${subscription.id}-${key}`,
            type: 'subscription',
            title: subscription.name,
            meta: `${count} 个日程`,
            action: 'review-subscription',
          });
        }
      });
    }

    return events.sort((left, right) => (left.start ?? '99:99').localeCompare(right.start ?? '99:99'));
  };

  const monthMatrix = (monthKey, selectedKey) => {
    const [year, month] = monthKey.split('-').map(Number);
    const first = new Date(year, month - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const start = addDays(first, -offset);
    const cells = [];
    for (let index = 0; index < 42; index += 1) {
      const date = addDays(start, index);
      const key = dateKey(date);
      cells.push({
        key,
        day: date.getDate(),
        inMonth: date.getMonth() === month - 1,
        isToday: key === D.today,
        isSelected: key === selectedKey,
        records: recordsOn(date).length,
        events: D.calendarEvents.filter((event) => event.date === key).length,
        planned: D.timeEntries.filter((entry) => entry.date === key && entry.kind === 'plan').length,
        due: tasksDueOn(date).length,
      });
    }
    return cells;
  };

  const evidenceFor = (items) => items
    .map((id) => recordById(id))
    .filter(Boolean)
    .sort((left, right) => toDate(left.at) - toDate(right.at));

  const proposalEvidence = (proposal) => evidenceFor(proposal.recordIds);

  const discoveryEvidence = (discovery) => evidenceFor(discovery.recordIds);

  const discoverySupport = (discovery) => evidenceFor(discovery.recordIds).length;

  const discoveryDays = (discovery) => new Set(
    evidenceFor(discovery.recordIds).map((record) => dateKey(record.at)),
  ).size;

  const candidateEvidence = (candidate) => evidenceFor(candidate.recordIds);

  const unusedRecords = () => {
    const referenced = new Set([
      ...D.references.filter((reference) => reference.type === 'record' && reference.recordId)
        .map((reference) => reference.recordId),
      ...D.tasks.map((task) => task.sourceRecordId).filter(Boolean),
      ...D.proposals.flatMap((proposal) => proposal.recordIds),
    ]);
    return recordsSorted('desc').filter((record) => !referenced.has(record.id));
  };

  const exportManifest = (slug) => {
    const doc = docBySlug(slug);
    if (!doc) return null;
    return {
      doc,
      files: [
        { label: `${doc.slug}.org`, detail: '正文与元数据' },
        { label: `${doc.slug}.md`, detail: 'Markdown 预览' },
        { label: `${doc.slug}.pdf`, detail: 'A4 · 由本机打印' },
      ],
      references: referencesFor(slug).length,
      words: doc.words,
    };
  };

  const recentDocuments = (limit = 5) => documentsSorted().slice(0, limit);

  const docSectionForParagraph = (doc, paragraphId) => doc.sections.find((section) => (
    section.paragraphs.some((paragraph) => paragraph.id === paragraphId)
  )) ?? null;

  const taskById = (id) => D.tasks.find((task) => task.id === id) ?? null;

  const validateDataset = () => {
    const errors = [];
    const recordIds = new Set(D.records.map((record) => record.id));
    const docSlugs = new Set(D.documents.map((doc) => doc.slug));

    D.references.forEach((reference) => {
      if (!docSlugs.has(reference.docSlug)) errors.push(`reference ${reference.id}: missing document`);
      if (reference.type === 'record' && !recordIds.has(reference.recordId)) {
        errors.push(`reference ${reference.id}: missing record`);
      }
    });

    D.tasks.forEach((task) => {
      if (task.sourceRecordId && !recordIds.has(task.sourceRecordId)) {
        errors.push(`task ${task.id}: missing record`);
      }
      if (task.docSlug && !docSlugs.has(task.docSlug)) errors.push(`task ${task.id}: missing document`);
    });

    D.proposals.forEach((proposal) => {
      if (proposal.recordIds.some((id) => !recordIds.has(id))) {
        errors.push(`proposal ${proposal.id}: missing evidence`);
      }
    });

    D.discoveries.forEach((discovery) => {
      if (discovery.recordIds.some((id) => !recordIds.has(id))) {
        errors.push(`discovery ${discovery.id}: missing evidence`);
      }
    });

    D.candidates.forEach((candidate) => {
      if (candidate.recordIds.some((id) => !recordIds.has(id))) {
        errors.push(`candidate ${candidate.id}: missing evidence`);
      }
    });

    const week = weekStats(D.today);
    if (week.records !== recordsInWeek(D.today).length) errors.push('week record count mismatch');
    if (week.promisesTotal !== promisesInWeek(D.today).length) errors.push('promise count mismatch');

    return { ok: errors.length === 0, errors };
  };

  window.OrgDownDerive = {
    DAY,
    dateKey,
    toDate,
    addDays,
    startOfDay,
    startOfWeek,
    endOfWeek,
    isSameDay,
    formatDate,
    formatDateNumeric,
    formatMonth,
    formatWeekRange,
    formatTime,
    formatRelative,
    formatMinutes,
    formatMinutesLong,
    recordsSorted,
    recordsOn,
    recordsInWeek,
    recordById,
    docBySlug,
    documentsSorted,
    referencesFor,
    placedReferences,
    unplacedReferences,
    referenceTypeLabel,
    referenceById,
    referenceGroups,
    tasksFor,
    taskBuckets,
    taskById,
    focusTask,
    tasksDueOn,
    timeEntriesOn,
    timeTotals,
    focusWindowsFor,
    focusWindowsInWeek,
    promisesInWeek,
    weekStats,
    calendarEventsFor,
    monthMatrix,
    proposalEvidence,
    discoveryEvidence,
    discoverySupport,
    discoveryDays,
    candidateEvidence,
    unusedRecords,
    exportManifest,
    recentDocuments,
    docSectionForParagraph,
    validateDataset,
  };
})();
