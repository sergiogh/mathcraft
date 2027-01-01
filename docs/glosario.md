# Glosario y guía de estilo (texto visible)

Fuente: especificación original (`docs/reference/original-spec-es.md`) y el vocabulario de Matemáticas de 1.º ESO / PAI. Todo el texto que ve el estudiante o el tutor está en español de España. El código, los comentarios, los logs y la documentación técnica siguen en inglés.

## Reglas de estilo

- Al estudiante se le habla de **tú**, en frases cortas, sin tono infantil ni condescendiente. Ejemplos: «Calcula.», «Escribe el resultado como fracción irreducible.», «¡Correcto!», «Casi. Revisa el signo.».
- Al tutor se le habla de **tú**, con un tono neutro y directo.
- Decimales con **coma** (2,35). Fracciones `a/b` en el texto plano. El signo menos es «−» (U+2212), igual que ahora.
- Unidades: `€` detrás del número con espacio (`5,15 €`), `m`, `L`, `kg`, `min`, `s`, `h`.
- Curso: «1.º ESO». Mayúscula solo al inicio de frase y en nombres propios. Abreviaturas: **m.c.d.** y **m.c.m.**, o «MCD» y «MCM» en títulos cortos (como en la especificación).
- Verbos de botones en imperativo: Comprobar, Siguiente, Pista, Ver solución, Empezar misión, Reanudar, Entregar examen, Marcar para revisar, Guardar, Cancelar, Asignar, Vista previa, Editar, Eliminar.
- Concordancia de género y número en los generadores, por ejemplo `plural(n, "caramelo", "caramelos")` y «la mitad / el doble».
- Las preguntas abiertas usan los dos signos: «¿…?».
- **Notación del colegio:** multiplicación con «·» y división con «:» (`3 · 4`, `72 : 8`), nunca × ni ÷. En el texto, «multiplicación» y «división» se escriben con palabras. La guarda `tests/unit/spanish.test.ts` lo comprueba.
- Soluciones paso a paso al estilo del solucionario: una operación por línea con «→ por qué», y la última línea «Resultado: …». Tras un error, una línea «Ojo: …» con el fallo típico.

## Navegación y pantallas

| Inglés (antes) | Español |
|---|---|
| Today | Hoy |
| Train | Entrenar |
| Challenges | Retos |
| Group | Grupo / Mi grupo |
| Progress | Progreso |
| Profile | Perfil |
| Mission (normal / short / intensive) | Misión (normal / corta / intensiva) |
| Start mission | Empezar misión |
| Continue / Resume | Continuar / Reanudar |
| Mistakes lab | Laboratorio de errores |
| Review | Repaso |
| Mental calculation | Cálculo mental |
| Sprint | Sprint |
| Weekly challenges | Retos semanales |
| Exam practice / Practice exam | Simulacros / Simulacro |
| Past papers | Simulacros anteriores |
| Family board | Clasificación familiar |
| Personal best | Mejor marca |
| Streak / streak shield | Racha / comodín de racha |
| Hint | Pista |
| Worked solution | Solución paso a paso |
| Check | Comprobar |
| Next | Siguiente |
| Submit exam | Entregar examen |
| Flag for later / Unflag | Marcar para revisar / Quitar marca |
| Scratchpad | Borrador |
| Result | Resultado |
| Guardian | Tutor |
| Guardian console | Consola del tutor |
| Family | Familia |
| Tests | Exámenes |
| Assignments | Tareas |
| Settings | Ajustes |
| Practice (guardian) | Practicar |
| Guardian practice | Práctica del tutor |
| Report | Informe |
| Notes | Notas |
| Setup link | Enlace de acceso |
| Sign in / Sign out | Iniciar sesión / Cerrar sesión |
| Password | Contraseña |

## Unidades e islas

| ID | Unidad | Isla |
|---|---|---|
| NAT | Números naturales | Puerto de los Números |
| INT | Números enteros | Arrecife Bajo Cero |
| ORD | Jerarquía de operaciones | Faro del Orden |
| DIV | Divisibilidad | Bosque de los Factores |
| POW | Potencias y raíces | Picos de las Potencias |
| FRA | Fracciones | Cascadas de las Fracciones |
| DEC | Números decimales | Delta Decimal |
| PAT | Patrones y secuencias | Acantilados de los Patrones |
| APP | Resolución de problemas | Villa del Mercado |
| COM | Razonamiento y comunicación | Cresta del Razonamiento |

## Habilidades

