# MathQuest — especificación de producto y técnica

**Versión 1.0 · 18 de diciembre de 2026 · 1.º ESO · Idioma principal: español**

Documento autónomo para entregar a un asistente de programación. Construir una aplicación web original, funcional, instalable y persistente (no una maqueta), desplegable en Vercel. El nombre MathQuest es provisional. La motivación recuerda a las aplicaciones de aprendizaje diario, pero la identidad visual y las mecánicas deben ser propias.

## 1. Misión

Convertir a la alumna (1.º ESO, sistema PAI/MYP) en alguien que calcula **con precisión, rapidez y autonomía**, domina los procedimientos y sabe interpretar problemas nuevos. Debe poder abrir la aplicación diariamente desde un iPad, móvil u ordenador, trabajar sin un adulto y retomar su progreso. La app tiene que ser exigente, divertida y adaptativa; no premiar el azar, la repetición mecánica de preguntas memorizadas ni la velocidad a costa de la comprensión.

Tres dimensiones independientes:
- **Fluidez:** cálculo mental, tablas, signos, divisiones, operaciones rápidas.
- **Dominio:** comprender y ejecutar algoritmos y jerarquía, detectar errores, mostrar pasos.
- **Transferencia:** leer, elegir datos y operación, aplicar matemáticas a situaciones nuevas, argumentar y comprobar.

Éxito: mejora sostenida de precisión en preguntas inéditas, menor tiempo por respuesta correcta de dificultad comparable, recuperación de conceptos débiles y transferencia a simulacros. El objetivo no es producir una nota escolar oficial.

### 1.1 Punto de partida personalizado

Diagnóstico de los exámenes de 17 y 24 de noviembre de 2026, y del cuaderno y solucionario personalizados del 15 de diciembre. Los exámenes anteriores muestran A (conocimiento) 0→3/8, B (patrones) 3→8/8, C (comunicación) 0→5/8; D (aplicación) 1/8 en el segundo. No son pruebas equivalentes. No convertir estas notas en una puntuación inicial exacta ni inferir una condición cognitiva. El diagnóstico inicial de la app calibrará el nivel.

| Hallazgo observado | Respuesta de entrenamiento |
|---|---|
| Suma/resta numeradores y denominadores, p. ej. 3/4 + 1/6 = 4/10 | Modelo visual de partes iguales, equivalencias, denominador común y contraste de reglas |
| En división de fracciones multiplica directamente, p. ej. 4/5 ÷ 2/15 = 8/75 | Significado de división, invertir solo la segunda, simplificar y comprobar |
| En potencias convierte división en multiplicación y confunde exponente con producto | Potencia como producto repetido, reglas aisladas y luego combinadas |
| Pierde signos en −8 + 5 − (−3) | Recta numérica, transformación de doble negativo y conservación del signo en cada línea |
| Confunde operadores, errores aritméticos y divisiones | Tablas, inversa, divisiones largas, estimación, ejercicios mixtos |
| MCD/MCM y simplificación inconsistentes | Factorización, elección del método según contexto, comprobación |
| En excursión divide coste autobús entre precio de entrada, no alumnos | Datos útiles, qué se pide, operación, unidades, comprobación |
| Omite pasos y justificaciones | Respuesta por etapas, detección del primer paso incorrecto, rúbrica ligera |
| Patrones y generalizaciones: fortaleza notable | Retos de patrones cada semana; vehículo para practicar potencias, enteros y decimales |

**Novedad de este trimestre:** números decimales. No presuponer que ya existe dificultad observada en esa unidad; medirla. Introducir valor posicional, comparación, orden, redondeo, cuatro operaciones, conversiones fracción-decimal, dinero y medida. El anterior cuaderno se conserva como referencia curricular, no como banco único. La app debe generar familias nuevas equivalentes.

## 2. Público, roles y límites

- Alumna: cuenta individual, alias y avatar originales (sin exigir nombre completo ni fecha de nacimiento), progreso, misiones, prácticas, simulacros, historial y récords propios.
- Tutor: cuenta de adulto, invitación privada de perfil infantil, panel de observación y configuración. Permite revisar soluciones, asignar tema o prueba, desbloquear temas opcionales, gestionar rankings de familia y descargar/borrar datos.
- Más de un perfil si la familia lo desea: nivel y progreso completamente independientes. No mezclar datos ni comparar a menores de niveles diferentes.
- Sin chat público, anuncios, enlaces promocionales, perfiles públicos, compras ni contacto con desconocidos. No recolectar fotos, audio, colegio ni ubicación. La invitación caduca y se usa una sola vez. No mostrar notas privadas a otros perfiles.
- Sin calculadora integrada en ejercicios evaluados. Presentar los pasos tras entregar. Permitir papel y lápiz para las divisiones y simulacros.

## 3. Experiencia diaria

### 3.1 Inicio y rutina de 20 minutos (configurable)

Home: saludo, botón principal «Empezar misión», racha, objetivo del día, mapa de habilidades y mejor marca personal. Una sesión estándar:
1. Calentamiento de 2–3 min: 8–12 cálculos cortos ya practicados.
2. Taller de 5–7 min: 5–8 ejercicios de habilidad prioritaria, primera pregunta guiada si es nueva.
3. Aplicación de 4–6 min: 1–2 problemas con pasos; alternar formatos.
4. Sprint de 60–90 s: solo habilidades ya suficientemente dominadas (o práctica libre sin reloj). 
5. Repaso final de 2–3 min: 2–4 ejercicios distintos que recuperan errores recientes. No repetir exactamente la solución enseñada.
6. Resumen: aciertos iniciales, conceptos corregidos, récord si corresponde, siguiente objetivo. Botón «Un reto más» sin penalización por salir.

Ofrecer modo corto de 5 min (3 cálculos, 2 de dominio, 1 repaso), normal (20), intensivo (30, añade una sección de aplicación/simulacro parcial), todos con pausa. La racha se consigue completando una misión real de al menos seis preguntas calificables o un simulacro, no por abrir la app. Sin castigo por errores. El usuario elige cuándo terminar; no bloquear salidas. En una sesión de frustración (3 errores consecutivos), ofrecer explicación visual y ejercicio más sencillo; seguir por elección.

### 3.2 Navegación móvil

Barra inferior: Hoy / Entrenar / Retos / Progreso; perfil y ajustes desde el encabezado. 
- Hoy: misión personalizada, botón reanudar, racha y objetivo.
- Entrenar: mapa de unidades, niveles, práctica específica, laboratorio de errores (repaso), calculadora mental.
- Retos: sprint, desafíos semanales, simulacros, clasificación privada.
- Progreso: tres índices, tarjetas por tema, calendario, evolución, próximos repasos, récords.
- Tutor: acceso protegido de forma independiente, página de resumen y detalle por intento; nunca depender de un simple botón oculto.

Ejercicio: progreso, enunciado grande con notación matemática, campo o controles, botón «Comprobar», pista opcional, teclado adaptado y explicación posterior. No más de una pregunta principal por pantalla salvo cuadros y simulacros. Mantener el foco y no mover el contenido al mostrar feedback. En iPad horizontal usar el espacio para borrador y enunciado sin reducir legibilidad. En móvil vertical usar teclas de al menos 44 × 44 px, teclado virtual numérico con coma, punto, signo, barra de fracción, retroceso y confirmación; teclado físico y VoiceOver utilizables. Permitir scroll y safe areas. La interacción no dependerá de arrastrar (ofrecer botones de subir/bajar).

