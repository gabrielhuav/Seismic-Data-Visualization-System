# Sensibilidad del cruce SSN–ComCat

Se comparan **6,369 eventos del SSN con magnitud ≥ 4.5**. La cohorte es idéntica en las 56 asignaciones. La fecha revisada aumenta la proporción de eventos con pareja respecto de la fecha almacenada en las siete configuraciones. El aumento va de **16.42 a 20.21 puntos porcentuales** con todas las redes y de **14.08 a 17.84 puntos** al excluir UNM. El cambio de radio produce la mayor variación entre las alternativas ensayadas.

El punto de partida es el [cruce de Adrián Damas y Samuel Hernández](https://github.com/Actronix09/fuentes-alternas/tree/55ba6aec3f0779d03185d4b89f0b429c825a5c97/sismos-usgs). Esta prueba amplía el [contraste del laboratorio](contraste.html) con una revisión del reloj, tolerancias alternativas y un control negativo.

## Cómo leer la tabla

Las columnas de fechas y de control indican el número de sismos del SSN con pareja. Para obtener porcentajes, dividir cada recuento entre 6,369 y multiplicar por 100.

- **Almacén** combina la fecha almacenada y la hora UTC. **Regla** reconstruye el día UTC con la regla del laboratorio. **Revisión** resuelve las ambigüedades del cambio de horario mediante la [fecha nativa del SSN](auditoria.md).
- **Ganancia** es la diferencia entre revisión y almacén en puntos porcentuales. **Cambios** cuenta eventos cuya pareja cambia entre regla y revisión, incluidas altas y bajas. De las 39 fechas corregidas en la región, solo una pertenece a la cohorte con M ≥ 4.5.
- **+7 días** aplica un desplazamiento de siete días a cada evento de la serie revisada, dejando ComCat fijo. Se recalcula la asignación completa también para este control.

| Configuración | Redes | Almacén | Regla | Revisión | Ganancia (pp) | Cambios | +7 días |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Central | Todas | 4090 | 5318 | 5319 | +19.30 | 1 | 0 |
| Central | Sin UNM | 3608 | 4687 | 4688 | +16.96 | 1 | 0 |
| Tiempo × 0.5 | Todas | 4087 | 5313 | 5314 | +19.27 | 1 | 0 |
| Tiempo × 0.5 | Sin UNM | 3605 | 4682 | 4683 | +16.93 | 1 | 0 |
| Tiempo × 2 | Todas | 4091 | 5320 | 5321 | +19.31 | 1 | 4 |
| Tiempo × 2 | Sin UNM | 3609 | 4689 | 4690 | +16.97 | 1 | 4 |
| Distancia × 0.5 | Todas | 3554 | 4599 | 4600 | +16.42 | 1 | 0 |
| Distancia × 0.5 | Sin UNM | 3082 | 3978 | 3979 | +14.08 | 1 | 0 |
| Distancia × 2 | Todas | 4230 | 5516 | 5517 | +20.21 | 1 | 0 |
| Distancia × 2 | Sin UNM | 3748 | 4883 | 4884 | +17.84 | 1 | 0 |
| Magnitud 0.5 | Todas | 3769 | 4890 | 4891 | +17.62 | 1 | 0 |
| Magnitud 0.5 | Sin UNM | 3308 | 4290 | 4291 | +15.43 | 1 | 0 |
| Magnitud 1.5 | Todas | 4102 | 5335 | 5336 | +19.38 | 1 | 0 |
| Magnitud 1.5 | Sin UNM | 3619 | 4702 | 4703 | +17.02 | 1 | 0 |

## Diseño y límites

Se usan los 315,497 registros de AZCATL dentro del rectángulo de 14 a 33° N y 118 a 86° O y los 25,046 eventos de ComCat de magnitud ≥ 3.5 retenidos por el [procedimiento base](datos/usgs-README.md). El umbral SSN de 4.5 se aplica **después de asignar**. Los eventos menores también compiten por pareja.

La configuración central permite 30 segundos, 100 km y una diferencia absoluta de magnitud de 1. Para eventos de ComCat anteriores a 1964 permite 120 segundos y 250 km, con el mismo límite de magnitud. Se altera una tolerancia por vez. Los factores temporales y espaciales multiplican ambos límites de época. Los dos límites de magnitud alternativos sustituyen el valor central.

En cada configuración se vuelven a buscar candidatos y se suman las tres diferencias absolutas divididas entre sus respectivos límites. El algoritmo asigna primero los costes menores y conserva a lo sumo una pareja por registro. Al excluir UNM se omiten las soluciones que mencionan esa red en los campos de red, origen de localización u origen de magnitud y se repite la asignación desde cero.

El control produjo cuatro pares al duplicar la ventana temporal y cero en los otros ajustes de cada selección de redes. **Este desfase no estima la precisión ni la tasa de falsos positivos.** Al desplazar una serie se altera su solapamiento temporal, mientras que las secuencias pueden durar varios días. Quitar UNM tampoco garantiza independencia entre redes. La magnitud puede estar expresada en distintas escalas y el umbral de entrada de ComCat limita la prueba de tolerancia 1.5. Los resultados describen sensibilidad de la cobertura, sin validar la identidad física de las parejas.

## Reproducción

Desde la raíz del repositorio, con Python 3.10 o posterior y datos de zona horaria IANA, ejecutar

```sh
python -B scripts/sensitivity.py
```

El [programa](../../scripts/sensitivity.py) usa los archivos locales y verifica la huella del catálogo de AZCATL y los 46 bloques de ComCat del [manifiesto](datos/usgs-manifiesto.json). Reutiliza las funciones de [búsqueda y asignación](../../scripts/compare_usgs.py). Contrasta las cuatro secuencias centrales completas de identificadores SSN–ComCat y su orden con [los pares del laboratorio](datos/usgs-contraste.json) antes de imprimir los resultados. En la ejecución verificada coincidieron los 14,084 y 6,619 pares de la fecha almacenada y los 18,489 y 8,695 de la regla, respectivamente con todas las redes y sin UNM, antes del corte de magnitud.
