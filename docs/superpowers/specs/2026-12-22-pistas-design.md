# Pistas graduadas — diseño

## Intención

La alumna se frustra y no pide ayuda. Hoy casi cada ejercicio tiene **una sola pista** (una regla general). Además, abrirla quita el crédito de dominio, y un aviso lo anuncia antes de abrirla. El paso a paso (`workedSolution`) ya existe, pero solo aparece cuando la pregunta está cerrada.

Objetivo: una escalera de pistas que se abre peldaño a peldaño, de la orientación al paso a paso, **sin revelar el resultado**. Pedir orientación no debe dar miedo.

## Objetivos / no objetivos / anti-objetivos

- **Sí:** todas las familias y las preguntas personalizadas tienen escalera sin reescribir generadores. Se abre en orden. La primera pista es gratis y el coste aumenta poco a poco.
- **No:** escribir a mano pistas nuevas por familia. No hay pistas en diagnóstico, examen ni sprint (sigue igual).
- **Anti:** la escalera revela el resultado final. O la ayuda infla el dominio y el motor adaptativo deja de ver las lagunas.

## Enfoques considerados

- **A. Escalera derivada (elegida):** las pistas actuales y luego las líneas del `workedSolution` enmascaradas. Es barata y cubre todo hoy.
- B. Escaleras escritas a mano por familia. Dan más calidad, pero son unas 15 familias de trabajo. Queda para después, en las familias con más fallos.
- C. Híbrido A+B. Es la evolución natural de A.

Penalización elegida por el propietario: **A, escalonada**.

## Diseño

**Escalera (`hintLadder(ex)`, función pura en `src/engine/hints.ts`):**
- Peldaños 1..h son `ex.hints` (estrategia), con la etiqueta "Pista".
- Después van las líneas de `workedSolution`, con la etiqueta "Paso k de n". Se excluyen `Resultado: …` y `Comprobación: …`.
- **Máscara:** en cada línea, la parte de cálculo (antes de `→`) cambia el lado derecho del último `=`/`≈` por `?` en dos casos: si coincide con el resultado (o con un trozo de él separado por `=`), y siempre en la última línea de cálculo. Si la línea entera es el resultado, se convierte en `?`. El "por qué" (`→ …`) se mantiene.
- Ejemplo: `18 − 3 = 15 → resta lo que faltaba` se convierte en `18 − 3 = ? → resta lo que faltaba`.

**Coste (`hintCost`, en el mismo fichero):**
- El peldaño 1 es gratis. Los peldaños de pago son los abiertos menos 1.
- **XP** (correcta al primer intento): base − 3 por peldaño de pago, con un mínimo de 2. Sin peldaños de pago, el XP es completo y hay bonus de recuperación.
- **Dominio:** se pierde solo si los peldaños de pago abiertos superan la mitad de los peldaños de pago que hay. Es decir, `independent = primer intento && no repetido && 2·pagados ≤ totalPagados`.

**Servidor:**
- `hint()` sirve el peldaño desde `hintLadder(private_json)`.
- La respuesta es `{ hint, kind, label, hintIndex, total, next: { xpCost, losesMastery } | null }`.
- `hintCount` del item se calcula desde la escalera al servirlo, así que los ejercicios ya guardados también la tienen.
- `submitAttempt` usa `hintCost` para `independent` y para el XP.
- El índice máximo de zod pasa de 10 a 40.

**Interfaz (Player):**
- Desaparece el aviso previo.
- La lista de peldaños abiertos muestra su etiqueta.
- El botón dice "Pista (gratis)" y luego "Siguiente paso (−3 XP)".
- Una nota aparece solo antes del peldaño que quitaría el dominio: "Con este paso, la pregunta cuenta como práctica".

## Tests

- Unitarios de la máscara y del coste.
- Una propiedad sobre todas las familias y semillas: ningún peldaño contiene `= <resultado>` ni el resultado como línea.
- Integración: orden, primera pista gratis con XP completo e `independent`, y pérdida de dominio por encima de la mitad.
- e2e del flujo de pistas existente, actualizado.

## A decidir por el constructor

- Los textos exactos de la interfaz, el aspecto de la lista y la entrada en `docs/decisions.md`.