### 3.3 Estilo visual

Original: aventura de exploración matemática, mapa de islas, colores índigo, turquesa, crema y coral; iconografía simple, mascota original (robot explorador). Para 12 años, no infantilizar. UI limpia, con estados de error/acierto distinguidos por icono y texto además del color. Animaciones breves opcionales, sonido apagado por defecto. Contraste AA, reducción de movimiento, tamaños ajustables, lectura sencilla. No copiar personajes, pantallas, sonidos o elementos identificables de aplicaciones comerciales.

## 4. Currículo y grafo de habilidades

Cada fila de abajo es un conjunto de habilidades atómicas; crear un skill_id separado por cada operación/objetivo entre barras o listado. Usar IDs estables y un prerequisito explícito. L1 = básico guiado, L2 = estándar independiente, L3 = mixto/transferencia, L4 = reto. El alumno puede explorar temas, no necesita superar todos los anteriores; la selección adaptativa respeta prerequisitos. Las reglas se enseñan antes de cronometrar una habilidad.

| Unidad / ID raíz | Microhabilidades | Dependencias | Inicial |
|---|---|---|---|
| NAT | tablas 2–12; suma/resta mental; descomposición; multiplicación; división exacta; división larga con resto; estimación e inversa | ninguna | alta prioridad |
| INT | recta y orden; opuesto; suma; resta; doble negativo; producto; cociente; combinadas | NAT | alta |
| ORD | paréntesis; potencias; productos y cocientes de izquierda a derecha; sumas y restas de izquierda a derecha; árbol de expresión | NAT, INT; POW básico | crítica |
| DIV | múltiplos y divisores; reglas 2/3/5/9/10; primos; descomposición; MCD 2/3 números; MCM 2/3 números; elección MCD/MCM | NAT | alta |
| POW | producto repetido; notación y valor; misma base producto/cociente; potencia de potencia; base negativa vs signo exterior; cuadrados y raíces exactas | NAT, INT | crítica |
| FRA | significado parte/todo; equivalencia; simplificación; comparación; suma/resta mismo y distinto denominador; producto; cociente; potencia de fracción; combinadas; fracción de cantidad | NAT, DIV, ORD según caso | crítica |
| DEC | unidades, décimas, centésimas, milésimas; ceros; comparar/ordenar; recta; redondeo/estimación; suma/resta; ×/÷ 10,100,1000; producto; división por entero; división por decimal; operaciones mixtas; pasar decimal finito ↔ fracción reducida; dinero y medidas | NAT, FRA para conversiones, ORD para mixtas | nuevo |
| PAT | tablas; secuencias lineales y cuadráticas sencillas; regla con n; predicción; inversa; posibilidad/imposibilidad y justificación | NAT, POW básico | fortaleza |
| APP | datos útiles; operación adecuada; unidades; estimación; problema de varios pasos; reparto o coincidencia; precios, medidas, descuentos simples opcionales | temas pertinentes | crítica |
| COM | razonamiento paso a paso; igualdad válida; primer error; explicación de regla; validación del resultado | transversal | alta |

Extensiones desactivadas por defecto: porcentajes, proporcionalidad, expresiones/equaciones de primer grado simples; decimales periódicos (introducción solo si lo confirma el centro). «Sistemas» en este documento significa principalmente sistemas de resolución/metodología, no asumir que ya estudia sistemas de ecuaciones; si el tutor quiere, habilitar extensión posterior.

### 4.1 Generadores y ejemplos mínimos

Implementar un algoritmo por familia, con variantes de dificultad, respuesta exacta, explicación, distractores derivados de errores, etiquetas y datos para pasos. Los ejemplos son fixtures de aceptación; no reutilizarlos como único banco.

| Familia | Ejemplo | Resultado y explicación |
|---|---|---|
| NAT.tables | 7 × 8 | 56, 7 grupos de 8 |
| NAT.mental | 98 + 37 | 135 (100 + 35) |
| NAT.divide | 735 ÷ 15 | 49; 49 × 15 = 735 |
| NAT.remainder | 437 ÷ 12 | cociente 36, resto 5; 12×36+5=437 |
| INT.order | ordenar −7, 3, −2, 0 | −7, −2, 0, 3 |
| INT.add | −9 + 4 | −5: empezar en −9, avanzar 4 |
| INT.sub | −8 + 5 − (−3) | −8 + 5 + 3 = −3 + 3 = 0 |
| INT.muldiv | (−4) × 3 ÷ (−6) | 2; −12 ÷ −6 |
| ORD.compare | 18 − 4 × 3 frente a (18 − 4) × 3 | 6 y 42 |
| ORD.chain | 24 ÷ 6 × 2 | 8, no 2; izquierda a derecha |
| DIV.factor | descomponer 72 | 2³ × 3²; factores primos, orden indiferente |
| DIV.gcdlcm | 48 y 72 | MCD 24, MCM 144 |
| DIV.three | MCM de 4, 6, 9 | 36 |
| POW.value | 5 × 5 × 5 | 5³ = 125 |
| POW.samebase | 2⁵ × 2³ ÷ 2⁶ | 2² = 4 |
| POW.nested | (5²)³ ÷ 5⁵ | 5¹ = 5 |
| POW.sign | (−3)²; −3²; (−3)³ | 9, −9, −27 |
| POW.root | √144 − 3² | 3 |
| FRA.parts | 3 de 8 partes iguales | 3/8 |
| FRA.equiv | 3/7 = ?/28 | 12 |
| FRA.reduce | 54/72 | 3/4 |
| FRA.compare | ordenar 5/8, 3/4, 7/12 | 7/12, 5/8, 3/4 |
| FRA.add | 3/4 + 1/6 | 9/12 + 2/12 = 11/12 |
| FRA.sub | 7/10 − 2/5 | 3/10 |
| FRA.mul | 3/4 × 8/9 | 24/36 = 2/3 |
| FRA.div | 4/5 ÷ 2/15 | 4/5 × 15/2 = 6 |
| FRA.pow | (−3/4)² | 9/16 |
| FRA.mixed | 1/2 + 3/4 × 2/3 − (1/2)² | 3/4 |
| FRA.quantity | 3/8 de 64 | 24 |
| DEC.place | ¿valor del 7 en 12,075? | 7 centésimas = 0,07 |
| DEC.zero | ¿4,05 = 4,050? | sí; añadir ceros al final no cambia valor |
| DEC.order | ordenar 0,9; 0,09; 0,099; 0,909 | 0,09 < 0,099 < 0,9 < 0,909 |
| DEC.round | 8,746 a centésimas | 8,75 |
| DEC.add | 7,08 + 2,7 | 9,78; alinear comas |
| DEC.sub | 10 − 3,875 | 6,125 |
| DEC.scale | 0,037 × 1000 | 37 |
| DEC.mul | 2,4 × 0,35 | 0,84; 24×35=840, tres cifras decimales |
| DEC.divint | 7,5 ÷ 4 | 1,875 |
| DEC.divdec | 4,2 ÷ 0,06 | 420 ÷ 6 = 70 |
| DEC.convert | 0,375 como fracción irreducible | 375/1000 = 3/8 |
| DEC.convert2 | 7/20 como decimal | 0,35 |
| DEC.mixed | 3,5 − (1,2 + 0,3) × 0,8 | 2,3 |
| DEC.estimate | aproximadamente 19,8 × 3,1 | 20×3 ≈ 60; exacto 61,38 |
| PAT.square | 169 baldosas en cuadrado; ¿figura? | 13; 13²=169 |
| PAT.linear | 2n+2 sillas, 40 sillas | n=19; nunca 33 porque resultado par |
| PAT.rect | n filas, n+1 columnas, ¿72 piezas? | n=8; 8×9=72 |
| COM.error | localizar primer error: 2⁶ ÷ 2² = 2⁸ = 256 | primero: debía restar exponentes; 2⁴=16 |

