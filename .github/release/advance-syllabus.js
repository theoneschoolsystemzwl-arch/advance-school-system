/* Original TOSS SyllabusManager, recovered source 314ab0578055c14db5e7ff806beb1d7f61b8bb8d, App.js lines 5816–7784.
   Calendar, chapter distribution, monthly editor and A4 renderer retained; adapted to Advance school session data and owner permissions. */
(function(){
'use strict';
window.AdvanceSyllabusMount=function(host, session){
const R=window.__TOSS_VENDOR__.React, {createElement:h,useEffect,useMemo,useState}=R, _Fragment=R.Fragment;
const useRecords=(name)=>session.stores[name];
const readLocalAcademicSession=()=>session.stores.documents.academicSession;
const normalizeAcademicTerms=(v)=>v||[], normalizeAcademicVacations=(v)=>v||[], normalizeAcademicClasses=(v)=>v||[], normalizeSessionSchoolTimings=(v)=>v||{};
const defaultSubjectsForClass=()=>[];
const activeSchoolDisplayName=()=>session.schoolName;
const roleDashboardClassKey=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,'-');
const friendlyFirebaseError=e=>e?.message||String(e);
const TOSS_DOCUMENT_HARD_INK_V3_INLINE = `
.toss-hard-ink-v3{background:#fff!important;color:#05080c!important;opacity:1!important;filter:none!important;text-shadow:none!important;isolation:isolate!important;font-family:Arial,Helvetica,sans-serif!important}
.toss-hard-ink-v3 *{opacity:1!important;filter:none!important;text-shadow:none!important}
.toss-hard-ink-v3 :is(header,section,div,span,small,strong,b,p,h1,h2,h3,h4,h5,h6,footer,table,tbody,tr,td){color:#05080c!important;-webkit-text-fill-color:#05080c!important}
.toss-hard-ink-v3 thead th,.toss-hard-ink-v3 thead th *{background:#0b2746!important;color:#fff!important;-webkit-text-fill-color:#fff!important;opacity:1!important;font-weight:900!important}
.toss-hard-ink-v3 .subject-cell,.toss-hard-ink-v3 .subject-cell *,.toss-hard-ink-v3 td.subject,.toss-hard-ink-v3 td.subject *{color:#07182b!important;-webkit-text-fill-color:#07182b!important;font-weight:900!important}
.toss-hard-ink-v3 .syllabus-v4-a4-head h2{color:#07182b!important;-webkit-text-fill-color:#07182b!important;font-size:24px!important;font-weight:900!important}
.toss-hard-ink-v3 .syllabus-v4-a4-head strong{color:#111827!important;-webkit-text-fill-color:#111827!important;font-size:12px!important;font-weight:800!important}
.toss-hard-ink-v3 .syllabus-v4-a4-meta span{color:#111827!important;-webkit-text-fill-color:#111827!important;font-size:12px!important;font-weight:700!important}
.toss-hard-ink-v3 .syllabus-subject-two-line{color:#07182b!important;-webkit-text-fill-color:#07182b!important;font-size:var(--syllabus-fit-subject-font-size,12px)!important;font-weight:900!important}
.toss-hard-ink-v3 .syllabus-v4-cell-print{color:#05080c!important;-webkit-text-fill-color:#05080c!important;font-weight:650!important}
.toss-hard-ink-v3 .planner-date-sheet-preview-title strong{color:#05080c!important;-webkit-text-fill-color:#05080c!important;font-size:20px!important;font-weight:900!important}
.toss-hard-ink-v3 .planner-date-sheet-preview-title h3{color:#05080c!important;-webkit-text-fill-color:#05080c!important;font-size:21px!important;font-weight:900!important}
.toss-hard-ink-v3 .planner-date-sheet-preview-title small{color:#1f2937!important;-webkit-text-fill-color:#1f2937!important;font-size:10px!important;font-weight:700!important}
.toss-hard-ink-v3 .planner-date-sheet-preview-meta span{color:#1f2937!important;-webkit-text-fill-color:#1f2937!important;font-weight:900!important}
.toss-hard-ink-v3 .planner-date-sheet-preview-meta strong{color:#05080c!important;-webkit-text-fill-color:#05080c!important;font-size:10px!important;font-weight:800!important}
.toss-hard-ink-v3 table tbody td{color:#05080c!important;-webkit-text-fill-color:#05080c!important}
`;
const ACADEMIC_TERM_DEFINITIONS=[];
const ACADEMIC_HOLIDAY_TYPES=new Set(['governmentHoliday','winterHoliday','summerHoliday','schoolHoliday']);
const academicDateBlocked=(date,records,vacations)=>ACADEMIC_HOLIDAY_TYPES.has(records[date]?.type)||vacations.some(v=>v.startDate<=date&&date<=v.endDate);
const icon=(symbol)=>()=>h('span',{'aria-hidden':true},symbol);
const BookOpen=icon('▤'),CalendarDays=icon('▦'),CheckCircle2=icon('✓'),Plus=icon('+'),Printer=icon('▣'),RefreshCw=icon('↻'),Save=icon('✓'),Trash2=icon('×');
const PageHeader=({label,title,description})=>h('header',{className:'syllabus-heading'},h('small',null,label),h('h2',null,title),h('p',null,description));
function shiftAcademicDateKey(value, offsetDays) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + Number(offsetDays || 0)));
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}
// Exact saved calendar dates; use a five-day revision fallback only if not configured.
function syllabusFixedFiveDayTermRange(term) {
  const examStartDate=String(term?.examStartDate||''), examEndDate=String(term?.examEndDate||examStartDate);
  let revisionStartDate=String(term?.revisionStartDate||'')||(examStartDate?shiftAcademicDateKey(examStartDate,-5):'');
  let revisionEndDate=String(term?.revisionEndDate||'')||(revisionStartDate?(examStartDate?shiftAcademicDateKey(examStartDate,-1):shiftAcademicDateKey(revisionStartDate,4)):'');
  if(term?.startDate&&revisionStartDate&&revisionStartDate<term.startDate)revisionStartDate=term.startDate;
  if(examStartDate&&revisionEndDate>=examStartDate)revisionEndDate=shiftAcademicDateKey(examStartDate,-1);
  if(revisionEndDate&&revisionEndDate<revisionStartDate){revisionStartDate='';revisionEndDate='';}
  return {revisionStartDate,revisionEndDate,examStartDate,examEndDate};
}
function syllabusCompactDateRangeLabel(startValue, endValue, fallback = '') {
  const parts = (value) => {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const monthIndex = Number(match[2]) - 1;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (monthIndex < 0 || monthIndex > 11) return null;
    return { year: Number(match[1]), monthIndex, month: months[monthIndex], day: Number(match[3]) };
  };
  const start = parts(startValue);
  const end = parts(endValue);
  if (!start || !end) return fallback;
  const sameMonth = start.year === end.year && start.monthIndex === end.monthIndex;
  return sameMonth ? `${start.day} to ${end.day} ${end.month}` : `${start.day} ${start.month} to ${end.day} ${end.month}`;
}
// Fit dense text without changing the fixed row geometry.
function fitSyllabusCells(root) {
  root.querySelectorAll('.syllabus-v4-cell-print, .syllabus-print-cell').forEach(cell => {
    cell.style.removeProperty('font-size');
    const start = parseFloat(cell.ownerDocument.defaultView.getComputedStyle(cell).fontSize);
    if (!cell.clientHeight || !Number.isFinite(start)) return;
    let size = start;
    while (cell.scrollHeight > cell.clientHeight + 1 && size > 5) {
      size = Math.max(5, size - .5);
      cell.style.setProperty('font-size', size + 'px', 'important');
    }
  });
}
function SyllabusManager({ session }) {
  const syllabusStore = useRecords('documents', [], session);
  const studentsStore = useRecords('students', [], session);
  const booksStore = useRecords('books', [], session, {
    includeAllSessions: true
  });
  const sessionsStore = useRecords('sessions', [], session, {
    includeAllSessions: true
  });
  const academicSession = syllabusStore.academicSession || readLocalAcademicSession();
  const today = new Date().toISOString().slice(0, 10);
  const parseIso = (value) => {
    const date = new Date(`${String(value || '')}T00:00:00`);
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const isoKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const prettyDate = (value, withYear = true) => {
    const date = parseIso(value);
    if (!date) return '—';
    return date.toLocaleDateString('en-GB', withYear ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short' });
  };
  const maxDate = (...dates) => new Date(Math.max(...dates.filter(Boolean).map((date) => date.getTime())));
  const minDate = (...dates) => new Date(Math.min(...dates.filter(Boolean).map((date) => date.getTime())));
  const sessionRecord = useMemo(() => sessionsStore.records.find((row) => String(row.id || '') === String(academicSession.id || '')) || sessionsStore.records.find((row) => String(row.sessionName || row.name || '') === String(academicSession.name || '')) || null, [sessionsStore.records, academicSession.id, academicSession.name]);
  const termCount = Number(sessionRecord?.termStructure) || 3;
  const fallbackTerms = useMemo(() => {
    const year = Number(String(academicSession.name || academicSession.startDate || new Date().getFullYear()).match(/\d{4}/)?.[0] || new Date().getFullYear());
    const start = parseIso(academicSession.startDate) || new Date(year, 0, 1);
    const end = parseIso(academicSession.endDate) || new Date(year, 11, 31);
    const totalDays = Math.max(termCount, Math.floor((end.getTime() - start.getTime()) / 86400000) + 1);
    return Array.from({ length: termCount }, (_, index) => {
      const startOffset = Math.floor((totalDays * index) / termCount);
      const nextOffset = Math.floor((totalDays * (index + 1)) / termCount);
      const termStart = new Date(start);
      termStart.setDate(termStart.getDate() + startOffset);
      const termEnd = new Date(start);
      termEnd.setDate(termEnd.getDate() + Math.max(startOffset, nextOffset - 1));
      return {
        id: `term${index + 1}`,
        order: index + 1,
        label: `Term ${index + 1}`,
        shortLabel: `T${index + 1}`,
        color: ACADEMIC_TERM_DEFINITIONS[index]?.color || '#d8ad35',
        startDate: isoKey(termStart),
        endDate: isoKey(termEnd)
      };
    });
  }, [academicSession.startDate, academicSession.endDate, academicSession.name, termCount]);
  const terms = useMemo(() => {
    const configured = normalizeAcademicTerms(sessionRecord?.academicTerms, sessionRecord?.termStructure || termCount);
    return configured.length === termCount ? configured : fallbackTerms;
  }, [sessionRecord?.academicTerms, sessionRecord?.termStructure, termCount, fallbackTerms]);
  const calendarRecords = sessionRecord?.calendarRecords && typeof sessionRecord.calendarRecords === 'object' ? sessionRecord.calendarRecords : {};
  const academicVacations = useMemo(() => normalizeAcademicVacations(sessionRecord?.academicVacations), [sessionRecord?.academicVacations]);
  const sessionClasses = useMemo(() => normalizeAcademicClasses(sessionRecord?.academicClasses, sessionRecord?.classNames), [sessionRecord?.academicClasses, sessionRecord?.classNames]);
  const classes = sessionClasses.map(item => item.name);
  const [selectedClass, setSelectedClass] = useState(classes[0] || '');
  const [selectedTermId, setSelectedTermId] = useState(terms[0]?.id || 'term1');
  const [selectedPageKey, setSelectedPageKey] = useState('');
  const [monthlyPlans, setMonthlyPlans] = useState({});
  const [customSubjects, setCustomSubjects] = useState([]);
  const [selectedBook, setSelectedBook] = useState('');
  const [bookChapterPlans, setBookChapterPlans] = useState({});
  const [totalChaptersDraft, setTotalChaptersDraft] = useState('');
  const [publishedToParents, setPublishedToParents] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [editorTarget, setEditorTarget] = useState(null);
  const [editorDraft, setEditorDraft] = useState({
    chapterId: '',
    termId: '',
    chapterName: '',
    pageFrom: '',
    pageTo: '',
    exercisePageFrom: '',
    exercisePageTo: '',
    exerciseTitle: '',
    classwork: '',
    homework: '',
    notes: '',
    questions: ['']
  });
  const selectedClassItem = sessionClasses.find((item) => String(item.name || '').toLowerCase() === String(selectedClass || '').toLowerCase()) || null;
  const configuredSubjects = useMemo(() => {
    const configured = selectedClassItem ? sessionRecord?.academicClassSubjects?.[selectedClassItem.id]?.subjects : null;
    const baseSubjects = Array.isArray(configured) && configured.map((value) => String(value || '').trim()).filter(Boolean).length ? configured : defaultSubjectsForClass(selectedClass);
    return [...new Set(baseSubjects.map((value) => String(value || '').trim()).filter(Boolean))];
  }, [selectedClass, selectedClassItem?.id, sessionRecord?.academicClassSubjects]);
  const subjects = useMemo(() => configuredSubjects, [configuredSubjects.join('|')]);
  useEffect(() => {
    if (!subjects.includes(selectedBook)) setSelectedBook(subjects[0] || '');
  }, [subjects.join('|')]);
  const monthPages = useMemo(() => {
    const sessionStart = parseIso(academicSession.startDate) || parseIso(terms[0]?.startDate) || new Date(new Date().getFullYear(), 0, 1);
    const sessionEnd = parseIso(academicSession.endDate) || parseIso(terms[terms.length - 1]?.endDate) || new Date(sessionStart.getFullYear(), 11, 31);
    const pages = [];
    terms.forEach((term, termIndex) => {
      const rawTermStart = parseIso(term.startDate) || sessionStart;
      const rawTermEnd = parseIso(term.endDate) || sessionEnd;
      const termStart = maxDate(rawTermStart, sessionStart);
      const termEnd = minDate(rawTermEnd, sessionEnd);
      if (termStart > termEnd) return;
      const cursor = new Date(termStart.getFullYear(), termStart.getMonth(), 1);
      while (cursor <= termEnd) {
        const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
        const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
        const pageStart = maxDate(monthStart, termStart);
        const pageEnd = minDate(monthEnd, termEnd);
        if (pageStart <= pageEnd) {
          const monthKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
          const shortMonth = cursor.toLocaleDateString('en-GB', {
            month: 'short'
          });
          const monthLabel = cursor.toLocaleDateString('en-GB', {
            month: 'long',
            year: 'numeric'
          });
          const lastDay = monthEnd.getDate();
          const ranges = [
            [1, 8],
            [9, 15],
            [16, 23],
            [24, lastDay]
          ];
          const slots = ranges.map(([from, to], index) => {
            const slotStart = new Date(cursor.getFullYear(), cursor.getMonth(), from);
            const slotEnd = new Date(cursor.getFullYear(), cursor.getMonth(), to);
            const activeStart = maxDate(slotStart, pageStart);
            const activeEnd = minDate(slotEnd, pageEnd);
            const enabled = activeStart <= activeEnd;
            return {
              id: `slot${index + 1}`,
              standardLabel: `${from} to ${to} ${shortMonth}`,
              label: enabled ? `${activeStart.getDate()} to ${activeEnd.getDate()} ${shortMonth}` : 'Other Term',
              from,
              to,
              enabled,
              startDate: enabled ? isoKey(activeStart) : '',
              endDate: enabled ? isoKey(activeEnd) : ''
            };
          });
          pages.push({
            key: `${monthKey}-${term.id}`,
            monthKey,
            label: monthLabel,
            shortLabel: shortMonth,
            termId: term.id,
            termLabel: term.label,
            termOrder: Number(term.order || termIndex + 1),
            termColor: term.color || '#d8ad35',
            startDate: isoKey(pageStart),
            endDate: isoKey(pageEnd),
            isWholeMonth: pageStart.getDate() === 1 && pageEnd.getDate() === lastDay,
            slots
          });
        }
        cursor.setMonth(cursor.getMonth() + 1);
      }
    });
    return pages.sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)) || Number(a.termOrder) - Number(b.termOrder));
  }, [academicSession.startDate, academicSession.endDate, terms.map((term) => `${term.id}:${term.startDate}:${term.endDate}`).join('|')]);
  useEffect(() => {
    if (!classes.includes(selectedClass)) setSelectedClass(classes[0] || 'Play');
  }, [classes.join('|')]);
  useEffect(() => {
    if (!terms.some((term) => term.id === selectedTermId)) setSelectedTermId(terms[0]?.id || 'term1');
  }, [terms.map((term) => term.id).join('|')]);
  const termPages = useMemo(() => monthPages.filter((page) => page.termId === selectedTermId), [monthPages, selectedTermId]);
  useEffect(() => {
    if (!termPages.some((page) => page.key === selectedPageKey)) setSelectedPageKey(termPages[0]?.key || monthPages[0]?.key || '');
  }, [selectedTermId, termPages.map((page) => page.key).join('|')]);
  const planRows = useMemo(() => syllabusStore.records.filter((row) => String(row.recordType || '') === 'syllabusPlanner' && Number(row.planVersion || 0) >= 4 && String(row.designType || '').startsWith('monthlyClassA4')), [syllabusStore.records]);
  const activePlan = useMemo(() => planRows.find((row) => String(row.className || '') === String(selectedClass || '')) || null, [planRows, selectedClass]);
  useEffect(() => {
    setMonthlyPlans(activePlan?.monthlyPlans && typeof activePlan.monthlyPlans === 'object' ? activePlan.monthlyPlans : {});
    setCustomSubjects(Array.isArray(activePlan?.customSubjects) ? activePlan.customSubjects.map((value) => String(value || '').trim()).filter(Boolean) : []);
    setBookChapterPlans(activePlan?.bookChapterPlans && typeof activePlan.bookChapterPlans === 'object' ? activePlan.bookChapterPlans : {});
    setPublishedToParents(false);
    setMessage('');
    setEditorTarget(null);
  }, [activePlan?.id, selectedClass]);
  const activePage = monthPages.find((page) => page.key === selectedPageKey) ||
    termPages[0] ||
    monthPages[0] || {
      key: '',
      monthKey: '',
      label: 'Month',
      shortLabel: '',
      termId: selectedTermId,
      termLabel: 'Term',
      startDate: today,
      endDate: today,
      slots: []
    };
  const activeTerm = terms.find((term) => term.id === selectedTermId) || terms[0] || null;
  const nextTerm = terms.find((term) => Number(term.order || 0) === Number(activeTerm?.order || 0) + 1) || null;
  const calendarBoxPlan = useMemo(() => {
    const rows = [];
    const dateKeys = (startValue, endValue) => {
      const start = parseIso(startValue);
      const end = parseIso(endValue);
      if (!start || !end || end < start) return [];
      const output = [];
      const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      while (cursor <= end) {
        output.push(isoKey(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
      return output;
    };
    monthPages.forEach((page) => {
      const term = terms.find((item) => item.id === page.termId) || null;
      page.slots.forEach((slot, slotIndex) => {
        if (!slot.enabled) {
          rows.push({
            key: `${page.key}:${slotIndex}`,
            pageKey: page.key,
            slotIndex,
            termId: page.termId,
            type: 'outside',
            label: 'Other Term',
            reason: 'Outside selected Term dates',
            studyDayCount: 0
          });
          return;
        }
        const keys = dateKeys(slot.startDate, slot.endDate);
        const range=syllabusFixedFiveDayTermRange(term);
        const within=(key,start,end)=>Boolean(start&&end&&key>=start&&key<=end);
        const reservedDates=[],studyKeys=[];
        for(const key of keys){
          const record=calendarRecords[key], recordType=record?.type;
          let type='',title='';
          if(within(key,range.examStartDate,range.examEndDate)||recordType==='examination'){type='exam';title=record?.title||'Examination';}
          else if(within(key,range.revisionStartDate,range.revisionEndDate)){type='revision';title='Revision';}
          else if(recordType==='resultDay'||recordType==='fridayTest'){type='holiday';title=record.title;}
          else if(academicDateBlocked(key,calendarRecords,academicVacations)){type='holiday';title=record?.title||academicVacations.find(v=>within(key,v.startDate,v.endDate))?.label||'Holiday';}
          else if(parseIso(key)?.getDay()===0){type='holiday';title='Sunday';}
          if(type)reservedDates.push({date:key,type,title});else studyKeys.push(key);
        }
        const reserved=reservedDates.find(d=>d.type==='exam')||reservedDates.find(d=>d.type==='revision')||reservedDates[0];
        const type=studyKeys.length?'study':reserved?.type||'holiday';
        const label=type==='study'?'Study':type==='exam'?`${term?.label||'Term'} Examination`:type==='revision'?`${term?.label||'Term'} Revision`:reserved?.title||'No Study';
        const groups={};
        for(const r of reservedDates)if(r.title!=='Sunday')(groups[r.title]||=[]).push(r.date.slice(8));
        const detail=Object.entries(groups).map(([title,ds])=>`${title}: ${ds.join(', ')}`).join(' · ');
        const reason=`${studyKeys.length} study day(s)${detail?' · '+detail:''}`;
        const displayLabel=slot.label;
        rows.push({
          key: `${page.key}:${slotIndex}`,
          pageKey: page.key,
          slotIndex,
          termId: page.termId,
          type,
          label,
          reason,
          studyDayCount: studyKeys.length,
          studyDates:studyKeys,reservedDates,
          startDate: slot.startDate,
          endDate: slot.endDate,
          displayLabel
        });
      });
    });
    return rows;
  }, [monthPages, terms, calendarRecords, academicVacations]);
  const calendarBoxMap = useMemo(() => new Map(calendarBoxPlan.map((item) => [item.key, item])), [calendarBoxPlan]);
  const boxStatusAt = (page, slotIndex) =>
    calendarBoxMap.get(`${page.key}:${slotIndex}`) || {
      type: page.slots?.[slotIndex]?.enabled ? 'study' : 'outside',
      label: page.slots?.[slotIndex]?.enabled ? 'Study' : 'Other Term',
      reason: ''
    };
  const yearBoxStats = useMemo(
    () =>
      calendarBoxPlan.reduce(
        (stats, item) => {
          if (item.type === 'outside') return stats;
          stats.total += 1;
          stats[item.type] = Number(stats[item.type] || 0) + 1;
          stats.studyDays=(stats.studyDays||0)+item.studyDayCount;
          for(const d of item.reservedDates||[])stats[d.type+'Days']=(stats[d.type+'Days']||0)+1;
          return stats;
        },
        { total: 0, study: 0, revision: 0, exam: 0, holiday: 0 }
      ),
    [calendarBoxPlan]
  );
  const termBoxStats = useMemo(
    () =>
      terms.map((term) => {
        const stats = calendarBoxPlan.reduce(
          (result, item) => {
            if (item.termId !== term.id || item.type === 'outside') return result;
            result.total += 1;
            result[item.type] = Number(result[item.type] || 0) + 1;
            result.studyDays=(result.studyDays||0)+item.studyDayCount;
            for(const d of item.reservedDates||[])result[d.type+'Days']=(result[d.type+'Days']||0)+1;
            return result;
          },
          { total: 0, study: 0, revision: 0, exam: 0, holiday: 0 }
        );
        return {
          ...stats,
          id: term.id,
          label: term.label,
          startDate: term.startDate,
          endDate: term.endDate,
          color: term.color || '#d8ad35'
        };
      }),
    [calendarBoxPlan, terms]
  );
  const emptyEntry = () => ({
    chapterId: '',
    termId: '',
    chapterName: '',
    pageFrom: '',
    pageTo: '',
    exercisePageFrom: '',
    exercisePageTo: '',
    exerciseTitle: '',
    classwork: '',
    homework: '',
    notes: '',
    questions: ['']
  });
  const normalizeEntry = (raw) => {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return {
        chapterId: String(raw.chapterId || ''),
        termId: String(raw.termId || ''),
        chapterName: String(raw.chapterName || raw.chapter || raw.title || ''),
        pageFrom: String(raw.pageFrom || raw.lessonPageFrom || ''),
        pageTo: String(raw.pageTo || raw.lessonPageTo || ''),
        exercisePageFrom: String(raw.exercisePageFrom || ''),
        exercisePageTo: String(raw.exercisePageTo || ''),
        exerciseTitle: String(raw.exerciseTitle || raw.exercise || ''),
        classwork: String(raw.classwork || raw.topic || raw.objective || ''),
        homework: String(raw.homework || ''),
        notes: String(raw.notes || ''),
        questions: Array.isArray(raw.questions) && raw.questions.length ? raw.questions.map((value) => String(value || '')) : ['']
      };
    }
    const text = String(raw || '').trim();
    if (!text) return emptyEntry();
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    return {
      ...emptyEntry(),
      chapterName: lines[0] || '',
      classwork: lines.slice(1).join('\n')
    };
  };
  const rawEntryAt = (page, subject, slotIndex) => {
    const direct = monthlyPlans?.[page.key]?.[subject]?.[slotIndex];
    if (direct !== undefined) return direct;
    if (page.isWholeMonth) return monthlyPlans?.[page.monthKey]?.[subject]?.[slotIndex];
    return undefined;
  };
  const entryAt = (page, subject, slotIndex) => normalizeEntry(rawEntryAt(page, subject, slotIndex));
  const entryHasContent = (entry) => Boolean(entry.chapterName || entry.pageFrom || entry.pageTo || entry.exercisePageFrom || entry.exercisePageTo || entry.exerciseTitle || entry.classwork || entry.homework || entry.notes || entry.questions.some((value) => String(value || '').trim()));
  const displayEntryAt = (page, subject, slotIndex) => {
    const status = boxStatusAt(page, slotIndex);
    if (status.type === 'exam')
      return {
        chapterName: status.label,
        pageFrom: '',
        pageTo: '',
        classwork: 'Examination period — no new chapter data.',
        homework: '',
        notes: status.reason,
        questions: []
      };
    if (status.type === 'revision') {
      const chapterRows = normalizeBookChapterPlan(subject).chapters.filter((chapter) => chapter.termId === page.termId);
      const chapterLabel = chapterRows.length ? chapterRows.map((chapter) => chapter.name).join(', ') : 'all completed chapters';
      return {
        chapterId: '',
        termId: page.termId,
        chapterName: status.label,
        pageFrom: '',
        pageTo: '',
        exercisePageFrom: '',
        exercisePageTo: '',
        exerciseTitle: 'Revision',
        classwork: `Revise ${chapterLabel}.`,
        homework: 'Revise lesson pages, exercise pages and important questions.',
        notes: status.reason,
        questions: []
      };
    }
    if (status.type === 'holiday')
      return {
        chapterName: status.label,
        pageFrom: '',
        pageTo: '',
        classwork: 'Holiday / Vacation — no syllabus chapter assigned.',
        homework: '',
        notes: status.reason,
        questions: []
      };
    if (status.type === 'outside')
      return {
        chapterName: 'OTHER TERM',
        pageFrom: '',
        pageTo: '',
        classwork: '',
        homework: '',
        notes: '',
        questions: []
      };
    return entryAt(page, subject, slotIndex);
  };
  const autoTermIdForChapter = (chapterIndex, chapterTotal) => {
    if (!terms.length) return 'term1';
    const capacities = terms.map(term=>calendarBoxPlan.filter(box=>box.termId===term.id).reduce((sum,box)=>sum+box.studyDayCount,0));
    const totalCapacity = capacities.reduce((sum, value) => sum + value, 0);
    if (!totalCapacity) return terms[Math.min(terms.length - 1, Math.floor((chapterIndex * terms.length) / Math.max(1, chapterTotal)))]?.id || terms[0].id;
    const target = ((chapterIndex + 0.5) / Math.max(1, chapterTotal)) * totalCapacity;
    let cumulative = 0;
    for (let index = 0; index < terms.length; index += 1) {
      cumulative += capacities[index];
      if (capacities[index]>0 && (target <= cumulative || index === terms.length - 1)) return terms[index].id;
    }
    return terms[terms.length - 1].id;
  };
  const normalizeBookChapterPlan = (bookName, planSource = bookChapterPlans) => {
    const saved = planSource?.[bookName] && typeof planSource[bookName] === 'object' ? planSource[bookName] : {};
    const source = Array.isArray(saved.chapters) ? saved.chapters : [];
    const savedCount = Number(saved.totalChapters || source.length || 0);
    const count = Math.max(0, Math.min(200, Number.isFinite(savedCount) ? savedCount : source.length));
    const chapters = Array.from({ length: count }, (_, index) => {
      const row = source[index] || {};
      const savedTermId = String(row.termId || '');
      return {
        id: String(row.id || `chapter-${index + 1}`),
        number: index + 1,
        termId: terms.some((term) => term.id === savedTermId) ? savedTermId : autoTermIdForChapter(index, count),
        name: String(row.name || row.chapterName || `Chapter ${index + 1}`),
        lessonPageFrom: String(row.lessonPageFrom || row.pageFrom || ''),
        lessonPageTo: String(row.lessonPageTo || row.pageTo || ''),
        exercisePageFrom: String(row.exercisePageFrom || ''),
        exercisePageTo: String(row.exercisePageTo || ''),
        exerciseTitle: String(row.exerciseTitle || row.exercise || 'Exercise'),
        questions: Array.isArray(row.questions)
          ? row.questions.map((value) => String(value || ''))
          : String(row.questions || '')
              .split(/\r?\n/)
              .filter(Boolean),
        notes: String(row.notes || '')
      };
    });
    return {
      totalChapters: chapters.length,
      chapters,
      lastDistributedAt: String(saved.lastDistributedAt || ''),
      studyBoxCount: Number(saved.studyBoxCount || 0)
    };
  };
  const selectedBookChapterPlan = normalizeBookChapterPlan(selectedBook);
  useEffect(() => {
    setTotalChaptersDraft(selectedBookChapterPlan.totalChapters ? String(selectedBookChapterPlan.totalChapters) : '');
  }, [selectedBook, selectedBookChapterPlan.totalChapters]);
  const applyTotalChapters = () => {
    if (!selectedBook) return setMessage('Error: Select a Class-linked Book first.');
    const requested = Math.floor(Number(totalChaptersDraft));
    if (!Number.isFinite(requested) || requested < 1 || requested > 200) return setMessage('Error: Total Chapters must be between 1 and 200.');
    const currentPlan = normalizeBookChapterPlan(selectedBook);
    if (requested < currentPlan.chapters.length && !window.confirm(`Reduce ${selectedBook} from ${currentPlan.chapters.length} to ${requested} chapters? Extra Chapter Details will be removed; existing monthly syllabus boxes remain safe.`)) return;
    const chapters = Array.from({ length: requested }, (_, index) => {
      const existing = currentPlan.chapters[index];
      return existing
        ? { ...existing, number: index + 1 }
        : {
            id: `chapter-${Date.now()}-${index + 1}`,
            number: index + 1,
            termId: autoTermIdForChapter(index, requested),
            name: `Chapter ${index + 1}`,
            lessonPageFrom: '',
            lessonPageTo: '',
            exercisePageFrom: '',
            exercisePageTo: '',
            exerciseTitle: 'Exercise',
            questions: [],
            notes: ''
          };
    });
    setBookChapterPlans((current) => ({
      ...current,
      [selectedBook]: {
        ...normalizeBookChapterPlan(selectedBook, current),
        totalChapters: requested,
        chapters
      }
    }));
    setMessage(`${selectedBook}: ${requested} compact Chapter page cards created. Enter Lesson and Exercise page numbers, then Auto Divide Whole Year.`);
  };
  const updateChapterDetail = (chapterId, field, value) => {
    if (!selectedBook) return;
    setBookChapterPlans((current) => {
      const existing = normalizeBookChapterPlan(selectedBook, current);
      const chapters = existing.chapters.map((chapter) =>
        chapter.id === chapterId
          ? {
              ...chapter,
              [field]:
                field === 'questions'
                  ? String(value || '')
                      .split(/\r?\n/)
                      .map((row) => row.trim())
                      .filter(Boolean)
                  : String(value ?? '')
            }
          : chapter
      );
      return {
        ...current,
        [selectedBook]: {
          ...existing,
          chapters,
          totalChapters: chapters.length
        }
      };
    });
  };
  const chapterDraftFromLibrary = (chapter) => ({
    chapterId: String(chapter?.id || ''),
    termId: String(chapter?.termId || ''),
    chapterName: String(chapter?.name || ''),
    pageFrom: String(chapter?.lessonPageFrom || ''),
    pageTo: String(chapter?.lessonPageTo || ''),
    exercisePageFrom: String(chapter?.exercisePageFrom || ''),
    exercisePageTo: String(chapter?.exercisePageTo || ''),
    exerciseTitle: String(chapter?.exerciseTitle || 'Exercise'),
    classwork: '',
    homework: '',
    notes: String(chapter?.notes || ''),
    questions: Array.isArray(chapter?.questions) && chapter.questions.length ? chapter.questions.map((value) => String(value || '')) : ['']
  });
  const loadChapterIntoEditor = (chapter) => {
    if (!chapter || !selectedBook) return;
    const targetTermId = terms.some((term) => term.id === chapter.termId) ? chapter.termId : selectedTermId;
    const targetPage = monthPages.find((page) => page.termId === targetTermId && page.slots.some((slot, slotIndex) => slot.enabled && boxStatusAt(page, slotIndex).type === 'study')) || activePage;
    const firstStudySlot = targetPage.slots.findIndex((slot, slotIndex) => slot.enabled && boxStatusAt(targetPage, slotIndex).type === 'study');
    if (firstStudySlot < 0) return setMessage('Error: No Study box is available in this Chapter Term.');
    setSelectedTermId(targetTermId);
    setSelectedPageKey(targetPage.key);
    setEditorTarget({
      pageKey: targetPage.key,
      subject: selectedBook,
      slotIndex: firstStudySlot
    });
    setEditorDraft(chapterDraftFromLibrary(chapter));
    setMessage(`${chapter.name} loaded. Select the exact green Study box if needed, then Save Chapter & Place in Box.`);
  };
  const pageNumber = (value) => {
    const number = Math.floor(Number(value));
    return Number.isFinite(number) && number > 0 ? number : null;
  };
  const rangeSize = (fromValue, toValue) => {
    const from = pageNumber(fromValue);
    const to = pageNumber(toValue);
    return from && to && to >= from ? to - from + 1 : 0;
  };
  const splitPageRange = (fromValue, toValue, parts) => {
    const from = pageNumber(fromValue);
    const to = pageNumber(toValue);
    const count = Math.max(1, Number(parts || 1));
    if (!from || !to || to < from) return Array.from({ length: count }, () => ({ from: '', to: '' }));
    const length = to - from + 1;
    return Array.from({ length: count }, (_, index) => {
      const start = from + Math.floor((length * index) / count);
      const end = from + Math.floor((length * (index + 1)) / count) - 1;
      return { from: String(start), to: String(Math.max(start, end)) };
    });
  };
  const chapterHasExercise = (chapter) => Boolean(rangeSize(chapter.exercisePageFrom, chapter.exercisePageTo) || chapter.questions.some((value) => String(value || '').trim()) || String(chapter.exerciseTitle || '').trim());
  const chapterWorkWeight = (chapter) => Math.max(1, rangeSize(chapter.lessonPageFrom, chapter.lessonPageTo)) + Math.max(0, rangeSize(chapter.exercisePageFrom, chapter.exercisePageTo)) + Math.max(0, chapter.questions.filter((value) => String(value || '').trim()).length * 2);
  const chapterEntriesForBoxes = (chapter, boxCount, termLabel) => {
    const count = Math.max(1, Number(boxCount || 1));
    const hasExercise = chapterHasExercise(chapter);
    if (count === 1)
      return [
        {
          chapterId: chapter.id,
          termId: chapter.termId,
          chapterName: chapter.name,
          pageFrom: chapter.lessonPageFrom,
          pageTo: chapter.lessonPageTo,
          exercisePageFrom: chapter.exercisePageFrom,
          exercisePageTo: chapter.exercisePageTo,
          exerciseTitle: chapter.exerciseTitle,
          classwork: `Complete lesson${chapter.lessonPageFrom || chapter.lessonPageTo ? ` pages ${chapter.lessonPageFrom || '—'} to ${chapter.lessonPageTo || '—'}` : ''}${hasExercise ? ' and exercise' : ''}.`,
          homework: '',
          notes: `${termLabel} · Complete Chapter stays inside this Term.`,
          questions: chapter.questions.filter(Boolean)
        }
      ];
    let exerciseBoxes = hasExercise ? Math.min(count - 1, Math.max(1, Math.ceil(Math.max(1, rangeSize(chapter.exercisePageFrom, chapter.exercisePageTo)) / 4))) : 0;
    let lessonBoxes = Math.max(1, count - exerciseBoxes);
    if (lessonBoxes + exerciseBoxes < count) lessonBoxes += count - lessonBoxes - exerciseBoxes;
    const lessonRanges = splitPageRange(chapter.lessonPageFrom, chapter.lessonPageTo, lessonBoxes);
    const exerciseRanges = exerciseBoxes ? splitPageRange(chapter.exercisePageFrom, chapter.exercisePageTo, exerciseBoxes) : [];
    const lessonEntries = lessonRanges.map((range, index) => ({
      chapterId: chapter.id,
      termId: chapter.termId,
      chapterName: `${chapter.name} · Lesson${lessonBoxes > 1 ? ` ${index + 1}/${lessonBoxes}` : ''}`,
      pageFrom: range.from,
      pageTo: range.to,
      exercisePageFrom: '',
      exercisePageTo: '',
      exerciseTitle: '',
      classwork: range.from || range.to ? `Read and explain lesson pages ${range.from || '—'} to ${range.to || '—'}.` : 'Read, explain and complete the lesson.',
      homework: '',
      notes: `${termLabel} · Chapter lesson`,
      questions: []
    }));
    const cleanQuestions = chapter.questions.filter((value) => String(value || '').trim());
    const exerciseEntries = exerciseRanges.map((range, index) => {
      const questions = cleanQuestions.filter((_, questionIndex) => Math.floor((questionIndex * exerciseBoxes) / Math.max(1, cleanQuestions.length)) === index);
      return {
        chapterId: chapter.id,
        termId: chapter.termId,
        chapterName: `${chapter.name} · ${chapter.exerciseTitle || 'Exercise'}${exerciseBoxes > 1 ? ` ${index + 1}/${exerciseBoxes}` : ''}`,
        pageFrom: '',
        pageTo: '',
        exercisePageFrom: range.from,
        exercisePageTo: range.to,
        exerciseTitle: chapter.exerciseTitle || 'Exercise',
        classwork: range.from || range.to ? `Complete exercise pages ${range.from || '—'} to ${range.to || '—'}.` : 'Complete exercise and written questions.',
        homework: '',
        notes: `${termLabel} · Exercise after lesson`,
        questions
      };
    });
    return [...lessonEntries, ...exerciseEntries].slice(0, count);
  };
  const combinedChapterEntry = (chapters, termLabel) => ({
    chapterId: '',
    termId: chapters[0]?.termId || '',
    chapterName: chapters.map((chapter) => chapter.name).join(' / '),
    pageFrom: '',
    pageTo: '',
    exercisePageFrom: '',
    exercisePageTo: '',
    exerciseTitle: 'Combined lesson & exercise',
    classwork: chapters.map((chapter) => `${chapter.name}: Lesson pages ${chapter.lessonPageFrom || '—'}–${chapter.lessonPageTo || '—'}; Exercise pages ${chapter.exercisePageFrom || '—'}–${chapter.exercisePageTo || '—'}`).join('\n'),
    homework: '',
    notes: `${termLabel} · Complete Chapters compressed into one Study box without moving to another Term.`,
    questions: chapters.flatMap((chapter) => chapter.questions.filter((value) => String(value || '').trim()))
  });
  const autoDistributeSelectedBook = () => {
    if (!selectedBook) return setMessage('Error: Select a Book / Subject first.');
    const plan = normalizeBookChapterPlan(selectedBook);
    if (!plan.chapters.length) return setMessage('Error: Set Total Chapters and complete Chapter Details first.');
    const allStudyBoxes = calendarBoxPlan.filter((item) => item.type === 'study').sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
    if (!allStudyBoxes.length) return setMessage('Error: No Study boxes are available after applying Examination, Revision and Holiday dates.');
    if(plan.chapters.some(c=>!allStudyBoxes.some(b=>b.termId===c.termId)))return setMessage("Error: A chapter is assigned to a Term with no study days. Change its Term or correct the Calendar.");
    const entriesByBoxKey = new Map();
    const termSummary = [];
    terms.forEach((term) => {
      const boxes = allStudyBoxes.filter((box) => box.termId === term.id);
      const chapters = plan.chapters.filter((chapter, chapterIndex) => (chapter.termId || autoTermIdForChapter(chapterIndex, plan.chapters.length)) === term.id);
      if (!boxes.length || !chapters.length) {
        termSummary.push(`${term.label}: ${chapters.length} chapter(s)`);
        return;
      }
      if (boxes.length < chapters.length) {
        const groups = Array.from({ length: boxes.length }, () => []);
        chapters.forEach((chapter, index) => groups[Math.min(boxes.length - 1, Math.floor((index * boxes.length) / chapters.length))].push(chapter));
        groups.forEach((group, index) => entriesByBoxKey.set(boxes[index].key, combinedChapterEntry(group, term.label)));
      } else {
        const allocations = chapters.map(() => 1);
        let remaining = boxes.length - chapters.length;
        chapters.forEach((chapter, index) => {
          if (remaining > 0 && chapterHasExercise(chapter)) {
            allocations[index] += 1;
            remaining -= 1;
          }
        });
        const weights = chapters.map(chapterWorkWeight);
        while (remaining > 0) {
          let bestIndex = 0;
          let bestScore = -1;
          chapters.forEach((chapter, index) => {
            const score = weights[index] / Math.max(1, allocations[index]);
            if (score > bestScore) {
              bestScore = score;
              bestIndex = index;
            }
          });
          allocations[bestIndex] += 1;
          remaining -= 1;
        }
        const generated = chapters.flatMap((chapter, index) => chapterEntriesForBoxes(chapter, allocations[index], term.label));
        boxes.forEach((box, index) => entriesByBoxKey.set(box.key, generated[index] || combinedChapterEntry([chapters[chapters.length - 1]], term.label)));
      }
      termSummary.push(`${term.label}: ${chapters.length} chapter(s)`);
    });
    setMonthlyPlans((current) => {
      const next = { ...current };
      monthPages.forEach((page) => {
        const pageData = { ...(next[page.key] || {}) };
        pageData[selectedBook] = [null, null, null, null];
        next[page.key] = pageData;
      });
      allStudyBoxes.forEach((box) => {
        const entry = entriesByBoxKey.get(box.key);
        if (!entry) return;
        const pageData = { ...(next[box.pageKey] || {}) };
        const slots = Array.isArray(pageData[selectedBook]) ? [...pageData[selectedBook]] : [null, null, null, null];
        slots[box.slotIndex] = entry;
        pageData[selectedBook] = slots;
        next[box.pageKey] = pageData;
      });
      return next;
    });
    setBookChapterPlans((current) => ({
      ...current,
      [selectedBook]: {
        ...plan,
        totalChapters: plan.chapters.length,
        lastDistributedAt: new Date().toISOString(),
        studyBoxCount: allStudyBoxes.length
      }
    }));
    setMessage(`${selectedBook}: Chapter pages and exercises divided Term-wise. No Chapter crosses a Term boundary. ${termSummary.join(' · ')}. Monthly pages updated.`);
  };
  const clearSelectedBookAutoPlan = () => {
    if (!selectedBook || !window.confirm(`Clear all monthly chapter entries for ${selectedBook}? Reserved Calendar boxes will remain protected.`)) return;
    setMonthlyPlans((current) => {
      const next = { ...current };
      monthPages.forEach((page) => {
        const pageData = { ...(next[page.key] || {}) };
        pageData[selectedBook] = [null, null, null, null];
        next[page.key] = pageData;
      });
      return next;
    });
    setMessage(`${selectedBook} monthly chapter distribution cleared.`);
  };
  const formatEntry = (entry) => {
    const lines = [];
    if (entry.chapterName) lines.push(entry.chapterName);
    if (entry.pageFrom || entry.pageTo) lines.push(`Lesson Pages ${entry.pageFrom || '—'} to ${entry.pageTo || '—'}`);
    if (entry.exercisePageFrom || entry.exercisePageTo) lines.push(`${entry.exerciseTitle || 'Exercise'} Pages ${entry.exercisePageFrom || '—'} to ${entry.exercisePageTo || '—'}`);
    if (entry.classwork) lines.push(entry.classwork);
    entry.questions.filter((value) => String(value || '').trim()).forEach((question, index) => lines.push(`Q${index + 1}. ${String(question).trim()}`));
    if (entry.homework) lines.push(`Homework: ${entry.homework}`);
    if (entry.notes) lines.push(entry.notes);
    return lines.join('\n');
  };
  const openCellEditor = (page, subject, slotIndex) => {
    const slot = page.slots[slotIndex];
    if (!slot?.enabled) return;
    const status = boxStatusAt(page, slotIndex);
    if (status.type !== 'study') return setMessage(`${status.label}: This Calendar-linked box is reserved and cannot receive new chapter data.`);
    setSelectedBook(subject);
    setEditorTarget({ pageKey: page.key, subject, slotIndex });
    setEditorDraft(entryAt(page, subject, slotIndex));
    setMessage('');
  };
  useEffect(() => {
    if (!activePage?.key || !subjects.length) return;
    const targetValid = editorTarget && editorTarget.pageKey === activePage.key && subjects.includes(editorTarget.subject) && activePage.slots[editorTarget.slotIndex]?.enabled;
    if (targetValid) return;
    const firstSlot = activePage.slots.findIndex((slot, slotIndex) => slot.enabled && boxStatusAt(activePage, slotIndex).type === 'study');
    const preferredBook = subjects.includes(selectedBook) ? selectedBook : subjects[0];
    if (firstSlot >= 0 && preferredBook) openCellEditor(activePage, preferredBook, firstSlot);
    else setEditorTarget(null);
  }, [activePage.key, subjects.join('|'), selectedBook]);
  const updateDraft = (field, value) => setEditorDraft((current) => ({ ...current, [field]: value }));
  const updateQuestion = (index, value) =>
    setEditorDraft((current) => ({
      ...current,
      questions: current.questions.map((question, questionIndex) => (questionIndex === index ? value : question))
    }));
  const addQuestion = () =>
    setEditorDraft((current) => ({
      ...current,
      questions: [...current.questions, '']
    }));
  const removeQuestion = (index) =>
    setEditorDraft((current) => ({
      ...current,
      questions: current.questions.length > 1 ? current.questions.filter((_, questionIndex) => questionIndex !== index) : ['']
    }));
  const saveEditorBox = () => {
    if (!editorTarget) return setMessage('Error: Select a Book date box first.');
    const page = monthPages.find((item) => item.key === editorTarget.pageKey);
    const slot = page?.slots?.[editorTarget.slotIndex];
    if (!page || !slot?.enabled) return setMessage('Error: This date box belongs to another Term.');
    const status = boxStatusAt(page, editorTarget.slotIndex);
    if (status.type !== 'study') return setMessage(`Error: ${status.label} is a protected Calendar box and cannot store chapter data.`);
    const cleanEntry = {
      chapterId: String(editorDraft.chapterId || '').trim(),
      termId: String(editorDraft.termId || page.termId || '').trim(),
      chapterName: String(editorDraft.chapterName || '').trim(),
      pageFrom: String(editorDraft.pageFrom || '').trim(),
      pageTo: String(editorDraft.pageTo || '').trim(),
      exercisePageFrom: String(editorDraft.exercisePageFrom || '').trim(),
      exercisePageTo: String(editorDraft.exercisePageTo || '').trim(),
      exerciseTitle: String(editorDraft.exerciseTitle || 'Exercise').trim(),
      classwork: String(editorDraft.classwork || '').trim(),
      homework: String(editorDraft.homework || '').trim(),
      notes: String(editorDraft.notes || '').trim(),
      questions: editorDraft.questions.map((value) => String(value || '').trim()).filter(Boolean)
    };
    setMonthlyPlans((current) => {
      const pageData = current[page.key] && typeof current[page.key] === 'object' ? current[page.key] : {};
      const slots = Array.isArray(pageData[editorTarget.subject]) ? [...pageData[editorTarget.subject]] : [null, null, null, null];
      while (slots.length < 4) slots.push(null);
      slots[editorTarget.slotIndex] = cleanEntry;
      return {
        ...current,
        [page.key]: { ...pageData, [editorTarget.subject]: slots }
      };
    });
    if (cleanEntry.chapterName) {
      setBookChapterPlans((current) => {
        const existing = normalizeBookChapterPlan(editorTarget.subject, current);
        const matchIndex = existing.chapters.findIndex(
          (chapter) =>
            chapter.id === cleanEntry.chapterId ||
            String(chapter.name || '')
              .trim()
              .toLowerCase() === cleanEntry.chapterName.toLowerCase()
        );
        if (matchIndex < 0) return current;
        const chapters = existing.chapters.map((chapter, index) =>
          index === matchIndex
            ? {
                ...chapter,
                termId: cleanEntry.termId || chapter.termId,
                name: cleanEntry.chapterName,
                lessonPageFrom: cleanEntry.pageFrom,
                lessonPageTo: cleanEntry.pageTo,
                exercisePageFrom: cleanEntry.exercisePageFrom,
                exercisePageTo: cleanEntry.exercisePageTo,
                exerciseTitle: cleanEntry.exerciseTitle,
                questions: cleanEntry.questions,
                notes: cleanEntry.notes
              }
            : chapter
        );
        return {
          ...current,
          [editorTarget.subject]: {
            ...existing,
            chapters,
            totalChapters: chapters.length
          }
        };
      });
    }
    setMessage(`${editorTarget.subject} · ${slot.label}: Chapter lesson, pages, exercise and questions saved. Monthly page updated.`);
  };
  const clearEditorBox = () => {
    setEditorDraft(emptyEntry());
    if (!editorTarget) return;
    setMonthlyPlans((current) => {
      const pageData = current[editorTarget.pageKey] && typeof current[editorTarget.pageKey] === 'object' ? current[editorTarget.pageKey] : {};
      const slots = Array.isArray(pageData[editorTarget.subject]) ? [...pageData[editorTarget.subject]] : [null, null, null, null];
      while (slots.length < 4) slots.push(null);
      slots[editorTarget.slotIndex] = null;
      return {
        ...current,
        [editorTarget.pageKey]: { ...pageData, [editorTarget.subject]: slots }
      };
    });
    setMessage('Selected Book date box cleared. Monthly preview updated.');
  };
  const openBookTab = (book) => {
    setSelectedBook(book);
    setMessage('');
    const firstSlot = activePage.slots.findIndex((slot, slotIndex) => slot.enabled && boxStatusAt(activePage, slotIndex).type === 'study');
    if (firstSlot >= 0) openCellEditor(activePage, book, firstSlot);
    else setEditorTarget(null);
  };
  const savePlan = async () => {
    if (!session.canEdit()) return setMessage('Error: Examination Work/Edit permission required.');
    if (!selectedClass) return setMessage('Error: Select Class first.');
    if (!subjects.length) return setMessage('Error: Add at least one Book / Subject.');
    setBusy(true);
    setMessage('');
    try {
      const linkedStudents = studentsStore.records.filter((student) => String(student.className || student.classApplied || '') === String(selectedClass));
      const sharedStudentIds = publishedToParents ? [...new Set(linkedStudents.map((student) => String(student.studentId || student.id || '')).filter(Boolean))] : [];
      const sharedParentAccounts = publishedToParents
        ? [
            ...new Set(
              linkedStudents
                .map((student) =>
                  String(student.parentAccountNo || student.accountNo || '')
                    .trim()
                    .toUpperCase()
                )
                .filter((value) => /^AC\d+$/.test(value))
            )
          ]
        : [];
      let filledCells = 0;
      let questionCount = 0;
      const cleanPlans = {};
      monthPages.forEach((page) => {
        const pageData = {};
        subjects.forEach((subject) => {
          pageData[subject] = Array.from({ length: 4 }, (_, index) => {
            if (!page.slots[index]?.enabled || boxStatusAt(page, index).type !== 'study') return null;
            const entry = entryAt(page, subject, index);
            const clean = {
              chapterId: String(entry.chapterId || '').trim(),
              termId: String(entry.termId || page.termId || '').trim(),
              chapterName: String(entry.chapterName || '').trim(),
              pageFrom: String(entry.pageFrom || '').trim(),
              pageTo: String(entry.pageTo || '').trim(),
              exercisePageFrom: String(entry.exercisePageFrom || '').trim(),
              exercisePageTo: String(entry.exercisePageTo || '').trim(),
              exerciseTitle: String(entry.exerciseTitle || '').trim(),
              classwork: String(entry.classwork || '').trim(),
              homework: String(entry.homework || '').trim(),
              notes: String(entry.notes || '').trim(),
              questions: entry.questions.map((value) => String(value || '').trim()).filter(Boolean)
            };
            if (entryHasContent(clean)) filledCells += 1;
            questionCount += clean.questions.length;
            return clean;
          });
        });
        cleanPlans[page.key] = pageData;
      });
      const cleanBookChapterPlans = Object.fromEntries(
        Object.keys(bookChapterPlans)
          .filter((subject) => subjects.includes(subject))
          .map((subject) => [subject, normalizeBookChapterPlan(subject)])
      );
      const payload = {
        recordType: 'syllabusPlanner',
        planVersion: 10,
        designType: 'monthlyClassA4TermLockedChapterPages',
        className: selectedClass,
        sharedClassKey: roleDashboardClassKey(selectedClass),
        subject: 'All Class Books',
        title: `${selectedClass} · Calendar-linked Yearly Chapter Syllabus`,
        details: `${subjects.length} books across ${monthPages.length} monthly pages. ${yearBoxStats.study} Study, ${yearBoxStats.revision} Revision, ${yearBoxStats.exam} Exam and ${yearBoxStats.holiday} Holiday boxes.`,
        termLabel: 'Full Session · Exact Term Calendar',
        status: publishedToParents ? 'Published' : 'Draft',
        completion: 0,
        publishedToParents,
        audienceScope: publishedToParents ? 'linkedParents' : 'schoolOnly',
        sharedStudentIds,
        sharedParentAccounts,
        monthlyPlans: cleanPlans,
        subjectList: subjects,
        customSubjects,
        bookChapterPlans: cleanBookChapterPlans,
        monthDefinitions: monthPages,
        termDefinitions: terms.map((term) => ({
          id: term.id,
          order: term.order,
          label: term.label,
          shortLabel: term.shortLabel,
          color: term.color,
          startDate: term.startDate,
          endDate: term.endDate,
          ...syllabusFixedFiveDayTermRange(term),
          resultDate: term.resultDate
        })),
        academicVacations,
        calendarBoxPlan,
        boxTypeSummary: yearBoxStats,
        academicCalendarSource: 'sessionAcademicTermsAndCalendar',
        exactTermDateBoundaries: true,
        splitMonthAtTermBoundary: true,
        autoPageBreakAtTermEnd: true,
        autoPageBreakAtMonthEnd: true,
        dynamicChapterQuestionEditor: true,
        chapterDetailsTable: true,
        lessonAndExercisePages: true,
        termLockedWholeChapters: true,
        classLinkedBooksOnly: true,
        visibleChapterEntryBox: true,
        addBookControlRemoved: true,
        yearlyChapterAutoDistribution: true,
        revisionBeforeEveryExam: true,
        explicitRevisionDateRangesLinked: true,
        resultDatesLinkedWithAcademicCalendar: true,
        protectedHolidayAndExamBoxes: true,
        editableA4Pages: true,
        canvaFivePageFrontSection: true,
        studentRollPrintTabs: true,
        persistentPrintedStudentGreenStatus: true,
        termFrontPages: true,
        termInformationPages: termPageGroups.length,
        termSummaryPages: termPageGroups.length,
        pageCount: 5 + monthPages.length + termPageGroups.length * 2,
        date: monthPages[0]?.startDate || academicSession.startDate || today,
        startDate: monthPages[0]?.startDate || academicSession.startDate || today,
        targetDate: monthPages[monthPages.length - 1]?.endDate || academicSession.endDate || '',
        bookCount: subjects.length,
        filledCellCount: filledCells,
        savedQuestionCount: questionCount,
        teacherName: String(activePlan?.teacherName || session.profile?.displayName || 'School Management'),
        createdBy: String(activePlan?.createdBy || session.profile?.displayName || session.profile?.email || 'School Management'),
        createdDate: String(activePlan?.createdDate || new Date().toISOString()),
        updatedDate: new Date().toISOString(),
        managedByOwner: true
      };
      if (activePlan) await syllabusStore.update(activePlan.id, payload, activePlan);
      else await syllabusStore.add(payload);
      setMessage(`Calendar-linked syllabus saved: ${monthPages.length} monthly pages, ${yearBoxStats.study} Study boxes and protected Revision / Exam / Holiday boxes.`);
    } catch (error) {
      setMessage(`Error: ${friendlyFirebaseError(error)}`);
    } finally {
      setBusy(false);
    }
  };
  const deletePlan = async () => {
    if (!session.canEdit()) return setMessage('Error: Examination Work/Edit permission required.');
    if (!activePlan || !window.confirm(`Delete the saved monthly syllabus for ${selectedClass}?`)) return;
    setBusy(true);
    try {
      await syllabusStore.remove(activePlan.id, activePlan);
      setMessage('Saved monthly syllabus deleted.');
    } catch (error) {
      setMessage(`Error: ${friendlyFirebaseError(error)}`);
    } finally {
      setBusy(false);
    }
  };
  const syllabusPrintEscape = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (character) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        })[character]
    );
  const printableEntryHtml = (entry) => {
    const lines = [];
    if (entry.chapterName) lines.push(`<strong>${syllabusPrintEscape(entry.chapterName)}</strong>`);
    if (entry.pageFrom || entry.pageTo) lines.push(`<span>Lesson Pages ${syllabusPrintEscape(entry.pageFrom || '—')} to ${syllabusPrintEscape(entry.pageTo || '—')}</span>`);
    if (entry.exercisePageFrom || entry.exercisePageTo) lines.push(`<span>${syllabusPrintEscape(entry.exerciseTitle || 'Exercise')} Pages ${syllabusPrintEscape(entry.exercisePageFrom || '—')} to ${syllabusPrintEscape(entry.exercisePageTo || '—')}</span>`);
    if (entry.classwork) lines.push(`<span>${syllabusPrintEscape(entry.classwork).replace(/\n/g, '<br>')}</span>`);
    entry.questions.filter((value) => String(value || '').trim()).forEach((question, index) => lines.push(`<span>Q${index + 1}. ${syllabusPrintEscape(String(question).trim())}</span>`));
    if (entry.homework) lines.push(`<span>Homework: ${syllabusPrintEscape(entry.homework)}</span>`);
    if (entry.notes) lines.push(`<span>${syllabusPrintEscape(entry.notes)}</span>`);
    return lines.length ? lines.join('') : '<span class="empty">—</span>';
  };
  const termOrdinal = (term, index) => {
    const order = Number(term?.order || index + 1);
    const suffix = order % 100 >= 11 && order % 100 <= 13 ? 'th' : order % 10 === 1 ? 'st' : order % 10 === 2 ? 'nd' : order % 10 === 3 ? 'rd' : 'th';
    return `${order}${suffix}`;
  };
  const termPageGroups = terms
    .map((term, termIndex) => ({
      term,
      termIndex,
      pages: monthPages.filter((page) => page.termId === term.id)
    }))
    .filter((group) => group.pages.length);
  const termSummaryFor = (group) =>
    subjects.map((subject) => {
      const entries = [];
      group.pages.forEach((page) =>
        page.slots.forEach((slot, slotIndex) => {
          if (!slot.enabled || boxStatusAt(page, slotIndex).type !== 'study') return;
          const entry = displayEntryAt(page, subject, slotIndex);
          if (entryHasContent(entry)) entries.push(entry);
        })
      );
      const unique = (values) => [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))];
      const chapters = unique(entries.map((entry) => entry.chapterName));
      const lessonFrom = unique(entries.map((entry) => entry.pageFrom));
      const lessonTo = unique(entries.map((entry) => entry.pageTo));
      const exerciseFrom = unique(entries.map((entry) => entry.exercisePageFrom));
      const exerciseTo = unique(entries.map((entry) => entry.exercisePageTo));
      const questions = unique(entries.flatMap((entry) => entry.questions || []));
      const work = unique(entries.flatMap((entry) => [entry.classwork, entry.homework, entry.notes]));
      return {
        subject,
        chapters: chapters.length ? `${chapters[0]}${chapters.length > 1 ? ` to ${chapters[chapters.length - 1]}` : ''}` : '—',
        lessonPages: lessonFrom.length || lessonTo.length ? `${lessonFrom[0] || '—'} to ${lessonTo[lessonTo.length - 1] || '—'}` : '—',
        exercisePages: exerciseFrom.length || exerciseTo.length ? `${exerciseFrom[0] || '—'} to ${exerciseTo[exerciseTo.length - 1] || '—'}` : '—',
        detail: [...questions.map((value, index) => `Q${index + 1}. ${value}`), ...work].join(' · ') || '—'
      };
    });
  const classStudentsForPrint = studentsStore.records
    .filter(
      (student) =>
        String(student.className || student.classApplied || student.class || '')
          .trim()
          .toLowerCase() ===
        String(selectedClass || '')
          .trim()
          .toLowerCase()
    )
    .map((student, index) => ({
      id: String(student.studentId || student.admissionNo || student.id || `student-${index + 1}`),
      roll: String(student.rollNo || student.rollNumber || student.classRollNo || student.studentRollNo || index + 1),
      name: String(student.studentName || student.displayName || student.name || 'Student'),
      photo: String(student.photoUrl || student.profilePhoto || student.photo || student.imageUrl || ''),
      admission: String(student.admissionNo || student.studentId || student.id || '—'),
      className: String(student.className || student.classApplied || selectedClass),
      dob: String(student.dateOfBirth || student.dob || '—'),
      gender: String(student.gender || '—'),
      fatherName: String(student?.father?.name || student.fatherName || student.guardianName || '—'),
      fatherPhone: String(student?.father?.phone || student.fatherPhone || student.guardianPhone || student.phone || '—'),
      fatherCnic: String(student?.father?.cnic || student.fatherCnic || '—'),
      address: String(student.homeAddress || student.address || student.residentialAddress || student.livingAddress || '—')
    }))
    .sort((a, b) =>
      String(a.roll).localeCompare(String(b.roll), undefined, {
        numeric: true
      })
    );
  const defaultPrintStudent = classStudentsForPrint[0] || {
    id: 'class-copy',
    roll: '—',
    name: 'Class Copy',
    photo: '',
    admission: '—',
    className: selectedClass,
    dob: '—',
    gender: '—',
    fatherName: '—',
    fatherPhone: '—',
    fatherCnic: '—',
    address: '—'
  };
  const activeClassKey = String(selectedClass || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  const classBookCard =
    booksStore.records.find(
      (item) =>
        String(item.sessionId || '') === String(academicSession.id || '') &&
        (String(item.classId || '') === activeClassKey ||
          String(item.className || '')
            .trim()
            .toLowerCase() ===
            String(selectedClass || '')
              .trim()
              .toLowerCase())
    ) || null;
  const classBookRows = Array.isArray(classBookCard?.rows) && classBookCard.rows.length ? classBookCard.rows : subjects.map((subject) => ({ book: subject, company: '', series: '' }));
  const schoolTimingRows = (() => {
    const timing = normalizeSessionSchoolTimings(sessionRecord?.schoolTimings);
    return [
      ['Winter Regular', timing?.winter?.regular],
      ['Winter Friday', timing?.winter?.friday],
      ['Summer Regular', timing?.summer?.regular],
      ['Summer Friday', timing?.summer?.friday]
    ].map(([label, value]) => ({
      label,
      open: value?.openTime || value?.startTime || 'Not set',
      close: value?.closeTime || value?.endTime || 'Not set'
    }));
  })();
  const nationalHolidayRows = Object.entries(calendarRecords)
    .map(([date, record]) => ({ date, ...record }))
    .filter((row) => ACADEMIC_HOLIDAY_TYPES.has(String(row.type || '')) && !['summerVacation', 'winterVacation'].includes(String(row.type || '')))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const fridayTestRows = Object.entries(calendarRecords)
    .map(([date, record]) => ({ date, ...record }))
    .filter((row) => String(row.type || '') === 'fridayTest')
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const firstSessionMonth = monthPages[0]?.label || (academicSession.startDate ? new Date(`${academicSession.startDate}T00:00:00`).toLocaleDateString('en-GB', { month: 'long' }) : '—');
  const printableFrontPageHtml = (pageNo, student, pageIndex, totalPages) => {
    const footer = `<footer><span>${syllabusPrintEscape(activeSchoolDisplayName())}</span><b>Page ${pageIndex + 1} of ${totalPages}</b><span>Session ${syllabusPrintEscape(academicSession.name || '—')}</span></footer>`;
    if (pageNo === 1) return `<article class="sheet canva-cover" id="syllabus-front-cover"><div style="min-height:250mm;border-radius:8mm;padding:12mm;background:linear-gradient(145deg,#5b3df5,#1dbbb4 50%,#ffd34f);color:#fff;position:relative;overflow:hidden"><div style="position:absolute;width:95mm;height:95mm;border-radius:50%;background:#ffffff24;right:-25mm;top:-20mm"></div><img src="${new URL('/icon.svg', window.location.origin).href}" style="width:30mm;height:30mm;object-fit:contain;background:#fff;border-radius:7mm;padding:3mm"><div style="margin-top:17mm"><span style="display:inline-block;padding:3mm 6mm;border-radius:20mm;background:#fff;color:#4338ca;font-weight:900">SESSION ${syllabusPrintEscape(academicSession.name || '—')}</span><h1 style="font-size:38pt;line-height:1.05;color:#fff;margin:7mm 0">CLASS<br>SYLLABUS</h1><h2 style="font-size:22pt;margin:0">${syllabusPrintEscape(selectedClass)}</h2></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6mm;margin-top:16mm"><div style="padding:6mm;border-radius:5mm;background:#ffffffea;color:#17345c"><b>TERM START MONTH</b><strong style="font-size:18pt;margin-top:2mm">${syllabusPrintEscape(firstSessionMonth)}</strong></div><div style="padding:6mm;border-radius:5mm;background:#ffef9d;color:#703d00"><b>ACADEMIC YEAR</b><strong style="font-size:18pt;margin-top:2mm">${syllabusPrintEscape(academicSession.name || '2026')}</strong></div></div><div style="font-size:46pt;display:flex;justify-content:space-around;margin-top:16mm" aria-label="Happy school children">🧒🏻 📚 👧🏻 ✏️ 🧒🏽</div><div style="position:absolute;left:12mm;bottom:10mm;font-size:11pt;font-weight:800">THE ONE SCHOOL SYSTEM · ZAFARWAL</div></div>${footer}</article>`;
    if (pageNo === 2) {
      const photo = `<img data-student-photo src="${syllabusPrintEscape(student.photo)}" style="width:42mm;height:42mm;border-radius:50%;object-fit:cover;border:3mm solid #dbeafe;display:${student.photo ? 'block' : 'none'}"><div data-student-photo-fallback style="width:42mm;height:42mm;border-radius:50%;display:${student.photo ? 'none' : 'grid'};place-items:center;background:#dbeafe;font-size:30pt">🎓</div>`;
      return `<article class="sheet student-profile-page" id="syllabus-student-profile">${termSheetHeaderHtml({ term: { label: 'STUDENT PROFILE', color: '#5b3df5' } }, 'PERSONAL SYLLABUS RECORD')}<section style="padding:8mm"><div style="display:grid;grid-template-columns:48mm 1fr;gap:8mm;padding:8mm;border-radius:6mm;background:linear-gradient(135deg,#eef2ff,#ecfeff)">${photo}<div><span style="color:#6b7280;font-size:9pt">STUDENT NAME</span><h2 data-student-name style="font-size:23pt;margin:2mm 0;color:#172554">${syllabusPrintEscape(student.name)}</h2><div style="display:flex;gap:4mm"><b>Roll: <span data-student-roll>${syllabusPrintEscape(student.roll)}</span></b><b>Class: <span data-student-class>${syllabusPrintEscape(student.className)}</span></b></div></div></div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4mm;margin-top:7mm">${[
        ['Admission No', 'admission'],
        ['Date of Birth', 'dob'],
        ['Gender', 'gender'],
        ['Syllabus', 'syllabus']
      ]
        .map(([label, key]) => `<div style="padding:5mm;border:1px solid #c7d2fe;border-radius:4mm;background:#fff"><span>${label}</span><strong data-student-${key}>${key === 'syllabus' ? `${syllabusPrintEscape(academicSession.name)} · ${syllabusPrintEscape(selectedClass)}` : syllabusPrintEscape(student[key])}</strong></div>`)
        .join('')}</div><h3 style="margin:9mm 0 4mm;color:#172554">Father / Guardian Profile</h3><div style="padding:7mm;border-radius:5mm;background:#fff7ed;border:1px solid #fdba74;display:grid;grid-template-columns:1fr 1fr;gap:5mm"><div><span>Father Name</span><strong data-student-father-name>${syllabusPrintEscape(student.fatherName)}</strong></div><div><span>Phone</span><strong data-student-father-phone>${syllabusPrintEscape(student.fatherPhone)}</strong></div><div><span>CNIC</span><strong data-student-father-cnic>${syllabusPrintEscape(student.fatherCnic)}</strong></div><div><span>Home Address</span><strong data-student-address>${syllabusPrintEscape(student.address)}</strong></div></div></section>${footer}</article>`;
    }
    if (pageNo === 3) {
      const rows = classBookRows.map((row, index) => `<tr><td>${index + 1}</td><td>${syllabusPrintEscape(row.book || row.subject || '—')}</td><td>${syllabusPrintEscape(row.company || row.publisher || 'Not set')}</td><td>${syllabusPrintEscape(row.series || row.edition || '—')}</td><td>Linked with Owner → Books & Price</td></tr>`).join('');
      return `<article class="sheet" id="syllabus-books-detail">${termSheetHeaderHtml({ term: { label: 'BOOKS', color: '#13a36f' } }, 'CLASS BOOKS & PUBLISHERS')}<section class="meta"><span><b>Session:</b> ${syllabusPrintEscape(academicSession.name)}</span><span><b>Class:</b> ${syllabusPrintEscape(selectedClass)}</span></section><table><thead><tr><th>#</th><th>BOOK / SUBJECT</th><th>PUBLISHER / COMPANY</th><th>SERIES / EDITION</th><th>BOOKS & PRICE LINK</th></tr></thead><tbody>${rows}</tbody></table><p style="padding:5mm;color:#64748b">Book prices are intentionally not printed on this syllabus page. Current prices remain linked in the Owner Books & Price module.</p>${footer}</article>`;
    }
    if (pageNo === 4) {
      const timingRows = schoolTimingRows.map((row) => `<tr><th class="subject">${row.label}</th><td>${syllabusPrintEscape(row.open)}</td><td>${syllabusPrintEscape(row.close)}</td></tr>`).join('');
      const vacationRows = academicVacations.map((row) => `<tr><td>${syllabusPrintEscape(row.label || row.type)}</td><td>${syllabusPrintEscape(prettyDate(row.startDate))}</td><td>${syllabusPrintEscape(prettyDate(row.endDate))}</td></tr>`).join('') || '<tr><td colspan="3">No Summer/Winter vacation saved</td></tr>';
      const holidayRows = nationalHolidayRows.map((row) => `<tr><td>${syllabusPrintEscape(prettyDate(row.date))}</td><td colspan="2">${syllabusPrintEscape(row.title || row.label || 'National Holiday')}</td></tr>`).join('') || '<tr><td colspan="3">No National Holiday saved</td></tr>';
      return `<article class="sheet" id="syllabus-timings-holidays">${termSheetHeaderHtml({ term: { label: 'CALENDAR', color: '#f59e0b' } }, 'SCHOOL TIMINGS & HOLIDAYS')}<h3>Winter / Summer School Timings</h3><table><thead><tr><th>SEASON / DAY</th><th>OPEN</th><th>CLOSE</th></tr></thead><tbody>${timingRows}</tbody></table><h3>Winter / Summer Holidays</h3><table><thead><tr><th>VACATION</th><th>START</th><th>END</th></tr></thead><tbody>${vacationRows}</tbody></table><h3>National / Public Holidays</h3><table><thead><tr><th>DATE</th><th colspan="2">HOLIDAY</th></tr></thead><tbody>${holidayRows}</tbody></table>${footer}</article>`;
    }
    const examRows = terms.map((term) => {
      const fixedTermRange = syllabusFixedFiveDayTermRange(term);
      return `<tr><th class="subject">${syllabusPrintEscape(term.label)}</th><td>${syllabusPrintEscape(fixedTermRange.revisionStartDate ? prettyDate(fixedTermRange.revisionStartDate) : 'Not set')} – ${syllabusPrintEscape(fixedTermRange.revisionEndDate ? prettyDate(fixedTermRange.revisionEndDate) : 'Not set')}</td><td>${syllabusPrintEscape(fixedTermRange.examStartDate ? prettyDate(fixedTermRange.examStartDate) : 'Not set')} – ${syllabusPrintEscape(fixedTermRange.examEndDate ? prettyDate(fixedTermRange.examEndDate) : 'Not set')}</td><td>${syllabusPrintEscape(term.resultDate ? prettyDate(term.resultDate) : 'Not set')}</td><td>Calendar revision dates; 5-day fallback only when not configured</td></tr>`;
    }).join('');
    const fridayRows = fridayTestRows.map((row, index) => `<tr><td>${index + 1}</td><td>${syllabusPrintEscape(prettyDate(row.date))}</td><td>${syllabusPrintEscape(row.title || 'Friday Test')}</td><td>${syllabusPrintEscape(row.detail || 'Weekly Test')}</td></tr>`).join('') || '<tr><td colspan="4">No Friday Test dates saved</td></tr>';
    return `<article class="sheet exam-dashboard-page" id="syllabus-exam-friday">${termSheetHeaderHtml({ term: { label: 'EXAM', color: '#e14b62' } }, 'EXAMINATION, RESULT & FRIDAY TEST PLAN')}<section class="dashboard-page-body"><h3>Term Examination / Result / Date Sheet</h3><table><thead><tr><th>TERM</th><th>REVISION DATES</th><th>EXAMINATION DATES</th><th>RESULT DATE</th><th>CALENDAR LINK</th></tr></thead><tbody>${examRows}</tbody></table><h3>Friday Test Details & Dates</h3><table><thead><tr><th>#</th><th>DATE</th><th>TEST</th><th>DETAIL</th></tr></thead><tbody>${fridayRows}</tbody></table><div style="margin-top:8mm;padding:6mm;border-radius:5mm;background:#fff1f2;border:1px solid #fda4af"><b>Important:</b> Examination, Result, Date Sheet and Friday Test dates are linked automatically with the selected Academic Session and Calendar.</div></section>${footer}</article>`;
  };
  const termSheetHeaderHtml = (group, subtitle) => `<header><img src="${new URL('/icon.svg', window.location.origin).href}" alt="TOSS"><div><h1>${syllabusPrintEscape(activeSchoolDisplayName())}</h1><b>${syllabusPrintEscape(subtitle)}</b></div><em style="border-color:${syllabusPrintEscape(group.term.color || '#c39824')}">${syllabusPrintEscape(group.term.label)}</em></header>`;
  const printableTermInfoHtml = (group, pageIndex, totalPages) => {
    const term = group.term;
    const fixedTermRange = syllabusFixedFiveDayTermRange(term);
    const ordinal = termOrdinal(term, group.termIndex);
    const count = (type) => calendarBoxPlan.filter((row) => row.termId === term.id && row.type === type).length;
    return `<article class="sheet term-cover" id="term-info-${syllabusPrintEscape(term.id)}">${termSheetHeaderHtml(group, `${ordinal} TERM EXAMINATION ${academicSession.name || ''}`)}<section class="meta"><span><b>Session:</b> ${syllabusPrintEscape(academicSession.name || '—')}</span><span><b>Class:</b> ${syllabusPrintEscape(selectedClass)}</span><span><b>Term Duration:</b> ${syllabusPrintEscape(prettyDate(term.startDate))} – ${syllabusPrintEscape(prettyDate(term.endDate))}</span><span><b>Revision Dates:</b> ${syllabusPrintEscape(fixedTermRange.revisionStartDate ? prettyDate(fixedTermRange.revisionStartDate) : 'Not set')} – ${syllabusPrintEscape(fixedTermRange.revisionEndDate ? prettyDate(fixedTermRange.revisionEndDate) : 'Not set')}</span><span><b>Examination Dates:</b> ${syllabusPrintEscape(fixedTermRange.examStartDate ? prettyDate(fixedTermRange.examStartDate) : 'Not set')} – ${syllabusPrintEscape(fixedTermRange.examEndDate ? prettyDate(fixedTermRange.examEndDate) : 'Not set')}</span><span><b>Result Date:</b> ${syllabusPrintEscape(term.resultDate ? prettyDate(term.resultDate) : 'Not set')}</span><span><b>School:</b> The One School System Zafarwal</span></section><section style="padding:10mm 4mm"><h2 style="font-size:18pt;text-align:center;color:#102d52">${syllabusPrintEscape(ordinal)} Term Examination ${syllabusPrintEscape(academicSession.name || '')}</h2><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4mm;margin:8mm 0">${[
      ['Study Periods', count('study')],
      ['Revision Periods', count('revision')],
      ['Examination Periods', count('exam')],
      ['Holiday / Vacation Periods', count('holiday')]
    ]
      .map(([label, value]) => `<div style="padding:5mm;border:1px solid #102d52;border-radius:5px"><b>${label}</b><strong style="font-size:20pt;margin-top:2mm">${value}</strong></div>`)
      .join('')}</div><div style="border:1px solid #102d52;padding:6mm;line-height:1.7"><h3 style="margin-top:0">Syllabus & Student Support Information</h3><p>This examination covers the complete syllabus listed on the next page and linked from all monthly plans of this Term.</p><p><b>Weak students:</b> Teachers will identify incomplete chapters, lesson pages, exercises and questions and provide revision, practice and individual support before the examination.</p><p><b>Parents:</b> Please check the complete subject-wise syllabus, daily revision work and examination dates. Ensure regular attendance and timely preparation.</p></div></section><footer><span>Class Teacher: ____________________</span><b>Page ${pageIndex + 1} of ${totalPages}</b><span>Principal: ____________________</span></footer></article>`;
  };
  const printableTermSummaryHtml = (group, pageIndex, totalPages) => {
    const rows = termSummaryFor(group)
      .map((row) => `<tr><th class="subject">${syllabusPrintEscape(row.subject)}</th><td>${syllabusPrintEscape(row.chapters)}</td><td>${syllabusPrintEscape(row.lessonPages)}</td><td>${syllabusPrintEscape(row.exercisePages)}</td><td>${syllabusPrintEscape(row.detail)}</td></tr>`)
      .join('');
    return `<article class="sheet term-summary" id="term-summary-${syllabusPrintEscape(group.term.id)}">${termSheetHeaderHtml(group, 'COMPLETE TERM SYLLABUS SUMMARY')}<section class="meta"><span><b>Session:</b> ${syllabusPrintEscape(academicSession.name || '—')}</span><span><b>Class:</b> ${syllabusPrintEscape(selectedClass)}</span><span><b>Term:</b> ${syllabusPrintEscape(group.term.label)}</span><span><b>Linked Monthly Pages:</b> ${group.pages.map((page) => syllabusPrintEscape(page.shortLabel)).join(', ')}</span></section><table><thead><tr><th class="subject">BOOK / SUBJECT</th><th>CHAPTERS</th><th>LESSON PAGES</th><th>EXERCISE PAGES</th><th>QUESTIONS / WORK / NOTES</th></tr></thead><tbody>${rows}</tbody></table><footer><span>Class Teacher: ____________________</span><b>Page ${pageIndex + 1} of ${totalPages}</b><span>Principal: ____________________</span></footer></article>`;
  };
  const printableMonthlyPageHtml = (page, pageIndex, totalPages = monthPages.length) => {
    const printCellLengths = subjects.flatMap((subject) =>
      page.slots.map((slot, slotIndex) => (slot.enabled ? formatEntry(displayEntryAt(page, subject, slotIndex)).length : 0))
    );
    const printMaxCellChars = Math.max(0, ...printCellLengths);
    const printSubjectCount = Math.max(1, subjects.length);
    const printRowMm = Math.max(3, Math.min(26, Math.round((184 / printSubjectCount) * 100) / 100));
    const printFontPt = printMaxCellChars > 360 ? 6.2 : printMaxCellChars > 280 ? 6.6 : printMaxCellChars > 210 ? 7.0 : printMaxCellChars > 150 ? 7.4 : printMaxCellChars > 95 ? 7.8 : 8.4;
    const printLongestSubject = Math.max(0, ...subjects.map((subject) => String(subject || '').length));
    const printSubjectPt = printLongestSubject > 28 ? 7.2 : printLongestSubject > 20 ? 7.7 : 8.3;
    const headers = page.slots
      .map((slot, slotIndex) => {
        const status = boxStatusAt(page, slotIndex);
        return `<th class="box-${syllabusPrintEscape(status.type)}">${syllabusPrintEscape(status.displayLabel || slot.label)}${status.type !== 'outside' ? `<small>${syllabusPrintEscape(status.reason||status.type.toUpperCase())}</small>` : ''}</th>`;
      })
      .join('');
    const rows = subjects
      .map((subject) => {
        const cells = page.slots
          .map((slot, slotIndex) => {
            const status = boxStatusAt(page, slotIndex);
            return `<td class="box-${syllabusPrintEscape(status.type)}">${slot.enabled ? `<div class="syllabus-print-cell" tabindex="0" title="${syllabusPrintEscape(formatEntry(displayEntryAt(page, subject, slotIndex)))}">${printableEntryHtml(displayEntryAt(page, subject, slotIndex))}</div>` : '<div class="syllabus-print-cell">OTHER TERM</div>'}</td>`;
          })
          .join('');
        return `<tr><th class="subject"><span class="subject-wrap">${syllabusPrintEscape(subject)}</span></th>${cells}</tr>`;
      })
      .join('');
    return `<article class="sheet monthly-fit toss-document-sheet toss-document-a4-portrait toss-document-syllabus-print toss-hard-ink-v3" data-document-renderer="V3_HARD_INK" style="--syllabus-print-row:${printRowMm}mm;--syllabus-print-font:${printFontPt}pt;--syllabus-print-subject-font:${printSubjectPt}pt" id="syllabus-page-${syllabusPrintEscape(page.key)}"><style>${TOSS_DOCUMENT_HARD_INK_V3_INLINE}</style><header><img src="${new URL('/icon.svg', window.location.origin).href}" alt="TOSS"><div><h1>${syllabusPrintEscape(activeSchoolDisplayName())}</h1><b>MONTHLY CLASS SYLLABUS PLAN</b></div><em style="border-color:${syllabusPrintEscape(page.termColor)}">${syllabusPrintEscape(page.termLabel)}</em></header><section class="meta"><span><b>Session:</b> ${syllabusPrintEscape(academicSession.name || '—')}</span><span><b>Class:</b> ${syllabusPrintEscape(selectedClass)}</span><span><b>Month:</b> ${syllabusPrintEscape(page.label)}</span><span><b>Duration:</b> ${syllabusPrintEscape(prettyDate(page.startDate))} – ${syllabusPrintEscape(prettyDate(page.endDate))}</span></section><table><thead><tr><th class="subject">BOOK / SUBJECT</th>${headers}</tr></thead><tbody>${rows}</tbody></table><footer><span>Class Teacher: ____________________</span><b>Page ${pageIndex + 1} of ${totalPages}</b><span>Principal: ____________________</span></footer></article>`;
  };
  const openPrintPreview = () => {
    const popup = window.open('', '_blank');
    if (!popup) return setMessage('Error: Browser blocked the A4 preview tab. Allow pop-ups and try again.');
    const totalPages = 5 + monthPages.length + termPageGroups.length * 2;
    let pageNumber = 0;
    const tabItems = [];
    const pageItems = [];
    [
      ['01 · Cover', 'syllabus-front-cover'],
      ['02 · Student Profile', 'syllabus-student-profile'],
      ['03 · Books Detail', 'syllabus-books-detail'],
      ['04 · Timing & Holidays', 'syllabus-timings-holidays'],
      ['05 · Exam & Friday Test', 'syllabus-exam-friday']
    ].forEach(([label, id]) => tabItems.push(`<a class="front-tab" href="#${id}">${label}</a>`));
    for (let frontPage = 1; frontPage <= 5; frontPage += 1) pageItems.push(printableFrontPageHtml(frontPage, defaultPrintStudent, pageNumber++, totalPages));
    termPageGroups.forEach((group) => {
      tabItems.push(`<a class="${group.termIndex === 0 ? 'front-tab sixth-tab' : 'term-tab'}" href="#term-info-${syllabusPrintEscape(group.term.id)}">${group.termIndex === 0 ? '06 · ' : ''}${syllabusPrintEscape(group.term.label)} · Examination Info</a>`);
      pageItems.push(printableTermInfoHtml(group, pageNumber++, totalPages));
      tabItems.push(`<a href="#term-summary-${syllabusPrintEscape(group.term.id)}">${syllabusPrintEscape(group.term.label)} · Total Syllabus</a>`);
      pageItems.push(printableTermSummaryHtml(group, pageNumber++, totalPages));
      group.pages.forEach((page) => {
        tabItems.push(`<a class="${page.key === activePage.key ? 'active' : ''}" href="#syllabus-page-${syllabusPrintEscape(page.key)}">${syllabusPrintEscape(page.shortLabel)} · ${syllabusPrintEscape(page.termLabel)}</a>`);
        pageItems.push(printableMonthlyPageHtml(page, pageNumber++, totalPages));
      });
    });
    const tabs = tabItems.join('');
    const pages = pageItems.join('');
    const studentTabs = classStudentsForPrint.map((student, index) => `<button type="button" class="student-roll-tab${index === 0 ? ' selected' : ''}" data-student-id="${syllabusPrintEscape(student.id)}" onclick="selectSyllabusStudent(this.dataset.studentId)">Roll ${syllabusPrintEscape(student.roll)}</button>`).join('') || '<span class="no-students">No student record in selected Class</span>';
    const studentJson = JSON.stringify(classStudentsForPrint).replace(/</g, '\\u003c');
    const printTrackingKey = `toss:syllabus-printed:${academicSession.id || academicSession.name}:${selectedClass}`;
    const studentScript = `<script>const syllabusStudents=${studentJson};const printedKey=${JSON.stringify(printTrackingKey).replace(/</g, '\\u003c')};let activeStudentId=${JSON.stringify(defaultPrintStudent.id).replace(/</g, '\\u003c')};function printedIds(){try{return new Set(JSON.parse(localStorage.getItem(printedKey)||'[]'))}catch(e){return new Set()}}function refreshRollTabs(){const done=printedIds();document.querySelectorAll('.student-roll-tab').forEach(b=>{b.classList.toggle('printed',done.has(b.dataset.studentId));b.classList.toggle('selected',b.dataset.studentId===activeStudentId)})}function setText(sel,value){const el=document.querySelector(sel);if(el)el.textContent=value||'—'}function selectSyllabusStudent(id){const s=syllabusStudents.find(x=>String(x.id)===String(id));if(!s)return;activeStudentId=s.id;setText('[data-student-name]',s.name);setText('[data-student-roll]',s.roll);setText('[data-student-class]',s.className);setText('[data-student-admission]',s.admission);setText('[data-student-dob]',s.dob);setText('[data-student-gender]',s.gender);setText('[data-student-father-name]',s.fatherName);setText('[data-student-father-phone]',s.fatherPhone);setText('[data-student-father-cnic]',s.fatherCnic);setText('[data-student-address]',s.address);const img=document.querySelector('[data-student-photo]');const fallback=document.querySelector('[data-student-photo-fallback]');if(img){img.src=s.photo||'';img.style.display=s.photo?'block':'none'}if(fallback)fallback.style.display=s.photo?'none':'grid';refreshRollTabs();document.getElementById('syllabus-student-profile')?.scrollIntoView({behavior:'smooth'})}function printActiveStudent(){if(activeStudentId&&activeStudentId!=='class-copy'){const done=printedIds();done.add(activeStudentId);localStorage.setItem(printedKey,JSON.stringify([...done]));refreshRollTabs()}window.print()}refreshRollTabs();<\/script>`;
    const previewStyle = `
      .sheet.monthly-fit tbody td,.sheet.monthly-fit tbody th{padding:1mm!important;box-sizing:border-box;overflow:hidden}
      .sheet.monthly-fit .syllabus-print-cell,.sheet.monthly-fit .subject-wrap{height:calc(var(--syllabus-print-row) - 2.6mm);max-height:calc(var(--syllabus-print-row) - 2.6mm);min-height:0;overflow:hidden;overflow-wrap:anywhere;white-space:normal}
      .sheet.monthly-fit .syllabus-print-cell{font-size:var(--syllabus-print-font);line-height:1.1}
      .sheet.monthly-fit .syllabus-print-cell :is(span,strong){font-size:inherit!important;line-height:1.1;margin-bottom:0}
      .sheet.monthly-fit .subject-wrap{display:block;max-height:min(2.2em,calc(var(--syllabus-print-row) - 2.6mm))}
      .sheet.monthly-fit .other,.sheet.monthly-fit .empty{height:auto}
      @media screen{
        html,body{height:100%;overflow:hidden}
        body{display:flex;flex-direction:column}
        .toolbar{position:relative;flex:0 0 auto;gap:6px;padding:6px 8px}
        .toolbar strong{flex:1;white-space:normal}
        .toolbar button{padding:8px;white-space:normal;flex:none}
        .toolbar .close-preview{background:#b91c1c;color:white}
        .student-tabs{position:relative;top:auto;flex:none;padding:4px 8px}
        .tabs{min-width:0}
        #syllabus-preview-pages{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:6px;scroll-behavior:auto}
        #syllabus-preview-pages .sheet{width:210mm;min-width:210mm;max-width:210mm;min-height:297mm;aspect-ratio:auto;padding:10mm;margin:0 auto 10px;zoom:var(--preview-scale,1)}
        #syllabus-preview-pages .sheet h1{font-size:18pt}
        #syllabus-preview-pages table{font-size:7.8pt}
        #syllabus-preview-pages .sheet.monthly-fit table{font-size:var(--syllabus-print-font)}
        .sheet.monthly-fit .syllabus-print-cell{overflow:auto;scrollbar-width:thin}
      }
      @media print{#syllabus-preview-pages{display:block;overflow:visible;padding:0}.sheet{zoom:1!important}}
    `;
    const previewScript = `<script>
      ${fitSyllabusCells.toString()}
      const previewPages=document.getElementById('syllabus-preview-pages');
      function fitPreviewPages(){
        for(const paper of previewPages.querySelectorAll('.sheet')){
          const scale=Math.min(1,Math.max(1,previewPages.clientWidth-14)/paper.offsetWidth,Math.max(1,previewPages.clientHeight-14)/paper.offsetHeight);
          paper.style.setProperty('--preview-scale',String(scale));
          fitSyllabusCells(paper);
        }
      }
      function closeSyllabusPreview(){window.close()}
      window.addEventListener('keydown',e=>{if(e.key==='Escape')closeSyllabusPreview()});
      window.addEventListener('resize',fitPreviewPages);
      window.addEventListener('load',fitPreviewPages);
      if(window.ResizeObserver)new ResizeObserver(fitPreviewPages).observe(previewPages);
      if(document.fonts)document.fonts.ready.then(fitPreviewPages);
      window.addEventListener('beforeprint',()=>fitSyllabusCells(previewPages));
      window.addEventListener('afterprint',fitPreviewPages);
      fitPreviewPages();
    <\/script>`;
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${syllabusPrintEscape(selectedClass)} Monthly Syllabus Preview</title><style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#dce2e8;color:#10233d;font-family:Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}.toolbar{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:12px;padding:12px 16px;background:linear-gradient(90deg,#061523,#102c46);color:#fff;border-bottom:3px solid #f2c43d;box-shadow:0 6px 18px #0005}.toolbar strong{white-space:nowrap}.tabs{display:flex;gap:9px;overflow-x:auto;flex:1;padding:4px 2px;scrollbar-width:thin}.tabs a{white-space:nowrap;color:#e7f2fa;text-decoration:none;border:1px solid #50708b;border-radius:11px;padding:11px 15px;min-height:44px;display:inline-flex;align-items:center;font-size:13px;font-weight:900;letter-spacing:.01em;background:#0d2235;box-shadow:inset 0 1px #ffffff1c}.tabs a.front-tab{background:linear-gradient(135deg,#5b3df5,#2f7ce0);border-color:#8db9ff;color:#fff}.tabs a.sixth-tab{background:linear-gradient(135deg,#ea5574,#f39a36);border-color:#ffc08b}.tabs a.term-tab{background:#14314b}.tabs a.active,.tabs a:hover{border-color:#44e49a;color:#fff;transform:translateY(-1px);box-shadow:0 5px 14px #0005}.toolbar button{border:0;border-radius:8px;background:#f2c43d;color:#15120a;padding:9px 14px;font-weight:900;cursor:pointer}.student-tabs{position:sticky;top:57px;z-index:19;display:flex;gap:7px;overflow-x:auto;padding:8px 14px;background:#10243a;border-bottom:1px solid #38516a}.student-roll-tab{white-space:nowrap;border:1px solid #6b7f91;border-radius:8px;background:#fff;color:#18304a;padding:7px 11px;font-weight:900;cursor:pointer}.student-roll-tab.selected{outline:3px solid #f2c43d}.student-roll-tab.printed{background:#18a957;color:#fff;border-color:#18a957}.no-students{color:#fff;padding:6px}.sheet{position:relative;width:210mm;min-height:297mm;margin:22px auto;background:#fff;padding:10mm;display:flex;flex-direction:column;border:2.2mm double #12345b;border-radius:3mm;box-shadow:0 18px 48px rgba(0,0,0,.28);page-break-after:always;break-after:page}.sheet:after{content:"";position:absolute;inset:3.5mm;border:1px solid #b5c4d5;border-radius:1.5mm;pointer-events:none}.sheet>*{position:relative;z-index:1}.sheet h2{font-size:19pt;color:#102d52}.sheet h3{margin:7mm 0 3mm;padding:3mm 4mm;border-radius:3mm;background:linear-gradient(90deg,#102d52,#2f6b9c);color:#fff;font-size:13pt;letter-spacing:.02em}.dashboard-page-body{display:grid;gap:4mm;align-content:start;flex:1;padding-top:3mm}.dashboard-page-body h3{margin:3mm 0 0}.dashboard-page-body table{box-shadow:0 3mm 8mm #12345b14}.exam-dashboard-page .dashboard-page-body>div{font-size:10pt;line-height:1.6}.sheet:last-child{page-break-after:auto;break-after:auto}.sheet header{display:grid;grid-template-columns:22mm 1fr 34mm;align-items:center;gap:4mm;border:1.5px solid #102d52;border-bottom:0;border-radius:4mm 4mm 0 0;padding:4mm;background:linear-gradient(135deg,#eaf3ff,#fff8df 55%,#e8fff4);box-shadow:0 3mm 7mm #12345b18}.sheet header img{width:19mm;height:19mm;object-fit:contain;padding:1mm;background:#fff;border-radius:3mm;box-shadow:0 2mm 5mm #12345b25}.sheet header div{text-align:center}.sheet h1{margin:0;font-size:18pt;color:#102d52;letter-spacing:.015em}.sheet header b{display:block;margin-top:1.5mm;font-size:10pt;color:#31557c;letter-spacing:.08em}.sheet header em{font-style:normal;text-align:center;border:1.5px solid #c39824;border-radius:4mm;padding:3mm 1.5mm;font-size:9pt;font-weight:900;background:#fff;box-shadow:0 2mm 4mm #0001}.meta{display:grid;grid-template-columns:repeat(2,1fr);border:1.5px solid #102d52;border-bottom:0}.meta span{padding:2.7mm 3mm;border-right:1px solid #102d52;border-bottom:1px solid #102d52;font-size:8.5pt;line-height:1.35}.meta span:nth-child(2n){border-right:0}.meta span:nth-last-child(-n+2){border-bottom:0}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7.8pt;background:#fff}th,td{border:1.2px solid #102d52;padding:2mm;vertical-align:top;overflow-wrap:anywhere;line-height:1.35}thead th{background:linear-gradient(135deg,#102d52,#2d6798);color:#fff;text-align:center;height:11mm;font-size:8pt;letter-spacing:.03em}thead th small{display:block;margin-top:.7mm;font-size:5.5pt;letter-spacing:.08em}.subject{width:29mm;font-weight:900;text-align:left;vertical-align:middle;background:#f1f5f9;color:#102d52}tbody tr{height:18mm}td span,td strong{display:block;line-height:1.25;margin-bottom:.6mm}td strong{font-size:7pt}.sheet.monthly-fit{height:297mm;min-height:297mm;max-height:297mm;overflow:hidden}.sheet.monthly-fit table{font-size:var(--syllabus-print-font,7pt);flex:0 0 auto;min-height:0;color:#111827!important;background:#fff!important}.sheet.monthly-fit,.sheet.monthly-fit *{opacity:1!important;filter:none!important;text-shadow:none!important}.sheet.monthly-fit td,.sheet.monthly-fit .subject{color:#111827!important}.sheet.monthly-fit thead th{color:#fff!important;background:#102d52!important}.sheet.monthly-fit tbody tr{height:var(--syllabus-print-row,18mm);max-height:var(--syllabus-print-row,18mm)}.sheet.monthly-fit th,.sheet.monthly-fit td{padding:1.2mm;line-height:1.12;overflow:hidden}.sheet.monthly-fit td{font-size:var(--syllabus-print-font,7pt)}.sheet.monthly-fit td span,.sheet.monthly-fit td strong{line-height:1.12;margin-bottom:.35mm}.sheet.monthly-fit .subject{font-size:var(--syllabus-print-subject-font,7pt);line-height:1.1;overflow:hidden}.sheet.monthly-fit .subject-wrap{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:normal;overflow-wrap:anywhere;line-height:1.1}.outside,.box-outside{background:#f2f2f2;color:#9a9a9a}.box-holiday{background:#e0f2fe;color:#075985}.box-exam{background:#fee2e2;color:#991b1b}.box-revision{background:#fef3c7;color:#854d0e}.box-study{background:#fff}.other,.empty{display:grid;place-items:center;height:100%;color:#9aa3ab}footer{margin-top:auto;display:flex;justify-content:space-between;align-items:center;gap:5mm;padding:4mm 2mm 1mm;border-top:1.5px solid #8fa6bd;font-size:7.5pt;font-weight:800;color:#183a5c}@media(max-width:900px){.toolbar{align-items:stretch;flex-wrap:wrap}.tabs a{font-size:11px;padding:9px 12px;min-height:40px}.tabs{order:3;width:100%}.sheet{width:calc(100% - 18px);min-height:auto;aspect-ratio:210/297;margin:9px auto;padding:4vw}.sheet h1{font-size:3vw}table{font-size:1.5vw}}@media print{body{background:#fff}.toolbar,.student-tabs{display:none}.sheet{margin:0;box-shadow:none;width:210mm;min-height:297mm;padding:10mm;border:2.2mm double #12345b;border-radius:0}.sheet.monthly-fit{height:297mm!important;min-height:297mm!important;max-height:297mm!important;overflow:hidden!important}}${previewStyle}</style></head><body><div class="toolbar"><strong>A4 Portrait Preview</strong><nav class="tabs">${tabs}</nav><button onclick="printActiveStudent()">Print Selected Child / Save PDF</button><button type="button" class="close-preview" onclick="closeSyllabusPreview()" aria-label="Close preview">✕ Close</button></div><div class="student-tabs"><strong style="color:#fff;padding:7px 2px">Students:</strong>${studentTabs}</div><main id="syllabus-preview-pages">${pages}</main>${studentScript}${previewScript}</body></html>`);
    popup.document.close();
    window.setTimeout(() => popup.document.getElementById(`syllabus-page-${activePage.key}`)?.scrollIntoView(), 120);
  };
  // TOSS_DOCUMENT_RENDERER_CONTRACT_V1_PERMANENT
  // Fixed-paper documents use the shared toss-document-* contract: exact paper size, opaque high-contrast ink, no flex-stretched tables, and hard overflow containment.
  // TOSS_V786_SYLLABUS_MONTH_FIT_DATE_SHEET_FIT
  // One selected month is rendered live at the bottom. Syllabus and Date Sheet writing auto-fit their fixed paper sizes.
  useEffect(() => {
    const wrap = host.querySelector?.('.syllabus-month-fit-paper-wrap');
    if (!wrap) return;
    const paper = wrap.querySelector('.syllabus-v4-a4-page');
    if (!paper) return;
    const fit = () => {
      const scale = Math.min(1, Math.max(1, wrap.clientWidth - 22) / paper.offsetWidth, Math.max(180, window.innerHeight - 160) / paper.offsetHeight);
      paper.style.setProperty('--syllabus-preview-scale', String(scale));
      fitSyllabusCells(paper);
    };
    fit();
    const observer = window.ResizeObserver ? new window.ResizeObserver(fit) : null;
    observer?.observe(wrap);
    window.addEventListener('resize', fit);
    return () => { observer?.disconnect(); window.removeEventListener('resize', fit); };
  });
  const renderMonthlyPage = (page, printMode = false) => {
    const pageSubjectCount = Math.max(1, subjects.length);
    const pageCellTextLengths = subjects.flatMap((subject) =>
      page.slots.map((slot, index) => (slot.enabled ? formatEntry(displayEntryAt(page, subject, index)).length : 0))
    );
    const maxCellChars = Math.max(0, ...pageCellTextLengths);
    // A4 month rows are content-aware, not stretched to fill the paper.
    // This keeps blank months compact while allowing dense chapter text to shrink inside one physical page.
    const fitRowHeight = Math.max(10, Math.min(105, Math.floor(730 / pageSubjectCount)));
    const fitFontSize = maxCellChars > 360 ? 7.4 : maxCellChars > 280 ? 7.9 : maxCellChars > 210 ? 8.5 : maxCellChars > 150 ? 9.1 : maxCellChars > 95 ? 9.8 : 10.6;
    const longestSubject = Math.max(0, ...subjects.map((subject) => String(subject || '').length));
    const fitSubjectFont = longestSubject > 28 ? 9.8 : longestSubject > 20 ? 10.6 : 11.4;
    const pageStyle = {
      '--syllabus-fit-row-height': `${fitRowHeight}px`,
      '--syllabus-fit-font-size': `${fitFontSize}px`,
      '--syllabus-fit-subject-font-size': `${fitSubjectFont}px`,
      ...(printMode
        ? {}
        : {
            width: '100%',
            maxWidth: '794px',
            minHeight: 0,
            aspectRatio: '210 / 297'
          })
    };
    const headerCells = page.slots.map((slot, index) => {
      const status = boxStatusAt(page, index);
      return h('th', { key: slot.id, className: `box-${status.type}` }, status.displayLabel || slot.label);
    });
    const bodyRows = subjects.map((subject) => {
      const cells = page.slots.map((slot, index) => {
        const status = boxStatusAt(page, index);
        return h('td', { key: `${subject}-${slot.id}`, className: `box-${status.type}` }, slot.enabled ? h('div', { className: 'syllabus-v4-cell-print', tabIndex: 0, title: formatEntry(displayEntryAt(page, subject, index)) }, formatEntry(displayEntryAt(page, subject, index))) : h('div', { className: 'syllabus-v5-outside-print' }, 'OTHER TERM'));
      });
      return h('tr', { key: subject }, h('th', { className: 'subject-cell' }, h('span', { className: 'syllabus-subject-two-line' }, subject)), ...cells);
    });
    return h(
      'article',
      {
        key: `${printMode ? 'print' : 'screen'}-${page.key}`,
        className: `syllabus-v4-a4-page toss-document-sheet toss-document-a4-portrait toss-document-syllabus toss-hard-ink-v3${printMode ? ' print-page' : ''}`,
        'data-document-renderer': 'V3_HARD_INK',
        style: pageStyle
      },
      h('style', { 'data-toss-document-hard-ink': 'v3' }, TOSS_DOCUMENT_HARD_INK_V3_INLINE),
      h('header', { className: 'syllabus-v4-a4-head' }, h('img', { src: '/icon.svg', alt: 'TOSS' }), h('div', null, h('h2', null, activeSchoolDisplayName()), h('strong', null, 'MONTHLY CLASS SYLLABUS PLAN')), h('span', { style: { borderColor: page.termColor, color: '#102d52' } }, page.termLabel)),
      h('div', { className: 'syllabus-v4-a4-meta' }, h('span', null, h('b', null, 'Session: '), academicSession.name || '—'), h('span', null, h('b', null, 'Class: '), selectedClass), h('span', null, h('b', null, 'Month: '), page.label), h('span', null, h('b', null, 'Term Duration: '), `${prettyDate(page.startDate)} – ${prettyDate(page.endDate)}`)),
      h('table', { className: 'syllabus-v4-a4-table' }, h('thead', null, h('tr', null, h('th', { className: 'subject-head' }, 'BOOK / SUBJECT'), ...headerCells)), h('tbody', null, ...bodyRows)),
      h('footer', { className: 'syllabus-v4-a4-footer' }, h('span', null, 'Class Teacher Signature: ____________________'), h('span', null, `Page ${monthPages.findIndex((item) => item.key === page.key) + 1} of ${monthPages.length}`), h('span', null, 'Principal Signature: ____________________'))
    );
  };
  const legacyCount = syllabusStore.records.filter((row) => String(row.recordType || '') === 'syllabusPlanner' && Number(row.planVersion || 0) < 8).length;
  const selectedEditorPage = editorTarget ? monthPages.find((page) => page.key === editorTarget.pageKey) || activePage : activePage;
  const selectedSlot = editorTarget ? selectedEditorPage.slots[editorTarget.slotIndex] : null;
  const termTabButtons = terms.map((term) =>
    h(
      'button',
      {
        key: term.id,
        type: 'button',
        className: selectedTermId === term.id ? 'active' : '',
        style: { '--term-color': term.color || '#20c77a' },
        onClick: () => setSelectedTermId(term.id)
      },
      h('strong', null, term.label),
      h('small', null, `${prettyDate(term.startDate, false)} – ${prettyDate(term.endDate, false)}`)
    )
  );
  const classTabButtons = classes.map((name) =>
    h(
      'button',
      {
        key: name,
        type: 'button',
        className: selectedClass === name ? 'active' : '',
        onClick: () => setSelectedClass(name)
      },
      name
    )
  );
  const monthTabButtons = termPages.map((page) =>
    h(
      'button',
      {
        key: page.key,
        type: 'button',
        className: selectedPageKey === page.key ? 'active' : '',
        onClick: () => setSelectedPageKey(page.key)
      },
      h('strong', null, page.shortLabel),
      h('small', null, `${prettyDate(page.startDate, false)} – ${prettyDate(page.endDate, false)}`)
    )
  );
  const questionRows = editorDraft.questions.map((question, index) =>
    h(
      'div',
      { className: 'syllabus-v5-question-row', key: `question-${index}` },
      h('b', null, `Q${index + 1}`),
      h('input', {
        value: question,
        placeholder: 'Write question / exercise number',
        onChange: (event) => updateQuestion(index, event.target.value)
      }),
      h(
        'button',
        {
          type: 'button',
          title: 'Remove Question',
          onClick: () => removeQuestion(index)
        },
        h(Trash2, { size: 14 })
      )
    )
  );
  const editorGridRows = subjects.map((subject) => {
    const dateCells = activePage.slots.map((slot, index) => {
      const status = boxStatusAt(activePage, index);
      const entry = entryAt(activePage, subject, index);
      const reserved = status.type !== 'study';
      const filled = !reserved && entryHasContent(entry);
      const selected = !reserved && editorTarget?.pageKey === activePage.key && editorTarget?.subject === subject && editorTarget?.slotIndex === index;
      const questionTotal = entry.questions.filter((value) => String(value || '').trim()).length;
      const buttonContent = reserved ? h(_Fragment, null, h('strong', null, status.label), h('small', null, status.reason), h('span', null, status.type.toUpperCase())) : h(_Fragment, null, h('strong', null, entry.chapterName || 'Add Chapter'), h('small', null, entry.pageFrom || entry.pageTo ? `Pages ${entry.pageFrom || '—'}–${entry.pageTo || '—'}` : 'Pages not set'), h('span', null, `${questionTotal} question${questionTotal === 1 ? '' : 's'}`),h('small',null,status.reason));
      return h(
        'td',
        { key: `${subject}-${slot.id}`, className: `box-${status.type}` },
        h(
          'button',
          {
            type: 'button',
            disabled: reserved,
            className: `syllabus-v5-cell-button box-${status.type}${filled ? ' filled' : ''}${selected ? ' selected' : ''}`,
            onClick: () => openCellEditor(activePage, subject, index)
          },
          buttonContent
        )
      );
    });
    const subjectHeader = h('th', null, h('div', { className: 'syllabus-v4-subject-name class-linked-book' }, h('span', null, subject), h('small', null, 'Class Linked')));
    return h('tr', { key: subject }, subjectHeader, ...dateCells);
  });
  const editorPanel = editorTarget
    ? h(
        'section',
        { className: 'syllabus-v5-cell-editor syllabus-v12-cell-editor' },
        h(
          'header',
          null,
          h('div', null, h('span', null, 'CHAPTER ENTRY BOX · SELECTED STUDY PERIOD'), h('h3', null, `${editorTarget.subject} — ${selectedSlot?.label || ''}`), h('small', null, `Choose a Chapter, confirm Lesson / Exercise pages and place it on available Study days · ${boxStatusAt(selectedEditorPage,editorTarget.slotIndex).reason||""}`)),
          h(
            'button',
            {
              type: 'button',
              className: 'outline-button',
              onClick: clearEditorBox
            },
            h(Trash2, { size: 15 }),
            'Clear Box'
          )
        ),
        h(
          'div',
          { className: 'syllabus-v8-editor-chapter-tools' },
          h(
            'label',
            null,
            h('span', null, 'Choose Chapter from Step 4'),
            h(
              'select',
              {
                value: editorDraft.chapterId || '',
                onChange: (event) => {
                  const chapter = selectedBookChapterPlan.chapters.find((item) => item.id === event.target.value);
                  if (chapter) loadChapterIntoEditor(chapter);
                }
              },
              h('option', { value: '' }, selectedBookChapterPlan.chapters.length ? 'Select Chapter' : 'Create compact Chapter rows first'),
              ...selectedBookChapterPlan.chapters.map((chapter) => h('option', { key: chapter.id, value: chapter.id }, `${chapter.number}. ${chapter.name} · ${terms.find((term) => term.id === chapter.termId)?.label || 'Term'}`))
            )
          )
        ),
        h(
          'div',
          { className: 'syllabus-v5-editor-fields syllabus-v12-editor-fields' },
          h(
            'label',
            { className: 'wide' },
            h('span', null, 'Chapter Name'),
            h('input', {
              value: editorDraft.chapterName,
              placeholder: 'Chapter name',
              onChange: (event) => updateDraft('chapterName', event.target.value)
            })
          ),
          h(
            'label',
            null,
            h('span', null, 'Lesson Page From'),
            h('input', {
              value: editorDraft.pageFrom,
              placeholder: '3',
              onChange: (event) => updateDraft('pageFrom', event.target.value)
            })
          ),
          h(
            'label',
            null,
            h('span', null, 'Lesson Page To'),
            h('input', {
              value: editorDraft.pageTo,
              placeholder: '5',
              onChange: (event) => updateDraft('pageTo', event.target.value)
            })
          ),
          h(
            'label',
            null,
            h('span', null, 'Exercise Page From'),
            h('input', {
              value: editorDraft.exercisePageFrom,
              placeholder: '6',
              onChange: (event) => updateDraft('exercisePageFrom', event.target.value)
            })
          ),
          h(
            'label',
            null,
            h('span', null, 'Exercise Page To'),
            h('input', {
              value: editorDraft.exercisePageTo,
              placeholder: '9',
              onChange: (event) => updateDraft('exercisePageTo', event.target.value)
            })
          ),
          h(
            'label',
            { className: 'wide' },
            h('span', null, 'Exercise Title'),
            h('input', {
              value: editorDraft.exerciseTitle,
              placeholder: 'Exercise A / Written Work',
              onChange: (event) => updateDraft('exerciseTitle', event.target.value)
            })
          ),
          h(
            'label',
            { className: 'wide' },
            h('span', null, 'Classwork / Learning Objective'),
            h('textarea', {
              value: editorDraft.classwork,
              placeholder: 'Read, explain, activity or written work',
              onChange: (event) => updateDraft('classwork', event.target.value)
            })
          ),
          h(
            'label',
            { className: 'wide' },
            h('span', null, 'Homework'),
            h('input', {
              value: editorDraft.homework,
              placeholder: 'Homework / practice',
              onChange: (event) => updateDraft('homework', event.target.value)
            })
          ),
          h(
            'label',
            { className: 'wide' },
            h('span', null, 'Notes'),
            h('input', {
              value: editorDraft.notes,
              placeholder: 'Important note',
              onChange: (event) => updateDraft('notes', event.target.value)
            })
          )
        ),
        h(
          'div',
          { className: 'syllabus-v5-questions' },
          h(
            'div',
            { className: 'syllabus-v5-questions-head' },
            h('strong', null, 'Exercise Questions — one per line'),
            h(
              'button',
              {
                type: 'button',
                className: 'secondary-button',
                onClick: addQuestion
              },
              h(Plus, { size: 15 }),
              'Add Question'
            )
          ),
          ...questionRows
        ),
        h(
          'footer',
          null,
          h('span', null, 'A Chapter is kept inside its assigned Term. Auto Divide places lesson first and exercise in the next available Study box.'),
          h(
            'button',
            {
              type: 'button',
              className: 'primary-button',
              onClick: saveEditorBox
            },
            h(Save, { size: 17 }),
            'Save Chapter & Place in Box'
          )
        )
      )
    : h('section', { className: 'syllabus-v5-cell-editor syllabus-v9-empty-editor' }, h('header', null, h('div', null, h('span', null, 'CHAPTER ENTRY BOX'), h('h3', null, selectedBook || 'Select a Class-linked Book'), h('small', null, 'Click a green Study box. Then choose one of the Chapter Details created in Step 4.'))), h('div', { className: 'syllabus-v9-empty-editor-body' }, h(BookOpen, { size: 26 }), h('strong', null, 'No Study box selected'), h('span', null, 'Exam, Revision and Holiday boxes are protected automatically by the Academic Calendar.')));
  const editorTableHeaders = activePage.slots.map((slot, index) => {
    const status = boxStatusAt(activePage, index);
    return h('th', { key: slot.id, className: `box-${status.type}` }, h('span', null, status.displayLabel || slot.label), status.type !== 'outside' ? h('small', null, status.reason) : null);
  });
  const bookTabButtons = subjects.map((subject) =>
    h(
      'button',
      {
        type: 'button',
        key: subject,
        className: `syllabus-v5-book-tab${selectedBook === subject ? ' active' : ''}`,
        onClick: () => openBookTab(subject)
      },
      subject
    )
  );
  const chapterDetailRows = selectedBookChapterPlan.chapters.map((chapter) =>
    h(
      'article',
      {
        className: 'syllabus-v14-page-card',
        key: chapter.id,
        title: `${chapter.name} · ${terms.find((term) => term.id === chapter.termId)?.label || 'Term'}`
      },
      h('b', { className: 'chapter-number' }, String(chapter.number).padStart(2, '0')),
      h(
        'div',
        { className: 'page-mini-section lesson-pages' },
        h('span', null, 'LESSON P'),
        h(
          'div',
          { className: 'page-mini-inputs' },
          h('input', {
            value: chapter.lessonPageFrom,
            placeholder: 'From',
            inputMode: 'numeric',
            'aria-label': `Chapter ${chapter.number} lesson page from`,
            onChange: (event) => updateChapterDetail(chapter.id, 'lessonPageFrom', event.target.value)
          }),
          h('input', {
            value: chapter.lessonPageTo,
            placeholder: 'To',
            inputMode: 'numeric',
            'aria-label': `Chapter ${chapter.number} lesson page to`,
            onChange: (event) => updateChapterDetail(chapter.id, 'lessonPageTo', event.target.value)
          })
        )
      ),
      h('i', { className: 'page-mini-divider', 'aria-hidden': 'true' }),
      h(
        'div',
        { className: 'page-mini-section exercise-pages' },
        h('span', null, 'EXERCISE'),
        h(
          'div',
          { className: 'page-mini-inputs' },
          h('input', {
            value: chapter.exercisePageFrom,
            placeholder: 'From',
            inputMode: 'numeric',
            'aria-label': `Chapter ${chapter.number} exercise page from`,
            onChange: (event) => updateChapterDetail(chapter.id, 'exercisePageFrom', event.target.value)
          }),
          h('input', {
            value: chapter.exercisePageTo,
            placeholder: 'To',
            inputMode: 'numeric',
            'aria-label': `Chapter ${chapter.number} exercise page to`,
            onChange: (event) => updateChapterDetail(chapter.id, 'exercisePageTo', event.target.value)
          })
        )
      )
    )
  );
  const termChapterCounts = useMemo(() => Object.fromEntries(terms.map((term) => [term.id, selectedBookChapterPlan.chapters.filter((chapter) => chapter.termId === term.id).length])), [terms.map((term) => term.id).join('|'), selectedBookChapterPlan.chapters.map((chapter) => `${chapter.id}:${chapter.termId}`).join('|')]);
  const statBoxes = (stats, chapterCount = selectedBookChapterPlan.chapters.length) =>
    h(
      'div',
      { className: 'syllabus-v7-box-stats syllabus-v11-stat-boxes' },
      [
        ['Chapters', chapterCount, 'total'],
        ['Study days', stats.studyDays||0, 'study'],
        ['Revision days', stats.revisionDays||0, 'revision'],
        ['Exam days', stats.examDays||0, 'exam'],
        ['Non-study days', stats.holidayDays||0, 'holiday']
      ].map(([label, value, tone]) => h('div', { key: label, className: `tone-${tone}` }, h('span', null, label), h('strong', null, value)))
    );
  const termCalculationLines = termBoxStats.map((stats, index) =>
    h(
      'div',
      {
        className: 'syllabus-v11-flow-line term-calculation-line',
        key: stats.id,
        style: { '--term-color': stats.color }
      },
      h('div', { className: 'syllabus-v11-line-title' }, h('b', null, String(index + 6)), h('div', null, h('strong', null, `${stats.label} Calculation`), h('span', null, `${prettyDate(stats.startDate)} – ${prettyDate(stats.endDate)}`))),
      statBoxes(stats, termChapterCounts[stats.id] || 0)
    )
  );
  return h(
    _Fragment,
    null,
    h(PageHeader, {
      label: 'SYLLABUS & PLANNING',
      title: 'Syllabus Manager · Class-linked Books & Chapter Planner',
      description: 'Term → Class → Class-linked Book → Total Chapters. Enter only Lesson and Exercise page ranges in compact Chapter cards. Term assignment and Chapter numbering stay automatic; Auto Divide keeps every complete Chapter inside one Term and updates monthly pages.'
    }),
    h(
      'section',
      { className: 'panel syllabus-v11-flow-panel' },
      h('div', { className: 'syllabus-v11-flow-line' }, h('div', { className: 'syllabus-v11-line-title' }, h('b', null, '1'), h('div', null, h('strong', null, 'Select Term'), h('span', null, 'Exact dates from Academic Calendar'))), h('div', { className: 'syllabus-v5-term-tabs syllabus-v11-tabs' }, ...termTabButtons)),
      h('div', { className: 'syllabus-v11-flow-line' }, h('div', { className: 'syllabus-v11-line-title' }, h('b', null, '2'), h('div', null, h('strong', null, 'Select Class'), h('span', null, 'No horizontal scroll'))), h('div', { className: 'syllabus-v5-class-tabs no-scroll syllabus-v11-tabs' }, ...classTabButtons)),
      h('div', { className: 'syllabus-v11-flow-line' }, h('div', { className: 'syllabus-v11-line-title' }, h('b', null, '3'), h('div', null, h('strong', null, 'Select Book'), h('span', null, 'Books linked from Academic Session → Class Subjects'))), h('div', { className: 'syllabus-v5-book-tabs syllabus-v11-tabs' }, ...bookTabButtons)),
      h(
        'div',
        {
          className: 'syllabus-v11-flow-line syllabus-v11-total-line syllabus-v12-total-line'
        },
        h('div', { className: 'syllabus-v11-line-title' }, h('b', null, '4'), h('div', null, h('strong', null, 'Set Total Chapters & Complete Details'), h('span', null, selectedBook || 'Select a Book first'))),
        h(
          'div',
          { className: 'syllabus-v12-total-workspace' },
          h(
            'div',
            { className: 'syllabus-v11-total-control' },
            h(
              'label',
              { className: 'syllabus-v10-total-chapters' },
              h('span', null, 'TOTAL CHAPTERS'),
              h('input', {
                type: 'number',
                min: 1,
                max: 200,
                inputMode: 'numeric',
                value: totalChaptersDraft,
                placeholder: 'Example: 10',
                onChange: (event) => setTotalChaptersDraft(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    applyTotalChapters();
                  }
                }
              })
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'secondary-button syllabus-v10-set-chapters',
                onClick: applyTotalChapters
              },
              h(Save, { size: 15 }),
              selectedBookChapterPlan.chapters.length ? 'Update Chapter Count' : 'Create Chapter Details'
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'primary-button',
                disabled: !selectedBookChapterPlan.chapters.length,
                onClick: autoDistributeSelectedBook
              },
              h(RefreshCw, { size: 15 }),
              'Save Details & Auto Divide Whole Year'
            )
          ),
          selectedBookChapterPlan.chapters.length ? h('section', { className: 'syllabus-v12-chapter-details' }, h('header', null, h('div', null, h('strong', null, `${selectedBook} · ${selectedBookChapterPlan.chapters.length} Chapters`), h('span', null, 'One compact row per Chapter. Select its Term, enter Chapter name, Lesson page numbers and Exercise page numbers. The Chapter will never continue into the next Term.')), h('em', null, '1–2 Line Compact Entry')), h('div', { className: 'syllabus-v12-chapter-detail-list' }, ...chapterDetailRows)) : h('div', { className: 'syllabus-v12-no-chapters' }, h(BookOpen, { size: 20 }), h('span', null, 'Enter Total Chapters and create compact Chapter rows.'))
        )
      ),
      h('div', { className: 'syllabus-v11-flow-line yearly-calculation-line' }, h('div', { className: 'syllabus-v11-line-title' }, h('b', null, '5'), h('div', null, h('strong', null, 'Yearly Total Calculation'), h('span', null, `${yearBoxStats.total} total calendar boxes for Session ${academicSession.name}`))), statBoxes(yearBoxStats)),
      ...termCalculationLines,
      h(
        'div',
        { className: 'syllabus-v11-flow-actions' },
        h('div', { className: 'syllabus-v5-boundary-card' }, h(CalendarDays, { size: 24 }), h('div', null, h('strong', null, `${activeTerm?.label || 'Term'} ends ${prettyDate(activeTerm?.endDate)}`), nextTerm ? h('span', null, `${nextTerm.label} starts ${prettyDate(nextTerm.startDate)}.`) : h('span', null, 'Final Term of the Academic Session.'))),
        h(
          'button',
          {
            type: 'button',
            className: 'primary-button syllabus-v4-save',
            disabled: busy || !session.canEdit(),
            onClick: () => void savePlan()
          },
          h(Save, { size: 18 }),
          busy ? 'Saving…' : 'Save All Monthly Pages'
        )
      )
    ),
    message
      ? h(
          'div',
          {
            className: message.startsWith('Error:') ? 'form-message error' : 'form-message success'
          },
          message
        )
      : null,
    h(
      'div',
      { className: 'syllabus-v4-layout syllabus-v5-layout syllabus-v6-layout' },
      h(
        'section',
        {
          className: 'panel syllabus-v4-editor syllabus-v5-editor syllabus-v6-chapter-panel'
        },
        h('div', { className: 'syllabus-v4-editor-head' }, h('div', null, h('span', null, 'CHAPTER & QUESTION EDITOR'), h('h2', null, `${activePage.label} · ${activePage.termLabel} · ${selectedClass}`), h('p', null, 'Click a green Study box to place or adjust a Chapter. Lesson pages come first; Exercise pages follow in the next Study box when capacity allows.')), h('div', { className: 'syllabus-v9-class-linked-badge' }, h(CheckCircle2, { size: 16 }), h('div', null, h('strong', null, selectedBook || 'Select Book'), h('span', null, 'Book list is linked from Academic Session → Class Subjects')))),
        editorPanel,
        h(
          'div',
          { className: 'syllabus-v4-editor-footer syllabus-v6-editor-footer' },
          h(
            'label',
            null,
            h('input', {
              type: 'checkbox',
              checked: publishedToParents,
              disabled: true
            }),
            ' Parent publishing disabled during Master review'
          ),
          h('span', null, `${subjects.length} books · ${yearBoxStats.study} Study · ${yearBoxStats.revision} Revision · ${yearBoxStats.exam} Exam · ${yearBoxStats.holiday} Holiday boxes`),
          h(
            'button',
            {
              type: 'button',
              className: 'primary-button',
              disabled: busy || !session.canEdit(),
              onClick: () => void savePlan()
            },
            h(Save, { size: 17 }),
            activePlan ? 'Save All & Update Pages' : 'Save & Generate Pages'
          )
        )
      ),
      h(
        'section',
        {
          className: 'panel syllabus-v4-preview syllabus-v5-monthly-table-panel'
        },
        h(
          'div',
          { className: 'syllabus-v4-preview-head syllabus-v6-table-head' },
          h('div', null, h('span', null, 'MONTHLY BOOK / SUBJECT TABLE'), h('h2', null, `${activePage.label} · ${activePage.termLabel} · ${selectedClass}`), h('small', null, 'Click any active date box to edit its Chapter, Pages and Questions.')),
          h(
            'div',
            null,
            h(
              'button',
              {
                type: 'button',
                className: 'secondary-button',
                onClick: openPrintPreview
              },
              h(Printer, { size: 16 }),
              'Open A4 Print / Preview'
            )
          )
        ),
        h(
          'div',
          {
            className: 'syllabus-v4-month-tabs syllabus-v5-month-tabs syllabus-v6-month-tabs'
          },
          ...monthTabButtons
        ),
        h(
          'div',
          {
            className: 'syllabus-v4-grid-wrap syllabus-v5-grid-wrap syllabus-v6-grid-wrap'
          },
          h('table', { className: 'syllabus-v4-editor-table syllabus-v5-editor-table' }, h('thead', null, h('tr', null, h('th', null, 'BOOK / SUBJECT'), ...editorTableHeaders)), h('tbody', null, ...editorGridRows))
        ),
        h('div', { className: 'syllabus-v6-table-note' }, h(CheckCircle2, { size: 16 }), h('span', null, 'Calendar-linked boxes use exact Term, Exam, Revision, Holiday, Test and Result dates. Mixed boxes list the reserved dates; chapters use only their available Study days. Five-day revision is a fallback when no dates have been saved.'))
      )
    ),
    h(
      'section',
      { className: 'panel syllabus-month-fit-live-view' },
      h(
        'header',
        { className: 'syllabus-month-fit-live-head' },
        h('div', null, h('span', null, 'ONE MONTH LIVE SYLLABUS VIEW'), h('h2', null, `${activePage.label} · ${activePage.termLabel} · ${selectedClass}`), h('small', null, 'Only the selected month is shown here. Writing auto-fits the fixed syllabus page and Subject names wrap to a maximum of two lines.')),
        h(
          'button',
          {
            type: 'button',
            className: 'secondary-button',
            onClick: openPrintPreview
          },
          h(Printer, { size: 16 }),
          ' Print / PDF'
        )
      ),
      h(
        'div',
        { className: 'syllabus-month-fit-tabs' },
        ...monthPages.map((page) =>
          h(
            'button',
            {
              key: `live-month-${page.key}`,
              type: 'button',
              className: selectedPageKey === page.key ? 'active' : '',
              onClick: () => setSelectedPageKey(page.key)
            },
            h('strong', null, page.shortLabel),
            h('small', null, `${prettyDate(page.startDate, false)} – ${prettyDate(page.endDate, false)}`)
          )
        )
      ),
      h('div', { className: 'syllabus-month-fit-paper-wrap' }, renderMonthlyPage(activePage, false))
    ),
    legacyCount ? h('div', { className: 'syllabus-v4-legacy-note' }, `${legacyCount} older syllabus record${legacyCount === 1 ? '' : 's'} remain safely preserved in Firebase and can be upgraded when saved.`) : null,
    h(
      'div',
      {
        className: 'syllabus-print-pages syllabus-v4-print-pages',
        'aria-hidden': 'true'
      },
      ...monthPages.map((page) => renderMonthlyPage(page, true))
    )
  );
}
const root=window.__TOSS_VENDOR__.ReactDOMClient.createRoot(host);
root.render(h(SyllabusManager,{session}));
return ()=>root.unmount();
};
})();
