"""Package and check one native macOS build. No Apple distribution identity required for testing."""
import hashlib, json, os, platform, plistlib, re, shutil, subprocess, sys
from pathlib import Path
from stage_client import stage_client

src = Path(__file__).resolve().parents[1]
work = Path(sys.argv[1]).resolve()
arch = {'arm64':'arm64','x86_64':'x64'}[platform.machine()]
refresh = len(sys.argv)>3 and sys.argv[3]=='--from-alpha5'
if sys.platform != 'darwin' or sys.argv[2] not in ('x64','arm64') or (not refresh and arch != sys.argv[2]):
    raise RuntimeError('A matching native macOS host is required')
arch=sys.argv[2]
version = (src/'mac-version.txt').read_text().strip()
if not re.fullmatch(r'\d+\.\d+\.\d+-alpha\.\d+',version):
    raise ValueError('Check desktop version')
def run(*args, cwd=work):
    subprocess.run(args,cwd=cwd,check=True,timeout=1500)

name = 'Velorai Desktop'
stage = work/'image'
stage.mkdir()
bundle = stage/(name+'.app')
contents = bundle/'Contents'
res = contents/'Resources'
app = res/'app'
runtime = res/'runtime'
if refresh:
    # Preserve the native Electron, Node, Python and compiled UI of the verified Alpha 5.
    image=work/'base.dmg'
    with image.open('rb') as f:
        digest=hashlib.file_digest(f,'sha256').hexdigest()
    if digest!={'x64':'07245bdcc67a4fc464ea9c37b55ff135896059308338de894f5336051c360c60',
                'arm64':'1e9f2911be4825424198da8fe563bbac7ccdede883054ac5e4b5f39ddeb0fc4e'}[arch]:
        raise ValueError('Wrong base image')
    base=work/'base'
    base.mkdir()
    run('hdiutil','attach','-nobrowse','-readonly','-mountpoint',base,image)
    try:
        run('ditto',base/bundle.name,bundle)
    finally:
        run('hdiutil','detach',base)
    run('codesign','--verify','--deep','--strict',bundle)
    run('lipo',contents/'MacOS'/name,'-verify_arch','arm64' if arch=='arm64' else 'x86_64')
    run('ditto',bundle,work/'previous.app')
    # Generate the same packaged bootstrap as a clean build.
    from stage_client import stage_bootstrap
    stage_bootstrap(src,app,'../runtime/primary-runtime')
    for f in ('mac-update.mjs','updates.mjs'):
        shutil.copy2(src/f,app/f)
    if (src/'update-key.pem').read_bytes()!=(app/'update-key.pem').read_bytes():
        raise ValueError('Unexpected update key')
    (app/'desktop-version.txt').write_text(version+'\n')
    pkg=app/'package.json'
    pkg.write_text(json.dumps({**json.loads(pkg.read_text()),'version':version}))
else:
    run('ditto',src/'node_modules/electron/dist/Electron.app',bundle)
    (res/'default_app.asar').unlink()
    (contents/'MacOS/Electron').rename(contents/'MacOS'/name)
plist = contents/'Info.plist'
info = plistlib.loads(plist.read_bytes())
for k in ('CFBundleIconName','CFBundleURLTypes','CFBundleDocumentTypes','NSAppleScriptEnabled'):
    info.pop(k,None)
info.update(CFBundleName=name,CFBundleDisplayName=name,CFBundleExecutable=name,
    CFBundleIconFile='Velorai.icns', CFBundleIdentifier='lol.velorai.desktop',
    CFBundleShortVersionString=version.split('-')[0],CFBundleVersion=version.replace('-alpha.','.'),
    NSHumanReadableCopyright='Velorai Desktop contributors. See the bundled licenses.')
plist.write_bytes(plistlib.dumps(info))
print('macOS minimum',info.get('LSMinimumSystemVersion'),flush=True)
if not refresh:
    app.mkdir()
    stage_client(src,app,version,'../runtime/primary-runtime')
    for item in app.rglob('*'):
        if item.is_symlink() or item.name in {'.env','.npmrc','velorai-login.json','auth.json','onboarding.json'}:
            raise ValueError('Unexpected packaged file '+str(item.relative_to(app)))
    runtime.mkdir()
    run('ditto',work/'primary-runtime',runtime/'primary-runtime')
    shutil.copytree(app/'scripts/node-bin',runtime/'bin')
    (runtime/'bin/node').chmod(0o755)
    shutil.copy2(app/'resources/icon.png',res/'icon.png')
    icons=work/'Velorai.iconset'
    icons.mkdir()
    run('node','--input-type=module','-e',"""
    import sharp from 'sharp'
    import path from 'node:path'
    for (const size of [16,32,128,256,512])for(const scale of [1,2]){
     const file='icon_'+size+'x'+size+(scale===2?'@2x':'')+'.png'
     await sharp('renderer/velorai-mark.svg',{density:2400}).resize(size*scale).png().toFile(path.join(process.argv[1],file))
    }
    """,icons,cwd=src)
    run('iconutil','-c','icns','-o',res/'Velorai.icns',icons)
