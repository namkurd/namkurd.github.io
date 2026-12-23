#!/usr/bin/env python3
"""Find code that has ended up inside a // comment.

The site's scripts keep long explanatory comments at the end of code lines. When a
statement is added after such a line without a line break, it becomes part of the
comment and silently never runs. This scans every .js file and every inline <script>
for comment text that reads like a JavaScript statement.

  python3 tools/check_hidden_code.py            # report, exit 1 if anything is found
  python3 tools/check_hidden_code.py FILE ...   # only these files

A comment that really is meant to quote code can end with  // hidden-ok
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {'.git', 'node_modules', 'data', 'dist', 'vendor', '__pycache__'}

# a statement: an assignment to a property or a declared name, a declaration, a call
# on a property, or an if/return, ending in a semicolon
STMT = re.compile(r'''(?x)
    (?:^|[\s;{}])(
        (?:var|let|const)\s+[A-Za-z_$][\w$]*\s*=[^=;]{1,160};
      | [A-Za-z_$][\w$]*(?:\.[\w$]+|\[[^\]\s]{1,30}\])+\s*(?:=|\+=|-=|\*=|\|\|=)\s*[^=\s][^;]{0,160};
      | [A-Za-z_$][\w$]*(?:\.[\w$]+)+\([^;]{0,160}\);
      | if\s*\([^;]{1,120}\)\s*[\w${][^;]{0,120};
      | return\s+[^;]{1,80};
    )''')


def comment_start(line):
    """Index of a // that starts a comment (not inside a string, regex or URL), else -1."""
    q = None
    i = 0
    n = len(line)
    while i < n:
        c = line[i]
        if q:
            if c == '\\':
                i += 2
                continue
            if c == q:
                q = None
        elif c in '"\'`':
            q = c
        elif c == '/' and i + 1 < n and line[i + 1] == '/':
            if i > 0 and line[i - 1] == ':':   # a URL
                i += 2
                continue
            return i
        elif c == '/' and i + 1 < n and line[i + 1] not in '/*':
            # a regex literal after an operator or bracket: skip it
            prev = line[:i].rstrip()[-1:] if line[:i].strip() else '('
            if prev in '(,=:[!&|?{};+-*%<>~^':
                j = i + 1
                cls = False
                while j < n:
                    d = line[j]
                    if d == '\\':
                        j += 2
                        continue
                    if d == '[':
                        cls = True
                    elif d == ']':
                        cls = False
                    elif d == '/' and not cls:
                        break
                    j += 1
                i = j + 1
                continue
        i += 1
    return -1


def scan_lines(path, lines, offset=0):
    out = []
    for k, line in enumerate(lines):
        c = comment_start(line)
        if c < 0:
            continue
        text = line[c + 2:]
        if 'hidden-ok' in text:
            continue
        m = STMT.search(text)
        if m:
            out.append((path, k + 1 + offset, m.group(1).strip()[:110]))
    return out


def scan(path):
    with open(path, encoding='utf-8', errors='replace') as f:
        lines = f.read().split('\n')
    if path.endswith('.js'):
        return scan_lines(path, lines)
    out, inside, start, buf = [], False, 0, []
    for k, line in enumerate(lines):
        if not inside and re.search(r'<script(?![^>]*\bsrc=)[^>]*>', line, re.I):
            inside, start, buf = True, k, [re.split(r'<script[^>]*>', line, flags=re.I)[-1]]
            if re.search(r'</script>', buf[0], re.I):
                out += scan_lines(path, [buf[0].split('</script>')[0]], start)
                inside = False
            continue
        if inside:
            if re.search(r'</script>', line, re.I):
                buf.append(re.split(r'</script>', line, flags=re.I)[0])
                out += scan_lines(path, buf, start)
                inside = False
            else:
                buf.append(line)
    return out


def files():
    for d, ds, fs in os.walk(ROOT):
        ds[:] = [x for x in ds if x not in SKIP_DIRS]
        for f in fs:
            if f.endswith(('.js', '.html')) and not f.endswith('.min.js'):
                yield os.path.join(d, f)


def main():
    paths = [os.path.abspath(p) for p in sys.argv[1:]] or sorted(files())
    found = []
    for p in paths:
        found += scan(p)
    for p, n, s in found:
        print('%s:%d: code inside a comment: %s' % (os.path.relpath(p, ROOT), n, s))
    if found:
        print('\n%d line(s). Move the code before the //, or end the comment with  // hidden-ok' % len(found))
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
