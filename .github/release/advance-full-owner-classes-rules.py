"""Give only an active UID-bound Full Owner Admin the existing class management rights."""
PAIRS=[
("      function accountTeacher() {", """      // A full-owner grant is verified by the same school-local UID rule as branding.
      function classManager() { return owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority()); }
      function accountTeacher() {"""),
("allow create, update: if validGrant(request.resource.data) && (owner() ||", "allow create, update: if validGrant(request.resource.data) && (classManager() ||"),
("      allow list: if owner();\n      allow delete: if false;","      allow list: if classManager();\n      allow delete: if false;"),
("allow get, list: if owner() || (scopeReader()", "allow get, list: if classManager() || (scopeReader()"),
("allow update: if owner() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','reason','processedAt'])","allow update: if classManager() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','reason','processedAt'])"),
("allow get: if owner() || (scopeReader()", "allow get: if classManager() || (scopeReader()"),
("allow create, update: if owner() && scope.matches(", "allow create, update: if classManager() && scope.matches("),
]
def transform(source, reverse=False):
    begin=source.index('    match /advanceClassGrants/{id} {')
    end=source.index('    // Class diary contains only curriculum text',begin)
    block=source[begin:end]
    for a,b in (reversed(PAIRS) if reverse else PAIRS):
        if reverse:a,b=b,a
        assert block.count(a)==1,(a,block.count(a))
        block=block.replace(a,b,1)
    return source[:begin]+block+source[end:]
def add(source):return transform(source)
def prior(source):return transform(source,True)