| ID | Nombre |
|---|---|
| NAT.tables | Tablas del 2 al 12 |
| NAT.mental | Suma y resta mental |
| NAT.decompose | Descomposición de números |
| NAT.mul | Multiplicación |
| NAT.divide | División exacta |
| NAT.remainder | División larga con resto |
| NAT.estimate | Estimación y comprobación inversa |
| INT.order | Recta numérica y orden |
| INT.opposite | Opuestos |
| INT.add | Suma de enteros |
| INT.sub | Resta de enteros |
| INT.dblneg | Doble signo negativo |
| INT.mul | Producto de enteros |
| INT.div | Cociente de enteros |
| INT.mixed | Operaciones combinadas con enteros |
| POW.repeated | Potencia como producto repetido |
| POW.value | Notación y valor de una potencia |
| POW.samebase | Misma base: producto y cociente |
| POW.nested | Potencia de una potencia |
| POW.sign | Base negativa y signo exterior |
| POW.root | Cuadrados y raíces exactas |
| ORD.paren | Primero los paréntesis |
| ORD.powers | Potencias en expresiones |
| ORD.chain | Multiplicaciones y divisiones de izquierda a derecha |
| ORD.addsub | + y − de izquierda a derecha |
| ORD.tree | Árboles de expresión |
| DIV.multiples | Múltiplos y divisores |
| DIV.rules | Criterios de divisibilidad (2, 3, 5, 9, 10) |
| DIV.primes | Números primos |
| DIV.factor | Descomposición en factores primos |
| DIV.gcd2 | m.c.d. de dos números |
| DIV.gcd3 | m.c.d. de tres números |
| DIV.lcm2 | m.c.m. de dos números |
| DIV.lcm3 | m.c.m. de tres números |
| DIV.choose | ¿m.c.d. o m.c.m.? |
| FRA.parts | Parte de un todo |
| FRA.equiv | Fracciones equivalentes |
| FRA.reduce | Simplificación de fracciones |
| FRA.compare | Comparación de fracciones |
| FRA.addsame | Suma y resta con igual denominador |
| FRA.add | Suma con distinto denominador |
| FRA.sub | Resta con distinto denominador |
| FRA.mul | Producto de fracciones |
| FRA.div | Cociente de fracciones |
| FRA.pow | Potencia de una fracción |
| FRA.mixed | Operaciones combinadas con fracciones |
| FRA.quantity | Fracción de una cantidad |
| DEC.place | Valor posicional: décimas, centésimas, milésimas |
| DEC.zero | Ceros a la derecha |
| DEC.order | Comparar y ordenar decimales |
| DEC.line | Decimales en la recta numérica |
| DEC.round | Redondeo de decimales |
| DEC.estimate | Estimación con decimales |
| DEC.add | Suma de decimales |
| DEC.sub | Resta de decimales |
| DEC.scale | Multiplicar y dividir por 10, 100, 1000 |
| DEC.mul | Producto de decimales |
| DEC.divint | División de un decimal entre un entero |
| DEC.divdec | División entre un decimal |
| DEC.mixed | Operaciones combinadas con decimales |
| DEC.convert | De decimal a fracción irreducible |
| DEC.fromfrac | De fracción a decimal |
| DEC.money | Dinero y medidas |
| PAT.table | Tablas de patrones |
| PAT.linear | Secuencias lineales |
| PAT.quadratic | Secuencias cuadráticas sencillas |
| PAT.rule | Regla con n |
| PAT.predict | Predecir términos |
| PAT.inverse | ¿Qué figura da este valor? |
| PAT.possible | ¿Posible o imposible? Justifícalo |
| APP.data | Elegir los datos útiles |
| APP.operation | Elegir la operación |
| APP.units | Unidades |
| APP.estimate | Estimar resultados |
| APP.multistep | Problemas de varios pasos |
| APP.sharing | Repartos y coincidencias |
| APP.prices | Precios y medidas |
| COM.steps | Razonamiento paso a paso |
| COM.equality | Igualdades válidas |
| COM.error | Encontrar el primer error |
| COM.rule | Explicar una regla |
| COM.validate | Comprobar un resultado |

## Términos matemáticos

