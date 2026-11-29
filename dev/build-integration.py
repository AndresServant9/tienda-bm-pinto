"""Prepara el paquete real sin publicar, sin mocks y sin leer credenciales."""
from pathlib import Path
import hashlib,json,shutil,subprocess,zipfile
repo=Path(__file__).resolve().parents[1]
commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip()
out=repo.parent.parent/'outputs'/('integracion-167-'+commit[:8]);out.mkdir(parents=True,exist_ok=True)
skip={'vista-previa.js','vista-previa.html','dev-guard.js','dev-guard.css'}
tracked=subprocess.check_output(['git','ls-files','-z'],cwd=repo).decode().split('\0')
for name in filter(None,tracked):
 source=repo/name
 if name in skip:continue
 if ('/' not in name and (source.suffix in {'.html','.js','.css','.png','.webmanifest'} or name in {'_headers','_redirects'})) or name.startswith('icons/'):
  target=out/'web'/name
 elif name=='sql/167-gestiones-del-club.sql' or name.startswith('supabase/') or name.startswith('release/'):
  target=out/name
 else:continue
 target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,target)
assert not (out/'web/functions').exists()
assert all(not (out/'web'/name).exists() for name in skip)
for file in (out/'web').glob('*.html'):
 assert 'src="vista-previa.js' not in file.read_text(encoding='utf8')
rows=[{'path':p.relative_to(out).as_posix(),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(out.rglob('*')) if p.is_file() and p.name!='manifest.json']
(out/'manifest.json').write_text(json.dumps({'commit':commit,'files':rows},indent=2),encoding='utf8')
archive=out.with_suffix('.zip')
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
 for p in out.rglob('*'):
  if p.is_file():z.write(p,p.relative_to(out).as_posix())
print(json.dumps({'folder':str(out),'zip':str(archive),'files':len(rows),'production_mocks':False}))