Mostrar fracciones verticalmente y exponentes con superíndice mediante MathML o renderer accesible; no usar texto ambiguo. Enunciados con «fracción irreducible» cuando se exija ese formato. En redondeo limitar inicialmente a no negativos, con 5 hacia arriba; definir explícitamente otra convención si se habilitan negativos.

### 4.2 Resolución de problemas (pasos calificables separados)

**Museo, variante adaptativa:** 24 alumnos, entrada 5 €, autobús 96 €, visita 3 h. ¿Cuánto paga cada alumno por todo? Pasos:
1. Seleccionar datos relevantes: 24, 5 y 96; 3 h irrelevante.
2. Autobús por alumno: 96/24 = 4 €.
3. Entrada + autobús: 5 + 4 = 9 €.
4. Comprobar por dos vías: 24×9 = 216 €; 24×5 + 96 = 216 €.
Si introduce 96÷5, reconocer confusión de cantidades y preguntar qué representa 5 y qué representa 24; un error de lectura no es automáticamente de división.

**Decimales, compras:** 3 cuadernos a 2,35 €, 2 bolígrafos a 1,40 €, paga con 15 €. Marca datos útiles, calcula subtotal 7,05 y 2,80; total 9,85 €; cambio 5,15 €. Comprobación 9,85+5,15=15. Variante sin euros: metros de cinta.

**Decimales, medida:** 5,4 m de cuerda se cortan en tramos de 0,45 m. 12 tramos; 12×0,45=5,4 m. Distinguir resultado (cantidad de tramos) de longitud.

**Fracciones:** una botella contiene 1,5 litros; se consume 2/5 del contenido inicial. Consumo 0,6 L; restan 0,9 L. Mostrar unidades y comprobar 0,6+0,9=1,5.

**MCM/MCD:** luces cada 12 y 18 segundos, coincidencia en 36 s; repartir 48 lápices y 36 gomas en máximo número de lotes idénticos sin sobrar, 12 lotes de 4+3. Preguntar qué estrategia escoger antes de calcular.

**Patrones decimales:** plataforma cobra 1,50 € fijo y 0,75 € por partida; tabla n=0..4: 1,50; 2,25; 3,00; 3,75; 4,50. Regla 1,50+0,75n. Para 6,75 €: n=7. ¿Puede pagar exactamente 6,00 €? Sí, n=6. Variante imposible: 6,10 € no corresponde a entero.

**Sistema de resolución universal:** qué busco → qué datos necesito → qué operación y por qué → cálculo → unidad → comprobación. En L1 la app pide todos los pasos; en L2 elimina pistas; en L3 la alumna formula el procedimiento seleccionando/reordenando pasos y escribiendo resultados. Si un valor intermedio fue incorrecto, emitir corrección sin invalidar los siguientes pasos que sean coherentes con ese valor (solo en práctica guiada). En examen registrar tanto coherencia como exactitud sin revelar la solución.

### 4.3 Explicaciones y errores

Catálogo de etiquetas, no etiquetas personales:
- CON_FRAC_ADD_DEN: suma ambos denominadores. Mostrar barras 3/4 y 1/6 divididas en doceavos; comparación con 4/10.
- CON_FRAC_DIV_INVERSE: multiplica sin invertir, invierte la fracción equivocada o ambas. Comprobación inversa.
- CON_POWER_MULT/QUOTIENT/NESTED: confunde valor/exponente, suma al dividir, multiplica exponentes al multiplicar potencias.
- CON_SIGN, CON_PRECEDENCE: pierde el negativo, aplica operaciones en orden incorrecto.
- CON_DEC_ALIGN: alinea cifras finales y no comas; tabla posicional; 7,08 + 2,70.
- CON_DEC_COMPARE: cree que más cifras implica mayor valor; comparar 0,900 vs 0,099.
- CON_DEC_SCALE: desplaza coma en dirección equivocada; magnitud estimada primero.
- CON_DEC_ROUND: mira dígito incorrecto al redondear.
- READ_WRONG_DATA/READ_WRONG_OPERATION: selección de cantidad u operación; usar las unidades.
- CAL_ARITHMETIC: cálculo incorrecto sin patrón conceptual claro.
- COM_MISSING_STEP/COM_UNIT: respuesta incompleta o unidad incorrecta.
- UNKNOWN: no se pudo identificar. Si varias hipótesis coinciden, no afirmar cuál es el error; registrar candidatas y pregunta diagnóstica posterior.

Feedback: primero reconocer lo que está bien; señalar un solo error concreto; presentar regla y ejemplo paso a paso; ofrecer ejercicio isomorfo con números nuevos. Mostrar explicación completa solo al entregar o revelar voluntariamente. Respuesta acertada tras pista/solución cuenta como práctica, no evidencia independiente de dominio. No usar texto condescendiente ni alarmas rojas punitivas.

## 5. Motor de generación y corrección

### 5.1 Contrato de datos

```ts
type Difficulty = 1 | 2 | 3 | 4;
type Rational = { numerator: string; denominator: string }; // enteros exactos serializables
type AnswerSpec =
  | { kind: 'number'; value: Rational; require?: 'integer'|'decimal'|'reducedFraction'; unit?: string }
  | { kind: 'order'; itemIds: string[] }
  | { kind: 'choice'; choiceIds: string[]; exactSet: boolean }
  | { kind: 'quotientRemainder'; quotient: string; remainder: string }
  | { kind: 'factorization'; factors: {prime:string; exp:number}[] }
  | { kind: 'expression'; grammar:'monomial'|'linearN'|'quadraticN'; canonicalCoefficients: string[] }
  | { kind: 'steps'; parts: {id:string; spec: Exclude<AnswerSpec,{kind:'steps'}>; points:number}[] };
type ExercisePublic = {
  instanceId: string; templateId: string; contentVersion: number; skillIds: string[];
  difficulty: Difficulty; prompt: string; math?: string; choices?: {id:string; text:string}[];
  interaction: string; unitOptions?: string[]; hintCount: number; estimatedSeconds: number;
};
type ExercisePrivate = ExercisePublic & {
  seed: string; params: Record<string, unknown>; answer: AnswerSpec;
  workedSolution: string[]; hints: string[];
  errorSignatures: {tag:string; candidate:unknown}[]; fingerprint: string;
};
```

Definir unión de tipos para interfaces concretas (p.ej. steps sin recursividad ilimitada); arriba contrato orientativo. No mandar respuesta, semilla predecible, solución o firma privada en payload de pregunta. Semilla criptográfica privada o PRNG sembrado server-side, persistir instancia y versión para reproducibilidad. IDs opacos, huella por plantilla más parámetros normalizados. Evitar la misma instancia en un intervalo de 30 días de práctica; no repetir números en la misma sesión salvo contraste deliberado. En simulacros congelar conjunto antes de empezar. Selección de opciones reproducible y aleatoria; sin distractores iguales a solución ni entre sí. Si no existen opciones plausibles, usar entrada libre.

### 5.2 Aritmética y validador

