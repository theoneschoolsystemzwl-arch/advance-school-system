"""Read this school's local approval override; metadata only, never school records."""
import json
import os
import re
import urllib.request
from pathlib import Path
from urllib.error import HTTPError

def read(project, token):
    if not re.fullmatch(r'toss-school-(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)', project):
        raise ValueError('Unknown project')
    url = f'https://firestore.googleapis.com/v1/projects/{project}/databases/(default)/documents/tossSubscription/paid'
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization':'Bearer '+token}),timeout=20) as response:
            document = json.load(response)
    except HTTPError as error:
        if error.code == 404:
            return []
        raise
    fields = document['fields']['features']['arrayValue'].get('values', [])
    keys = [field['stringValue'] for field in fields]
    if not all(re.fullmatch(r'[a-z][a-z0-9-]{0,59}', key) for key in keys):
        raise ValueError('Invalid feature approval')
    return keys

if __name__ == '__main__':
    release=json.loads(Path('reviewed/hosting-public/release-version.json').read_text())
    keys = read(os.environ['PROJECT'],os.environ['ACCESS_TOKEN']) if release.get('optionalFeatures') else []
    Path('school-approved-features.json').write_text(json.dumps(keys))
