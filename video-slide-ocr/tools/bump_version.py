"""把 index.html 與 js/ 裡所有 ?v=數字 換成下一個版本號。

GitHub Pages 會讓瀏覽器快取檔案約 10 分鐘；版本號一起換掉，
重新部署後瀏覽器就會整批載入新檔案，不會新舊混用。

用法（在網站資料夾裡）：python3 tools/bump_version.py
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = [ROOT / 'index.html', *sorted((ROOT / 'js').glob('*.js'))]
PATTERN = re.compile(r'\?v=(\d+)')

current = max(int(m) for f in FILES for m in PATTERN.findall(f.read_text(encoding='utf-8')))
new = current + 1
for f in FILES:
    text = f.read_text(encoding='utf-8')
    updated = PATTERN.sub(f'?v={new}', text)
    if updated != text:
        f.write_text(updated, encoding='utf-8')
        print(f'{f.relative_to(ROOT)}: v{current} → v{new}')