- No usar float para determinar igualdad de decimales. Representar un número como racional de enteros BigInt en servidor; normalizar signo, denominador positivo, MCD. Decimales finitos: leer cadena y dividir por 10^escala. Aceptar coma española y punto, signo menos unicode, espacios periféricos; rechazar combinación ambigua, separadores de miles y entradas excesivamente largas. Ejemplo: «0,840», «.84», «0.84» equivalentes en campos numéricos. Exigir formato si pregunta pide fracción irreducible o número decimal; en dinero aceptar 9,85 aunque no haya símbolo si la unidad ya está fijada. No evaluar código de usuario con eval.
- Expresiones: gramática acotada y parser de AST; potencias con límites; formas de polinomio de grado ≤2; comprobar coeficientes exactamente, no solo muestras. Definir multiplicación implícita limitada (2n, n(n+1)); rechazar variables no previstas. Cero denominador rechazado. No depender de LLM para calificar.
- Factorizaciones: todos los factores primos, exponentes enteros positivos, normalizar orden y multiplicidades. Cociente/resto: validar 0≤resto<divisor.
- Respuesta ordenada con IDs únicos; selección multirrespuesta exacta. Pasos: validar cada parte por separado, y distinguir error de forma de error matemático.
- Usar feedback «valor correcto, falta reducir» para 6/8 cuando se pide 3/4, no confundirlo con valor erróneo.

### 5.3 Restricciones de muestreo

| Tipo | L1 | L2/L3/L4 |
|---|---|---|
| Productos | tablas 2..12 | 2 cifras × 1–2; factores mentalmente convenientes; desafíos sin calcular números enormes |
| Divisiones | generar d y q y n=dq | d de 2 cifras, q de 1–3; resto uniforme 0..d−1 en división con resto |
| Enteros | magnitudes 1–12, operación simple | magnitudes ≤100, cadena de 2–5 operaciones, signos mixtos |
| MCD/MCM | pares con factor común | hasta 3 números, MCM acotado ≤1000; incluir coprimos |
| Potencias | a=2..5, e=2..4 | exponentes hasta 8 y resultado absoluto ≤100000; bases negativas; cociente sin exponente negativo inicialmente |
| Raíces | cuadrados de 1..12 | cuadrados hasta 225, combinación; no raíz irracional salvo extensión |
| Fracciones | denominadores 2..12 y mismo denominador | distintos, MCM≤180; signos; 2–4 operaciones, sin división por cero |
| Decimales | escalas 1–2, magnitud ≤100 | escalas 0–3, producto y cociente con resultados finitos de ≤4 cifras decimales; generar cocientes de atrás hacia delante; sin truncar resultados |
| Problemas | 1–2 pasos, contexto y datos explícitos | 3–5 pasos, dato irrelevante, unidades y estimación; parámetros realistas y números coherentes |

Para cada familia probar automáticamente al menos 1.000 semillas por nivel disponible: validez, solución independiente, render legible, no duplicados sistemáticos, distribución, ausencia de división por cero y que los distractores no sean correctos. Si falla generación, reintentar máximo 20 veces y usar fixture equivalente no repetida o retornar error recuperable. No construir simulacros con resultados artificialmente raros. Generar problemas con plantillas lingüísticas parametrizadas, singular/plural y unidades correctas.

## 6. Adaptación, dominio y velocidad

### 6.1 Evaluación inicial

Primer acceso: invitar a elegir diagnóstico de 12–18 min (dos bloques si hace falta), sin cronómetro visible. 24 ítems cortos: 3 NAT, 3 INT/ORD, 3 DIV, 4 FRA, 3 POW, 5 DEC, 2 APP, 1 PAT; cada pregunta tiene skill primaria. Un ítem no basta para concluir dominio. Preguntar confianza opcional al final, no utilizarla para notas. Mostrar «por calibrar» en microhabilidades con evidencia insuficiente. Se permite saltar una pregunta y continuar.

### 6.2 Evidencia y niveles (reglas iniciales concretas)

Guardar por skill primaria y dificultad: últimos 12 intentos independientes en los últimos 60 días, fecha, acierto inicial, latencia activa, número de ayudas. Registrar skills secundarios sin otorgar crédito automático; recalibrar posteriormente con ítems específicos.
- Intento independiente = primera entrega, sin pista/solución previa, no repetición exacta reciente, pregunta válida. Saltado no cuenta como acierto ni como respuesta incorrecta en precisión; registrar abandono aparte.
- Puntuación suavizada por nivel: dominio = 100×(2 + aciertos)/(4 + intentos); prior Beta(2,2). Mostrar «calibrando» con menos de 5 intentos; no confundir 50 inicial con un resultado.
- Subir L1→L2, L2→L3, L3→L4: al menos 10 evidencias recientes al nivel actual, ≥9/10 de las últimas 10 correctas, en 2 días distintos y al menos una pregunta de plantilla variante. L4 es opcional; «dominio» L3 tras cumplir criterio y un problema de aplicación cuando proceda.
- Bajar provisionalmente dificultad si ≤2 de las últimas 5 son correctas; hacer microlección de prerequisito y volver a intentar cuando tenga 4/5. Dos fallos de la misma etiqueta conceptual en 5 intentos activan remediación aunque la puntuación sea alta.
- Si no hay evidencia reciente, no borrar progreso: estado «repaso pendiente» y volver a verificar. Dominio global: promedio de skills con evidencia comparable, mostrar cobertura (% skills calibradas) junto al índice. El indicador evita aparentar precisión total si solo practicó tablas.

### 6.3 Espaciado

Correcto independiente: intervalo inicial 1 día, luego 3, 7, 14, 30 (incrementar hasta 30 según aciertos separados por días); fallado o con ayuda: vuelva tras 2–4 preguntas distintas si hay espacio y mañana. Guardar dueAt en UTC, fecha de misión local. No aumentar el intervalo dos veces el mismo día. El mismo error exacto no se repite en los siguientes dos bloques; variar números y formato.

### 6.4 Selector de sesión

Tras calentamiento, repartir preguntas del bloque normal: 50% debilidades activas, 25% repaso vencido, 15% siguiente habilidad del currículo (decimales al inicio), 10% fortaleza/transferencia. Redondear según tamaño y garantizar mínimo uno de repaso si hay vencidos. Ajustar si categoría vacía, sin duplicar la misma pregunta. No más de tres preguntas consecutivas de la misma familia salvo microlección. Prioridad dentro de candidatos = 0,45×brecha de dominio + 0,30×vencimiento (días tarde normalizados a 7) + 0,15×frecuencia de error conceptual reciente (máximo 2 en 5) + 0,10×prioridad curricular (0..1). Prerequisitos y nivel permitido son filtros; desempate semilla de sesión. Mantener un plan congelado parcial (siguientes 2–3 preguntas) y replanificar después de feedback. Si tutor asigna un tema, reservar al menos 60% del bloque para él, sin excluir repaso.

### 6.5 Velocidad calculada de forma justa

