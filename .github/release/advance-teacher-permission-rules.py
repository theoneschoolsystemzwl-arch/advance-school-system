from pathlib import Path
import sys
def revised(s):
    def once(a,b):
        nonlocal s
        assert s.count(a)==1, (a,s.count(a))
        s=s.replace(a,b,1)
    once("actor != id && id.matches('A[1-9][0-9]{0,8}')","actor != id && id.matches('[AT][1-9][0-9]{0,8}')")
    once("function validPermissions(p) {","function validPermissions(p, role) {")
    old="p.keys().hasOnly(['1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','21','22','23','24','25'])"
    once(old,"(("+old+") || (role == 'Teacher' && "+old.replace("'25']","'25','26']")+"))")
    once("return a.role == 'Admin' && a.status != 'deleted' &&","return a.role in ['Admin','Teacher'] && roleMatches(id,a.role) && a.status != 'deleted' &&")
    once("validPermissions(n.profile.permissions)","validPermissions(n.profile.permissions,a.role)")
    return s
if __name__=='__main__':
    p=Path(sys.argv[1])
    p.write_text(revised(p.read_text()))
