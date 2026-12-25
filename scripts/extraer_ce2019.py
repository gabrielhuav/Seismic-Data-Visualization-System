"""Obtiene los totales estatales de INEGI para 2018 y comprueba PBT = CI + VACB.

Uso: python extraer_ce2019.py
Solo biblioteca estándar, Python 3.10 o posterior. Con --cache DIR se reutilizan
las páginas oficiales guardadas en DIR. Sin ese argumento, consulta INEGI.
El resultado conserva la unidad original de los cuadros (miles de pesos).
"""
import argparse
import concurrent.futures
import csv
import html
from pathlib import Path
import re
import urllib.request
import time
import unicodedata

SIGLAS = "Ags BC BCS Camp Coah Col Chis Chih CDMX Dgo Gto Gro Hgo Jal Mex Mich Mor Nay NL Oax Pue Qro QRoo SLP Sin Son Tab Tamps Tlax Ver Yuc Zac".split()
NOMBRES = "Aguascalientes|Baja California|Baja California Sur|Campeche|Coahuila de Zaragoza|Colima|Chiapas|Chihuahua|Ciudad de México|Durango|Guanajuato|Guerrero|Hidalgo|Jalisco|México|Michoacán de Ocampo|Morelos|Nayarit|Nuevo León|Oaxaca|Puebla|Querétaro|Quintana Roo|San Luis Potosí|Sinaloa|Sonora|Tabasco|Tamaulipas|Tlaxcala|Veracruz de Ignacio de la Llave|Yucatán|Zacatecas".split('|')
PLANTILLA = "https://www.inegi.org.mx/app/cuadroentidad/{}/2020/11/11_5"
CABECERA = ['cve_ent','entidad','censo','anio_referencia','universo','unidad','pbt','ci','vacb','unidades_economicas','fuente']
def limpiar(txt):
    return ' '.join(html.unescape(re.sub(r'<[^>]*>', '',txt)).split())

def norm(txt):
    t=unicodedata.normalize("NFD",txt.casefold())
    return ''.join(c for c in t if not unicodedata.combining(c))

def exigir(ok, mensaje):
    if not ok: raise ValueError(mensaje)

def extraer(i,raw):
    sigla=SIGLAS[i-1]
    nombre=NOMBRES[i-1]
    page=raw.decode('utf-8')
    geo=re.search(r'Cobertura geográfica:?\s*([^"]+?)\s+Edición: 2020',page)
    exigir(geo and norm(limpiar(geo.group(1)))==norm(nombre),f'Cobertura distinta {geo and geo.group(1)}')
    exigir('sector privado y paraestatal' in page.lower() and 'censos economicos 2019' in norm(limpiar(page)),'Revisar fuente y universo')
    filas=[]
    for fila in re.findall(r'<tr\b[^>]*>(.*?)</tr>',page,re.I|re.S):
        celdas=[limpiar(c) for c in re.findall(r'<td\b[^>]*>(.*?)</td>',fila,re.I|re.S)]
        if celdas: filas.append(celdas)
    exigir(any('Cuadro 11.5' in f for f in filas) and any(f[0]=='2018' for f in filas),'Esperaba el cuadro 11.5 de 2018')
    cab=['Producción bruta total','Consumo intermedio','Valor agregado censal bruto']
    exigir(any(f[4:7]==[c+' (Miles de pesos)' for c in cab] for f in filas),'Revisar columnas y unidades')
    totales=[f for f in filas if len(f)==10 and f[0]=='Total']
    exigir(len(totales)==1,'Se esperaba una sola fila Total')
    ue,pbt,ci,vacb=(int(totales[0][k].replace(' ','')) for k in (1,6,7,8))
    exigir(abs(pbt-ci-vacb)<=1,f'Diferencia superior al redondeo permitido {pbt-ci-vacb}')
    return [f'{i:02d}',nombre,'CE 2019',2018,'Sector privado y paraestatal','Miles de pesos',pbt,ci,vacb,ue,PLANTILLA.format(sigla)]

def descargar(i,cache):
    destino=cache/f'{i:02d}.html' if cache else None
    if destino and destino.exists(): return extraer(i,destino.read_bytes())
    url=PLANTILLA.format(SIGLAS[i-1])
    for intento in range(3):
        try:
            with urllib.request.urlopen(url,timeout=70) as r:
                raw=r.read()
            fila=extraer(i,raw)
            if destino: destino.write_bytes(raw)
            return fila
        except (OSError,TimeoutError) as e:
            if intento==2: raise
            time.sleep(1+intento)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--cache',type=Path)
    ap.add_argument('--salida',type=Path,default=Path('Economia_INEGI_CE2019_2018.csv'))
    args=ap.parse_args()
    if args.cache: args.cache.mkdir(parents=True,exist_ok=True)
    filas=[]
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        tareas={pool.submit(descargar,i,args.cache):i for i in range(1,33)}
        for tarea in concurrent.futures.as_completed(tareas):
            i=tareas[tarea]
            try:
                f=tarea.result()
                print(f[0],f[1],f[6:10],flush=True)
                filas.append(f)
            except Exception as exc: print('Error',i,SIGLAS[i-1],exc,flush=True)
    exigir(len(filas)==32 and len({f[0] for f in filas})==32,'No se reunieron los 32 totales estatales')
    require_ue=sum(f[9] for f in filas)
    exigir(require_ue==4800157,f'No concuerda el total nacional de unidades económicas {require_ue}')
    # INEGI, Complejos industriales, CE 2019, cuadro 10, columna Total nacional
    # https://www.inegi.org.mx/contenidos/productos/prod_serv/contenidos/espanol/bvinegi/productos/nueva_estruc/889463903468.pdf#page=24
    nacional=[22212249976,12228449718,9983800258,4800157]
    sumas=[sum(f[k] for f in filas) for k in (6,7,8,9)]
    diferencias=[x-y for x,y in zip(sumas,nacional)]
    # A lo sumo 0.5 unidades de redondeo por entidad y otras 0.5 en el nacional.
    exigir(all(abs(d)<=16 for d in diferencias[:3]),'Revisar divergencia de importes con el total nacional')
    print('PBT, CI, VACB y unidades económicas:',sumas)
    print('Diferencias frente al cuadro nacional de INEGI:',diferencias)
    print('Residuales por redondeo:',[(f[0],f[6]-f[7]-f[8]) for f in filas if f[6]!=f[7]+f[8]])
    with args.salida.open('w',encoding='utf-8-sig',newline='') as out:
        csv.writer(out).writerows([CABECERA]+sorted(filas))

if __name__=='__main__': main()