Registrar tiempo de actividad por pregunta, con performance.now del cliente para medición de interfaz y marcas servidor para validación; descontar pausas y visibilidad oculta en práctica no competitiva. Mediana de segundos en aciertos independientes (por familia y nivel, mínimo 10) y aciertos por minuto. No incluir fallos para declarar una mejora de velocidad; mostrar precisión al lado. Sprint desbloqueado en habilidad con ≥90% en dos sesiones y nivel mínimo 10 intentos. Cronómetro opcional en práctica; nunca en primera explicación.
- Sprint 60/90/120 s con alcance fijo (p. ej. tablas 2–12 L1), no adaptativo durante la prueba.
- Puntuación = max(0, correctas−incorrectas); saltos sin puntos, sin tiempo añadido; precisión = correctas / (correctas+incorrectas), N/A si no respondió.
- Récord válido solo con mínimo 80% de precisión y mínimo 5 respuestas presentadas y respondidas; guardar correctas, incorrectas, tiempo, alcance, duración y versión. No comparar récords de tablas con fracciones.
- En sprint competitivo, servidor fija startedAt/deadline; ocultar tab no pausa, se puede abandonar sin ranking. En práctica se pausa. Evitar registrar puntuaciones duplicadas o respuestas enviadas tras deadline; el servidor tiene última palabra. Almacenar borrador de respuesta local pero nunca usarlo para incrementar puntaje sin confirmación.
- Objetivos orientativos (no normativos): tablas 3–5 s, suma mental 5–10 s, operación decimal simple 10–20 s; ajustar a línea base. Problemas escritos, explicaciones y divisiones largas no se clasifican por velocidad.

## 7. Gamificación original

XP premia esfuerzo con precisión, pero no sustituye al dominio. Cada pregunta independiente correcta: 10 XP L1/L2, 15 XP L3/L4; error seguido de ejercicio nuevo correcto sin ayuda: 5 XP adicional como recuperación; respuesta guiada completada: 2 XP máx. una vez por instancia. Misión concluida: 20 XP. Sprint válido: 2 XP × aciertos netos con tope 50. Simulacro: 30 XP por completar (una vez por sesión), puntos de ejercicios según regla. XP diario de prácticas repetitivas limitado a 300 para ranking semanal, sin limitar aprendizaje ni bloquear ejercicios. No multiplicadores por velocidad ni por tiempo de pantalla. Evitar granjas de XP con misma huella y doble envío.
- Nivel visual = 1 + floor(XP total / 250). Nombres de rango alternativos a partir de niveles 1, 5, 10, 20, 40, sin ponerlos como dominio académico.
- Racha: días consecutivos con misión. Zona Europe/Madrid configurable en familia, cambio de zona efectivo desde el siguiente día local; calcular fecha civil no intervalos de 24 h. Un comodín por semana ganado por 4 días de estudio, activado automáticamente como día cubierto pero no como misión realizada; mostrarlo en calendario. No vender comodines. Mostrar récord de racha y consistencia de últimos 30 días.
- Logros: 10 aciertos independientes de fracciones en dos días, 5 problemas con comprobación, 3 conceptos recuperados tras error, 20 cálculos correctos en una prueba con ≥90% precisión si es factible, mejora del 15% de mediana en misma habilidad (mínimo 10 respuestas antes y después y precisión ≥90%). Cada uno tiene criterio determinista y un solo desbloqueo por condición.
- Retos semanales: 4 misiones realizadas, 10 decimales correctos independientes, 2 problemas completos, 1 sprint válido. Metas ajustables; no cuotas diarias obligatorias.
- Clasificaciones: principal «yo contra yo» con marcas por semana/mes y récord histórico; familia privada opcional con alias, XP de semana lunes a domingo en zona del grupo, sprints de mismo alcance/version/duración y retos completados. Empate sprint: más correctas, menos incorrectas, instante de finalización anterior; XP: mismo rango para mismo XP (orden visual por alias). No ranking público, no tabla de notas de menores. Los adultos controlan inclusión y el menor puede ocultarse. Mostrar métricas de precisión y no solo puntos.

## 8. Simulacros y examen

Simulacros con estructura inspirada en los criterios escolares A (conocimiento), B (patrones), C (comunicación), D (aplicación), no oficial. Tres plantillas: diagnóstico de 15 min, control de unidad 25 min, trimestral de 45 min. Configuración de tiempo por tutor y opción sin reloj. La nota orientativa sobre 10 se obtiene de puntos exactos y rúbricas explícitas; mostrar desglose A/B/C/D en puntos y porcentajes, no simular equivalencia automática a los niveles oficiales 0–8 del PAI. No mostrar feedback, ayuda ni aciertos durante la prueba. Navegación entre apartados, marcar para revisar, borrador, entregar voluntariamente con confirmación; al expirar, finalizar con las respuestas previamente guardadas. Si se pierde Internet en examen competitivo, tratarlo como no clasificable y permitir recuperar el trabajo; no perder las respuestas. Después de entregar, abrir revisión con pasos, alternativas y errores; generar recuperación de conceptos débiles. Guardar primera nota y reintentos por separado.

### 8.1 Ejemplo completo del primer trimestre + decimales (45 min)

| Bloque y puntos | Pregunta | Solución y reparto |
|---|---|---|
| A1 (1,0) | 864 ÷ 24; MCD y MCM de 36 y 48 | 36 (0,4); 12 y 144 (0,3 cada uno) |
| A2 (1,0) | −15 − (−8) + 2; (−5)² − 3×7 | −5 y 4 (0,5 cada uno) |
| A3 (1,0) | (3²)³ ÷ 3⁴ como potencia y valor; √121 + 3² | 3² (0,25), 9 (0,25), 20 (0,5) |
| A4 (1,0) | 5/12 + 7/18; 2/3 ÷ 4/9 | 29/36 y 3/2 (0,5 cada uno) |
| A5 (1,0) | 7,08 + 2,7; 4,2 ÷ 0,06 | 9,78 y 70 (0,5 cada uno) |
| B (1,5) | n filas de n+1 columnas: tabla n=1..5, regla, figura con 72, ¿existe con 50? | 2,6,12,20,30 (0,4 proporcional); n(n+1) (0,4); 8 (0,3); no, 42<50<56 (0,4: no 0,1 y razón 0,3) |
| C (1,5) | Corrige y justifica 5/6−1/2=4/4; 2⁵÷2³=2⁸; 0,9<0,099 | 1/3 (0,25) y común denominador (0,25); 2²=4 (0,25) y restar exponentes (0,25); 0,9>0,099 (0,25) y valor posicional (0,25) |
| D (2,0) | 24 alumnos, actividad 7,50 €/persona, autobús 108 €, visita 2 h. Dato irrelevante, coste actividad, autobús por persona, total individual, comprobación | 2 h (0,2); 180 € (0,4); 4,50 € (0,4); 12 € (0,5); 24×12=288=180+108 (0,5) |

Cada respuesta evaluada automáticamente es estructurada. Para justificativos: seleccionar razón correcta entre distractores plausibles y completar dato/paso (por ejemplo, 7×8=56 y 6×7=42), no elegir solo «no». Campo libre adicional opcional puede revisarlo el tutor; marcar «pendiente de revisión», no convertir por IA a nota definitiva. Puntos de razones y resultados independientes. Si se requiere un método específico, incluir explícitamente los pasos evaluables y puntos. No penalizar solución alternativa correcta cuando no se pide método concreto.

Generación de exámenes: matriz fija de criterios/puntuación y dificultad por tipo, 40% L1, 45% L2, 15% L3 por puntos aproximado en trimestral; permitir tutor seleccionar temario y semillas nuevas. No usar preguntas casi idénticas a una misión del día. Ejemplos adicionales:
- Control de decimales: ordenar/redondear (2 pts), suma/resta (2), producto/división (2), conversiones (1), combinado (1), problema de compra y comprobación (2).
- Control de fracciones: equivalencias/simplificación (2), suma/resta (2), producto/división (2), combinadas (2), problema (2).
- Simulacro intensivo 45 min: misma matriz de contenidos, más pasos o datos nuevos, nunca simplemente números enormes.

