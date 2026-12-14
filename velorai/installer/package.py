"""Build the per-user Windows beta from a fresh client build and verified runtimes."""
import base64, hashlib, json, os, re, shutil, subprocess, sys, urllib.request
from pathlib import Path

here = Path(__file__).resolve().parent
src = here.parent
work = Path(sys.argv[1]).resolve()
version=(src/'desktop-version.txt').read_text(encoding='ascii').strip()
if not re.fullmatch(r'\d+\.\d+\.\d+-alpha\.\d+',version):
    raise ValueError('Invalid Windows version')
numeric=version.replace('-alpha.','.')
(work/'version.nsh').write_text(f'!define VERSION "{version}"\n!define NUMERIC "{numeric}"\n',encoding='ascii')
payload = work / 'payload'
app = payload / 'app'
app.mkdir(parents=True, exist_ok=False)
archive = work / 'nsis.7z'
if not archive.exists():
    urllib.request.urlretrieve('https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis-3.0.4.1/nsis-3.0.4.1.7z', archive)
if base64.b64encode(hashlib.sha512(archive.read_bytes()).digest()).decode() != 'VKMiizYdmNdJOWpRGz4trl4lD++BvYP2irAXpMilheUP0pc93iKlWAoP843Vlraj8YG19CVn0j+dCo/hURz9+Q==':
    raise ValueError('NSIS digest mismatch')
def run(*args, cwd=work):
    subprocess.run(args, cwd=cwd, check=True)

compiler = work / 'nsis' / 'makensis.exe'
run(here/'node_modules/7zip-bin/win/x64/7za.exe', 'x', '-y', archive, '-o'+str(compiler.parent))
shutil.copytree(work/'primary-runtime', payload/'runtime')
shutil.copytree(src/'node_modules/electron/dist', payload/'engine')
for name in ('LICENSE','LICENSE-DeepSeek','package.json','about.css','about.js','account.mjs',
             'brand.css','brand.cjs','catalog.json','first-run.mjs','interface.css','landscape.js',
             'mcp-catalog.json','preferences.mjs','profile-view.cjs','profile.mjs','settings-view.cjs',
             'velorai.mjs','updates.mjs','update-key.pem','desktop-version.txt',
             'web-tools.mjs','welcome-preload.cjs','welcome.css','welcome.html','welcome.js'):
    shutil.copy2(src/name, app/name)
pkg=app/'package.json'
pkg.write_text(json.dumps({**json.loads(pkg.read_text()),'version':version,'productName':'Velorai Desktop'}),encoding='utf8')
for name in ('lib','renderer','resources','scripts/node-bin','scripts/browser-mcp','node_modules'):
    def ignore(folder, names):
        skip = {'.bin', '.cache', '.git', '__pycache__'}
        if Path(folder) == src/'node_modules':
            skip.add('electron')
        return skip | {n for n in names if n.endswith(('.map','.d.ts','.d.cts','.d.mts'))}
    shutil.copytree(src/name, app/name, ignore=ignore)
boot = (src/'bootstrap.mjs').read_text(encoding='utf8')
for old,new in [
    ("const test=process.argv.includes('--velorai-local-test')","const test=false"),
    ("'Velorai Harness Native'","'Velorai Desktop Beta'"),
    ("path.join(process.env.LOCALAPPDATA,'Programs','DeepSeek Harness','resources','runtime','primary-runtime')","path.resolve(import.meta.dirname,'../runtime')"),
    ("test?await import('./mock.mjs'):{}","{}")]:
    if boot.count(old)!=1:
        raise ValueError('Review release bootstrap changes')
    boot=boot.replace(old,new)
if boot.count('await setup(process.env.DSH_HOME,fixture)') != 1:
    raise ValueError('Review the web permission gate')
boot=boot.replace('await setup(process.env.DSH_HOME,fixture)', "await setup(process.env.DSH_HOME, {webAllowed:fs.existsSync(path.resolve(import.meta.dirname, '../web-enabled'))})")
(app/'bootstrap.mjs').write_text(boot,encoding='utf8')
node=payload/'runtime/dependencies/node/bin/node.exe'
run(node,'--input-type=module','-e',"""
import * as tree from './payload/app/lib/tree.js'
import path from 'node:path'
const r=tree.readDesktopRuntime(process.argv[1]), app=path.resolve('payload/app')
await tree.writeDesktopRuntimeAsync(app,r.release,r.sharedPackages.map(x=>x.name))
await tree.verifyDesktopRuntime(app,r.release.version)
""",src)
(work/'launcher.cs').write_text((here/'launcher.cs').read_text().replace('0.2.3.4',numeric),encoding='utf8')
run(Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe',
    '/nologo','/target:winexe','/reference:System.Windows.Forms.dll',
    '/win32icon:app/resources/tray-windows.ico','/out:Velorai Desktop.exe',work/'launcher.cs',cwd=payload)
with (work/'remove.nsh').open('w',encoding='utf-8-sig') as out:
    for p in reversed(sorted(payload.rglob('*'))):
        if p.is_symlink() or p.name.lower() in {'.env','.npmrc','velorai-login.json','auth.json','onboarding.json'}:
            raise ValueError('Unexpected packaged file '+str(p.relative_to(payload)))
        rel=str(p.relative_to(payload)).replace('$','$$')
        print(('RMDir' if p.is_dir() else 'Delete')+' "$INSTDIR\\'+rel+'"',file=out)
shutil.copy2(here/'setup.nsi',work/'setup.nsi')
run(compiler,'/V2','/INPUTCHARSET','UTF8','setup.nsi')
exe=work/'Velorai-Desktop-Setup-x64.exe'
with exe.open('rb') as f:
    digest=hashlib.file_digest(f,'sha256').hexdigest()
(work/'SHA256SUMS.txt').write_text(digest+'  '+exe.name+'\n',encoding='ascii')
print(exe,digest)
