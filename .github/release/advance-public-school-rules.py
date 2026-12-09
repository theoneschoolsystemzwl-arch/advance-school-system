from pathlib import Path
import sys
MARK='    // BEGIN TOSS PUBLIC SCHOOL DIRECTORY\n'
END='    // END TOSS PUBLIC SCHOOL DIRECTORY\n'
BLOCK=MARK+"""    match /advancePublicSchool/branding {
      allow get: if true;
      allow list, delete: if false;
      allow create, update: if owner() &&
        request.resource.data.keys().hasOnly(['name','owner','phone','address','logo','photo']) &&
        request.resource.data.keys().hasAll(['name','owner','phone','address','logo','photo']) &&
        request.resource.data.name is string && request.resource.data.name.size() <= 150 &&
        request.resource.data.owner is string && request.resource.data.owner.size() <= 150 &&
        request.resource.data.phone is string && request.resource.data.phone.size() <= 100 &&
        request.resource.data.address is string && request.resource.data.address.size() <= 500 &&
        request.resource.data.logo is string && request.resource.data.logo.size() <= 350000 &&
        request.resource.data.photo is string && request.resource.data.photo.size() <= 350000;
    }
    match /advancePublicSchool/presence {
      allow get: if true;
      allow list, delete: if false;
      allow create, update: if workspaceAccess() &&
        request.resource.data.keys().hasOnly(['seenAt']) &&
        request.resource.data.keys().hasAll(['seenAt']) &&
        request.resource.data.seenAt == request.time;
    }
"""+END
# Preserve the exact pre-theme rules for reviewed, non-destructive migration.
PRE_THEME_BRANDING_BLOCK=BLOCK
BLOCK=BLOCK.replace("hasOnly(['name','owner','phone','address','logo','photo'])", "hasOnly(['name','owner','phone','address','logo','photo','uiTheme'])").replace("request.resource.data.photo.size() <= 350000;", "request.resource.data.photo.size() <= 350000 && (!('uiTheme' in request.resource.data) || request.resource.data.uiTheme in ['prism-ocean','royal-mosaic','garden-studio','sunset-gallery','nordic-canvas','candy-boutique','desert-atlas','alpine-paper','midnight-jewel','noir-aurora','velvet-lounge','cosmic-onyx']);")
PRE_DESIGN_BRANDING_BLOCK=BLOCK
BLOCK=BLOCK.replace("'photo','uiTheme']", "'photo','uiTheme','uiDesign']").replace("]);", "] ) && (!('uiDesign' in request.resource.data) || (request.resource.data.uiDesign is string && request.resource.data.uiDesign.matches('^(classic|seventeen|erp|bento|crystal|premium|luxe):(prism-ocean|royal-mosaic|garden-studio|sunset-gallery|nordic-canvas|candy-boutique|desert-atlas|alpine-paper|midnight-jewel|noir-aurora|velvet-lounge|cosmic-onyx)$')));",1)
def branding_design_baseline(source):
    assert source.count(BLOCK)==1
    return source.replace(BLOCK,PRE_DESIGN_BRANDING_BLOCK,1)
def branding_theme_baseline(source):
    assert source.count(BLOCK)==1
    return source.replace(BLOCK,PRE_THEME_BRANDING_BLOCK,1)
PAGE_BLOCK="""    // BEGIN TOSS PUBLIC PAGE SLIDES
    match /advancePublicSchool/page {
      function bounded(v, n) { return v is string && v.size() <= n; }
      function validImage(v) {
        return bounded(v, 60000) && (v == '' ||
          v.matches('/school-gallery/(main-trio|banner-(0[1-9]|10))[.]jpg') ||
          v.matches('data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+'));
      }
      function validPhoto(p) {
        return p.keys().hasOnly(['active','image']) && p.active is bool &&
          validImage(p.image) && (p.active || p.image == '');
      }
      function validPage(d) {
        return d.keys().hasOnly(['title','subtitle','gallery','interval','jobs','admission','photos']) &&
          bounded(d.title,150) && bounded(d.subtitle,300) && bounded(d.jobs,500) && bounded(d.admission,500) &&
          d.gallery is bool && d.interval in [3,5,8,10,15] &&
          d.photos is list && d.photos.size() == 3 &&
          validPhoto(d.photos[0]) && validPhoto(d.photos[1]) && validPhoto(d.photos[2]);
      }
      allow get: if true;
      allow list, delete: if false;
      allow create, update: if owner() && validPage(request.resource.data);
    }
    match /advancePublicSchool/{slot} {
      function validSlideSlot() { return slot in ['page-slides-1','page-slides-2']; }
      function validImage(v) {
        return v is string && v.size() <= 60000 && (v == '' ||
          v.matches('/school-gallery/(main-trio|banner-(0[1-9]|10))[.]jpg') ||
          v.matches('data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+'));
      }
      function validSlide(s) {
        return s.keys().hasOnly(['active','mode','category','title','text','image']) &&
          s.active is bool && s.mode in ['auto','static'] &&
          s.category is string && s.category.size() <= 100 &&
          s.title is string && s.title.size() <= 120 &&
          s.text is string && s.text.size() <= 500 &&
          validImage(s.image) &&
          (s.active || (s.category == '' && s.title == '' && s.text == '' && s.image == ''));
      }
      function validSlides(d) {
        return d.keys().hasOnly(['slides']) && d.slides is list && d.slides.size() == 5 &&
          validSlide(d.slides[0]) && validSlide(d.slides[1]) && validSlide(d.slides[2]) &&
          validSlide(d.slides[3]) && validSlide(d.slides[4]);
      }
      allow get: if validSlideSlot();
      allow create, update: if validSlideSlot() && owner() && validSlides(request.resource.data);
      allow list, delete: if false;
    }
    // END TOSS PUBLIC PAGE SLIDES
"""
LEGACY_PAGE_BLOCK=PAGE_BLOCK
PAGE_BLOCK=PAGE_BLOCK.replace("['title','subtitle','gallery','interval','jobs','admission','photos']", "['title','subtitle','gallery','interval','jobs','admission','photos','calendar']").replace("d.gallery is bool &&", "(!('calendar' in d) || bounded(d.calendar,30000)) && d.gallery is bool &&").replace("['active','mode','category','title','text','image']", "['active','mode','category','title','text','image','seconds','summary']").replace("s.active is bool && s.mode", "(!('seconds' in s) || (s.seconds is int && s.seconds >= 1 && s.seconds <= 600)) && (!('summary' in s) || (s.summary is string && s.summary.size() <= 500 && (s.active || s.summary == ''))) && s.active is bool && s.mode")
PAGE_BLOCK += """    // Master update gate contains only public release permissions, no school records.
    match /advancePublicSchool/update-policy {
      allow get: if true;
      allow list, delete: if false;
      allow create, update: if owner() && request.resource.data.keys().hasOnly(['blocked']) &&
        request.resource.data.blocked is list && request.resource.data.blocked.size() <= 17 &&
        request.resource.data.blocked.hasOnly(['S01','S02','S03','S04','S05','S06','S07','S08','S09','S10','S11','S12','S13','S14','S15','S16','S17']);
    }
"""
# Optional presentation-only motion; exact previous release remains a migration baseline.
PRE_MOTION_PAGE_BLOCK=PAGE_BLOCK
PAGE_BLOCK=PAGE_BLOCK.replace("'seconds','summary']", "'seconds','summary','motion']").replace("(!('seconds' in s) ||", "(!('motion' in s) || s.motion in ['fly','fly-left','run-ltr','run-rtl','run-up','run-down','flip','flip-y','zoom','zoom-out','fade','bounce','still']) && (!('seconds' in s) ||")
# Public slide height is an optional bounded presentation-only field.
PRE_HEIGHT_PAGE_BLOCK=PAGE_BLOCK
PAGE_BLOCK=PAGE_BLOCK.replace("'summary','motion']", "'summary','motion','height']").replace("(!('motion' in s) ||", "(!('height' in s) || (s.height is int && s.height >= 140 && s.height <= 600)) && (!('motion' in s) ||")
# Accept the exact previous 140px rules for a safe, narrow migration.
PRE_80_HEIGHT_PAGE_BLOCK=PAGE_BLOCK
PAGE_BLOCK=PAGE_BLOCK.replace('s.height >= 140','s.height >= 80')
def height_140_baseline(source):
    assert source.count(PAGE_BLOCK)==1
    return source.replace(PAGE_BLOCK,PRE_80_HEIGHT_PAGE_BLOCK,1)
