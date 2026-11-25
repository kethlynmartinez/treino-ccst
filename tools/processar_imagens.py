"""Gera os objetos pixel art (computador, lupa, modem e cadeado) com fundo transparente a partir das imagens de referencia em `design site/`.

As imagens originais NAO sao alteradas. Os arquivos derivados vao para `assets/`.
Uso (na raiz do projeto):  python tools/processar_imagens.py
"""
import os
from collections import deque
import numpy as np
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIGEM = os.path.join(RAIZ, 'design site')
DESTINO = os.path.join(RAIZ, 'assets')
os.makedirs(DESTINO, exist_ok=True)


def remover_fundo(im, tol):
    """Flood fill a partir das bordas: so remove o fundo conectado ao exterior."""
    a = np.array(im.convert('RGBA')).astype(np.int16)
    h, w, _ = a.shape
    # cor de fundo = mediana das bordas
    borda = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])[:, :3]
    ref = np.median(borda, axis=0)
    dist = np.abs(a[:, :, :3] - ref).sum(axis=2)
    perto = dist <= tol
    visto = np.zeros((h, w), bool)
    fila = deque()
    for x in range(w):
        for y in (0, h - 1):
            if perto[y, x] and not visto[y, x]:
                visto[y, x] = True; fila.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if perto[y, x] and not visto[y, x]:
                visto[y, x] = True; fila.append((y, x))
    while fila:
        y, x = fila.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and perto[ny, nx] and not visto[ny, nx]:
                visto[ny, nx] = True; fila.append((ny, nx))
    a[visto, 3] = 0
    return a.astype(np.uint8)


def maior_componente(alpha):
    """Mantem apenas o maior componente conectado (descarta ruidos/artefatos)."""
    h, w = alpha.shape
    rot = np.zeros((h, w), np.int32); n = 0; tam = {}
    for y0 in range(h):
        for x0 in range(w):
            if alpha[y0, x0] and not rot[y0, x0]:
                n += 1; rot[y0, x0] = n; c = 1; fila = deque([(y0, x0)])
                while fila:
                    y, x = fila.popleft()
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                        ny, nx = y + dy, x + dx
                        if 0 <= ny < h and 0 <= nx < w and alpha[ny, nx] and not rot[ny, nx]:
                            rot[ny, nx] = n; c += 1; fila.append((ny, nx))
                tam[n] = c
    if not tam:
        return alpha > 0
    ok = max(tam, key=tam.get)
    return rot == ok


def recortar(a, mascara=None):
    alpha = a[:, :, 3] > 0 if mascara is None else mascara
    ys, xs = np.where(alpha)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    out = a[y0:y1, x0:x1].copy()
    if mascara is not None:
        out[~mascara[y0:y1, x0:x1], 3] = 0
    return Image.fromarray(out)


# ---- objetos ----
for nome, tol in (('cadeado', 40), ('computador', 40), ('lupa', 40), ('modem', 40)):
    im = Image.open(os.path.join(ORIGEM, nome + '.png'))
    a = remover_fundo(im, tol)
    if nome == 'cadeado':  # remove tambem o fundo branco preso dentro da argola
        rgb = a[:, :, :3].astype(np.int16)
        a[(np.abs(rgb - 255).sum(axis=2) <= 24), 3] = 0
    masc = maior_componente(a[:, :, 3] > 0)
    recortar(a, masc).save(os.path.join(DESTINO, nome + '.png'), optimize=True)

print('ok')