## 9. Panel y analítica

### Alumna
- Precisión hoy y últimos 7/30 días (primera respuesta sin ayuda, número de preguntas).
- Fluidez: mediana s/respuesta correcta por familia/versión y aciertos por minuto; flecha de tendencia solo con suficiente evidencia.
- Dominio: mapa por microhabilidad, nivel, fecha último acierto independiente y próxima revisión.
- Transferencia: porcentaje de puntos ganados en problemas/simulacros por criterio A/B/C/D (denominador visible).
- Historial de exámenes, puntuación XP, racha, récord; «mi siguiente meta» (p. ej. 4/5 divisiones de fracciones independientes).
- Calendario de actividad (no de «días perdidos»); gráficos sencillos, legibles, texto alternativo.

### Tutor
Por rango de fecha y perfil: intentos independientes/ayudados, exactitud por criterio, familias con error conceptual, preguntas concretas (enunciado, respuesta, solución y paso incorrecto), evolución de velocidad a igual dificultad, tiempo activo aproximado (no vigilancia), lista de conceptos recuperados y estancados. Vista comparativa primer diagnóstico vs últimos 10 ítems de nivel equivalente; marcar diferencias de dificultad o tipo. Alertas informativas: ≥2 errores conceptuales iguales / 5; estancamiento tras 3 sesiones; accuracy <70% en 10 intentos; revisión vencida mayor de 7 días. No enviar notificaciones intrusivas. Mostrar datos sin hacer diagnósticos clínicos o educativos concluyentes.

Acciones tutor: configurar minutos normales/corto, habilitar temas y límites, activar ranking privado, asignar control o misión sin sobrescribir progreso, añadir nota de observación, exportar CSV de intentos y resumen por habilidad, eliminar perfil y datos, reiniciar diagnóstico (historial permanece salvo borrado explícito), ajustar zona horaria. El alumno ve sus datos; el tutor ve solo perfiles de su familia.

## 10. Arquitectura propuesta

Implementación recomendada (no imponer versiones concretas sin comprobar compatibilidad): Next.js App Router + TypeScript strict + React, Tailwind CSS o CSS modular, PostgreSQL gestionado (Supabase es una opción coherente con Vercel) y autenticación gestionada; PWA web, no app nativa. Renderizador matemático accesible, preferir MathML con fallback; tests Vitest y Playwright. No se necesita modelo generativo, API de pago ni API de IA para MVP: toda pregunta y corrección es determinista. Si después se añade IA explicativa, no usarla para notas y no enviar datos personales del menor.

### 10.1 Organización del repositorio

```
app/
  (public)/login/ ...
  (student)/today/ train/ exercise/[id]/ challenges/ progress/ exams/[id]/
  (guardian)/guardian/ profiles/ assignments/ settings/
  api/v1/... (route handlers)
  manifest.ts
src/
  curriculum/skills.ts prerequisites.ts templates/... fixtures/
  math/rational.ts parser.ts decimal.ts factorization.ts
  engine/generator.ts grading.ts diagnostics.ts explanation.ts
  engine/adaptive.ts scheduler.ts session.ts scoring.ts leaderboard.ts
  storage/repositories.ts authorization.ts
  ui/math/ ui/inputs/ ui/exercises/ ui/charts/
  server/auth.ts db.ts services/
db/migrations/
tests/unit/ tests/property/ tests/integration/ tests/e2e/
public/icons/ offline.html
README.md
.env.example
```

Separar lógica pura (aritmética, generación, evaluación, adaptación) de UI y datos. Servidor actúa como autoridad incluso si navegador tiene lógica de presentación. No poner claves privadas en NEXT_PUBLIC. No depender de disco local del servidor o procesos en memoria entre peticiones. Usar migraciones reproducibles y conexión/pool apropiado para entorno serverless. Guardar timestamps UTC y derivar fecha civil según zona guardada. No almacenar secretos en repositorio.

### 10.2 Modelo relacional mínimo

Todas las PK UUID salvo catálogo de skills; FK explícitas, timestamps, índices. Diseñar borrado/retención y aislamiento desde primera migración.

| Tabla | Campos principales / reglas |
|---|---|
| families | id, created_at, timezone, ranking_enabled |
| memberships | family_id, auth_user_id, role (guardian/student), active; unique familia/usuario |
| profiles | id, family_id, auth_user_id, alias, avatar_id, preferences_json, timezone; no nombre legal |
| invites | id, family_id, role, token_hash, expires_at, used_at; uso único |
| skills | id estable, unit_id, name, prerequisites, enabled_default, content_version |
| profile_settings | profile_id PK, session_minutes, timer_pref, enabled_extensions, sharing_opt_in, timezone |
| skill_state | profile_id+skill_id PK, active_level, mastery_cached, independent_n, stage, due_at, status, updated_at |
| sessions | id, profile_id, mode, state, local_date, timezone_snapshot, created_at, started_at, completed_at, target_count, active_ms, config_json, deadline_at |
| exercises | id, template_id, content_version, seed, fingerprint, public_json, private_json, primary_skill_id, difficulty; prohibir lectura directa de private_json desde cliente |
| session_items | id, session_id, exercise_id, position, state, max_points; unique session/position |
| attempts | id, profile_id, session_item_id, attempt_no, idempotency_key, input_json, is_correct, partial_points, hint_count, independent, error_tags, active_ms, submitted_at, grading_version; unique item+attempt_no, unique perfil+idempotency_key |
| hint_events | item_id, sequence, created_at; unique item+sequence |
| review_queue | profile_id+skill_id, due_at, interval_stage, last_review_date; puede integrarse con skill_state |
| xp_events | id, profile_id, event_type, source_id, points, local_date, created_at; unique perfil+tipo+source_id |
| daily_activity | profile_id+local_date PK, completed_missions, xp, active_ms, streak_credit, freeze_used |
| personal_bests | profile_id+challenge_id+challenge_version+duration PK, score, correct_count, wrong_count, session_id, achieved_at |
| challenge_definitions | id, version, type, scope_json, duration_seconds, scoring_version |
| badges | profile_id+badge_code unique, earned_at, source_id |
| assignments | id, guardian_id, profile_id, scope_json, due_date, state |
| exam_results | session_id PK, raw_points, max_points, rubric_json, status, graded_at, version |
| audit_events | id, family_id, actor_id, action, resource_id, created_at; acciones tutor críticas, sin contenido extra |
| client_outbox | almacenamiento local IndexedDB, no tabla de servidor: operaciones pendientes con idempotency_key |

Índices: attempts(profile_id, submitted_at), attempts(session_item_id), skill_state(profile_id, due_at), sessions(profile_id, local_date), xp_events(profile_id, local_date), memberships(auth_user_id), personal_bests por challenge. El dominio y XP cacheados se pueden reconstruir desde eventos. Usar transacción SQL/RPC para intento + progreso + XP + actualización de sesión; clave idempotente para reenvíos. No confiar en perfil enviado por cliente: inferir el permitido y validar pertenencia para cada recurso.

### 10.3 API v1 (JSON)

