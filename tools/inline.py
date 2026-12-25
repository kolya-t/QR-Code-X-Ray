# Packs dist/ into one file, dist/single/index.html: this is how the page is published as an artifact.
import re,glob,os,base64
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../dist/')
h=open(D+'index.html').read()
css=open(glob.glob(D+'assets/*.css')[0]).read(); js=open(glob.glob(D+'assets/*.js')[0]).read().replace('</script','<\\/script')
h=re.sub(r'\s*<script type="module"[^>]*></script>','',h); h=re.sub(r'<link rel="stylesheet" crossorigin[^>]*>',lambda m:'<style>'+css+'</style>',h)
fav=open(D+'icon.svg').read().strip().replace('"',"'").replace('#','%23').replace('<','%3C').replace('>','%3E')
h=re.sub(r'\s*<link rel="(?:icon" href="[^"]*\.ico[^"]*|apple-touch-icon)"[^>]*>','',h)
h=re.sub(r'<link rel="icon"[^>]*>','<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,'+fav.replace('\\','')+'" />',h)
h=h.replace('</title>','</title>\n    <meta name="claude:search" content="An interactive look inside a QR code in plain words, in English and Russian. You type your own text, erase parts of the code and see at once whether the built-in scanner still reads it, check what each cell means and watch a code being built. An overview comes first, then a workbench and eight sections: barcode and Data Matrix, letters, the snake, masks, spare bytes, weak spots, style and logo, limits with phone codes and games stored in a QR code. Looks like an engineering drawing on paper. QR code and barcode explorable explanation.">',1)
wasm=base64.b64encode(open(glob.glob(D+'assets/*.wasm')[0],'rb').read()).decode()
h=h.replace('</body>','<script type="text/plain" id="zxing-wasm">'+wasm+'</script>\n<script type="module">'+js+'</script>\n  </body>')
os.makedirs(D+'single',exist_ok=True)
open(D+'single/index.html','w').write(h); print('dist/single/index.html,', len(h)//1024, 'KB')
