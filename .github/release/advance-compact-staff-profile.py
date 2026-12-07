from pathlib import Path
import subprocess
HERE=Path(__file__).resolve().parent
def apply(root):
 p=Path(root)/'employee.js';s=p.read_text()
 def replace(a,b):
  nonlocal s
  assert s.count(a)==1,(a[:150],s.count(a))
  s=s.replace(a,b,1)
 # Same primary form for existing and newly created employee, but hide redundant credentials until needed.
 # Profile route rendered separately; stop writing the old 50-row field dump.
 start=s.index('function profileRows(r){');end=s.index('async function exportProfile',start)
 s=s[:start]+(HERE/'advance-compact-staff-profile.js').read_text()+'\n'+s[end:]
 replace("const printable=[...profileRows(r),...(confidential?advanceExtraProfileRows(confidential.details||{}):[]),...advanceSalaryProfileRows(assessment)];","const teacherSession=r.role==='Teacher'?window.AdvanceTeacherAgreement.read(r.id)?.sessionId:null;const bank=teacherSession?await BOOT.teacherAgreementPrivateRead(teacherSession,r.id):null;const printable=[['School',S.school.name],...advanceCompactStaffGroups(r,{...confidential?.details,...(bank?{bankName:bank.bankName,accountNumber:bank.accountNumber}:{})},assessment).flatMap(([heading,rows])=>[[heading,''],...rows])];")
 start=s.index("if(/^data:image",s.index('function profileView(id,issue=false)'))
 end=s.index("if(r.role==='Owner'){box.append(B('Edit agreement'",start)
 s=s[:start]+"advanceCompactStaffProfile(box,r);"+s[end:]
 # Put the Edit button immediately above the compact profile, including old profiles.
 replace("box.append(print,pdfButton);advanceCompactStaffProfile(box,r);","box.append(B('Edit agreement',()=>agreement(r.role,id)),print,pdfButton);advanceCompactStaffProfile(box,r);")
 replace("box.append(B('Edit agreement',()=>agreement('Owner','O1')),B('Attendance record'","box.append(B('Attendance record'")
 replace("box.append(B('Edit agreement',()=>agreement(r.role,id)),B('Role Edit'","box.append(B('Role Edit'")
 # Preserve existing profile fields from selected session rather than showing a blank base record.
 replace("for(const [name,label,type,required] of fields)input(f,label,name,type,required,r?.[name]||source?.[name]|| (name==='joiningDate'?today():''));","const selectedAgreement=role==='Teacher'&&r?window.AdvanceTeacherAgreement.read(r.id):null;for(const [name,label,type,required] of fields)input(f,label,name,type,required,selectedAgreement?.[name]??r?.[name]??source?.[name]??(name==='joiningDate'?today():''));")
 # Hidden legacy fields must not block completeness checks for the visible revised form.
 replace("const needed=fields.filter(([key])=>!(key==='email'&&r.role==='Employee'));","const needed=fields.filter(([key])=>['name','fatherName','email','phone','cnic','dob','address','designation','joiningDate'].includes(key)&&!(key==='email'&&r.role==='Employee'));")
 # Preserve frozen overtime mode for an existing agreement, but let the new Gold package change it.
 replace("rule.disabled=overtime.disabled=locked;","rule.disabled=locked;overtime.disabled=false;")
 p.write_text(s)
 css=Path(root)/'compact.css';css.write_text(css.read_text()+'''
html body #root#root .advance-compact-staff-profile{width:100%;max-width:794px;box-sizing:border-box;margin:10px auto;display:grid;gap:8px;padding:10px;border:1px solid var(--appearance-edge,#b2c2d0);border-radius:12px;min-width:0}
html body #root#root .advance-staff-sheet-header{display:flex!important;align-items:center;gap:12px;background:linear-gradient(125deg,#123b66,#176b73)!important;color:#fff!important;border-radius:9px;border-bottom:4px solid #d6b65b;padding:12px;min-width:0}
html body #root#root .advance-staff-sheet-header :is(h3,small){color:#fff!important;overflow-wrap:anywhere;margin:2px 0}
html body #root#root .advance-staff-sheet-header img{width:76px!important;height:88px!important;object-fit:cover;border-radius:8px;border:2px solid #d6b65b}
html body #root#root .advance-staff-sheet-section{border:1px solid var(--appearance-edge,#b2c2d0);border-radius:9px;margin:6px 0;padding:7px;min-width:0}
html body #root#root .advance-staff-sheet-section h3{margin:0 0 6px;font-size:14px;border-bottom:1px solid var(--appearance-edge,#b2c2d0);padding-bottom:5px}
html body #root#root .advance-staff-sheet-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
html body #root#root .advance-staff-sheet-grid>div{display:grid;gap:2px;padding:5px;border:1px solid var(--appearance-edge,#b2c2d0);border-radius:5px;min-width:0;overflow-wrap:anywhere}
html body #root#root .advance-staff-sheet-grid strong{font-size:13px;line-height:1.3}
html body #root#root .advance-staff-sheet-grid small{font-size:11px;line-height:1.2}
@media(min-width:700px){html body #root#root .advance-staff-sheet-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
''')
 subprocess.run(['node','--check',str(p)],check=True)
