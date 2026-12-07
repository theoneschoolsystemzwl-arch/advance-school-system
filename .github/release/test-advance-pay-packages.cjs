const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'advance-pay-packages.js'),'utf8'),ctx);
const {advanceDefaultPayPackage:defaultFor,advancePackagePay:calc}=ctx;
assert.equal(defaultFor('Owner'),'platinum');assert.equal(defaultFor('Admin'),'gold');assert.equal(defaultFor('Admin',true),'platinum');assert.equal(defaultFor('Teacher'),'silver');
const base={dates:['2026-12-01'],attendance:{'2026-12-01':{checkIn:'07:00',checkOut:'15:00',leaveOut:'10:00',leaveIn:'10:30',overtimeIn:'15:00',overtimeOut:'16:00'}},timing:()=>({assemblyTime:'08:00',schoolOff:'14:00'}),holiday:()=>false,basic:3600};
let a=calc({...base,payPackage:'silver'});assert.equal(a.regular,330);assert.equal(a.extra,0);assert.equal(a.overtime,60);assert.equal(a.base,3300);assert.equal(a.overtimePay,600);
a=calc({...base,payPackage:'gold'});assert.equal(a.regular,330);assert.equal(a.extra,120);assert.equal(a.base,4500);assert.equal(a.overtimePay,600);
a=calc({...base,payPackage:'gold',attendance:{'2026-12-01':{checkIn:'07:00',checkOut:'15:00',overtimeIn:'14:00',overtimeOut:'16:00'}}});assert.equal(a.overtime,60);
assert.throws(()=>calc({...base,payPackage:'platinum'}),/approved rule/);
assert.throws(()=>calc({...base,payPackage:'silver',timing:()=>null}),/timings/);
console.log('PASS package defaults, assembly clipping, early/late pay, leave and overtime overlap');

const merge=ctx.advanceMergeStaffAttendance;
const att=merge({'2026-12-01':{out:'15:15',overtimeIn:'16:00',overtimeOut:'17:00'}},[{date:'2026-12-01',in:'2026-12-01T02:00:00Z',out:'2026-12-01T09:00:00Z'}]);
assert.equal(att['2026-12-01'].in,'07:00');assert.equal(att['2026-12-01'].out,'15:15');assert.equal(att['2026-12-01'].overtimeIn,'16:00');
console.log('PASS staff self attendance merges with manual corrections in Pakistan time');
