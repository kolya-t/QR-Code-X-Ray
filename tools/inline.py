# Собирает dist/ в один файл dist/single/index.html: так страница выкладывается артефактом.
import re,glob,os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../dist/')
h=open(D+'index.html').read()
css=open(glob.glob(D+'assets/*.css')[0]).read(); js=open(glob.glob(D+'assets/*.js')[0]).read().replace('</script','<\\/script')
h=re.sub(r'\s*<script type="module"[^>]*></script>','',h); h=re.sub(r'<link rel="stylesheet" crossorigin[^>]*>',lambda m:'<style>'+css+'</style>',h)
fav=open(D+'favicon.svg').read().strip().replace('"',"'").replace('#','%23').replace('<','%3C').replace('>','%3E')
h=re.sub(r'<link rel="icon"[^>]*>','<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,'+fav.replace('\\','')+'" />',h)
h=h.replace('</title>','</title>\n    <meta name="claude:search" content="Интерактивный разбор QR-кода обычными словами на русском и английском. Человек вводит свой текст, стирает части кода и сразу видит, прочитал ли его встроенный сканер, смотрит, что значит каждая клетка и как код собирается. Сначала обзор частей кода, затем стенд и восемь разделов: штрихкод и Data Matrix, буквы, змейка битов, маски, запас и парабола Рида — Соломона, слабые места, стиль и логотип, пределы (что влезает в код, коды для телефона, игры внутри QR). В каждом разделе есть флажок с инженерными подробностями. Выглядит как инженерный чертёж на бумажном фоне. QR code and barcode explorable explanation.">',1)
h=h.replace('</body>','<script type="module">'+js+'</script>\n  </body>')
os.makedirs(D+'single',exist_ok=True)
open(D+'single/index.html','w').write(h); print(len(h), h[:300])
