"""Add the actual-Owner Employee IDs tile to the existing settings hub."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'app.js'
s=p.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new,1)
once("+tile('school-profile','🎓','School Profile','School information')",
     "+(owner()?tile('employee-id-settings','👥','Employee IDs','EMP designations & login permissions'):'')+tile('school-profile','🎓','School Profile','School information')")
once("case 'role-authority':if(owner())","case 'employee-id-settings':if(owner())window.AdvanceEmployee?.employeeIdentitySettings();break;case 'role-authority':if(owner())")
p.write_text(s)
