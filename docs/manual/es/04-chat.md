# Chat

Al abrir un agente llegas a su pantalla: la conversación con él, una barra con las estadísticas de la sesión y una cabecera con los accesos principales. Aquí le escribes, ves lo que hace (lo que lee, edita y ejecuta) y puedes seguir la conversación aunque cierres el navegador o reinicies el servidor, porque la conversación real la guarda el propio CLI del agente (ver [Sesiones](07-sesiones.md)).

![Pantalla de Reina con la lista de agentes, la cabecera, la barra de estadísticas y la conversación](img/chat-conversacion.jpg)

*Pantalla de Reina (orquestadora). De izquierda a derecha: la lista de agentes, la conversación y, arriba, la cabecera y la barra de estadísticas. Abajo está la caja de texto.*

## La cabecera

Arriba ves el nombre del agente, su rol, el proveedor, el modelo y su estado (por ejemplo **Inactivo**). A la derecha hay seis controles:

| Control | Para qué sirve |
|---|---|
| **Nueva conversación** | Empieza una conversación nueva con el agente (ver más abajo) |
| **Chat** / **Cambios** | Alterna entre la conversación y el explorador de cambios git de la carpeta del agente. **Cambios** muestra el número de archivos modificados. Ver [Explorador de cambios](11-explorador-de-cambios-git.md) |
| **Vista dividida** | Muestra los chats de varios agentes lado a lado (ver [Vista dividida](#vista-dividida) más abajo). Queda presionado mientras la vista está activa |
| Estrella | Fija o quita de los fijados al agente: los fijados se abren con **1** a **9** desde la paleta de comandos (hasta 9; ver [capítulo 1](01-primeros-pasos.md)) |
| **Terminal** | Abre una terminal en la carpeta del agente. Ver [Terminales](12-terminales.md) |
| **Ajustes** | Abre el panel de ajustes del agente. Ver [Agentes](03-agentes.md) |

La flecha a la izquierda del nombre vuelve a la colonia.

## La lista de agentes lateral

A la izquierda de la conversación hay una lista con todos tus agentes, agrupados por colonia. Sirve para saltar de uno a otro sin volver a la sección **Agentes**.

- El encabezado de cada colonia (y **Sin colonia**) pliega o despliega su grupo con un clic, o con Intro o Espacio. Los orquestadores salen primero en cada grupo. Un grupo plegado sigue mostrando el agente en el que estás, y un punto pulsante cuando alguno de sus agentes está trabajando. Los grupos plegados se recuerdan.
- Usa **Buscar un agente** para filtrar. Mientras buscas, todo grupo con coincidencias se ve abierto; al borrar la búsqueda vuelven los grupos que tenías plegados.
- Cada agente muestra su proveedor y cuánto hace que tuvo actividad, siempre en una línea (un nombre de modelo largo se recorta), así que todas las filas miden lo mismo y nunca se mueven cuando un agente cambia de estado.
- La línea bajo el nombre dice en qué está el agente, por este orden: las delegaciones que espera ("Delegó a Reviewer: revisa el diff", con "(en cola)" mientras el trabajador no empezó; "Delegó 3 tareas: Reviewer, Tester, Docs" si son varias); lo que hace en vivo (por ejemplo "Pensando…" o una herramienta en curso); "Terminó: …" con el principio de su respuesta si terminó mientras mirabas otra cosa; "Necesita atención" tras un error; si no, su descripción.
- El punto del avatar tiene una forma por estado: un disco miel que late mientras el agente trabaja, un rombo rojo si necesita atención, un anillo verde hueco si terminó y aún no lo viste, y ese anillo relleno de miel si su respuesta parece preguntarte algo (ver **Actividad** en el [capítulo 1](01-primeros-pasos.md)). Los lectores de pantalla también oyen el estado.
- Al pasar el cursor o enfocar una fila aparece una estrella en su esquina superior derecha que fija o quita de los fijados al agente (un agente fijado deja su estrella visible). La fila no cambia de alto. El encabezado de una colonia muestra una pequeña píldora con un punto y el número de agentes con algo sin leer (roja si alguno falló), plegado o no.
- El botón de la cabecera de la lista la contrae a una columna estrecha con solo las iniciales. Sigue agrupada por colonia: cada grupo empieza con un encabezado corto (las iniciales de la colonia, en su color, y cuántos agentes tiene; el nombre completo al pasar el mouse; un punto verde o rojo si alguno de sus agentes tiene algo sin leer) que lo pliega o despliega igual, y lo que pliegas ahí queda plegado también en la lista completa. Tu elección se recuerda.

## Vista dividida

Para seguir y contestar a varios agentes a la vez, presiona **Vista dividida** en la cabecera del chat. La dirección sigue siendo la del agente (`/agents/<id>`) y su chat pasa a ser el **panel activo**; lo que abras desde la lista lateral, la paleta de comandos, **Ctrl/⌘ .**, un aviso o el Tablero entra en la vista en lugar de reemplazarla.

- **Cómo se acomodan los paneles.** La vista es un mosaico de filas y columnas que siempre llena el área del chat. Los paneles lado a lado en una fila se reparten su ancho en partes iguales, los apilados en una columna se reparten su alto en partes iguales, y eso vale en cada nivel. No hay límite de cuántos agregas: cuando ya no caben a 360 x 320 px cada uno, el área se desplaza (con sus barras normales), y la rueda sobre una conversación desplaza solo esa conversación. Un solo panel siempre llena el área, aunque la ventana sea angosta. En una ventana del tamaño de un teléfono (760 px o menos) el botón no aparece y se ve el chat normal; tu mosaico se conserva.
- **Agregar un agente.** La cabecera de cada panel tiene **Agregar a la derecha** y **Agregar abajo**: abren una lista con esa dirección y ese panel ya elegidos. **Agregar agente**, a la derecha de la tira, la abre con **A la derecha** del panel activo. En la lista, **Dónde** (**A la derecha** o **Abajo**) y **Junto a** (cualquier panel, o **Toda la vista** para una columna o una fila de borde a borde) dicen dónde quedará el panel nuevo, y una frase abajo lo repite. Más abajo están todos tus agentes por colonia: **Agregar** lo pone en la vista, cierra la lista, vuelve activo el panel nuevo y te deja en su cuadro de texto; un agente que ya está en la vista dice **En la vista** y ofrece **Ir al panel**. Sin ningún panel, **Elegir un agente** agrega el primero. Todo funciona con el teclado.
- **La tira** sobre los paneles lista cada panel en orden de lectura (de izquierda a derecha y de arriba abajo) con su punto de estado y un estado corto (**Trabajando**, **Falló**, **Parece preguntarte algo**, **Terminó, sin leer**), así que uno que falla nunca queda fuera de vista. Haz clic en uno para volver activo su panel y desplazarte hasta él; uno punteado tiene menos de la mitad de su panel a la vista.
- **Abrir otro agente** desde la lista lateral, la paleta, **Ctrl/⌘ .**, un aviso o el Tablero: si ya tiene panel, ese panel pasa a ser el activo y el área se desplaza hasta él; si no, ocupa el lugar del panel activo y el mosaico no cambia de forma. El agente que estaba ahí solo sale de la vista, y su borrador se conserva.
- **Cada panel** tiene una cabecera de una línea con el avatar y su punto, el nombre, el estado, **Agregar a la derecha**, **Agregar abajo**, **Más acciones** y **Quitar de la vista**, y debajo el chat del agente con su propio cuadro de texto y su borrador. **Más acciones** tiene **Abrir a pantalla completa** e **Intercambiar con el panel de la izquierda**, **de la derecha**, **de arriba** o **de abajo** (cada uno dice qué agente está ahí y se desactiva en el borde de la vista): así reacomodas los paneles, sin que nada se vuelva a cargar. **Quitar de la vista** no pregunta nada (el agente y su borrador se quedan); los paneles de junto se reparten el espacio y el panel anterior pasa a ser el activo. El panel activo tiene un borde miel y la cabecera tintada. Lo que escribes siempre va al agente del panel donde escribes; hacer clic en un panel lo vuelve activo. En un panel angosto se ocultan el texto de estado y la pista de teclas (el punto sigue mostrando el estado).
- **Teclado.** Fuera de un campo de texto, **[** y **]** pasan al panel anterior o al siguiente en orden de lectura (también si tu distribución los escribe con AltGr), desplazan el área hasta él y dejan el foco en su conversación; **Enter** ahí entra a su cuadro de texto y **Esc** en el cuadro de texto regresa. **Tab** también sigue el orden de lectura. La hoja de atajos (**?**) los muestra.
- **Avisos.** Un panel con la mitad o más a la vista cuenta como visto: cuando su agente termina, no deja aviso. Uno desplazado fuera de la vista sigue juntando su aviso hasta que te desplazas hasta él.
- **Desactivarla.** Presiona otra vez **Vista dividida** (el primer control de la tira) o **Abrir a pantalla completa** en un panel: vuelves al chat normal de ese agente y el mosaico se queda para la próxima vez. Todo se guarda en este navegador.

## Enviar mensajes

1. Escribe en la caja "Escribe a *nombre*".
2. Pulsa **Enter** para enviar. **Shift+Enter** inserta un salto de línea.
3. Mientras el agente responde verás su trabajo en vivo y, abajo, el tiempo transcurrido.

Si el agente aún no ha hablado contigo, ves "Saluda a *nombre*" con una sugerencia: a un orquestador descríbele una meta, a un worker dale una tarea.

### Mensajes en cola

Mientras el agente trabaja, la caja cambia a "Encola un mensaje de seguimiento…". Si escribes, el mensaje espera y se envía cuando termine la respuesta actual. Bajo la caja aparece cuántos hay en cola.

### Detener

Mientras trabaja aparece el botón **Detener**, que corta el turno en curso.

> **Nota:** **Detener** no vacía la cola: los mensajes que ya estaban en cola se enviarán después. Para poner un mensaje delante de ellos, usa **Interrumpir y enviar**.

### Interrumpir y enviar

Mientras el agente trabaja y tienes algo escrito (o archivos adjuntos), aparece **Interrumpir y enviar** a la izquierda del botón de enviar (en un panel de la vista dividida, como un icono de rayo). Detiene el turno en curso, como **Detener**, y envía tu mensaje **antes** de todo lo que ya estaba en cola; esos mensajes siguen en su orden detrás de él. Lo que el agente estaba haciendo en ese momento se pierde: la herramienta que corría y la respuesta que llevaba a medias. Dentro del cuadro de texto el atajo es **Ctrl+Shift+Enter** (⌘+Shift+Enter en Mac); **Enter** sigue encolando. Cuando sale bien ves "Interrumpido. Tu mensaje va primero."; si el mensaje no se puede enviar, el texto y los archivos regresan al cuadro.

No está disponible mientras el agente hace una tarea delegada por un orquestador: el botón se ve atenuado y dice que la canceles desde su orquestador, porque detenerla la marcaría como fallida para el orquestador. Sí funciona sobre un turno que responde a Telegram o Slack: como con **Detener**, la persona de ese lado no recibe mensaje de error, y tu mensaje va primero.

### Borrador por agente

Lo que escribes y no envías se guarda en el navegador, por agente. Puedes cambiar de agente o recargar la página y el texto sigue ahí. Se borra al enviarlo.

## Adjuntar archivos e imágenes

Hay tres formas:

- **Pegar** con Ctrl+V (⌘V en Mac): sirve para una imagen o un archivo copiado.
- **Arrastrar** cualquier archivo sobre la caja de texto.
- El botón del **clip**, a la izquierda de la caja.

Cada adjunto aparece como vista previa (imágenes) o etiqueta (otros archivos), con una × para quitarlo. Límites: hasta 5 por mensaje y 20 MB cada uno.

Al enviar, los archivos se guardan en el buzón del agente y su mensaje lleva una nota con las rutas para que los abra con sus herramientas. En la conversación, las imágenes se ven como miniaturas y los demás archivos como una etiqueta que puedes pulsar para descargar.

## Lo que hace el agente: herramientas

Cuando el agente lee, edita o ejecuta algo, ves una fila plegable por cada llamada a herramienta, con su etiqueta (**Leer**, **Editar**, **Escribir**, **Shell**, **Delegar**...) y un resumen.

![Fila Editar con el cambio en rojo y verde y fila Shell con el comando npm test y su salida](img/chat-herramientas.jpg)

*Backend con las dos filas abiertas. **Editar** muestra la ruta y el cambio (rojo lo quitado, verde lo añadido). **Shell** muestra el comando `npm test` y su salida. Abajo, **Archivos modificados (1)**.*

A la derecha de cada fila ves metadatos: el número de líneas de salida, la duración y, si falló, una marca roja. En una herramienta en curso, el borde es de color miel y hay un cronómetro. Al abrir una fila:

- **Shell:** el comando completo (con **Copiar comando**) y la salida (con **Copiar salida**).
- **Editar:** la ruta y un diff de lo quitado y lo añadido.
- **Leer** y **Escribir:** la ruta y el contenido o la salida.

### Expandir y contraer

Cada fila se abre o se cierra con un clic. Para hacerlo con todas a la vez, usa el enlace **Expandir todas las herramientas** (que pasa a **Contraer todas las herramientas**) en la esquina inferior derecha, bajo la caja de texto.

### Vista normal y compacta

Bajo la caja de texto, junto a **Expandir todas las herramientas**, el selector **Normal / Compacto** cambia cómo se ven los pasos del agente. La elección se recuerda en este navegador y vale para el chat de todos los agentes (y para las transcripciones de la página **Sesiones**). **Normal** es la vista por defecto: una fila por paso, como se describe arriba.

En **Compacto** cada paso es una píldora pequeña con un icono gris, en la misma fila que el nombre del agente:

- El razonamiento, los comandos de shell, los archivos leídos, escritos o editados, las búsquedas, la web, las herramientas de `hive` (responder, enviar archivo, skill, silencio, delegar, equipo), los subagentes, el plan, el navegador y cualquier otra herramienta tienen cada uno su píldora con una etiqueta corta (el comando, el nombre del archivo, el agente...). Pasa el ratón o el foco por una píldora para ver el comando o la ruta completos.
- Haz clic en una píldora para abrir su detalle bajo la fila (el mismo comando, salida, botones de copiar y diff que en Normal); otro clic lo cierra. Puedes tener varias abiertas a la vez.
- Las respuestas anteriores se pliegan en una sola píldora resumen como `3 pasos · 1 herramienta · 4.9s`. Haz clic en ella para ver las píldoras de esa respuesta. La última respuesta muestra sus píldoras; mientras el agente trabaja, todas las respuestas guardadas se pliegan y la que se está escribiendo muestra las suyas.
- Un paso fallido tiene el borde rojo y dice `salida N` o `falló`. Una píldora resumen que esconde un paso fallido también se tiñe de rojo y dice cuántos fallaron.
- Una herramienta en curso conserva el borde miel, el contador y el punto que late.
- **Archivos modificados (N)** es una píldora con las líneas añadidas y quitadas; se ve aunque su respuesta esté plegada y abre la misma lista de archivos y cambios.
- **Expandir todas las herramientas** abre todas las píldoras y despliega todos los resúmenes; **Contraer todas las herramientas** las cierra y los pliega.

### Proceso de razonamiento

Si el agente expone su razonamiento, aparece una fila plegable **Proceso de razonamiento** antes de sus acciones. Ábrela para leerlo.

### Archivos modificados

Al final de cada respuesta, un bloque plegable **Archivos modificados (N)** lista los archivos que el agente escribió o editó, con las líneas añadidas (+N) y quitadas (-N). Despliega un archivo para ver sus cambios. Si un archivo lo escribió completo, aparece marcado como "nuevo".

> **Nota:** estos datos salen de lo que hizo el agente, no de git. Para ver el estado real del repositorio usa la pestaña **Cambios**.

## Delegaciones

Cuando un orquestador reparte trabajo, verás filas **Delegar** con el subagente y la tarea. Al abrirlas se ve la tarea completa y lo que respondió el worker.

![Conversación de Reina con filas Leer y Delegar abiertas y el botón Ir al final](img/chat-delegacion.jpg)

*Reina lee `src/cart.ts` y delega en Backend. En la fila **Delegar** se ven **Subagente**, **Tarea** y la respuesta del worker. Abajo, sobre el texto, el botón **Ir al final**.*

En el chat del worker, la tarea delegada aparece como "Tarea delegada por *nombre*" mientras corre, pero corre en su propia sesión y no ensucia su conversación directa. Más en [Orquestación y relaciones](05-orquestacion-y-relaciones.md).

## Tareas

Cuando el agente tiene algo en curso, una columna a la derecha de la conversación lo muestra, con lo que existe en todos los proveedores:

- **Delegadas**: las tareas que un orquestador repartió y siguen en cola o en curso, y las 3 últimas terminadas. Cada fila dice el worker, la tarea en una línea y su estado con icono y palabra (**En cola**, **Trabajando**, **Terminó**, **Falló** o **Cancelada**; una delegación interrumpida se muestra como fallida). La fila abre el chat de ese worker.
- **Tarea de *nombre***: en un worker, la tarea delegada que está atendiendo.
- **Plan**: la lista de pasos del propio agente, solo si escribió una (`TodoWrite` de Claude, `todowrite` de OpenCode). Una lista ya completa dice de cuándo es, para que no parezca vigente; un paso que quedó en curso en un turno que ya terminó se muestra en cola, no trabajando.

La columna muestra la lista completa, con su propio desplazamiento, y bajo el título una línea como "2 delegadas en curso · 3/7 hechas". **Ocultar** la pliega en una tira angosta en el borde derecho con un solo botón (dice lo que oculta y el número de delegaciones en curso); haz clic en él, o pulsa Enter, para volver a abrir la columna. Cuando el área del chat es demasiado angosta para que la conversación quepa cómoda a su lado (una ventana angosta, las barras laterales abiertas en una pantalla chica o un panel de la vista dividida), las tareas van en una franja entre la barra de estadísticas y la conversación: plegada es una sola línea, como "Tareas · 2 delegadas en curso · 3/7 hechas", y abierta muestra hasta 6 filas y se desplaza por dentro. Abierta o plegada es una sola elección para las dos, guardada por agente en este navegador; mientras no elijas, está abierta si hay algo en curso. En un panel de la vista dividida empieza plegada. Si no hay nada que mostrar (un agente nuevo, o Kiro y Cursor, que no tienen lista de pasos) no aparecen ni la columna ni la franja, y la conversación usa todo el ancho. Tampoco se muestran mientras lees una sesión antigua.

## Cada respuesta: el pie

Bajo cada respuesta ves una línea discreta con el modelo, los tokens de entrada y salida, el costo (con `≈` si es una estimación), el número de herramientas y la duración. Pasa el cursor por encima de los tokens o del costo para ver más detalle.

## La barra de recursos

La barra con los recursos del agente está oculta hasta que la actives: pulsa **Recursos** en la cabecera (en una cabecera angosta está en el menú de más acciones). La elección es por agente y se guarda en este navegador; vuelve a pulsarlo para ocultarla.

## La barra de estadísticas

Bajo la cabecera, una franja resume la sesión que estás viendo:

| Indicador | Qué significa |
|---|---|
| **contexto** | Porcentaje del contexto que ocupa la conversación |
| **tokens** | Total de tokens: entrada, salida y caché |
| **créditos** | Créditos consumidos (solo Kiro) |
| costo | Costo total en dólares, con `≈` si es estimado |
| **turnos** | Mensajes que has enviado |
| **llamadas a herramientas** | Cuántas veces el agente usó herramientas, con cuántas fallaron |
| **trabajando** | Tiempo de trabajo acumulado (sin contar pausas) |

Haz clic en la barra (o en la flecha de su extremo derecho) para desplegar el detalle: la **Mezcla de tokens**, los **Modelos** usados, las **Herramientas usadas** y los **Tokens por turno** de los últimos turnos.

## El medidor de contexto

Bajo la caja de texto, a la izquierda de la ayuda de teclas, una barra pequeña dice cuánto de la ventana de contexto ocupa la conversación: "62 % del contexto". Desde 70 % el texto añade **se acerca al límite**, y desde 90 % añade **casi lleno** en negritas con un icono de alerta, así que el estado se entiende sin distinguir los colores. Pasa el cursor por encima para ver los tokens usados de la ventana. En un agente de Claude cuyo ajuste **autocompact** es una cantidad de tokens, una marca delgada indica dónde Claude compactará la conversación. Con lector de pantalla, el cruce de 90 % se anuncia una vez por turno.

El medidor solo aparece cuando el proveedor informa el contexto (o se conoce su ventana), y no mientras lees una sesión antigua. Usa los mismos números que la barra de estadísticas, sin otra petición.

## Moverte por la conversación

- La vista se mantiene al final mientras llegan mensajes nuevos. Si subes para leer, deja de seguirlos y aparece el botón **Ir al final**: púlsalo para volver al fondo.
- En conversaciones largas, arriba aparece **Mostrar mensajes anteriores (N más)** para cargar lo más antiguo.

## Nueva conversación

1. Pulsa **Nueva conversación** en la cabecera. Está desactivado mientras el agente trabaja o si aún no tiene conversación.
2. Confirma con **Empezar nueva conversación**.

El agente empieza una sesión limpia. La anterior no se pierde: queda en la pestaña **Sesiones** de sus ajustes y puedes reanudarla cuando quieras.

> **Consejo:** si el indicador de **contexto** sube mucho, una conversación nueva suele ser más rápida y barata. El cuaderno del agente conserva lo importante entre conversaciones.

Siguiente: [Orquestación y relaciones](05-orquestacion-y-relaciones.md)
