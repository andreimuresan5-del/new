"""Împachetează aplicația pentru Vercel și scrie /tmp/vdeploy.json.

CONSTRUIEȘTE ÎNTÂI. Scriptul doar împacheta `dist/`, iar `dist/` nu e în git:
pe 8 dec 2026 s-au publicat astfel, una după alta, patru versiuni cu un
`dist/` vechi de opt ore. Totul părea în regulă — tsc trecea, Vercel zicea
READY — dar codul publicat era cel vechi, iar reparația raportată de om nu se
vedea. Opt ore de căutat în partea greșită.

Deci build-ul se face aici, nu ține de memoria celui care publică.
"""

import base64, json, pathlib, subprocess, sys

root = pathlib.Path('/home/user/new')

print('se construiește…', flush=True)
gata = subprocess.run(['npm', 'run', 'build'], cwd=root, capture_output=True, text=True)
if gata.returncode != 0:
    sys.stderr.write(gata.stdout[-3000:] + gata.stderr[-3000:])
    raise SystemExit('Build eșuat: nu se publică nimic.')

files = []

def add(served, path):
    b = path.read_bytes()
    try:
        files.append({"file": served, "data": b.decode('utf-8'), "encoding": "utf-8"})
    except UnicodeDecodeError:
        files.append({"file": served, "data": base64.b64encode(b).decode(), "encoding": "base64"})

for p in sorted((root/'dist').rglob('*')):
    if p.is_file():
        add(str(p.relative_to(root/'dist')), p)
for p in sorted((root/'api').rglob('*.ts')):
    add(str(p.relative_to(root)), p)
add('vercel.json', root/'vercel.json')

# package.json pentru funcțiile din api/.
#
# ATENȚIE: FĂRĂ "type": "module", deși package.json-ul proiectului îl are
# (îi trebuie lui Vite). Pus aici, Vercel compilează funcțiile ca ESM, iar
# `import ... from '../_lib/agent'` fără extensie nu se mai rezolvă la
# rulare: toate adresele /api/agent/* întorc 500. S-a întâmplat o dată.
# Versiunile se iau din proiect, ca să nu se depărteze de ce s-a testat.
proiect = json.loads((root/'package.json').read_text())
files.append({"file": "package.json", "encoding": "utf-8", "data": json.dumps({
    "name": "astur-cp",
    "private": True,
    "dependencies": {
        "@supabase/supabase-js": proiect["dependencies"]["@supabase/supabase-js"],
        "zod": proiect["dependencies"]["zod"],
    },
}, indent=2)})

body = {"name": "astur-cp", "files": files, "target": "production",
        "projectSettings": {"framework": None}}
out = pathlib.Path('/tmp/vdeploy.json')
out.write_text(json.dumps(body))
print(f"{len(files)} fisiere, {out.stat().st_size/1e6:.1f} MB")
