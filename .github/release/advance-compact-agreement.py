"""Master-only, compact staff agreement presentation. No data or permission changes."""
import json

BASE = [
    ('Personal & contact details', [('name',3),('fatherName',3),('phone',3),('cnic',3),('dob',3),('email',3),('address',6)]),
    ('Education & experience', [('qualification',3),('experience',3)]),
    ('Employment details', [('designation',3),('subject',3),('joiningDate',3),('hours',3),('salary',3)]),
]
TEACHER = [
    ('Appointment & personal details', [('appointmentDate',3),('appointmentTypeLabel',3),('gender',2),('age',2),('maritalStatus',2),('religion',3),('city',3),('fatherPhone',3)]),
    ('Teaching & employment', [('department',3),('workType',3),('employmentCategory',6),('qualificationLevel',3),('gradeClass',3),('payScale',2),('probationPeriod',2),('reportingTo',2)]),
    ('Contract & dates', [('agreementType',3),('agreementDuration',3),('agreementStart',3),('agreementEnd',3),('payMode',3),('security',3),('leavingDate',3)]),
    ('Agreement Pay Rule (PKR)', [('agreementPay',3),('payRuleEffectiveMonth',3),('teacherPaySystem',6),('bonusPayRule',3),('overtimeRateMode',3),('payRuleUnlock',6)]),
]
DOCS = [('Profile & confirmation', [('photo',6),('terms',6),('confirmed',6)])]
BANK = [('Bank account', [('privateBank',3),('privateAccount',3)])]

HELPER = """
// TOSS compact agreement: reuse live form controls, never clone or rename them.
function tossAgreementMaster(){return document.documentElement.dataset.tossPictureMaster==='true'}
function tossCompactAgreementCards(container,groups){
 if(!tossAgreementMaster())return;
 for(const [title,fields] of groups){
  const entries=fields.map(([name,span])=>[container.querySelector('[name="'+name+'"]')?.closest('label'),span]).filter(([label])=>label?.parentElement===container);
  if(!entries.length)continue;
  const card=E('section'),heading=E('h3',title),grid=E('div');
  card.className='toss-agreement-card';grid.className='toss-agreement-grid';
  container.insertBefore(card,entries[0][0]);card.append(heading,grid);
  for(const [label,span] of entries){label.classList.add('toss-agreement-span-'+span);grid.append(label)}
 }
}
"""