| Endpoint | Acción |
|---|---|
| POST /api/v1/sessions | {mode, scope?, minutes?, assignmentId?}; crear/reanudar, devolver sessionId y próxima pregunta pública |
| GET /api/v1/sessions/:id | estado, progreso y question; no soluciones restantes |
| POST /api/v1/sessions/:id/attempts | {itemId, answer, idempotencyKey, activeMs}; respuesta: aceptación, corrección, puntos, errorTag, feedback y siguienteItem solo en práctica; examen devuelve solo guardado |
| POST /api/v1/sessions/:id/hint | {itemId, hintIndex}; marcar ayuda en servidor y devolver pista |
| POST /api/v1/sessions/:id/skip | marcar salto, obtener siguiente; no XP |
| POST /api/v1/sessions/:id/pause | práctica no competitiva |
| POST /api/v1/sessions/:id/finish | cierre idempotente, resumen/nota, actualiza misiones y logros |
| GET /api/v1/sessions/:id/review | tras finalizar, soluciones y desglose |
| GET /api/v1/progress | métricas y mapa personal, con filtros |
| GET /api/v1/history | paginación y filtros |
| GET /api/v1/challenges | desafíos definidos, elegibilidad, récord |
| GET /api/v1/leaderboard | scope, week, challengeId; familia y opt-in; nunca global |
| POST /api/v1/guardian/invites | emitir/revocar invitación |
| GET /api/v1/guardian/profiles/:id/report | panel autorizado |
| POST /api/v1/guardian/assignments | crear asignación |
| PATCH /api/v1/guardian/profiles/:id/settings | configuración autorizada |
| GET /api/v1/guardian/profiles/:id/export | CSV/JSON autorizado |
| DELETE /api/v1/guardian/profiles/:id | confirmación explícita, borrar datos y retirar de rankings |

Ejemplo servidor en práctica:
```json
{
  "itemId": "opaque-item-id",
  "answer": {"numerator":"11","denominator":"12"},
  "activeMs": 18320,
  "idempotencyKey": "uuid-per-submission"
}
```
```json
{
  "accepted": true,
  "correct": true,
  "independent": true,
  "earnedXp": 10,
  "feedback": "Bien: 3/4 = 9/12 y 1/6 = 2/12.",
  "solutionSteps": ["MCM(4,6)=12","9/12 + 2/12","11/12"],
  "sessionProgress": {"completed": 7, "target": 20}
}
```

En examen permitir actualizar borrador por apartado hasta cierre, con control de versión y sin devolver corrección; al cerrar evaluar la última respuesta válida de cada parte, guardar intento final y no puntuar múltiples ediciones. Guardar server-side borradores en session_items o tabla exam_answers con revision. Estados: new→in_progress↔paused→completed; abandoned o expired terminal; transición validada. Usar errores 400/401/403/404/409/429/5xx con mensajes claros; 409 para revisión obsoleta. Validar inputs con esquema, límite de longitud y tamaño, rate-limit por cuenta/acción. El cliente no controla deadline, puntos ni rol.

### 10.4 Sincronización, seguridad y privacidad

- Tutor crea su cuenta autenticada con flujo seguro y alta explícita; alumna usa cuenta/invitación privada vinculada a familia; sesión persistente segura y revocable. Elegir mecanismo de login adecuado al proveedor, idealmente passkey o método familiar compatible y login infantil autorizado, sin obligar a menor a tener email público. Si se permite cambio de perfil en un dispositivo compartido, bloquear el perfil tutor con reautenticación; no guardar contraseñas/PIN en claro. 
- Permisos server-side y RLS de PostgreSQL si se usa Supabase. Matriz: alumno solo sus propias sesiones/progreso y ranking privado permitido; tutor solo perfiles de su familia; catálogo público no contiene respuestas. El material privado se consulta únicamente en capa servidor con permisos mínimos. Evitar exponer service role y evitar consultas por ID sin pertenencia. Probar acceso cruzado con dos familias independientes.
- HTTPS, cookies seguras y httpOnly donde aplique, protección CSRF para mutaciones con cookie, CSP, validación de entradas, evitar inyección. Almacenar solo alias, preferencias y datos académicos necesarios. No trackers externos ni contenido público indexado. Logs sin respuestas completas ni tokens. Borrado cascada verificado, exportación y política de retención configurable por tutor (propuesta 12 meses para detalle, conservar agregados autorizados si se opta; borrar todo en eliminación). Consultar requisitos de privacidad de menores antes de abrir fuera de familia; no afirmar certificación legal.
- PWA instalable: manifest con iconos originales 192/512, modo standalone, rutas y recursos estáticos; service worker no cachea respuestas autenticadas o soluciones, ni rankings como estado autoritativo. UI explica añadir a pantalla de inicio en iPad/iPhone. Probar Safari iOS/iPadOS reales.
- MVP: entrenamiento en línea, recuperación confiable frente a desconexión breve. Persistir pregunta presentada, borrador y cola idempotente en IndexedDB bajo identidad actual; si offline, conservar trabajo y mostrar «pendiente de sincronizar», sin declarar correcta/otorgar XP hasta confirmación. Reintentar tras conexión; al salir borrar datos locales o separar identidades. Si dos dispositivos envían misma pregunta, primer intento válido manda; segundo recibe estado actual. No permitir dos sprints competitivos simultáneos para mismo perfil. 
- Fase posterior opcional: pack de práctica offline generado y firmado por servidor, corrección local separada, marcado no competitivo y no independiente para dominio hasta validación server-side. No prometer integridad antifraude offline. Ranking y récord siempre autoritativos en servidor.

## 11. Ejemplo integral de sesión adaptativa

1. Calentamiento: 7×8=56, 125÷5=25, 98+37=135, −9+4=−5, 0,037×1000=37. Supóngase que falla −9+4 como 5. Registrar CON_SIGN como probable, no diagnosticar.
2. Taller: presenta 3/4+1/6; contesta 4/10. Conclusión: entrenar denominador común. Mostrar representación de doceavos, pedir 3/4=?/12 y 1/6=?/12. En nivel guiado llega a 11/12. Sin crédito independiente. Nueva pregunta 2/3+1/4, independiente: 11/12; crédito de recuperación.
3. Decimal de entrada: 7,08+2,7. Si escribe 7,35, mostrar alineación de comas y expansión 2,70; pregunta nueva 5,06+1,8=6,86.
4. Problema de compra con 3 cuadernos y 2 bolígrafos; pedir operación y cambio; sin reloj.
5. Sprint de tablas desbloqueado si dominio calibrado; 18 correctas, 2 fallos en 60 s: precisión 90%, puntuación 16, aciertos/min 18. Guardar como marca válida si cumple reglas.
6. Cierre: muestra precisión sin ayuda, dos etiquetas para mañana, XP, progreso por habilidad y «Mañana: fracciones con distinto denominador + decimales». Si el tutor revisa, verá qué respuesta y regla se trabajó, no una calificación genérica.

## 12. Plan de lanzamiento

### Fase 1 — MVP funcional (requisito para primera entrega)
1. Repositorio y aritmética exacta: parser, validador, generadores con pruebas, catálogo base completo de secciones NAT/INT/ORD/DIV/POW/FRA/DEC/PAT/APP/COM.
2. Autenticación familiar, migraciones y RLS, alta de perfil, rutas, sesiones, recuperación al recargar, intentos persistidos. Primera sesión diagnóstica, misión y práctica por tema; errores, pistas y adaptación básica completa de sección 6.
3. Gamificación: XP + rachas + récords individuales + desafíos + ranking familiar opcional, todos persistentes; panel de alumna y tutor. Motor de simulacros y revisión.
4. PWA instalable y responsive, estados offline/reconexión, seguridad y accesibilidad. Deploy preview, prueba con datos sintéticos, ejecución de tests, despliegue producción una vez configurado el backend.

