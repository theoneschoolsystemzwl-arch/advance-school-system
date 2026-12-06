from pathlib import Path
import re, subprocess, runpy
HERE=Path(__file__).resolve().parent

def apply(root):
    root=Path(root)
    app=root/'app.js'
    s=app.read_text()
    js=(HERE/'advance-theme-ui.js').read_text()
    assert 'advanceThemePresets' not in s
    assert s.count('function render(){')==1
    s=s.replace('function render(){',js+'\nfunction render(){advanceThemeRefresh();',1)
    s,n=re.subn(r'(?<!function )\bownerSettingsDashboard\(\)',lambda m:'(ownerSettingsDashboard()+advanceThemePanel())',s)
    assert n==1, 'Owner Settings menu anchor changed'
    s += '\n'+(HERE/'advance-contrast.js').read_text()+'\n'
    app.write_text(s)
    css=root/'compact.css'
    css.write_text(css.read_text()+'\n'+(HERE/'advance-theme.css').read_text()+'\n'+(HERE/'advance-contrast.css').read_text()+'\n')
    runpy.run_path(str(HERE/'advance-startup-theme.py'))['apply'](root)
    subprocess.run(['node','--check',str(app)],check=True)
    subprocess.run(['node',str(HERE/'test-advance-themes.cjs')],check=True)
    runpy.run_path(str(HERE/'advance-design-build.py'))['apply'](root)
