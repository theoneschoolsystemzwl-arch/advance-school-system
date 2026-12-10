'use strict';

const { createHash } = require('node:crypto');
const { enrollmentIdentity } = require('./school-attendance.cjs');

// Calculator and payment allocation from Master 7290cb7401681565b920df90a15674ab1383a69a.
// These pure functions retain the current ledger aggregation, carry and refund rules.
function parseAcademicDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}
function feeLedgerNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : 0;
}
function feeLedgerAmount(value) {
  return feeLedgerNumber(value);
}
function feeLedgerMoney(value) {
  return `PKR ${feeLedgerAmount(value).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}
function feeLedgerStatus(total, totalPaid, discount, balance) {
  if (feeLedgerNumber(total) <= 0) return 'clear';
  if (feeLedgerNumber(balance) <= 0) return 'paid';
  if (feeLedgerNumber(totalPaid) <= 0 && feeLedgerNumber(discount) <= 0) return 'unpaid';
  return 'partial';
}
function recalculateFeeLedgerMonths(monthSeries, sourceMonths = {}, admissionMonthlyFee = 0, openingBalance = 0, feeSchedule = {}) {
  const aggregationSignature = String(feeSchedule?.aggregationSignature || '').trim();
  const result = {};
  let carry = feeLedgerNumber(openingBalance);
  const duesRowsMap = new Map();
  Object.entries(feeSchedule?.admissionDuesByStudent || {}).forEach(([key, raw]) => {
    const row = raw && typeof raw === 'object' ? raw : {};
    const studentKey = String(row?.studentId || row?.admissionNo || key || '').trim().toUpperCase();
    if (!studentKey) return;
    duesRowsMap.set(studentKey, row);
  });
  const duesRows = Array.from(duesRowsMap.values());
  const totals = duesRows.length
    ? duesRows.reduce((sum, row) => ({
        monthlyFee: sum.monthlyFee + feeLedgerNumber(row?.monthlyFee),
        transport: sum.transport + feeLedgerNumber(row?.transport),
        examTestFund: sum.examTestFund + feeLedgerNumber(row?.examTestFund),
        fridayTestFund: sum.fridayTestFund + feeLedgerNumber(row?.fridayTestFund),
        security: sum.security + feeLedgerNumber(row?.security),
        books: sum.books + feeLedgerNumber(row?.books),
        uniform: sum.uniform + feeLedgerNumber(row?.uniform)
      }), { monthlyFee: 0, transport: 0, examTestFund: 0, fridayTestFund: 0, security: 0, books: 0, uniform: 0 })
    : { monthlyFee: feeLedgerNumber(admissionMonthlyFee), transport: 0, examTestFund: 0, fridayTestFund: 0, security: 0, books: 0, uniform: 0 };
  const terms = Array.isArray(feeSchedule?.terms) ? feeSchedule.terms : [];
  const examTermCount = terms.length || 0;
  const examShare = (index, count, total) => {
    const safeCount = Math.max(1, Number(count) || 1);
    const safeIndex = Math.max(0, Number(index) || 0);
    const safeTotal = feeLedgerAmount(total);
    const base = Math.floor(safeTotal / safeCount);
    const remainder = safeTotal - (base * safeCount);
    return base + (safeIndex < remainder ? 1 : 0);
  };
  const fridayMonths = monthSeries.filter((month) => {
    const monthNumber = Number(String(month?.key || '').slice(5, 7));
    return monthNumber !== 6 && monthNumber !== 7;
  });
  const fridayShare = fridayMonths.length > 0 ? totals.fridayTestFund / fridayMonths.length : 0;
  const firstMonthKey = monthSeries[0]?.key || '';
  const monthIsActiveForStudent = (student, month) => {
    const leaveDate = parseAcademicDate(student?.leavingDate);
    const reactivationDate = parseAcademicDate(student?.reactivationDate);
    const monthStart = parseAcademicDate(month?.startDate || String(month?.key || '').slice(0, 7) + '-01');
    if (student.admissionDate && String(month.key) < String(student.admissionDate).slice(0,7)) return false;
    const leaveMonthStart = leaveDate ? new Date(leaveDate.getFullYear(), leaveDate.getMonth(), 1) : null;
    const reactivationMonthStart = reactivationDate ? new Date(reactivationDate.getFullYear(), reactivationDate.getMonth(), 1) : null;

    // A reactivation date is valid only when it is on/after the leave date.
    const validReactivationMonth = reactivationMonthStart && (!leaveMonthStart || reactivationMonthStart >= leaveMonthStart)
      ? reactivationMonthStart
      : null;

    // Fee stops starting from the leave month, but remains chargeable for all
    // months before the leave month. When reactivated, fee resumes from the
    // reactivation month without back-charging the leave gap.
    if (monthStart) {
      if (validReactivationMonth && monthStart >= validReactivationMonth) return true;
      if (leaveMonthStart) return monthStart < leaveMonthStart;
    }

    // No dated leave window: use the explicit current status.
    if (leaveDate) return String(student?.status || 'active').toLowerCase() !== 'leave' || !!validReactivationMonth;
    return String(student?.status || 'active').toLowerCase() !== 'leave';
  };

  // IMPORTANT: A later Leave/Reactivate status change must never rewrite an
  // already-recorded historical month before the first status transition.
  // Those months are financial history and must remain exactly as they were
  // before the student left. Future months are recalculated from the dated
  // Leave/Active boundary above.
  const firstFeeStatusTransitionMonth = duesRows
    .flatMap((student) => [student?.leavingDate, student?.reactivationDate])
    .map((value) => parseAcademicDate(value))
    .filter(Boolean)
    .map((date) => new Date(date.getFullYear(), date.getMonth(), 1))
    .sort((a, b) => a.getTime() - b.getTime())[0] || null;
  const activeTotalsForMonth = (activeStudents) => activeStudents.reduce((sum, student) => {
    return {
      monthlyFee: sum.monthlyFee + feeLedgerNumber(student?.monthlyFee),
      examTestFund: sum.examTestFund + feeLedgerNumber(student?.examTestFund),
      fridayTestFund: sum.fridayTestFund + feeLedgerNumber(student?.fridayTestFund),
      security: sum.security + feeLedgerNumber(student?.security),
      books: sum.books + feeLedgerNumber(student?.books),
      uniform: sum.uniform + feeLedgerNumber(student?.uniform),
      transport: sum.transport + feeLedgerNumber(student?.transport)
    };
  }, { monthlyFee: 0, examTestFund: 0, fridayTestFund: 0, security: 0, books: 0, uniform: 0, transport: 0 });
  monthSeries.forEach((month) => {
    const saved = sourceMonths?.[month.key] && typeof sourceMonths[month.key] === 'object' ? sourceMonths[month.key] : {};
    const isFirstMonth = month.key === firstMonthKey;
    // `carry` is intentionally signed:
    //   + value = Previous Due
    //   - value = Previous Credit/Advance from the prior month.
    // A negative carry is shown directly in Previous Dues so the credit is
    // visible in the next month. The applied part is mirrored into Previous Paid
    // as a negative amount, then the real payment is posted into the current
    // month's Paid fields. This makes 2,000 + (-500) = 1,500 while preserving
    // the visible -500 history.
    // Month 1 Previous Dues is a manual opening-balance field.
    // For all later months Previous Dues remains the dynamic carry from the
    // immediately preceding month's final balance.
    const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
    const previousDue = isFirstMonth && hasOwn(saved, 'previousDue')
      ? feeLedgerNumber(saved.previousDue)
      : feeLedgerNumber(carry);
    const previousCredit = Math.max(0, -previousDue);
    const activeStudents=duesRows.filter(student=>monthIsActiveForStudent(student,month));
    const active = activeTotalsForMonth(activeStudents);
    const monthStart = parseAcademicDate(month?.startDate || String(month?.key || '').slice(0, 7) + '-01');
    const historicalBeforeTransition = Boolean(
      monthStart &&
      firstFeeStatusTransitionMonth &&
      monthStart < firstFeeStatusTransitionMonth
    );
    const monthExamTermIndex = terms.findIndex((term) => String(term?.examStartDate || term?.examEndDate || '').slice(0, 7) === String(month?.key || '').slice(0, 7));
    const activeExamShare = monthExamTermIndex >= 0 ? examShare(monthExamTermIndex, examTermCount, active.examTestFund) : 0;
    const fridayMonthIndex = fridayMonths.findIndex((item) => item.key === month.key);
    const activeFridayShare = fridayMonthIndex >= 0 ? examShare(fridayMonthIndex, fridayMonths.length, active.fridayTestFund) : 0;
    const oneTime=activeStudents.filter(student=>month.key===(student.admissionDate&&String(student.admissionDate).slice(0,7)>firstMonthKey?String(student.admissionDate).slice(0,7):firstMonthKey)).reduce((sum,student)=>{for(const k of ['books','uniform','transport','security'])sum[k]+=feeLedgerNumber(student[k]);return sum},{books:0,uniform:0,transport:0,security:0});
    const firstMonthOneTimeActive = Object.values(oneTime).some(v=>v>0);

    // When a ledger already exists, keep the recorded historical charges before
    // the first Leave/Active transition. This prevents a later Leave operation
    // from retroactively clearing February-July (or any earlier session months).
    // If there is no saved history for that month, calculate it normally.
    const hasRecordedHistory = historicalBeforeTransition && feeLedgerNumber(saved.total) > 0;
    // Parent Fee Ledger is consolidated across every linked child. Older ledgers
    // can contain a stale single-child charge even after a second/third child
    // is linked. Repair only those obvious single-child snapshots here; values
    // manually edited on the Fee Card are respected through _manualDueFields.
    const savedAggregationSignature = String(saved?._feeAggregationSignature || '').trim();
    // When the linked-child fee source changes (for example a second/third
    // student is added to the Parent AC), an older month can still contain a
    // one-child snapshot. Treat that month as stale for one recalculation pass
    // so the consolidated Parent ledger is rebuilt from ALL linked students.
    // Once the new signature is stored, later manual Due edits remain editable
    // and are preserved normally.
    const aggregationChanged = !!aggregationSignature && aggregationSignature !== savedAggregationSignature;
    const manualDueFields = !aggregationChanged && saved?._manualDueFields && typeof saved._manualDueFields === 'object'
      ? saved._manualDueFields
      : {};
    const singleChildStaleRepair = (savedValue, expectedValue, studentField, sourceFields = [studentField]) => {
      const savedAmount = feeLedgerAmount(savedValue);
      const expectedAmount = feeLedgerAmount(expectedValue);
      const sourceKeys = Array.isArray(sourceFields) && sourceFields.length ? sourceFields : [studentField];
      // When multiple linked students exist, an old Parent ledger can carry
      // a value equal to exactly one child's charge. That is a stale
      // single-child snapshot, even if an older build marked the field as
      // manually editable. Parent-level aggregation must win for this exact
      // stale pattern so the second/third child's dues are never omitted.
      // IMPORTANT: ledger field names do not always match the Student source
      // field names (e.g. tuitionFee <- monthlyFee, testFund <- examTestFund).
      const matchesOneChild = duesRows.some((student) =>
        sourceKeys.some((sourceKey) => feeLedgerAmount(student?.[sourceKey]) === savedAmount)
      );
      // A zero saved charge can also be a stale single-child snapshot when the
      // Parent ledger was created before this child's fee data was copied into
      // the consolidated ledger. Do NOT keep that stale zero when the current
      // aggregate has a real amount, unless the user explicitly marked the
      // field as a manual override.
      // If the current eligible child set/fee sources changed (including a deleted
      // student being removed), rebuild the charge from the current aggregate.
      // Preserve actual payment/discount/advance history separately.
      if (aggregationChanged) {
        return expectedAmount;
      }
      if (manualDueFields?.[studentField] === true) {
        return savedAmount;
      }
      // Parent Fee Ledger must be a true live aggregate for every currently
      // existing Admission/Student. Once a student is permanently deleted, the
      // old family-level snapshot must NEVER keep contributing. Therefore every
      // non-manual due field is rebuilt from the current eligible child set, even
      // when only one child remains after a deletion.
      if (duesRows.length > 0) {
        return expectedAmount;
      }
      return savedAmount;
    };
    const historicalTuitionFee = hasOwn(saved, 'tuitionFee')
      ? singleChildStaleRepair(saved.tuitionFee, active.monthlyFee, 'tuitionFee', ['monthlyFee','tuitionFee'])
      : feeLedgerAmount(active.monthlyFee);
    const historicalTestFund = hasOwn(saved, 'testFund')
      ? singleChildStaleRepair(saved.testFund, activeExamShare, 'testFund', ['examTestFund','testFund'])
      : feeLedgerAmount(activeExamShare);
    const historicalFridayFund = hasOwn(saved, 'fridayFund')
      ? singleChildStaleRepair(saved.fridayFund, activeFridayShare, 'fridayFund', ['fridayTestFund','fridayFund'])
      : feeLedgerAmount(activeFridayShare);
    const historicalBooksExpected = feeLedgerAmount(oneTime.books);
    const historicalBooks = firstMonthOneTimeActive
      ? historicalBooksExpected
      : (hasOwn(saved, 'books') ? singleChildStaleRepair(saved.books, historicalBooksExpected, 'books') : historicalBooksExpected);
    const historicalGeneratorFund = hasOwn(saved, 'generatorFund')
      ? feeLedgerAmount(saved.generatorFund)
      : feeLedgerAmount(0);
    const historicalUniformExpected = feeLedgerAmount(oneTime.uniform);
    const historicalUniform = firstMonthOneTimeActive
      ? historicalUniformExpected
      : (hasOwn(saved, 'uniform') ? singleChildStaleRepair(saved.uniform, historicalUniformExpected, 'uniform') : historicalUniformExpected);
    const historicalTransportExpected = feeLedgerAmount(oneTime.transport);
    const historicalTransport = firstMonthOneTimeActive
      ? historicalTransportExpected
      : (hasOwn(saved, 'transport') ? singleChildStaleRepair(saved.transport, historicalTransportExpected, 'transport') : historicalTransportExpected);
    const historicalSecurityExpected = feeLedgerAmount(oneTime.security);
    const historicalSecurity = firstMonthOneTimeActive
      ? historicalSecurityExpected
      : (hasOwn(saved, 'security') ? singleChildStaleRepair(saved.security, historicalSecurityExpected, 'security') : historicalSecurityExpected);

    const currentCharges = [historicalTuitionFee, feeLedgerAmount(saved.academyFee), historicalTestFund, historicalFridayFund, historicalBooks, historicalGeneratorFund, historicalUniform, historicalTransport, feeLedgerAmount(saved.canteen), feeLedgerAmount(saved.shop), feeLedgerAmount(saved.other), historicalSecurity].reduce((sum, value) => sum + feeLedgerAmount(value), 0);
    const creditAppliedForPrevious = Math.min(previousCredit, Math.max(0, currentCharges));
    const row = {
      monthKey: month.key,
      monthLabel: month.label,
      monthOrder: month.order,
      startDate: month.startDate,
      endDate: month.endDate,
      previousDue,
      previousCredit,
      // IMPORTANT: Previous Due and Previous Paid are separate running values.
      // A negative Previous Due is a CREDIT, never an automatic payment.
      // Therefore a negative Previous Due must NOT be copied into Previous Paid.
      // Previous Paid becomes negative only after this month's real payment
      // consumes that credit. Positive Previous Due may have a recorded
      // Previous Paid amount when this month's payment was actually allocated
      // against an older outstanding due.
      previousPaid: 0,
      // Persist manual-Due markers through recalculation/save/reload.
      _manualDueFields: { ...(manualDueFields || {}) },
      // Portion of this month's displayed Paid fields supplied by a prior-month
      // credit rather than fresh cash. This prevents retroactive recalculation
      // from subtracting a newly-added earlier-month credit from an already-paid
      // later month.
      creditTopUpPaid: feeLedgerAmount(saved.creditTopUpPaid),
      tuitionFee: historicalTuitionFee,
      tuitionFeePaid: feeLedgerAmount(saved.tuitionFeePaid),
      academyFee: feeLedgerAmount(saved.academyFee),
      academyFeePaid: feeLedgerAmount(saved.academyFeePaid),
      testFund: historicalTestFund,
      testFundPaid: feeLedgerAmount(saved.testFundPaid),
      fridayFund: historicalFridayFund,
      fridayFundPaid: feeLedgerAmount(saved.fridayFundPaid),
      books: historicalBooks,
      booksPaid: feeLedgerAmount(saved.booksPaid),
      generatorFund: historicalGeneratorFund,
      generatorFundPaid: feeLedgerAmount(saved.generatorFundPaid),
      uniform: historicalUniform,
      uniformPaid: feeLedgerAmount(saved.uniformPaid),
      transport: historicalTransport,
      transportPaid: feeLedgerAmount(saved.transportPaid),
      canteen: feeLedgerAmount(saved.canteen),
      canteenPaid: feeLedgerAmount(saved.canteenPaid),
      shop: feeLedgerAmount(saved.shop),
      shopPaid: feeLedgerAmount(saved.shopPaid),
      other: feeLedgerAmount(saved.other),
      otherPaid: feeLedgerAmount(saved.otherPaid),
      security: historicalSecurity,
      securityPaid: feeLedgerAmount(saved.securityPaid),
      discount: feeLedgerAmount(saved.discount),
      note: String(saved.note || ''),
      advance: feeLedgerAmount(saved.advance),
      _feeAggregationSignature: aggregationSignature || savedAggregationSignature
    };
    // Apply any prior-month credit exactly once against this month's payable amount.
    // The signed Previous Dues value already contains the credit, so do not
    // subtract it a second time.
    // DYNAMIC PREVIOUS-CREDIT RULE:
    // A negative Previous Dues value is a credit from the prior month. It must
    // reduce THIS month's payable charges automatically, but it must never be
    // treated as a payment until the user actually submits money in this month.
    // Positive Previous Dues remain normal arrears and are added to charges.
    const previousArrears = Math.max(0, feeLedgerNumber(row.previousDue));
    const previousCreditForMonth = Math.max(0, -feeLedgerNumber(row.previousDue));
    const creditApplied = Math.min(previousCreditForMonth, Math.max(0, currentCharges));
    const effectiveTotal = feeLedgerAmount(
      previousArrears + currentCharges - creditApplied
    );
    // Previous Paid is ONLY for real money actually allocated to a POSITIVE
    // Previous Due. A negative Previous Due is a credit/offset, not a payment.
    // Therefore NEVER mirror a negative carry or creditTopUpPaid into Previous Paid.
    // The current month's real submission is recorded in the current Paid fields
    // against the already-reduced payable total.
    row.previousPaid = Math.max(0, feeLedgerAmount(saved.previousPaid)); // Actual recorded cash must survive earlier-month corrections.
    const creditRemaining = Math.max(0, previousCreditForMonth - creditApplied);
    // Keep the signed net amount. If the prior credit is larger than this
    // month's charges, the unused credit remains negative and carries forward
    // to the following month through the final balance.
    row.creditApplied = feeLedgerAmount(creditApplied);
    row.creditRemaining = feeLedgerAmount(creditRemaining);
    row.total = feeLedgerAmount(effectiveTotal);
    const currentPaidFields = [row.tuitionFeePaid, row.academyFeePaid, row.testFundPaid, row.fridayFundPaid, row.booksPaid, row.generatorFundPaid, row.uniformPaid, row.transportPaid, row.canteenPaid, row.shopPaid, row.otherPaid, row.securityPaid];
    const currentPositivePaid = currentPaidFields.reduce((sum, value) => sum + Math.max(0, feeLedgerNumber(value)), 0);
    // A negative Previous Due is only a displayed credit until a real payment
    // is submitted for this month. Never manufacture a Paid amount from it.
    // If a prior credit was already consumed by an actual submission, that
    // submission is represented by a negative Previous Paid plus the matching
    // amount in the current Paid fields.
    const dynamicCreditTopUpPaid = Math.min(creditApplied, Math.max(0, feeLedgerNumber(row.creditTopUpPaid)));
    row.creditTopUpPaid = dynamicCreditTopUpPaid;
    // Total Paid contains only actual money recorded in Paid fields. A negative
    // Previous Due is already reflected by reducing row.total, so it must NEVER
    // reduce Total Paid through a synthetic negative Previous Paid value.
    const positivePreviousPaid = Math.max(0, feeLedgerNumber(row.previousPaid));
    row.totalPaid = feeLedgerAmount(currentPositivePaid + positivePreviousPaid);
    row.discount = feeLedgerAmount(row.discount);
    row.advance = feeLedgerAmount(row.advance);
    // Keep Balance signed. Negative balance is a real credit/overpayment and is
    // carried to the next month as Previous Dues. Do not let a negative
    // Previous Paid field reduce Total Paid or mutate the stored Paid fields.
    row.balance = feeLedgerAmount(row.total - row.totalPaid - row.discount - row.advance - row.creditRemaining);
    // Canonical dynamic carry for the next month. Recomputed on every pass
    // from THIS month's final Due minus THIS month's actual Paid. This is the
    // single source of truth for Month N -> Month N+1.
    row.nextMonthPrevious = feeLedgerAmount(row.balance);
    row.status = feeLedgerStatus(row.total, row.totalPaid, row.discount, row.balance);
    result[month.key] = row;
    // DYNAMIC RUNNING COUNT (Month 1 -> Month 12):
    // The next month is always derived from this month's FINAL calculated
    // ending balance. Earlier-month corrections therefore rebuild the carry
    // chain automatically without mutating later months' own cash-paid fields.
    // Positive ending balance = Previous Due (+).
    // Negative ending balance = Previous Due (-) credit.
    // Zero = no carry.
    const endingBalance = feeLedgerAmount(row.balance);
    carry = endingBalance;

  });
  return result;
}


const ledgerHeads=[['previousDue','previousPaid','Previous Balance'],['tuitionFee','tuitionFeePaid','Monthly School Fee'],['academyFee','academyFeePaid','Academy Fee'],['testFund','testFundPaid','Examination / Test Fund'],['fridayFund','fridayFundPaid','Friday Test Fund'],['security','securityPaid','Security'],['books','booksPaid','Books'],['generatorFund','generatorFundPaid','Generator Fund'],['uniform','uniformPaid','Uniform'],['transport','transportPaid','Transport'],['canteen','canteenPaid','Canteen'],['shop','shopPaid','School Shop'],['other','otherPaid','Other']];
function advanceAllocatePayment(row,requested,heads){
 if(!Number.isSafeInteger(requested))throw Error('Invalid amount');
 const next={...row};let remaining=Math.abs(requested);
 if(requested>0){
  let allocation=Math.min(remaining,Math.max(0,Number(row.balance||0)));
  for(const [due,paid] of heads){const add=Math.min(allocation,Math.max(0,Number(next[due]||0)-Number(next[paid]||0)));next[paid]=Number(next[paid]||0)+add;allocation-=add;remaining-=add;}
  next.advance=Number(next.advance||0)+remaining;
 }else if(requested<0){
  const available=Number(next.advance||0)+heads.reduce((n,[,paid])=>n+Math.max(0,Number(next[paid]||0)),0);
  if(remaining>available)throw Error('Correction exceeds recorded payment for this month.');
  const credit=Math.min(remaining,Number(next.advance||0));next.advance=Number(next.advance||0)-credit;remaining-=credit;
  for(const [,paid] of [...heads].reverse()){const remove=Math.min(remaining,Math.max(0,Number(next[paid]||0)));next[paid]=Number(next[paid]||0)-remove;remaining-=remove;}
 }
 return next;
}

function advanceLedgerPreview(x,account,registry){const parent=x.familyAccounts?.[account];if(!parent)return null;const kids=Object.values(x.familyEnrollments||{}).filter(e=>e.account===account&&registry.students[e.ad]);const opening=Number(parent.previousBalanceCents||0);
 if(!kids.length&&!parent.transferDebtOnly)return {kids,months:[],opening};
 const dues={};for(const e of kids){const manual=e.feeReferences||{};const value=k=>Object.prototype.hasOwnProperty.call(manual,k)?Number(manual[k]||0):0;dues[e.ad]={studentId:e.ad,admissionDate:e.admissionDate||registry.students[e.ad].admissionDate,status:e.status,leavingDate:e.leavingDate,reactivationDate:e.reactivationDate,monthlyFee:value('monthlyFee'),transport:value('transport'),examTestFund:value('examFund'),fridayTestFund:value('fridayTestFund'),security:value('securityFee'),books:value('booksFee'),uniform:value('uniformFee')};}
 const series=advanceLedgerMonths(x),schedule={admissionDuesByStudent:dues,terms:(x.exams||[]).map(e=>({examStartDate:e.start,examEndDate:e.end})),aggregationSignature:JSON.stringify(dues)};
 const rows=recalculateFeeLedgerMonths(series,parent.feeLedgerMonths||{},0,opening,schedule);return {kids,months:series.map(m=>rows[m.key]),opening,dues};
}

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const requestPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sourceFeeFields = ['monthlyFee', 'transport', 'examFund', 'fridayTestFund', 'securityFee', 'booksFee', 'uniformFee'];
const ledgerNumericFields = [...new Set(ledgerHeads.flatMap(([due, paid]) => [due, paid]))].concat([
  'total', 'totalPaid', 'balance', 'discount', 'advance', 'previousBalanceCents', 'creditTopUpPaid',
  'previousCredit', 'creditApplied', 'creditRemaining', 'nextMonthPrevious'
]);
const pakistanMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' });
const receiptDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi' });

class SchoolFeeError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requireFee(condition, status, message) {
  if (!condition) throw new SchoolFeeError(status, message);
}

function fingerprint(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function parsePkrAmount(value) {
  requireFee(typeof value === 'string' && /^-?\d+(?:\.\d{1,2})?$/.test(value), 400, 'Enter a valid PKR amount');
  const negative = value.startsWith('-');
  const [rupees, decimal = ''] = (negative ? value.slice(1) : value).split('.');
  const amount = BigInt(rupees) * 100n + BigInt(decimal.padEnd(2, '0'));
  requireFee(amount <= BigInt(Number.MAX_SAFE_INTEGER), 400, 'PKR amount exceeds the supported range');
  return negative ? -Number(amount) : Number(amount);
}

function strictDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T12:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

function advanceLedgerMonths(session) {
  const start = strictDate(session.start);
  const end = strictDate(session.end);
  requireFee(start && end && start <= end && end - start <= 5 * 366 * 86400000, 409, 'School session dates need review');
  const series = [];
  const labels = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  for (let cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const date = cursor.toISOString().slice(0, 10);
    const key = date.slice(0, 7);
    const previous = series.at(-1);
    if (previous?.key === key) {
      previous.endDate = date;
    } else {
      series.push({ key, label: labels.format(cursor), order: series.length + 1, startDate: date, endDate: date });
    }
  }
  return series;
}

function validStoredMoney(row) {
  return row && typeof row === 'object' && !Array.isArray(row) && ledgerNumericFields.every(field => !Object.hasOwn(row, field) ||
    (row[field] !== null && row[field] !== '' && Number.isSafeInteger(Number(row[field]))));
}

function boundFamily(snapshot, binding) {
  const { family, students, approval } = binding || {};
  requireFee(family?.kind === 'AC' && /^AC[1-9][0-9]{0,8}$/.test(family.id) &&
    typeof family.internalId === 'string' && Array.isArray(students) &&
    approval?.sessionId && Array.isArray(approval.roster) && Array.isArray(approval.attendance),
  409, 'Family needs an approved school enrollment');
  const session = snapshot.academic?.sessions?.find(row => row.id === approval.sessionId);
  const parent = session?.familyAccounts?.[family.id];
  const registry = snapshot.academic?.familyRegistry;
  requireFee(parent?.number === family.id && registry?.parents?.[family.id] &&
    registry.students && parent.previousBalanceCents !== null, 409, 'School family ledger is unavailable');
  const linked = Object.values(session.familyEnrollments || {}).filter(row => row.account === family.id);
  requireFee(students.length > 0 && linked.length === students.length &&
    approval.roster.length === students.length && approval.attendance.length === students.length &&
    new Set(students.map(student => student.id)).size === students.length &&
    new Set(approval.roster).size === students.length,
  409, 'School family enrollment roster changed');
  for (const student of students) {
    const index = approval.roster.indexOf(student.internalId);
    const enrollment = linked.find(row => row.ad === student.id);
    const legacy = registry.students[student.id];
    requireFee(student.kind === 'ST' && student.familyInternalId === family.internalId && index >= 0 &&
      enrollment && legacy?.account === family.id && typeof legacy.name === 'string' &&
      legacy.name.trim() === student.name.trim() && approval.attendance[index] &&
      enrollmentIdentity(snapshot, session.id, family.id, student.id) === approval.attendance[index],
    409, 'A student enrollment changed; Owner review is required');
    const sources = enrollment.feeReferences || {};
    requireFee(sourceFeeFields.every(field => !Object.hasOwn(sources, field) ||
      (sources[field] !== null && sources[field] !== '' && Number.isSafeInteger(Number(sources[field])) &&
        Number(sources[field]) >= 0)),
    409, 'Student fee amounts need review');
  }
  requireFee(validStoredMoney(parent) &&
    (parent.feeLedgerMonths === undefined || (parent.feeLedgerMonths &&
      typeof parent.feeLedgerMonths === 'object' && !Array.isArray(parent.feeLedgerMonths))) &&
    Object.values(parent.feeLedgerMonths || {}).every(validStoredMoney) &&
    (parent.feeLedgerPayments === undefined || Array.isArray(parent.feeLedgerPayments)),
  409, 'Stored ledger amounts need review');
  const preview = advanceLedgerPreview(session, family.id, registry);
  requireFee(preview && preview.months.every(validStoredMoney), 409, 'School ledger totals exceed the supported range');
  return { family, students, approval, session, parent, registry, preview };
}

function publicRow(row) {
  return Object.fromEntries(['monthKey', 'monthLabel', 'startDate', 'endDate', ...ledgerNumericFields, 'status']
    .filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]]));
}

function currentMonth(now) {
  const values = pakistanMonth.formatToParts(now);
  return values.find(part => part.type === 'year').value + '-' + values.find(part => part.type === 'month').value;
}

function monthLock(context, row, now, actor, correction) {
  const { session, parent, preview } = context;
  if (!(session.status === 'Active' || (session.status === 'Historical' && actor?.adminEqualToOwner === true))) {
    return 'School session is view only';
  }
  const month = currentMonth(now);
  if (row.monthKey > month) return 'Future month locked';
  const saved = Object.hasOwn(parent.feeLedgerMonths || {}, row.monthKey) ||
    Object.hasOwn(parent.feeLedgerLocks || {}, row.monthKey);
  if (correction && actor?.adminEqualToOwner === true && saved) return '';
  const left = preview.kids.length > 0 && preview.kids.every(enrollment =>
    enrollment.leavingDate && enrollment.leavingDate.slice(0, 7) <= month &&
    (!enrollment.reactivationDate || enrollment.reactivationDate < enrollment.leavingDate ||
      enrollment.reactivationDate.slice(0, 7) > month));
  const lastLeave = preview.kids.map(enrollment => enrollment.leavingDate || '').sort().at(-1);
  if (row.monthKey <= month && row.balance > 0 && left && lastLeave.slice(0, 7) === row.monthKey) return '';
  return row.monthKey < month && saved ? 'Previous month locked' : '';
}

function paymentFingerprint(context, row) {
  const { family, students, session, parent, preview } = context;
  return fingerprint([family.internalId, students.map(student => [student.id, student.internalId]).sort(),
    session.id, session.start, session.end, session.status, parent, preview.dues, row]);
}

function readSchoolFees(snapshot, binding, monthKey, now = new Date(), actor) {
  requireFee(typeof monthKey === 'string' && monthPattern.test(monthKey), 400, 'Invalid fee month');
  const context = boundFamily(snapshot, binding);
  const row = context.preview.months.find(row => row.monthKey === monthKey);
  requireFee(row, 404, 'Fee month is outside the linked school session');
  return { familyId: context.family.id, sessionId: context.session.id, monthKey,
    row: publicRow(row), fingerprint: paymentFingerprint(context, row),
    lockedReason: monthLock(context, row, now, actor, false) };
}

function readSchoolFeeDashboard(snapshot, binding) {
  const { preview } = boundFamily(snapshot, binding);
  return preview.months.map(row => ({
    month: row.monthKey,
    due: row.total,
    paid: row.totalPaid,
    balance: row.balance,
    discount: row.discount,
    advance: row.advance
  }));
}

function discountAndPayment(row, discount, amount) {
  const limit = Math.max(0, Number(row.discount || 0), Number(row.balance || 0) + Number(row.discount || 0));
  requireFee(discount >= 0 && discount <= limit, 400, 'Discount exceeds the available balance');
  const adjusted = { ...row, discount, balance: Number(row.balance || 0) + Number(row.discount || 0) - discount };
  try {
    return advanceAllocatePayment(adjusted, amount, ledgerHeads);
  } catch (error) {
    throw new SchoolFeeError(400, error.message);
  }
}

function makeReceipt(snapshot, context, calculated, updated, event) {
  const { session, parent, registry } = context;
  const profile = parent.profile || registry.parents[parent.number] || {};
  const first = (parent.feeLedgerPayments || []).find(previous =>
    previous.monthKey === updated.monthKey && Number.isSafeInteger(previous.amountCents) &&
    previous.amountCents !== 0 && (previous.receipt?.receiptNo || previous.id));
  return {
    schoolName: String(snapshot.school?.name || 'The One School System'),
    sessionName: session.name || session.id,
    parent: { accountNo: parent.number, father: { name: profile.father?.name || profile.name || '—' } },
    studentNames: calculated.kids.map(enrollment =>
      enrollment.profile?.name || registry.students[enrollment.ad]?.name || enrollment.ad).join(', '),
    month: updated.monthLabel, total: updated.total,
    paid: Number(updated.totalPaid || 0) + Number(updated.advance || 0),
    discount: updated.discount, balance: updated.balance, previousDue: updated.previousDue,
    charges: Object.fromEntries(ledgerHeads.slice(1).map(([key, , label]) => [label, updated[key]])),
    receiptNo: first?.receipt?.receiptNo || first?.id || event.id,
    paymentDate: receiptDate.format(new Date(event.at)), delta: event.amountCents
  };
}

function saveSchoolFees(snapshot, binding, input, actor, now = new Date()) {
  const { monthKey, amountCents, discountCents, expected, requestId, correction = false } = input || {};
  requireFee(typeof monthKey === 'string' && monthPattern.test(monthKey) &&
    Number.isSafeInteger(amountCents) && Number.isSafeInteger(discountCents) && discountCents >= 0 &&
    typeof expected === 'string' && /^[a-f0-9]{64}$/.test(expected) &&
    typeof requestId === 'string' && requestPattern.test(requestId) && typeof correction === 'boolean',
  400, 'Invalid fee payment request');
  requireFee(actor?.kind === 'EMP' && typeof actor.id === 'string' && typeof actor.internalId === 'string',
    403, 'Employee fee access required');
  const context = boundFamily(snapshot, binding);
  const { family, students, session, parent, registry } = context;
  const payload = fingerprint([family.internalId, students.map(student => student.internalId).sort(),
    session.id, monthKey, amountCents, discountCents, actor.internalId, correction]);
  const previousRequest = parent.feeLedgerV2Requests?.[requestId];
  if (previousRequest) {
    requireFee(previousRequest.payload === payload, 409, 'Payment request ID was already used for a different operation');
    return { ...previousRequest.result, changed: false };
  }
  const row = context.preview.months.find(row => row.monthKey === monthKey);
  requireFee(row, 404, 'Fee month is outside the linked school session');
  const lock = monthLock(context, row, now, actor, correction);
  requireFee(!lock, 409, lock);
  requireFee(paymentFingerprint(context, row) === expected, 409, 'Fee ledger changed; reload before saving');
  const next = discountAndPayment(row, discountCents, amountCents);
  const at = now.toISOString();
  const candidate = {
    ...parent,
    feeLedgerMonths: { ...(parent.feeLedgerMonths || {}), [monthKey]: next },
    feeLedgerLocks: { ...(parent.feeLedgerLocks || {}), [monthKey]: { at, by: actor.id } }
  };
  if (correction) {
    candidate.feeLedgerLockAudit = [...(parent.feeLedgerLockAudit || []), {
      month: monthKey, at, by: actor.id, previousDiscount: row.discount,
      newDiscount: discountCents, paymentDelta: amountCents
    }];
  }
  const recalculated = advanceLedgerPreview({ ...session, familyAccounts: {
    ...session.familyAccounts, [family.id]: candidate
  } }, family.id, registry);
  const updated = recalculated.months.find(row => row.monthKey === monthKey);
  requireFee(updated && recalculated.months.every(validStoredMoney) && updated.discount === discountCents &&
    updated.balance === row.balance + row.discount - discountCents - amountCents,
  409, 'Fee save did not reconcile');
  let receipt = null;
  if (amountCents !== 0) {
    const event = { id: 'FEE-' + requestId.toUpperCase(), monthKey, at, amountCents, by: actor.id,
      v2ActorInternalId: actor.internalId, v2FamilyInternalId: family.internalId };
    receipt = makeReceipt(snapshot, context, recalculated, updated, event);
    event.receipt = receipt;
    candidate.feeLedgerPayments = [...(parent.feeLedgerPayments || []), event];
  }
  const result = { familyId: family.id, sessionId: session.id, monthKey, requestId,
    row: publicRow(updated), receipt };
  candidate.feeLedgerV2Requests = { ...(parent.feeLedgerV2Requests || {}), [requestId]: { payload, result } };
  Object.assign(parent, candidate);
  return { ...result, changed: true };
}

module.exports = { readSchoolFees, readSchoolFeeDashboard, saveSchoolFees, parsePkrAmount, SchoolFeeError };
