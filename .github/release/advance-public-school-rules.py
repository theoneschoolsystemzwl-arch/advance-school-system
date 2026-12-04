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
def add(source):
    anchor='    // Spark account activation:'
    assert source.count(anchor)==1 and MARK not in source
    return source.replace(anchor,BLOCK+'\n'+anchor,1)
def baseline(source):
    assert source.count(BLOCK)==1
    return source.replace(BLOCK+'\n','',1)
if __name__=='__main__':
    p=Path(sys.argv[1]);p.write_text(add(p.read_text()))
