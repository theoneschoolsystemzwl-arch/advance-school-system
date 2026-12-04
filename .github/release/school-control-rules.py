"""Add school-only management rules to the reviewed workspace rules."""
import re

HEADER = 'match /databases/{database}/documents {'
CLAUSE = re.compile(r'(?m)^([ \t]*)allow\s+([a-z, ]+)\s*:\s*if\s+([^;]+);')
WRITES = {'write', 'create', 'update', 'delete'}
READS = {'read', 'get', 'list'}

def apply(source):
    if source.count(HEADER) != 1 or 'tossSubscription' in source:
        raise ValueError('Unexpected or already transformed workspace rules')

    def guard(match):
        indent, operations, condition = match.groups()
        ops = [op.strip() for op in operations.split(',')]
        if not set(ops) <= READS | WRITES:
            raise ValueError('Unknown rule operation')
        if not set(ops) & WRITES or condition.strip() == 'false':
            return match.group()
        lines = []
        read_ops = [op for op in ops if op in READS]
        write_ops = [op for op in ops if op in WRITES]
        if read_ops:
            lines.append(indent + 'allow ' + ', '.join(read_ops) + ': if ' + condition + ';')
        lines.append(indent + 'allow ' + ', '.join(write_ops) +
                     ': if schoolWritable() && (' + condition + ');')
        return '\n'.join(lines)

    result, count = CLAUSE.subn(guard, source)
    if not count or count != len(re.findall(r'\ballow\s+(?:read|list|get|write|create|update|delete)\b', source)):
        raise ValueError('An access clause could not be checked')
    return result.replace(HEADER, HEADER + """
    function schoolWritable() {
      let policy = /databases/$(database)/documents/tossSubscription/access;
      return !exists(policy) || get(policy).data.readOnly == false;
    }
    match /tossSubscription/access {
      allow get: if request.auth != null;
    }
    match /tossOwnerInbox/{message} {
      allow read: if owner();
    }
    match /tossSubscription/paid {
      allow get: if owner();
    }""", 1)