| Inglés | Español |
|---|---|
| whole number / integer | número natural / número entero |
| decimal number | número decimal |
| irreducible fraction | fracción irreducible |
| numerator / denominator | numerador / denominador |
| common denominator | denominador común |
| equivalent fraction | fracción equivalente |
| simplify | simplificar |
| quotient / remainder / divisor / dividend | cociente / resto / divisor / dividendo |
| product / sum / difference | producto / suma / diferencia |
| base / exponent / power / square root | base / exponente / potencia / raíz cuadrada |
| prime factorization | descomposición en factores primos |
| GCD / LCM | m.c.d. / m.c.m. |
| multiple / divisor | múltiplo / divisor |
| units / tenths / hundredths / thousandths | unidades / décimas / centésimas / milésimas |
| round to the nearest tenth | redondea a las décimas |
| number line | recta numérica |
| opposite | opuesto |
| order of operations | jerarquía de operaciones |
| brackets | paréntesis |
| expression tree | árbol de expresión |
| sequence / term / rule | secuencia / término / regla |
| figure (pattern) | figura |
| estimate | estimación / estimar |
| check (verify) | comprobación / comprobar |
| true / false | verdadero / falso |
| yes / no | sí / no |

## Criterios (PAI, orientativos)

| Letra | Nombre |
|---|---|
| A | Conocimiento y comprensión |
| B | Investigación de patrones |
| C | Comunicación |
| D | Aplicación en contextos de la vida real |

Formas cortas en selectores: «A · Conocimiento», «B · Patrones», «C · Comunicación», «D · Aplicación».

## Simulacros (nombres)

| ID | Nombre |
|---|---|
| diagnostic15 | Diagnóstico rápido |
| unit_NAT … unit_POW | Control de números naturales, Control de números enteros, Control de divisibilidad, Control de potencias, Control de fracciones, Control de decimales |
| term45 | Examen trimestral |
| intensive45 | Simulacro trimestral intensivo |

## Gamificación

- **Rangos:** Grumete (1), Navegante (5), Timonel (10), Comandante (20), Almirante de los Números (40).
- **Logros:**

| Logro | Condición |
|---|---|
| Cazafracciones | 10 aciertos independientes en fracciones en al menos dos días |
| Doble comprobación | 5 problemas resueltos con comprobación correcta |
| Remontada | 3 conceptos recuperados tras un error |
| Sprint constante | 20 aciertos en un sprint con al menos un 90 % de precisión |
| Rayo | ganar una carrera de puntos contra alguien de tu grupo |
| Piloto | terminar 5 carreras de puntos, ganes o no |
| Rapidez con seguridad | mediana un 15 % más rápida en una habilidad, manteniendo ≥ 90 % de precisión |

- **Retos sprint:**
  - Tablas del 2 al 12
  - Suma mental
  - Suma y resta de enteros
  - Fracciones equivalentes
  - Decimales por 10, 100 y 1000
  - Cuadrados

- **Grupo:** una clase, una familia o un grupo de amistades. Cada estudiante está en un solo grupo; cada grupo tiene uno o más tutores.
- **Toque / carrera de puntos:** un estudiante da un toque a alguien de su grupo; si acepta, empieza una carrera de 24 h y gana quien sume más XP practicando (+10 XP; empate +5 cada uno). «Dar un toque», «¡Acepto la carrera!», «Ahora no», «Revancha».

## Lecciones (títulos)

| Lección | Título |
|---|---|
| CON_FRAC_ADD_DEN | Las fracciones necesitan partes iguales |
| CON_FRAC_DIV_INVERSE | Dividir entre una fracción |
| CON_FRAC_NOT_REDUCED | Simplifica hasta el final |
| CON_POWER_MULT | Una potencia es una multiplicación repetida |
| CON_POWER_QUOTIENT | Dividir potencias |
| CON_POWER_NESTED | Potencia de una potencia |
| CON_SIGN | Cuidado con los signos |
| CON_PRECEDENCE | Jerarquía de operaciones |
| CON_DEC_ALIGN | Alinea las comas |
| CON_DEC_COMPARE | Más cifras no es más grande |
| CON_DEC_SCALE | ¿Hacia dónde va la coma? |
| CON_DEC_ROUND | Redondear |
| CON_GCD_LCM_SWAP | ¿m.c.d. o m.c.m.? |
| CON_REMAINDER | El resto es menor que el divisor |
| READ_WRONG_DATA | Elige los datos correctos |
| READ_WRONG_OPERATION | ¿Qué operación? |
| CAL_ARITHMETIC | Revisa el cálculo |
| COM_MISSING_STEP | No te pares antes de tiempo |
| COM_UNIT | Las unidades importan |
| UNKNOWN | Vamos paso a paso |