**No cerrar MVP con botones no funcionales, datos de ejemplo mezclados con producción, ranking ficticio, progreso solo en localStorage o catálogo sin decimales.** Si hay demo, que esté explícitamente separada en modo demo, sin sincronizar con datos reales.

### Fase 2
Expansión de problemas y generadores, ejercicio escrito en tablet con borrador local (sin evaluar manuscrito), informes de tendencias más finos, packs offline de práctica, notificaciones locales opt-in si el navegador lo soporta, modo de recuperación semanal y extensión de curso configurable. Sincronizar cambios con versiones del banco.

### Entrega al asistente implementador
- Repositorio con instrucciones README en español: instalación local, variables de entorno, migraciones, creación de usuario tutor, invitación, tests, build y Vercel.
- .env.example sin secretos: URLs y claves públicas permitidas, claves de servidor solo en entorno seguro. Separar Preview, Desarrollo y Producción (bases distintas o aislamiento claro); usar variables y credenciales reales solo tras que el dueño las configure.
- Scripts package.json para lint, typecheck, test, test:e2e y build; pasos ejecutables desde clone limpio. Dependencias fijadas con lockfile y versiones compatibles en el momento de implementación.
- Base con catálogo versionado y seed de prueba explícito para local. No crear usuario infantil real con contraseña predeterminada. 
- Pruebas y documentación de decisiones, limitaciones y resultados de despliegue. El implementador debe comprobar los requisitos vigentes del entorno Vercel, proveedor de autenticación y base de datos en documentación oficial antes de configurar producción. No afirmar despliegue efectuado hasta tener URL y verificarla.

## 13. Criterios de aceptación / definición de terminado

| ID | Se verifica con |
|---|---|
| AC-01 | Abrir en móvil 375 px, iPad 768 px vertical/horizontal y desktop; no scroll horizontal no intencional; controles táctiles; flujo completo sin ratón; teclado y lector de pantalla. |
| AC-02 | Iniciar sesión, completar 5 preguntas, cerrar y abrir en otro dispositivo; progreso, XP, pregunta y fecha preservados. |
| AC-03 | Enviar misma respuesta varias veces con misma idempotencyKey; existe un intento, un evento XP y mismo resultado. Distinta clave en ítem ya contestado no duplica primer intento. |
| AC-04 | 0,84 y 0.840 se aceptan como equivalentes; 0,84.0 se rechaza; 4,2÷0,06 =70; 0,375→3/8; 6/8 da «reducir» cuando se pide irreducible. |
| AC-05 | Mínimo 1.000 semillas por familia/nivel prueban aritmética, formato, distractores, constraints y reproducibilidad; ejemplos de sección 4 pasan como fixtures. |
| AC-06 | 3/4+1/6=4/10 activa diagnóstico de denominador; app explica y genera pregunta diferente. Dos errores equivalentes activan refuerzo; no concede dominio por respuesta guiada. |
| AC-07 | Tras 9/10 aciertos independientes en dos días, subir dificultad si se cumplen requisitos; 2/5 o menos activa refuerzo; calendario vuelve a mostrar repasos según intervalo. |
| AC-08 | Precisión y mediana calculadas en misma familia/nivel con mínimo de evidencia; sin récord por fallos rápidos, ayudas o abandono. |
| AC-09 | Sprint de 60 s, 18 aciertos y 2 fallos => score 16, 90% precisión. Respuesta tardía no cuenta. Repetir finish no duplica evento. |
| AC-10 | Racha se computa por día civil, no por medianoche UTC; probar 23:59/00:01, cambios de hora y zona, comodín y semana lunes-domingo. |
| AC-11 | Simulacro puntuación exactamente 10,0 total; sin soluciones/pistas en examen; permite revisión/navegación, guarda borrador y al finalizar muestra rúbrica A/B/C/D y errores. |
| AC-12 | Familia B no puede consultar/editar perfil, sesión ni ranking de familia A; alumno no puede entrar a panel tutor, consultar soluciones no entregadas ni forjar XP. |
| AC-13 | Tras perder conexión unos segundos, respuesta sigue pendiente; al volver, se procesa exactamente una vez. Si sesión venció, no se acepta para ranking. |
| AC-14 | Alumno puede ocultarse del ranking; rankings se filtran estrictamente por scope, versión, duración, semana y grupo; cambio de día y empate deterministas. |
| AC-15 | Tutor exporta historial, revisa error específico y borra un perfil; comprobar acceso denegado después y desaparición de datos/rankings locales y servidor. |
| AC-16 | PWA instalada y abierta en iPad/iPhone; Safari real, reanudación, safe areas, sin cachear payload privado. |
| AC-17 | Pipeline lint/typecheck/test/build verde, migraciones desde cero, preview verificado y producción con base persistente y sin secretos expuestos. |

## 14. Guía de trabajo y prioridades para el asistente que construya la aplicación

1. Lee todo este documento; úsalo como única fuente de requisitos de producto, con los ejemplos como tests de aceptación. No pidas al usuario que vuelva a explicar el diagnóstico de la alumna.
2. Empieza por definir catálogo/IDs estables y núcleo matemático con tests. No uses un LLM para inventar respuestas aleatorias en caliente.
3. Implementa un flujo vertical real: login → ejercicio DEC.add y FRA.add → corrección → intento persistido → XP, skill_state y panel → recargar en otro dispositivo. Valida antes de ampliar UI.
4. Completa todas las familias y formatos, generadores, adaptación y remediación. Añade ranking, racha, simulacros, panel tutor y exportación. Diseña interfaz original con estética coherente y prioridad táctil.
5. Ejecuta las pruebas automáticas y manuales de aceptación con datos sintéticos. No expongas al público información de la alumna. Revisa seguridad y rendimiento en dispositivos reales. Objetivo de interacción: feedback habitual rápido (idealmente bajo 500 ms de servidor en condiciones normales; mostrar estado si tarda) y navegación estable.
6. Si una decisión de implementación no está determinada, escoge la opción más simple, segura y verificable; registra el motivo. Pregunta solo si hay una decisión que cambie significativamente coste, privacidad, arquitectura o alcance. No bloquees el trabajo por colores, nombre provisional o bibliotecas concretas.
7. Entrega la URL de preview cuando exista, instrucciones de despliegue y lista de AC aprobados/fallidos. Explica las limitaciones sin falsear pruebas. La persistencia y el aprendizaje real tienen prioridad sobre animaciones.

### Referencias internas y supuestos

- Evaluación de los exámenes de matemáticas del primer trimestre de la alumna, análisis de conversación anterior.
- Cuaderno de refuerzo personalizado: cálculo/signos; divisibilidad/equivalencias; potencias; fracciones; problemas; patrones y tres simulacros.
- Solucionario correspondiente.
- Decimales añadidos por solicitud de la familia para el segundo trimestre. Los subtemas de decimales, tiempos, niveles, pesos, XP y arquitectura son una propuesta de producto, no exigencias verificadas del colegio; deben ser configurables. La especificación no exige reproducir interfaces de terceros ni certificar rúbricas oficiales.

**Resultado esperado:** una herramienta que la alumna pueda abrir cada día sin ayuda, que detecte por qué se equivoca, le enseñe a resolverlo, le exija demostrarlo con números nuevos y mida si realmente se vuelve más precisa y rápida.