def height_baseline(source):
    assert source.count(PAGE_BLOCK)==1
    return source.replace(PAGE_BLOCK,PRE_HEIGHT_PAGE_BLOCK,1)
def motion_baseline(source):
    assert source.count(PAGE_BLOCK)==1
    return source.replace(PAGE_BLOCK,PRE_MOTION_PAGE_BLOCK,1)
def old_page_baseline(source):
    assert source.count(PAGE_BLOCK)==1
    return source.replace(PAGE_BLOCK,LEGACY_PAGE_BLOCK,1)
def add(source):
    anchor='    // Spark account activation:'
    assert source.count(anchor)==1 and MARK not in source
    return source.replace(anchor,BLOCK+PAGE_BLOCK+'\n'+anchor,1)

# Exact reviewed teacher rules inserted between the directory marker and branding
# in Master. Child-school storage controls must remain intact.
PAYROLL_RULES="    // Private teacher agreement attachments and bank information, per school/session.\n    match /advanceTeacherAgreementPrivate/{sessionId}/teachers/{teacherId} {\n      function agreementAdmin() {\n        return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());\n      }\n      function validAttachment(v) {\n        return v is map && v.keys().hasOnly(['name','mime','base64']) &&\n          v.name is string && v.name.size() <= 250 &&\n          v.mime in ['application/pdf','image/jpeg','image/png'] &&\n          v.base64 is string && v.base64.size() <= 164000;\n      }\n      function validAgreement(d) {\n        return sessionId.matches('[-a-zA-Z0-9_]{1,100}') &&\n          teacherId.matches('T[1-9][0-9]{0,8}') &&\n          d.keys().hasOnly(['sessionId','teacherId','bankName','accountNumber','documents','revision']) &&\n          d.sessionId == sessionId && d.teacherId == teacherId && d.revision is int &&\n          d.bankName is string && d.bankName.size() <= 250 &&\n          d.accountNumber is string && d.accountNumber.size() <= 250 &&\n          d.documents is map && d.documents.keys().hasOnly(['qualification','idCard','medical']) &&\n          (!('qualification' in d.documents) || validAttachment(d.documents.qualification)) &&\n          (!('idCard' in d.documents) || validAttachment(d.documents.idCard)) &&\n          (!('medical' in d.documents) || validAttachment(d.documents.medical));\n      }\n      allow get, list: if agreementAdmin();\n      allow create: if agreementAdmin() && validAgreement(request.resource.data) && request.resource.data.revision == 1;\n      allow update: if agreementAdmin() && validAgreement(request.resource.data) &&\n        request.resource.data.revision == resource.data.revision + 1;\n      allow delete: if false;\n    }\n    // Confidential payroll: no access for shared-workspace Teachers.\n    match /advanceTeacherPayroll/{sessionId}/months/{payId} {\n      function payrollAdmin() {\n        return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());\n      }\n      function validPayroll(d) {\n        return sessionId.matches('[-a-zA-Z0-9_]{1,100}') &&\n          d.sessionId == sessionId && d.teacherId is string &&\n          d.teacherId.matches('T[1-9][0-9]{0,8}') &&\n          d.month is string && d.month.matches('[0-9]{4}-(0[1-9]|1[0-2])') &&\n          payId == d.teacherId + '_' + d.month &&\n          d.revision is int && d.revision > 0 &&\n          d.basic is int && d.basic >= 0 && d.basic <= 100000000 &&\n          d.net is int && d.net >= 0 && d.paid is int && d.paid >= 0 &&\n          d.paid <= d.net && d.balance == d.net - d.paid &&\n          d.frozen is bool;\n      }\n      allow get, list: if payrollAdmin();\n      allow create: if payrollAdmin() && validPayroll(request.resource.data) && request.resource.data.revision == 1;\n      allow update: if payrollAdmin() && validPayroll(request.resource.data) &&\n        request.resource.data.revision == resource.data.revision + 1 &&\n        (!resource.data.frozen || (!request.resource.data.frozen &&\n         request.resource.data.diff(resource.data).affectedKeys().hasOnly(['frozen','paymentUnlocked','revision'])));\n      allow delete: if false;\n    }\n"
def normalize_directory(source):
    interleaved=MARK+PAYROLL_RULES+BLOCK[len(MARK):]+PAGE_BLOCK
    if source.count(interleaved)==1:
        return source.replace(interleaved,PAYROLL_RULES+BLOCK+PAGE_BLOCK,1)
    # Later reviewed private modules may be inserted after the directory
    # comment. Move ONLY that uniquely identified comment, not any rule.
    # Exact reviewed-prior comparison still rejects unknown authorization.
    tail=BLOCK[len(MARK):]+PAGE_BLOCK
    if source.count(MARK)==1 and source.count(tail)==1:
        a=source.index(MARK); b=source.index(tail)
        if b>a+len(MARK):
            return source[:a]+source[a+len(MARK):b]+MARK+source[b:]
    return source

