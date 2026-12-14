"""Shared release allowlist. Exclude dev fixtures, npm shims and Electron itself."""
import json, shutil
from pathlib import Path

def stage_client(src, app, version, runtime):
    for name in ('LICENSE','LICENSE-DeepSeek','package.json','about.css','about.js','account.mjs',
                 'brand.css','brand.cjs','catalog.json','first-run.mjs','interface.css','landscape.js',
                 'mcp-catalog.json','preferences.mjs','profile-view.cjs','profile.mjs','settings-view.cjs',
                 'velorai.mjs','updates.mjs','mac-update.mjs','update-key.pem','desktop-version.txt',
                 'web-tools.mjs','welcome-preload.cjs','welcome.css','welcome.html','welcome.js'):
        shutil.copy2(src/name, app/name)
    (app/'desktop-version.txt').write_text(version+'\n', encoding='ascii')
    pkg=app/'package.json'
    pkg.write_text(json.dumps({**json.loads(pkg.read_text()),'version':version,'productName':'Velorai Desktop'}),encoding='utf8')
    for name in ('lib','renderer','resources','scripts/node-bin','scripts/browser-mcp','node_modules'):
        def ignore(folder, names):
            skip = {'.bin', '.cache', '.git', '__pycache__', '.DS_Store'}
            if Path(folder) == src/'node_modules':
                skip.add('electron')
            return skip | {n for n in names if n.endswith(('.map','.d.ts','.d.cts','.d.mts'))}
        shutil.copytree(src/name, app/name, ignore=ignore)
    stage_bootstrap(src,app,runtime)

def stage_bootstrap(src,app,runtime):
    boot = (src/'bootstrap.mjs').read_text(encoding='utf8')
    for old,new in [
        ("const test=process.argv.includes('--velorai-local-test')","const test=false"),
        ("'Velorai Harness Native'","'Velorai Desktop Beta'"),
        ("path.join(process.env.LOCALAPPDATA,'Programs','DeepSeek Harness','resources','runtime','primary-runtime')","path.resolve(import.meta.dirname,'"+runtime+"')"),
        ("test?await import('./mock.mjs'):{}","{}")]:
        if boot.count(old)!=1:
            raise ValueError('Review release bootstrap changes')
        boot=boot.replace(old,new)
    (app/'bootstrap.mjs').write_text(boot,encoding='utf8')
