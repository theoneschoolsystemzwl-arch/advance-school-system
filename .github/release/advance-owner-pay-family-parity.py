"""Extend operational agreement/pay/family access to verified Full Owner Admins.
The actual Owner alone grants authority and controls Master and login ownership.
"""
from pathlib import Path
import re
import sys

def once(s,a,b):
    assert s.count(a)==1,(a[:150],s.count(a))
    return s.replace(a,b,1)

def edit_block(s,start,end,fn):
    i=s.index(start); j=s.index(end,i+len(start))
    return s[:i]+fn(s[i:j])+s[j:]

def apply_ui(root):
    root=Path(root)
    p=root/'employee.js'; s=p.read_text()
    # The assessment controls and their submit validation must use the same authority.
    s=edit_block(s,'function advanceSmartSalaryWorksheet(','const fields=',lambda b:b.replace('owner()','advanceSchoolOwnerAuthority()').replace('Owner only','Full Owner Authority required').replace('approved by Owner','approved by Owner / authorized Admin').replace('Owner must approve','Owner / authorized Admin must approve'))
    for a,b in [
      ("role==='Owner'?owner():editor(unifiedStaffTab(role))","role==='Owner'?advanceSchoolOwnerAuthority():editor(unifiedStaffTab(role))"),
      ("function unifiedStaffStartRole(){return owner()","function unifiedStaffStartRole(){return advanceSchoolOwnerAuthority()"),
      ("id==='O1'&&!owner())throw Error('Profile not found')","id==='O1'&&!advanceSchoolOwnerAuthority())throw Error('Profile not found')"),
      ("if(id==='O1'&&!owner())throw Error('Only Owner may edit Owner attendance')","if(id==='O1'&&!advanceSchoolOwnerAuthority())throw Error('Full Owner Authority required to edit Owner attendance')"),
      ("role==='Teacher'&&owner()?()=>prior?.education","role==='Teacher'&&advanceSchoolOwnerAuthority()?()=>prior?.education"),
      ("role==='Teacher'&&owner()?()=>prior?.experienceHistory","role==='Teacher'&&advanceSchoolOwnerAuthority()?()=>prior?.experienceHistory"),
      ("owner()?'Salary points are unavailable.","advanceSchoolOwnerAuthority()?'Salary points are unavailable."),
    ]: s=once(s,a,b)
    p.write_text(s)
    p=root/'app.js';s=p.read_text();s=once(s,'if(n===43)return owner();','if(n===43)return advanceSchoolOwnerAuthority();');p.write_text(s)
    p=root/'bootstrap.js';s=p.read_text()
    for a,b in [
      ("if(mode!=='owner'||f.authentication.currentUser.uid!==OWNER_UID)throw Error('Only Owner may change point value.');","if(!await window.AdvanceRefreshOwnerAuthority())throw Error('Full Owner Authority required to change point value.');"),
      ("function advanceOwnerPayCheck(f){if(mode!=='owner'||f.authentication.currentUser.uid!==OWNER_UID)throw Error('Only Owner can change salary assessment and pay policy.')}","async function advanceOwnerPayCheck(f){if(!await window.AdvanceRefreshOwnerAuthority())throw Error('Full Owner Authority required to change salary assessment and pay policy.')}"),
      ("if(role==='Owner'&&mode!=='owner')throw Error('Only the actual Owner can register EMP1.');","if(role==='Owner'&&!await window.AdvanceRefreshOwnerAuthority())throw Error('Full Owner Authority required to register EMP1.');"),
    ]:s=once(s,a,b)
    s,n=re.subn(r'(?<!function )(?<!await )advanceOwnerPayCheck\(f\);','await advanceOwnerPayCheck(f);',s); assert n==2,n
    p.write_text(s)
    p=root/'academic.js';s=p.read_text()
    s=once(s,'const authorized=owner()||!!active?.confirmed;','const authorized=advanceSchoolOwnerAuthority()||!!active?.confirmed;')
    s=once(s,'if(!owner()&&!advanceMonthlyPolicyFor(params.t.id,record.month).policy?.confirmed)','if(!advanceSchoolOwnerAuthority()&&!advanceMonthlyPolicyFor(params.t.id,record.month).policy?.confirmed)')
    p.write_text(s)
    p=root/'role-accounts.js';s=p.read_text()
    for a,b in [
      ("if(!owner()||memberPanelBusy","if(!advanceSchoolOwnerAuthority()||memberPanelBusy"),
      ("if(a.role==='Teacher'&&Object.keys(a.profile?.permissions||{}).length)","if(owner()&&a.role==='Teacher'&&Object.keys(a.profile?.permissions||{}).length)"),
      ("if(diaryFamilySyncBusy||!owner()||","if(diaryFamilySyncBusy||!advanceSchoolOwnerAuthority()||"),
      ("if(owner())panel.append(B('Sync parent / student access'","if(advanceSchoolOwnerAuthority())panel.append(B('Sync parent / student access'"),
      ("if(owner()){const sync=()=>diarySyncFamilies()","if(advanceSchoolOwnerAuthority()){const sync=()=>diarySyncFamilies()"),
    ]:s=once(s,a,b)
    p.write_text(s)

def apply_rules(s):
    # Existing delegated Admin read and normal pay operations stay unchanged.
    for start,end in [
      ('    match /advanceSalaryPolicy/current {','    // Confidential qualification'),
      ('    match /advanceSalaryAssessments/{employeeId} {','    // Prospective daily'),
      ('    match /advanceMonthlyPayPolicies/{employeeId} {','    // Private staff personal'),
    ]:
      s=edit_block(s,start,end,lambda b:b.replace('if owner() &&','if (owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority())) &&'))
    s=edit_block(s,'    match /advanceAnnualIncentive/{employeeId} {','    // Owner controls the school-wide',lambda b:once(b,'return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin() &&','return owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority()) || (request.auth != null && exists(adminBinding()) && delegatedAdmin() &&'))
    s=edit_block(s,'    match /advanceDiaryFamilies/{id} {','    function diaryTeacherAllowed(',lambda b:once(once(once(b,'allow get: if owner() || activeMember(id);','allow get: if familyManager() || activeMember(id);'),'allow list: if owner();','allow list: if familyManager();'),'if (owner() || (canonicalFamily(id) && familyManager())) &&','if familyManager() &&'))
    s=edit_block(s,'    match /advanceRolePanels/{id} {','    match /advanceVisitorRequests/',lambda b:once(once(once(b,'allow get: if owner() ||','allow get: if (owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority())) ||'),'allow list, delete: if owner();','allow list, delete: if owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority());'),'allow create, update: if owner() &&','allow create, update: if (owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority())) &&'))
    # Guard grant lookup for guests and non-admin members, so own-panel access
    # remains valid even when there is no Admin binding.
    return s

if __name__=='__main__':
    if sys.argv[1]=='ui': apply_ui(sys.argv[2])
    elif sys.argv[1]=='rules':
        p=Path(sys.argv[2]);s=p.read_text();p.write_text(apply_rules(s))