def guarded_payroll_rules():
    import re
    clause=re.compile(r'(?m)^([ \t]*)allow\s+([a-z, ]+)\s*:\s*if\s+([^;]+);')
    def guard(m):
        indent,operations,condition=m.groups()
        ops=[op.strip() for op in operations.split(',')]
        reads=[x for x in ops if x in ('read','get','list')]
        writes=[x for x in ops if x in ('write','create','update','delete')]
        if not writes or condition.strip()=='false':return m.group()
        rows=[]
        if reads:rows.append(indent+'allow '+', '.join(reads)+': if '+condition+';')
        rows.append(indent+'allow '+', '.join(writes)+': if schoolWritable() && ('+condition+');')
        return '\n'.join(rows)
    return clause.sub(guard,PAYROLL_RULES)

def reviewed_prior_rules(source):
    # Exact public presentation versions and exact pre-payroll predecessor;
    # never normalize, infer or accept other private authorization differences.
    normalized=normalize_directory(source)
    assert normalized.count(BLOCK+PAGE_BLOCK)==1
    seeds=[normalized]
    for pay in (PAYROLL_RULES,guarded_payroll_rules()):
        if normalized.count(pay)==1:seeds.append(normalized.replace(pay,'',1))
    old_pages=(PAGE_BLOCK,PRE_80_HEIGHT_PAGE_BLOCK,PRE_HEIGHT_PAGE_BLOCK,PRE_MOTION_PAGE_BLOCK,LEGACY_PAGE_BLOCK)
    old_branding=(BLOCK,BLOCK.replace('premium|luxe):','premium):'),PRE_DESIGN_BRANDING_BLOCK,PRE_THEME_BRANDING_BLOCK)
    candidates={source.strip()}
    for seed in seeds:
        for branding in old_branding:
            for page in old_pages:
                candidates.add(seed.replace(BLOCK+PAGE_BLOCK,branding+page,1).strip())
            candidates.add(seed.replace(BLOCK+PAGE_BLOCK,branding,1).strip())
        candidates.add(seed.replace(BLOCK+PAGE_BLOCK+'\n','',1).strip())
    return candidates

def baseline(source):
    source=normalize_directory(source)
    assert source.count(BLOCK+PAGE_BLOCK)==1
    return source.replace(BLOCK+PAGE_BLOCK+'\n','',1)
def directory_baseline(source):
    assert source.count(PAGE_BLOCK)==1
    return source.replace(PAGE_BLOCK,'',1)
if __name__=='__main__':
    p=Path(sys.argv[1]);p.write_text(add(p.read_text()))

# Full Owner Authority uses an owner-only, UID-bound school grant. Migration is reversible.
FULL_OWNER_CHANGES=[
("    function canEditRoles(id) {", """    // Full Owner Authority is granted by the real Owner to one active Admin UID.
    function fullOwnerAuthority() {
      let actor = get(adminBinding()).data.id;
      return staffManager() && exists(authorityDoc(actor)) &&
        get(authorityDoc(actor)).data.grantedToUid == request.auth.uid &&
        get(authorityDoc(actor)).data.get('fullOwnerAuthority',false) == true;
    }
    function canEditRoles(id) {"""),
("return staffManager() && actor != id && id.matches('[AT][1-9][0-9]{0,8}') &&\n        exists(authorityDoc(actor)) && get(authorityDoc(actor)).data.canEditRoles == true &&\n        get(authorityDoc(actor)).data.grantedToUid == request.auth.uid;",
"""return staffManager() && actor != id && schoolId(id) &&
        (fullOwnerAuthority() || (id.matches('[AT][1-9][0-9]{0,8}') &&
        exists(authorityDoc(actor)) && get(authorityDoc(actor)).data.canEditRoles == true &&
        get(authorityDoc(actor)).data.grantedToUid == request.auth.uid));"""),
("request.resource.data.keys().hasOnly(['canEditRoles','grantedToUid','updatedAt']) &&\n        request.resource.data.canEditRoles is bool && request.resource.data.grantedToUid is string &&\n        (!request.resource.data.canEditRoles || (get(roleDoc(id)).data.status == 'active' &&",
"""request.resource.data.keys().hasOnly(['canEditRoles','fullOwnerAuthority','grantedToUid','updatedAt']) &&
        request.resource.data.canEditRoles is bool && request.resource.data.get('fullOwnerAuthority',false) is bool && request.resource.data.grantedToUid is string &&
        (!(request.resource.data.canEditRoles || request.resource.data.get('fullOwnerAuthority',false)) || (get(roleDoc(id)).data.status == 'active' && get(roleDoc(id)).data.role == 'Admin' &&"""),
("return a.role in ['Admin','Teacher'] && roleMatches(id,a.role) && a.status != 'deleted' &&","return (a.role in ['Admin','Teacher'] || fullOwnerAuthority()) && roleMatches(id,a.role) && a.status != 'deleted' &&"),
("allow create, update: if owner() &&\n        request.resource.data.keys().hasOnly(['name','owner','phone','address','logo','photo','uiTheme','uiDesign'])", "allow create, update: if (owner() || fullOwnerAuthority()) &&\n        request.resource.data.keys().hasOnly(['name','owner','phone','address','logo','photo','uiTheme','uiDesign'])"),
("allow create, update: if owner() && validPage(request.resource.data);","allow create, update: if (owner() || fullOwnerAuthority()) && validPage(request.resource.data);"),
("allow create, update: if validSlideSlot() && owner() && validSlides(request.resource.data);","allow create, update: if validSlideSlot() && (owner() || fullOwnerAuthority()) && validSlides(request.resource.data);"),
]
FULL_OWNER_MARK='    // Full Owner Authority is granted by the real Owner to one active Admin UID.'
def _replace_full_owner_pairs(source,pairs,reverse=False):
    for old,new in (reversed(pairs) if reverse else pairs):
        if reverse: old,new=new,old
        assert source.count(old)==1,(old[:90],source.count(old))
        source=source.replace(old,new,1)
    return source
