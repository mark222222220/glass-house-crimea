"""Pack the current site for offline review, preserving the mobile preview."""
from base64 import b64encode
from pathlib import Path
import mimetypes, re

def read(name):
    return Path(name).read_text(encoding="utf-8")

def media(name):
    mime = mimetypes.guess_type(name)[0] or 'application/octet-stream'
    return 'data:' + mime + ';base64,' + b64encode(Path(name).read_bytes()).decode()

def script(text):
    return '<script>' + text.replace('</script', '<\\/script') + '</script>'

def css(match):
    css = re.sub(r'url\((assets/[^)]+)\)', lambda m: 'url('+media(m[1])+')', read(match[1]))
    return '<style>'+css+'</style>'

html = read('index.html')
html = re.sub('<meta property="og:image".*?\n|<link rel="preload".*?\n', '', html)
html = re.sub(r'href="(assets/[^"?]+)(?:\?[^"]*)?"', lambda m:'href="'+media(m[1])+'"',html)
html = re.sub(r'src="(assets/[^"]+\.(?:png|webp|jpg))"',lambda m:'src="'+media(m[1])+'"',html)
html = re.sub(r'<link rel="stylesheet" href="([\w.]+)(?:\?[^"]*)?">', css, html)
html = re.sub('<script>\n// Only file:.*?</script>', lambda m:script('\n'.join(read('assets/js/'+file+'.js') for file in ('photos','home','office','sound'))),html,flags=re.S)
html = re.sub('href="demo.html[^"]*"', 'href="#mobile"', html)
notices = '\n'.join(read(name) for name in ['THIRD_PARTY.md','assets/fonts/OFL.txt','assets/fonts/Cormorant-OFL.txt','assets/fonts/Prata-OFL.txt'])
html = html.replace('</head>','<script type="text/plain" id="licenses">'+notices+'</script></head>')
scripts = []
def runtime(m):
    code = read(m[1]).replace("const demo=new URLSearchParams(location.search).has('preview')","const demo=window.name==='glass-mobile-preview'")
    scripts.append(code)
    return ''
html = re.sub(r'<script src="([^"?]+)(?:\?[^"]*)?"></script>',runtime,html)

# Capture the pristine document only on larger screens, before WebGL and the
# other scripts run. A separate local document is created only on request.
preview = """
(()=>{
 if(window.name==='glass-mobile-preview'||matchMedia('(max-width:900px)').matches)return
 const initial='<!doctype html>'+document.documentElement.outerHTML
 document.querySelector('.demo-link').onclick=e=>{
   e.preventDefault()
   const frame=document.createElement('iframe'),overlay=document.createElement('dialog'),close=document.createElement('button')
   overlay.style.cssText='max-height:none;max-width:none;width:100vw;height:100dvh;background:#e0e0e0;padding:0;border:0;border-radius:0;overflow:hidden'
   close.textContent='Вернуться к сайту ×'
   close.style.cssText='position:absolute;top:10px;left:50%;transform:translateX(-50%);white-space:nowrap;z-index:2;background:var(--ink);color:var(--white);border-radius:24px;padding:10px 24px;font-size:14px'
   frame.title='Мобильная версия'
   frame.name='glass-mobile-preview'
   frame.width=393;frame.height=852
   frame.style.cssText='border:0;position:absolute;top:calc(50% + 24px);left:50%;transform-origin:center;border-radius:14px;box-shadow:0 12px 40px #0002'
   const fit=()=>frame.style.transform='translate(-50%,-50%) scale('+Math.min(1,(innerWidth-32)/393,(innerHeight-100)/852)+')'
   fit()
   const url=URL.createObjectURL(new Blob([initial],{type:'text/html;charset=utf-8'}))
   frame.src=url
   overlay.append(close,frame);document.body.append(overlay);overlay.showModal()
   addEventListener('resize',fit)
   close.onclick=()=>overlay.close()
   overlay.onclose=()=>{removeEventListener('resize',fit);overlay.remove();URL.revokeObjectURL(url)}
 }
})()
"""
html = html.replace('</body>',script(';\n'.join([preview]+scripts))+'</body>')
Path('Glass-House.html').write_text(html,encoding='utf-8')