SCOPE = 'html[data-toss-picture-master="true"][data-language] body #root#root#root#root#root .toss-compact-agreement'
CSS = '''
@media screen {
SCOPE {display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:7px!important;min-width:0!important}
SCOPE > * {min-width:0;grid-column:1/-1}
SCOPE .toss-agreement-card {
 box-sizing:border-box;min-width:0;grid-column:1/-1;padding:7px!important;margin:0!important;
 border:1px solid var(--appearance-edge,#b6acd7);border-radius:10px;
 background:var(--appearance-surface,rgba(255,255,255,.78));
 box-shadow:0 2px 6px rgba(40,35,85,.08);
}
SCOPE .toss-agreement-card > h3 {font-size:13px!important;font-weight:700;line-height:1.2!important;margin:0 0 5px!important;padding:0!important}
SCOPE .toss-agreement-grid {display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px 6px;min-width:0}
SCOPE .toss-agreement-span-2 {grid-column:span 2!important}
SCOPE .toss-agreement-span-3 {grid-column:span 3!important}
SCOPE .toss-agreement-span-6 {grid-column:1/-1!important}
SCOPE .toss-agreement-grid > label, SCOPE .toss-compact-private > label {
 display:grid!important;min-width:0!important;margin:0!important;padding:0!important;gap:2px!important;
 font-size:12px!important;line-height:1.25!important;overflow-wrap:anywhere;align-content:start;
}
SCOPE label[hidden][hidden][hidden] {display:none!important}
SCOPE label > :is(input:not([type=checkbox]):not([type=radio]):not([type=file]),select) {
 display:block;box-sizing:border-box;width:100%!important;min-width:0!important;max-width:100%!important;
 height:32px!important;min-height:32px!important;padding:3px 5px!important;margin:0!important;font-size:13px!important;line-height:1.2!important;
}
SCOPE label > input[type=file] {box-sizing:border-box;width:100%!important;min-width:0!important;max-width:100%!important;min-height:30px!important;height:auto!important;padding:3px!important;font-size:12px!important;margin:0!important}
SCOPE label > textarea {box-sizing:border-box;width:100%!important;min-width:0!important;max-width:100%!important;height:46px!important;min-height:46px!important;resize:vertical;padding:5px!important;margin:0!important;font-size:13px!important}
SCOPE .toss-compact-role-choice {display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px!important;padding:6px!important;min-width:0}
SCOPE .toss-compact-role-choice > label {display:flex!important;align-items:center;justify-content:center;gap:4px!important;min-width:0;min-height:34px;border:1px solid var(--appearance-edge,#b6acd7);border-radius:8px;padding:4px!important;margin:0!important;font-size:12px!important;overflow-wrap:anywhere;cursor:pointer}
SCOPE .toss-compact-role-choice > label:has(input:checked) {border-color:var(--appearance-edge,#8a76c0);box-shadow:inset 0 0 0 1px currentColor;font-weight:700}
SCOPE .toss-compact-role-choice input[type=radio], SCOPE input[type=checkbox] {width:16px!important;min-width:16px!important;max-width:16px!important;height:16px!important;min-height:16px!important;padding:0!important;margin:0!important;accent-color:var(--appearance-accent,#5543a0)}
SCOPE label:has(>input[type=checkbox]) {display:flex!important;align-items:center;justify-content:space-between}
SCOPE .toss-compact-teacher-fields {display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:6px!important;padding:5px!important;margin:0!important;min-width:0}
SCOPE .toss-compact-teacher-fields > h3 {display:none!important}
SCOPE .toss-compact-private {display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:5px!important;padding:7px!important;min-width:0}
SCOPE .toss-compact-private > h3 {font-size:13px!important;margin:0!important}
SCOPE p {margin:0!important;font-size:12px;line-height:1.35}
@media(max-width:340px){SCOPE .toss-agreement-span-2 {grid-column:span 3!important} SCOPE .toss-agreement-grid {gap:4px}}
}
'''.replace('SCOPE',SCOPE)

def apply(root):
    js=root/'employee.js'; code=js.read_text()
    def replace(old,new):
        nonlocal code
        assert code.count(old)==1, f'Compact agreement anchor changed: {old[:80]}'
        code=code.replace(old,new,1)
    def call(container,groups):
        return 'tossCompactAgreementCards('+container+','+json.dumps(groups,separators=(',',':'))+');'
    anchor='function agreement(role,existing=null,source=null){'
    replace(anchor,HELPER+'\n'+anchor)
    anchor="const emailInput=f.querySelector('[name=email]');"
    replace(anchor,"if(tossAgreementMaster()){f.classList.add('toss-compact-agreement');choices.classList.add('toss-compact-role-choice');"+call('f',BASE)+"}"+anchor)
    anchor="refresh();f.append(p);const privatePrepare=teacherAgreementPrivateControls(p,session,r?.sessionId?r.id:null);"
    replace(anchor,"refresh();if(tossAgreementMaster()){f.insertBefore(p,f.querySelector('[data-toss-agreement-documents]')||null);p.classList.add('toss-compact-teacher-fields');"+call('p',TEACHER)+"}else f.append(p);const privatePrepare=teacherAgreementPrivateControls(p,session,r?.sessionId?r.id:null);")
    anchor="p.append(section);if(id){bank.disabled=account.disabled=true;"
    replace(anchor,"if(tossAgreementMaster()){section.classList.add('toss-compact-private');"+call('section',BANK)+"}"+anchor)
    anchor="accepted.checked=!!r?.confirmed;"
    replace(anchor,anchor+"if(tossAgreementMaster()){"+call('f',DOCS)+"photo.closest('.toss-agreement-card').dataset.tossAgreementDocuments='true';}")
    js.write_text(code)
    css=root/'compact.css';css.write_text(css.read_text()+'\n'+CSS)