def add_full_owner_authority(source):
    return _replace_full_owner_pairs(source,FULL_OWNER_CHANGES)
def prior_full_owner_authority(source):
    return _replace_full_owner_pairs(source,FULL_OWNER_CHANGES,True)

_original_public_add=add
_original_public_baseline=baseline
_original_public_reviewed_prior=reviewed_prior_rules
def baseline(source):
    # Pinned customer builders temporarily remove the public presentation rules.
    if FULL_OWNER_MARK in source:
        source=_replace_full_owner_pairs(source,FULL_OWNER_CHANGES[-3:],True)
    return _original_public_baseline(source)
def add(source):
    out=_original_public_add(source)
    if FULL_OWNER_MARK in source:
        out=_replace_full_owner_pairs(out,FULL_OWNER_CHANGES[-3:])
    return out
def reviewed_prior_rules(source):
    if FULL_OWNER_MARK not in source:return _original_public_reviewed_prior(source)
    old=prior_full_owner_authority(source)
    return _original_public_reviewed_prior(old)|{source.strip(),old.strip()}

# Accept exact reviewed school predecessor only (remove this entire new module).
_applicant_prior=reviewed_prior_rules
def reviewed_prior_rules(source):
    current=_applicant_prior(source)
    if '// BEGIN TOSS APPLICANT PORTAL' in source:
        start=source.index('    // BEGIN TOSS APPLICANT PORTAL\n')
        end=source.index('    // END TOSS APPLICANT PORTAL\n',start)+len('    // END TOSS APPLICANT PORTAL\n')
        assert source[end:end+1]=='\n'
        current |= _applicant_prior(source[:start]+source[end+1:])
    return current

_self_applicant_prior=reviewed_prior_rules
def reviewed_prior_rules(source):
    current=_self_applicant_prior(source)
    if '// BEGIN TOSS SELF APPLICANT PORTAL' in source:
        start=source.index('    // BEGIN TOSS SELF APPLICANT PORTAL\n')
        end=source.index('    // END TOSS SELF APPLICANT PORTAL\n',start)+len('    // END TOSS SELF APPLICANT PORTAL\n')
        assert source[end:end+1]=='\n'
        current |= _self_applicant_prior(source[:start]+source[end+1:])
    return current

