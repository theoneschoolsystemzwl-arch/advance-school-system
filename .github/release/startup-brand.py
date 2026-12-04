"""Apply the shared startup credit and hosting protections to school releases."""
import re

CREDIT = """<footer id="developer-credit" dir="ltr">
<strong>© Developer Dr. Shiraz Anjum Sulahri</strong>
<a href="https://wa.me/923078267787" rel="noopener">WhatsApp 03078267787</a>
</footer>
<div id="developer-status" role="alert"></div>"""

STYLE = """
#developer-credit {
  position: fixed;
  inset: auto 0 0;
  box-sizing: border-box;
  height: 10vh;
  height: 10dvh;
  display: flex;
  flex-wrap: wrap;
  align-content: center;
  align-items: center;
  justify-content: center;
  gap: 2px 1rem;
  padding: 0 8px env(safe-area-inset-bottom);
  background: #174d43;
  color: white;
  text-align: center;
  font: 500 clamp(12px, 2.8vw, 16px)/1.25 system-ui, sans-serif;
}
#developer-credit a { color: white; }
"""

def apply(root):
    index = root/'index.html'
    html, count = re.subn(r'<main\b[^>]*\bid="developer-startup"[^>]*>.*?</main>',
                          CREDIT, index.read_text(), flags=re.S)
    if count != 1:
        raise ValueError('Expected one startup profile')
    notice = '<meta name="copyright" content="© Dr. Shiraz Anjum Sulahri. All rights reserved.">'
    index.write_text(html.replace('</head>', notice+'</head>'))
    with (root/'compact.css').open('a') as css:
        css.write(STYLE)
    boot = root/'bootstrap.js'
    script = boot.read_text()
    script = script.replace('const splashMinimum=new Promise(resolve=>setTimeout(resolve,4000));','')
    script = script.replace('await splashMinimum;', '')
    boot.write_text(script.replace('Tap Restart to retry.', 'Refresh to retry.'))

def secure_hosting(hosting):
    headers = hosting.setdefault('headers', [])
    headers.append({'source':'**', 'headers':[
        {'key':'X-Content-Type-Options', 'value':'nosniff'},
        {'key':'Referrer-Policy', 'value':'strict-origin-when-cross-origin'}]})
    for path in ('/', '/index.html'):
        headers.append({'source':path, 'headers':[
            {'key':'Content-Security-Policy', 'value':"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"}]})