helper=runtime/'bin/velorai-swap'
run('xcrun','clang','-Os','-mmacosx-version-min=13.0','-arch','arm64','-arch','x86_64',src/'installer/swap.c','-o',helper)
run('codesign','--force','--sign','-','--timestamp=none',helper)
run('node','--input-type=module','-e',"""
import * as tree from './lib/tree.js'
import fs from 'node:fs'
const root=process.cwd(), version=process.argv[1],target={platform:"darwin",arch:process.argv[2]}
const shared=fs.readdirSync('node_modules/@deepseek-ai').filter(n=>fs.existsSync('node_modules/@deepseek-ai/'+n+'/package.json')).map(n=>'@deepseek-ai/'+n)
await tree.writeDesktopRuntimeAsync(root,{schemaVersion:1,version,hostProtocolVersion:5,nodeVersion:process.versions.node,pnpmVersion:'11.28.5'},shared,target)
await tree.verifyDesktopRuntime(root,version,target)
""",json.loads((src/'package.json').read_text())['version'],arch,cwd=app)
# Sign Electron's nested Mach-O files first, then their containing bundles.
# Never alter the separate, inventoried JS/runtime trees under Resources.
frameworks=contents/'Frameworks'
macho={bytes.fromhex(x) for x in ('cffaedfe','feedfacf','cafebabe','cafebabf','cefaedfe','feedface')}
for nested in ([] if refresh else sorted(frameworks.rglob('*'),key=lambda p:len(p.parts),reverse=True)):
    if nested.is_symlink(): continue
    if nested.is_file():
        with nested.open('rb') as binary:
            if binary.read(4) not in macho: continue
    elif nested.suffix not in {'.framework','.app','.xpc','.bundle'}: continue
    run('codesign','--force','--sign','-','--timestamp=none',nested)
# Ad hoc signatures are not Developer ID signatures or Apple notarization.
run('codesign','--force','--sign','-','--timestamp=none',bundle)
run('codesign','--verify','--deep','--strict','--verbose=2',bundle)
(stage/'Applications').symlink_to('/Applications')
dist = work/'dist'
dist.mkdir()
dmg = dist/f'Velorai-Desktop-{version}-mac-{arch}.dmg'
if refresh and not os.getenv('VELORAI_RECREATE_DMG'):
    # Preserve the verified volume layout. Avoid reimporting tens of thousands of files.
    rw=work/'writable.dmg'
    run('hdiutil','convert',image,'-format','UDRW','-o',rw)
    # The writable image is owned only by this isolated packaging job.
    listing=plistlib.loads(subprocess.check_output(['hdiutil','attach','-nomount','-plist',rw]))
    slices=[e['dev-entry'] for e in listing['system-entities'] if re.fullmatch(r'/dev/disk\d+s1',e.get('dev-entry',''))]
    if len(slices)!=1: raise RuntimeError('Expected exactly one HFS volume')
    device=slices[0]
    run('sudo','-n','/sbin/mount_hfs','-o','nobrowse,noowners','-u',str(os.getuid()),'-g',str(os.getgid()),device,base)
    try:
        changed=[plist,contents/'MacOS'/name,contents/'_CodeSignature/CodeResources',helper]
        changed.extend(app/f for f in ('package.json','bootstrap.mjs','desktop-version.txt',
            'updates.mjs','mac-update.mjs','desktop-runtime.json'))
        for source in changed:
            dest=base/bundle.name/source.relative_to(bundle)
            shutil.copyfile(source,dest)
            dest.chmod(source.stat().st_mode & 0o777)
        os.sync()
    finally:
        run('sudo','-n','/sbin/umount',base)
        run('hdiutil','detach',device[:-2])
    run('hdiutil','convert',rw,'-format','UDZO','-o',dmg)
else:
    run('hdiutil','create','-volname',name,'-fs','HFS+','-format','UDZO','-srcfolder',stage,dmg)
run('hdiutil','verify',dmg)
mount=work/'mounted'
mount.mkdir()
run('hdiutil','attach','-nobrowse','-readonly','-mountpoint',mount,dmg)
try:
    if os.readlink(mount/'Applications')!='/Applications':
        raise ValueError('Missing installation shortcut')
    installed=work/bundle.name
    run('ditto',mount/bundle.name,installed)
finally:
    run('hdiutil','detach',mount)
run('codesign','--verify','--deep','--strict',installed)
with dmg.open('rb') as f:
    digest=hashlib.file_digest(f,'sha256').hexdigest()
(dist/(dmg.name+'.sha256')).write_text(digest+'  '+dmg.name+'\n')
print(digest,dmg.name,dmg.stat().st_size)