# Recognize the previously released self-applicant rule block on school deployments.
_numbered_visitor_prior=reviewed_prior_rules
_NUMBERED_VISITOR_NEW="    // BEGIN TOSS SELF APPLICANT PORTAL\n    function avKey(id) { return id.matches('[a-z0-9][a-z0-9-]{0,23}'); }\n    function avP(id) { return /databases/$(database)/documents/advanceVisitorProfiles/$(id); }\n    function avR(id) { return /databases/$(database)/documents/advanceVisitorLogins/$(id); }\n    function avU(uid) { return /databases/$(database)/documents/advanceVisitorUids/$(uid); }\n    function avPasswordAuth() { return request.auth != null && request.auth.token.firebase.sign_in_provider == 'password'; }\n    function avAccount(id) {\n      return avPasswordAuth() && exists(avP(id)) && get(avP(id)).data.uid == request.auth.uid &&\n        get(avP(id)).data.alias == request.auth.token.email;\n    }\n    function avActive(id) { return avAccount(id) && get(avP(id)).data.resetRequired == false; }\n    function avLinked() { return avPasswordAuth() && exists(avU(request.auth.uid)) && avActive(get(avU(request.auth.uid)).data.id); }\n    function avAliasValid(alias,id) { return alias is string && (alias.matches('visitor-'+id+'-[a-f0-9]{16}@[a-z0-9-]+[.]firebaseapp[.]com') || (id.matches('(tv|av)[1-9][0-9]*') && alias.matches('visitor-account-[a-f0-9]{16}@[a-z0-9-]+[.]firebaseapp[.]com'))); }\n    function avProfileValid(d,id) {\n      return avKey(id) && d.keys().hasAll(['uid','name','phone','photo','alias','resetRequired','job','admission','createdAt','updatedAt']) &&\n        d.keys().hasOnly(['uid','name','phone','photo','alias','resetRequired','job','admission','createdAt','updatedAt']) &&\n        applicantText(d.uid,128) && applicantText(d.name,100) && d.phone is string && d.phone.matches('03[0-9]{9}') &&\n        d.photo is string && d.photo.size() <= 125000 && d.photo.matches('data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+') &&\n        avAliasValid(d.alias,id) && d.job is bool && d.admission is bool && (d.job || d.admission) &&\n        d.resetRequired is bool && d.createdAt is timestamp && d.updatedAt == request.time;\n    }\n    function avLinks(d,id) {\n      return getAfter(avR(id)).data.alias == d.alias && getAfter(avU(d.uid)).data.id == id;\n    }\n    function avC(kind) { return /databases/$(database)/documents/advanceVisitorCounters/$(kind); }\n    function avNumberValid(d,id) {\n      let kind=d.job ? 'Teacher' : 'Admission';\n      let path=avC(kind);\n      return d.job != d.admission && request.auth.token.get('phone_number','') == d.phone.replace('^0','+92') &&\n        getAfter(path).data.issuedId == id &&\n        getAfter(path).data.next == (exists(path) ? get(path).data.next + 1 : 1);\n    }\n    match /advanceVisitorCounters/{kind} {\n      function counterValid() {\n        let d=request.resource.data;\n        let id=d.issuedId;\n        return avPasswordAuth() && kind in ['Teacher','Admission'] && d.keys().hasOnly(['next','issuedId']) &&\n          d.next is int && d.next > 0 && id == (kind == 'Teacher' ? 'tv' : 'av') + string(d.next) &&\n          !exists(avP(id)) && getAfter(avP(id)).data.uid == request.auth.uid &&\n          getAfter(avP(id)).data.alias == request.auth.token.email;\n      }\n      allow get: if avPasswordAuth() && kind in ['Teacher','Admission'];\n      allow list, delete: if false;\n      allow create: if counterValid() && request.resource.data.next == 1;\n      allow update: if counterValid() && request.resource.data.next == resource.data.next + 1;\n    }\n    match /advanceVisitorLogins/{id} {\n      // Only the synthetic authentication alias is exposed by exact ID, never private profile data.\n      allow get: if avKey(id);\n      allow list, delete: if false;\n      allow create: if avPasswordAuth() && avKey(id) && request.resource.data.keys().hasOnly(['alias']) &&\n        request.resource.data.alias == request.auth.token.email && avAliasValid(request.resource.data.alias,id) &&\n        getAfter(avP(id)).data.uid == request.auth.uid && getAfter(avP(id)).data.alias == request.resource.data.alias;\n      allow update: if applicantManager() && avKey(id) && request.resource.data.keys().hasOnly(['alias']) &&\n        avAliasValid(request.resource.data.alias,id) && request.resource.data.alias != resource.data.alias &&\n        getAfter(avP(id)).data.alias == request.resource.data.alias && getAfter(avP(id)).data.resetRequired == true;\n    }\n    match /advanceVisitorUids/{uid} {\n      allow get: if applicantManager() || (avPasswordAuth() && uid == request.auth.uid);\n      allow list, update, delete: if false;\n      allow create: if (applicantManager() || (avPasswordAuth() && uid == request.auth.uid)) &&\n        request.resource.data.keys().hasOnly(['id']) && avKey(request.resource.data.id) &&\n        getAfter(avP(request.resource.data.id)).data.uid == uid;\n    }\n    match /advanceVisitorProfiles/{id} {\n      function selfUpdate() {\n        let d=request.resource.data;\n        return avAccount(id) && d.diff(resource.data).affectedKeys().hasOnly(['job','admission','resetRequired','updatedAt']) &&\n          d.uid == resource.data.uid && (!resource.data.job || d.job) && (!resource.data.admission || d.admission) &&\n          d.resetRequired == false;\n      }\n      function managerReset() {\n        let d=request.resource.data;\n        return applicantManager() && d.diff(resource.data).affectedKeys().hasOnly(['uid','alias','resetRequired','updatedAt']) &&\n          d.uid != resource.data.uid && d.alias != resource.data.alias && d.resetRequired == true && avLinks(d,id);\n      }\n      allow get: if applicantManager() || avAccount(id);\n      allow list: if applicantManager();\n      allow create: if avPasswordAuth() && avProfileValid(request.resource.data,id) &&\n        request.resource.data.uid == request.auth.uid && request.resource.data.alias == request.auth.token.email &&\n        request.resource.data.resetRequired == false && request.resource.data.createdAt == request.time && avLinks(request.resource.data,id) && avNumberValid(request.resource.data,id);\n      allow update: if avProfileValid(request.resource.data,id) && (selfUpdate() || managerReset());\n      allow delete: if false;\n      match /applications/{kind} {\n        function validApplication() {\n          let d=request.resource.data;\n          return kind in ['Teacher','Admission'] && d.type == kind &&\n            d.keys().hasAll(['type','status','payload','documents','schoolNote','updatedAt']) &&\n            d.keys().hasOnly(['type','status','payload','documents','schoolNote','updatedAt']) &&\n            applicantText(d.payload,180000) && d.documents is list && d.documents.size() <= 80 &&\n            d.schoolNote is string && d.schoolNote.size() <= 2000 && d.updatedAt == request.time;\n        }\n        function applicationKindEnabled() { return kind == 'Teacher' && get(avP(id)).data.job || kind == 'Admission' && get(avP(id)).data.admission; }\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if avActive(id) && applicationKindEnabled() && validApplication() &&\n          request.resource.data.status == 'Submitted' && request.resource.data.schoolNote == '';\n        allow update: if validApplication() && (\n          (avActive(id) && resource.data.status == 'More information required' && request.resource.data.status == 'Submitted' &&\n            request.resource.data.diff(resource.data).affectedKeys().hasOnly(['payload','documents','status','updatedAt'])) ||\n          (applicantManager() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','schoolNote','updatedAt']) &&\n            request.resource.data.status in ['Submitted','Under review','Interview / appointment','Accepted','Rejected','More information required','Appointed successful','Admission successful'] && (!(resource.data.status in ['Appointed successful','Admission successful']) || request.resource.data.status == resource.data.status) && (request.resource.data.status != 'Appointed successful' || kind == 'Teacher') && (request.resource.data.status != 'Admission successful' || kind == 'Admission')));\n        allow delete: if false;\n      }\n      match /documents/{docId} {\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if avActive(id) && request.resource.data.keys().hasAll(['name','mime','base64','size','createdAt']) &&\n          request.resource.data.keys().hasOnly(['name','mime','base64','size','createdAt']) &&\n          applicantText(request.resource.data.name,250) && request.resource.data.mime in ['application/pdf','image/jpeg','image/png','image/webp'] &&\n          applicantText(request.resource.data.base64,466668) && request.resource.data.size is int &&\n          request.resource.data.size > 0 && request.resource.data.size <= 350000 && request.resource.data.createdAt == request.time;\n        allow update, delete: if false;\n      }\n      match /messages/{messageId} {\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if request.resource.data.keys().hasAll(['sender','text','createdAt']) &&\n          request.resource.data.keys().hasOnly(['sender','text','createdAt']) &&\n          applicantText(request.resource.data.text,2000) && request.resource.data.createdAt == request.time &&\n          ((applicantManager() && request.resource.data.sender == 'school') || (avActive(id) && request.resource.data.sender == 'applicant'));\n        allow update, delete: if false;\n      }\n    }\n    // Only school-wide point value (not other employees' pay records) is read by registered applicants.\n    match /advanceSalaryPolicy/current {\n      allow get: if avLinked();\n    }\n    // END TOSS SELF APPLICANT PORTAL\n"
_NUMBERED_VISITOR_OLD="    // BEGIN TOSS SELF APPLICANT PORTAL\n    function avKey(id) { return id.matches('[a-z0-9][a-z0-9-]{0,23}'); }\n    function avP(id) { return /databases/$(database)/documents/advanceVisitorProfiles/$(id); }\n    function avR(id) { return /databases/$(database)/documents/advanceVisitorLogins/$(id); }\n    function avU(uid) { return /databases/$(database)/documents/advanceVisitorUids/$(uid); }\n    function avPasswordAuth() { return request.auth != null && request.auth.token.firebase.sign_in_provider == 'password'; }\n    function avAccount(id) {\n      return avPasswordAuth() && exists(avP(id)) && get(avP(id)).data.uid == request.auth.uid &&\n        get(avP(id)).data.alias == request.auth.token.email;\n    }\n    function avActive(id) { return avAccount(id) && get(avP(id)).data.resetRequired == false; }\n    function avLinked() { return avPasswordAuth() && exists(avU(request.auth.uid)) && avActive(get(avU(request.auth.uid)).data.id); }\n    function avAliasValid(alias,id) { return alias is string && alias.matches('visitor-'+id+'-[a-f0-9]{16}@[a-z0-9-]+[.]firebaseapp[.]com'); }\n    function avProfileValid(d,id) {\n      return avKey(id) && d.keys().hasAll(['uid','name','phone','photo','alias','resetRequired','job','admission','createdAt','updatedAt']) &&\n        d.keys().hasOnly(['uid','name','phone','photo','alias','resetRequired','job','admission','createdAt','updatedAt']) &&\n        applicantText(d.uid,128) && applicantText(d.name,100) && d.phone is string && d.phone.matches('03[0-9]{9}') &&\n        d.photo is string && d.photo.size() <= 125000 && d.photo.matches('data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+') &&\n        avAliasValid(d.alias,id) && d.job is bool && d.admission is bool && (d.job || d.admission) &&\n        d.resetRequired is bool && d.createdAt is timestamp && d.updatedAt == request.time;\n    }\n    function avLinks(d,id) {\n      return getAfter(avR(id)).data.alias == d.alias && getAfter(avU(d.uid)).data.id == id;\n    }\n    match /advanceVisitorLogins/{id} {\n      // Only the synthetic authentication alias is exposed by exact ID, never private profile data.\n      allow get: if avKey(id);\n      allow list, delete: if false;\n      allow create: if avPasswordAuth() && avKey(id) && request.resource.data.keys().hasOnly(['alias']) &&\n        request.resource.data.alias == request.auth.token.email && avAliasValid(request.resource.data.alias,id) &&\n        getAfter(avP(id)).data.uid == request.auth.uid && getAfter(avP(id)).data.alias == request.resource.data.alias;\n      allow update: if applicantManager() && avKey(id) && request.resource.data.keys().hasOnly(['alias']) &&\n        avAliasValid(request.resource.data.alias,id) && request.resource.data.alias != resource.data.alias &&\n        getAfter(avP(id)).data.alias == request.resource.data.alias && getAfter(avP(id)).data.resetRequired == true;\n    }\n    match /advanceVisitorUids/{uid} {\n      allow get: if applicantManager() || (avPasswordAuth() && uid == request.auth.uid);\n      allow list, update, delete: if false;\n      allow create: if (applicantManager() || (avPasswordAuth() && uid == request.auth.uid)) &&\n        request.resource.data.keys().hasOnly(['id']) && avKey(request.resource.data.id) &&\n        getAfter(avP(request.resource.data.id)).data.uid == uid;\n    }\n    match /advanceVisitorProfiles/{id} {\n      function selfUpdate() {\n        let d=request.resource.data;\n        return avAccount(id) && d.diff(resource.data).affectedKeys().hasOnly(['job','admission','resetRequired','updatedAt']) &&\n          d.uid == resource.data.uid && (!resource.data.job || d.job) && (!resource.data.admission || d.admission) &&\n          d.resetRequired == false;\n      }\n      function managerReset() {\n        let d=request.resource.data;\n        return applicantManager() && d.diff(resource.data).affectedKeys().hasOnly(['uid','alias','resetRequired','updatedAt']) &&\n          d.uid != resource.data.uid && d.alias != resource.data.alias && d.resetRequired == true && avLinks(d,id);\n      }\n      allow get: if applicantManager() || avAccount(id);\n      allow list: if applicantManager();\n      allow create: if avPasswordAuth() && avProfileValid(request.resource.data,id) &&\n        request.resource.data.uid == request.auth.uid && request.resource.data.alias == request.auth.token.email &&\n        request.resource.data.resetRequired == false && request.resource.data.createdAt == request.time && avLinks(request.resource.data,id);\n      allow update: if avProfileValid(request.resource.data,id) && (selfUpdate() || managerReset());\n      allow delete: if false;\n      match /applications/{kind} {\n        function validApplication() {\n          let d=request.resource.data;\n          return kind in ['Teacher','Admission'] && d.type == kind &&\n            d.keys().hasAll(['type','status','payload','documents','schoolNote','updatedAt']) &&\n            d.keys().hasOnly(['type','status','payload','documents','schoolNote','updatedAt']) &&\n            applicantText(d.payload,180000) && d.documents is list && d.documents.size() <= 80 &&\n            d.schoolNote is string && d.schoolNote.size() <= 2000 && d.updatedAt == request.time;\n        }\n        function applicationKindEnabled() { return kind == 'Teacher' && get(avP(id)).data.job || kind == 'Admission' && get(avP(id)).data.admission; }\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if avActive(id) && applicationKindEnabled() && validApplication() &&\n          request.resource.data.status == 'Submitted' && request.resource.data.schoolNote == '';\n        allow update: if validApplication() && (\n          (avActive(id) && resource.data.status == 'More information required' && request.resource.data.status == 'Submitted' &&\n            request.resource.data.diff(resource.data).affectedKeys().hasOnly(['payload','documents','status','updatedAt'])) ||\n          (applicantManager() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','schoolNote','updatedAt']) &&\n            request.resource.data.status in ['Submitted','Under review','Interview / appointment','Accepted','Rejected','More information required']));\n        allow delete: if false;\n      }\n      match /documents/{docId} {\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if avActive(id) && request.resource.data.keys().hasAll(['name','mime','base64','size','createdAt']) &&\n          request.resource.data.keys().hasOnly(['name','mime','base64','size','createdAt']) &&\n          applicantText(request.resource.data.name,250) && request.resource.data.mime in ['application/pdf','image/jpeg','image/png','image/webp'] &&\n          applicantText(request.resource.data.base64,466668) && request.resource.data.size is int &&\n          request.resource.data.size > 0 && request.resource.data.size <= 350000 && request.resource.data.createdAt == request.time;\n        allow update, delete: if false;\n      }\n      match /messages/{messageId} {\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if request.resource.data.keys().hasAll(['sender','text','createdAt']) &&\n          request.resource.data.keys().hasOnly(['sender','text','createdAt']) &&\n          applicantText(request.resource.data.text,2000) && request.resource.data.createdAt == request.time &&\n          ((applicantManager() && request.resource.data.sender == 'school') || (avActive(id) && request.resource.data.sender == 'applicant'));\n        allow update, delete: if false;\n      }\n    }\n    // Only school-wide point value (not other employees' pay records) is read by registered applicants.\n    match /advanceSalaryPolicy/current {\n      allow get: if avLinked();\n    }\n    // END TOSS SELF APPLICANT PORTAL\n"
def reviewed_prior_rules(source):
    result=_numbered_visitor_prior(source)
    if _NUMBERED_VISITOR_NEW in source:
        result |= _numbered_visitor_prior(source.replace(_NUMBERED_VISITOR_NEW,_NUMBERED_VISITOR_OLD,1))
    return result

