#!/usr/bin/env python3
"""Carimba a versão em todos os .js e .css do site (?v=AAAAMMDDHHMM), para o navegador
buscar o arquivo novo depois de cada atualização em vez de usar o guardado (cache de até 10 min do GitHub Pages).
Rodar antes de cada commit que muda arquivos do site:  python3 versao.py"""
import re, glob, time, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
v = time.strftime("%Y%m%d%H%M")
js_imp = re.compile(r'''((?:from|import)\s*["'])(\.{1,2}/[^"'?]+\.js)(\?v=[^"']*)?(["'])''')
html_ref = re.compile(r'''((?:src|href)=")(?!https?:|//|#|mailto:|tel:)([^"?]+\.(?:js|css))(\?v=[^"]*)?(")''')
mudou = 0
for f in glob.glob("*.html") + glob.glob("area/*.html") + glob.glob("*.js") + glob.glob("area/*.js") + glob.glob("sala/*.html"):
    s = open(f, encoding="utf-8").read()
    n = html_ref.sub(lambda m: m.group(1) + m.group(2) + "?v=" + v + m.group(4), s) if f.endswith(".html") else s
    n = js_imp.sub(lambda m: m.group(1) + m.group(2) + "?v=" + v + m.group(4), n)
    if n != s:
        open(f, "w", encoding="utf-8").write(n); mudou += 1
print("versão", v, "·", mudou, "arquivo(s) atualizados")