# Accept the exact immediately preceding release when publishing simplified sign-up.
_simple_visitor_prior=reviewed_prior_rules
_SIMPLE_VISITOR_NEW="    // BEGIN TOSS SELF APPLICANT PORTAL\n    function avKey(id) { return id.matches('[a-z0-9][a-z0-9-]{0,23}'); }\n    function avP(id) { return /databases/$(database)/documents/advanceVisitorProfiles/$(id); }\n    function avR(id) { return /databases/$(database)/documents/advanceVisitorLogins/$(id); }\n    function avU(uid) { return /databases/$(database)/documents/advanceVisitorUids/$(uid); }\n    function avPasswordAuth() { return request.auth != null && request.auth.token.firebase.sign_in_provider == 'password'; }\n    function avAccount(id) {\n      return avPasswordAuth() && exists(avP(id)) && get(avP(id)).data.uid == request.auth.uid &&\n        get(avP(id)).data.alias == request.auth.token.email;\n    }\n    function avActive(id) { return avAccount(id) && get(avP(id)).data.resetRequired == false; }\n    function avLinked() { return avPasswordAuth() && exists(avU(request.auth.uid)) && avActive(get(avU(request.auth.uid)).data.id); }\n    function avAliasValid(alias,id) { return alias is string && (alias.matches('visitor-'+id+'-[a-f0-9]{16}@[a-z0-9-]+[.]firebaseapp[.]com') || (id.matches('(tv|av)[1-9][0-9]*') && alias.matches('visitor-account-[a-f0-9]{16}@[a-z0-9-]+[.]firebaseapp[.]com'))); }\n    function avProfileValid(d,id) {\n      return avKey(id) && d.keys().hasAll(['uid','name','phone','photo','alias','resetRequired','job','admission','createdAt','updatedAt']) &&\n        d.keys().hasOnly(['uid','name','phone','photo','alias','resetRequired','job','admission','createdAt','updatedAt']) &&\n        applicantText(d.uid,128) && applicantText(d.name,100) && d.phone is string && d.phone.matches('03[0-9]{9}') &&\n        d.photo is string && d.photo.size() <= 125000 && (d.photo == '' || d.photo.matches('data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+')) &&\n        avAliasValid(d.alias,id) && d.job is bool && d.admission is bool && (d.job || d.admission) &&\n        d.resetRequired is bool && d.createdAt is timestamp && d.updatedAt == request.time;\n    }\n    function avLinks(d,id) {\n      return getAfter(avR(id)).data.alias == d.alias && getAfter(avU(d.uid)).data.id == id;\n    }\n    function avC(kind) { return /databases/$(database)/documents/advanceVisitorCounters/$(kind); }\n    function avNumberValid(d,id) {\n      let kind=d.job ? 'Teacher' : 'Admission';\n      let path=avC(kind);\n      return d.job != d.admission &&\n        getAfter(path).data.issuedId == id &&\n        getAfter(path).data.next == (exists(path) ? get(path).data.next + 1 : 1);\n    }\n    match /advanceVisitorCounters/{kind} {\n      function counterValid() {\n        let d=request.resource.data;\n        let id=d.issuedId;\n        return avPasswordAuth() && kind in ['Teacher','Admission'] && d.keys().hasOnly(['next','issuedId']) &&\n          d.next is int && d.next > 0 && id == (kind == 'Teacher' ? 'tv' : 'av') + string(d.next) &&\n          !exists(avP(id)) && getAfter(avP(id)).data.uid == request.auth.uid &&\n          getAfter(avP(id)).data.alias == request.auth.token.email;\n      }\n      allow get: if avPasswordAuth() && kind in ['Teacher','Admission'];\n      allow list, delete: if false;\n      allow create: if counterValid() && request.resource.data.next == 1;\n      allow update: if counterValid() && request.resource.data.next == resource.data.next + 1;\n    }\n    match /advanceVisitorLogins/{id} {\n      // Only the synthetic authentication alias is exposed by exact ID, never private profile data.\n      allow get: if avKey(id);\n      allow list, delete: if false;\n      allow create: if avPasswordAuth() && avKey(id) && request.resource.data.keys().hasOnly(['alias']) &&\n        request.resource.data.alias == request.auth.token.email && avAliasValid(request.resource.data.alias,id) &&\n        getAfter(avP(id)).data.uid == request.auth.uid && getAfter(avP(id)).data.alias == request.resource.data.alias;\n      allow update: if applicantManager() && avKey(id) && request.resource.data.keys().hasOnly(['alias']) &&\n        avAliasValid(request.resource.data.alias,id) && request.resource.data.alias != resource.data.alias &&\n        getAfter(avP(id)).data.alias == request.resource.data.alias && getAfter(avP(id)).data.resetRequired == true;\n    }\n    match /advanceVisitorUids/{uid} {\n      allow get: if applicantManager() || (avPasswordAuth() && uid == request.auth.uid);\n      allow list, update, delete: if false;\n      allow create: if (applicantManager() || (avPasswordAuth() && uid == request.auth.uid)) &&\n        request.resource.data.keys().hasOnly(['id']) && avKey(request.resource.data.id) &&\n        getAfter(avP(request.resource.data.id)).data.uid == uid;\n    }\n    match /advanceVisitorProfiles/{id} {\n      function selfUpdate() {\n        let d=request.resource.data;\n        return avAccount(id) && d.diff(resource.data).affectedKeys().hasOnly(['job','admission','photo','resetRequired','updatedAt']) && (d.photo != '' || resource.data.photo == '') &&\n          d.uid == resource.data.uid && (!resource.data.job || d.job) && (!resource.data.admission || d.admission) &&\n          d.resetRequired == false;\n      }\n      function managerReset() {\n        let d=request.resource.data;\n        return applicantManager() && d.diff(resource.data).affectedKeys().hasOnly(['uid','alias','resetRequired','updatedAt']) &&\n          d.uid != resource.data.uid && d.alias != resource.data.alias && d.resetRequired == true && avLinks(d,id);\n      }\n      allow get: if applicantManager() || avAccount(id);\n      allow list: if applicantManager();\n      allow create: if avPasswordAuth() && avProfileValid(request.resource.data,id) &&\n        request.resource.data.uid == request.auth.uid && request.resource.data.alias == request.auth.token.email &&\n        request.resource.data.resetRequired == false && request.resource.data.createdAt == request.time && avLinks(request.resource.data,id) && avNumberValid(request.resource.data,id);\n      allow update: if avProfileValid(request.resource.data,id) && (selfUpdate() || managerReset());\n      allow delete: if false;\n      match /applications/{kind} {\n        function validApplication() {\n          let d=request.resource.data;\n          return kind in ['Teacher','Admission'] && d.type == kind &&\n            d.keys().hasAll(['type','status','payload','documents','schoolNote','updatedAt']) &&\n            d.keys().hasOnly(['type','status','payload','documents','schoolNote','updatedAt']) &&\n            applicantText(d.payload,180000) && d.documents is list && d.documents.size() <= 80 &&\n            d.schoolNote is string && d.schoolNote.size() <= 2000 && d.updatedAt == request.time;\n        }\n        function applicationKindEnabled() { return kind == 'Teacher' && get(avP(id)).data.job || kind == 'Admission' && get(avP(id)).data.admission; }\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if avActive(id) && get(avP(id)).data.photo != '' && applicationKindEnabled() && validApplication() &&\n          request.resource.data.status == 'Submitted' && request.resource.data.schoolNote == '';\n        allow update: if validApplication() && (\n          (avActive(id) && resource.data.status == 'More information required' && request.resource.data.status == 'Submitted' &&\n            request.resource.data.diff(resource.data).affectedKeys().hasOnly(['payload','documents','status','updatedAt'])) ||\n          (applicantManager() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','schoolNote','updatedAt']) &&\n            request.resource.data.status in ['Submitted','Under review','Interview / appointment','Accepted','Rejected','More information required','Appointed successful','Admission successful'] && (!(resource.data.status in ['Appointed successful','Admission successful']) || request.resource.data.status == resource.data.status) && (request.resource.data.status != 'Appointed successful' || kind == 'Teacher') && (request.resource.data.status != 'Admission successful' || kind == 'Admission')));\n        allow delete: if false;\n      }\n      match /documents/{docId} {\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if avActive(id) && request.resource.data.keys().hasAll(['name','mime','base64','size','createdAt']) &&\n          request.resource.data.keys().hasOnly(['name','mime','base64','size','createdAt']) &&\n          applicantText(request.resource.data.name,250) && request.resource.data.mime in ['application/pdf','image/jpeg','image/png','image/webp'] &&\n          applicantText(request.resource.data.base64,466668) && request.resource.data.size is int &&\n          request.resource.data.size > 0 && request.resource.data.size <= 350000 && request.resource.data.createdAt == request.time;\n        allow update, delete: if false;\n      }\n      match /messages/{messageId} {\n        allow get, list: if applicantManager() || avActive(id);\n        allow create: if request.resource.data.keys().hasAll(['sender','text','createdAt']) &&\n          request.resource.data.keys().hasOnly(['sender','text','createdAt']) &&\n          applicantText(request.resource.data.text,2000) && request.resource.data.createdAt == request.time &&\n          ((applicantManager() && request.resource.data.sender == 'school') || (avActive(id) && request.resource.data.sender == 'applicant'));\n        allow update, delete: if false;\n      }\n    }\n    // Only school-wide point value (not other employees' pay records) is read by registered applicants.\n    match /advanceSalaryPolicy/current {\n      allow get: if avLinked();\n    }\n    // END TOSS SELF APPLICANT PORTAL\n"
def reviewed_prior_rules(source):
    result=_simple_visitor_prior(source)
    if _SIMPLE_VISITOR_NEW in source:
        result |= _simple_visitor_prior(source.replace(_SIMPLE_VISITOR_NEW,_NUMBERED_VISITOR_NEW,1))
    return result
