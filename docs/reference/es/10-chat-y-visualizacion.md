# 10. Chat y formas de mostrar información

Este documento describe **qué se muestra** en la conversación con un agente, **de dónde sale** cada dato y **cómo se dibuja**. Archivos: `web/components/chat/Chat.tsx`, `ToolCall.tsx`, `StatsBar.tsx`, `web/components/agents/AgentSwitcher.tsx` y `web/lib/format.ts`.

## 10.1 Distribución de la pantalla del agente

`app/agents/[id]/page.tsx` (dentro de `app/agents/layout.tsx`) organiza dos columnas dentro del área principal, y un panel de ajustes que **flota encima**:

```
┌ barra lateral ┬ selector de agentes ┬ chat ─────────────────────────────────────┐
│ (navegación)  │ AgentSwitcher       │ cabecera + StatsBar     ┌ ajustes (flota) ┤
│ 220 px        │ 290 px (o 68 px)    │ transcripción           │ Configuration   │
│               │                     │ caja de texto           │ Sessions        │
└───────────────┴─────────────────────┴─────────────────────────┴─────────────────┘
```

- El panel de **ajustes** está oculto por defecto; el botón **Settings** de la cabecera lo muestra (un punto indica cambios sin guardar). Su estado se recuerda en `localStorage` (`hive-cfg-open`).
- El panel es `position: fixed` a la derecha: **no encoge el chat**, se dibuja encima con sombra. Mide 400 px por defecto. El botón de ampliar (junto a *Hide*) lo lleva a la **mitad de la pantalla** y de vuelta; también se arrastra su borde izquierdo (o doble clic para alternar). Mínimo 340 px, máximo ancho de pantalla − 80 px. El ancho se recuerda en `localStorage` (`hive-cfg-width`).
- La columna del chat (`Workspace`) se monta con `key={id}`: al cambiar de agente desde el selector se reinicia todo su estado local (borrador, pestaña, sesión en lectura). El selector y la rejilla de dos columnas vienen de `app/agents/layout.tsx`, por encima del segmento `[id]` (la página misma se vuelve a montar con cada agente), así que el selector sigue montado y conserva su posición de scroll y el texto de búsqueda; al llegar (o recargar) se desplaza lo justo para mostrar el agente actual.

### Vista dividida (`SplitView`)

Un modo del chat, no otra pantalla: la URL sigue siendo `/agents/<id>` y `<id>` es el **panel activo**. Archivos: `components/chat/SplitView.tsx`, `SplitPane.tsx`, `SplitStrip.tsx`, `SplitToggle.tsx`, `AgentPicker.tsx`, `lib/split.tsx` (estado) y `lib/splitRules.ts` (reglas puras, probadas por `server/scripts/test-web-split.ts`).

- **Estado.** `hive-am.split` = `{ v: 2, on: boolean, tree }` en `localStorage`. `tree` es el mosaico: una hoja `{ id }` es el panel de un agente, un contenedor `{ d: 'r' | 'c', c: [...] }` es una fila (hijos de izquierda a derecha) o una columna (de arriba abajo), o `null` sin paneles. `parseSplit` usa un árbol v2 válido (bien formado, sin agentes repetidos, profundidad hasta 32, y luego normalizado); si no, cuando hay un arreglo `ids` (el viejo `{ on, ids }`, o un v2 con el árbol corrupto), 0 ids es `null`, 1 una hoja y 2 o más **una fila con todos en el mismo orden**; cualquier otra cosa es `{ on: false, tree: null }`. Leer nunca escribe: el formato nuevo se guarda en el primer cambio, así que un valor viejo queda intacto hasta que se agrega, quita o intercambia un panel. No hay máximo de paneles. `SplitProvider` (en `Shell`, dentro de `AttentionProvider`) lo carga tras montar, lo cambia con `mutate(fn)` (una función que devuelve el mismo árbol no escribe nada) y lo sincroniza entre pestañas con el evento `storage`. Con menos de 760 px de ancho de ventana (`matchMedia`) el botón **Vista dividida** no aparece y un `on` guardado se ignora, sin borrarse.
- **Dónde se monta.** `app/agents/layout.tsx` muestra `<SplitView focusId={id}/>` en lugar de la página mientras el modo está activo: la página `[id]` se vuelve a montar con cada agente y el layout no, así que cambiar el panel activo nunca vuelve a montar los paneles. `AgentPage` no muestra nada hasta cargar el valor guardado (sin destello del chat normal ni historial pedido de más).
- **Reglas del árbol** (`lib/splitRules.ts`, todas puras y devuelven el mismo árbol cuando nada cambia). `normalize` mantiene las invariantes tras cada operación: un contenedor tiene 2 hijos o más, nunca un hijo con su misma dirección (se aplana) y cada agente aparece una vez. `insertBeside(tree, objetivo | null, 'right' | 'below', id)`: junto a una hoja, el nuevo va justo después de ella si su padre ya va en esa dirección y, si no, la hoja pasa a ser un contenedor `[objetivo, nuevo]`; `null` es toda la vista (se agrega al final si la raíz va en esa dirección y, si no, la raíz pasa a ser `[raíz, nuevo]`); con el árbol vacío el nuevo es la raíz. `removeLeaf` colapsa el contenedor que queda con un hijo; `replaceLeaf` y `swapLeaves` conservan la forma; `leaves` es el orden de lectura (en profundidad), el de la tira, `[`, `]` y Tab; `afterRemove` es la hoja anterior en ese orden o, si no hay, la siguiente; `neighbor(tree, id, lado)` es la hoja que toca ese lado con el tramo compartido más largo (en empate, la primera en orden de lectura).
- **Reparto.** Cada hijo de un contenedor recibe `1/n` de su espacio (`layout` da el rectángulo de cada hoja en fracciones); un contenedor anidado cuenta como un hijo. `minSize(tree, w, h)` es lo que necesita el árbol para que ningún panel quede debajo de `w` x `h`: una fila necesita `n` veces su hijo más ancho y una columna `n` veces el más alto (`fila(a, columna(b, fila(c, d)))` necesita 1440 x 640). El mínimo efectivo es `min(360, ancho del área)` x `min(320, alto del área)`, medido con un `ResizeObserver` sobre `.sp-panes` (solo vuelve a pintar cuando cambia uno de los dos números), así que un solo panel siempre llena un área angosta. `.sp-panes` se desplaza (`overflow: auto`, barras nativas); dentro, `.sp-canvas` mide el 100 % con ese `min-width` y `min-height`, y cada panel es `position: absolute` con `left`, `top`, `width` y `height` en porcentaje. Los separadores son sombras interiores (izquierda y arriba), no bordes, para que el reparto sea exacto. Sin animación de tamaño.
- **Sin remontar.** `SplitView` pinta una lista **plana** de `SplitPane`, con clave por id de agente en un orden fijo del DOM (por id), cada uno con su rectángulo como cuatro números; el árbol nunca se pinta como elementos anidados. Agregar, quitar, intercambiar, colapsar o aplanar solo cambia rectángulos, así que React conserva cada `Chat` con su scroll, borrador, foco y una respuesta que se está transmitiendo, y el `memo` de `SplitPane` se salta los paneles cuyo rectángulo no cambió. Como el orden del DOM no es el de lectura, `Tab` sigue `leaves(tree)` con un manejador de `keydown` en el documento (reglas puras `tabStop` y `tabGap`): dentro de los paneles, al entrar desde la tira en el primer panel y desde lo que sigue en el último (`Shift+Tab`), y desde el hilo de un panel enfocado con `[` o `]`; pasado cualquiera de los extremos sale de los paneles, sin trampa de foco. Cada panel lee su agente con `useAgent(id)`, así que un token de otro agente no vuelve a pintar ningún otro panel (sigue habiendo un solo WebSocket).
- **Montaje perezoso y visto.** Todos los paneles tienen su cabecera, pero su `Chat` se monta solo cuando un `IntersectionObserver` (raíz `.sp-panes`, `rootMargin: 100%`) lo encuentra a menos de un área de la zona visible; mientras, muestra un esqueleto y no pide nada. Una vez montado se queda hasta que el panel sale del árbol. Un segundo observador (`threshold: [0, .5, 1]`) marca un panel como **visto** cuando la mitad o más está dentro del área: solo esos van a `registerPanels`, así que los demás siguen juntando su aviso, y sus entradas de la tira van punteadas.
- **Mostrar un agente** (`focusAgent(tree, activoAnterior, destino)`, al cambiar el agente de la URL, cuando `ready` y el agente existe): si está en el árbol no se mueve nada (pasa a ser el activo y el área se desplaza hasta él con `scrollIntoView({ block: 'nearest', inline: 'nearest' })`, suave solo con `prefers-reduced-motion: no-preference`); si no está, ocupa el lugar del panel activo (la primera hoja si no hay activo, la raíz con el árbol vacío) y se anuncia `split.replaced` a lectores de pantalla. El agente reemplazado solo sale de la vista; su borrador sigue en `hive-am.draft.<id>`. La lista lateral, la paleta, `Ctrl/⌘ .`, los avisos y las tarjetas del Tablero son enlaces a `/agents/<id>`, así que todos pasan por aquí.
- **Panel.** Una cabecera de 36 px (`.sp-head`: avatar con `StatePip`, nombre con el texto completo en `title`, texto `status.running` o de `reasonOf`, y luego **Agregar a la derecha**, **Agregar abajo**, **Más acciones** y **Quitar**, todos con el nombre del agente y de al menos 24 x 24 px) sobre el `Chat` de siempre con `dense` (pista `chat.keysShort`, márgenes más estrechos, `Enter` en el hilo enfoca el compositor y `Esc` en el compositor enfoca el hilo) y `announce` solo en el panel activo. **Más acciones** es un `Menu` con **Abrir a pantalla completa** (apaga el modo y abre ese agente) e **Intercambiar con el panel de la izquierda / derecha / de arriba / de abajo** (`neighbor` y `swapLeaves`; cada uno desactivado en el borde y con el nombre del vecino; se anuncia con `split.moved` y el foco se queda en el botón del menú). Un panel angosto (`@container`, menos de 420 px) oculta el texto de estado y la pista de teclas (`.cmp-keys`) y acorta la barra del medidor a 56 px; uno bajo (menos de 400 px) limita el cuadro de texto a `min(200px, 28cqh)`. El hilo tiene `overscroll-behavior: contain`, así que la rueda en su tope no desplaza el área. El panel activo tiene un borde miel de 2 px dibujado con `::after`, la cabecera en `--honey-soft` y `aria-current="true"`. `focusin` o un clic en un panel (no en los botones de su cabecera ni en su menú) lo vuelve activo con `router.replace('/agents/<id>', { scroll: false })`.
- **Agregar.** Los botones de la cabecera abren `AgentPicker` (un `Modal`, título `split.addTitle`) con esa dirección y ese panel (el botón no lo activa antes); **Agregar agente** en la tira lo abre con **A la derecha** y el panel activo; **Elegir un agente** de la vista vacía lo abre sin nada que elegir (el primer agente es la raíz). El selector tiene **Dónde** (dos radios nativos: las flechas los cambian, una sola parada de Tab, el elegido con punto relleno y borde miel), **Junto a** (un `<select>` nativo con los paneles en orden de lectura y **Toda la vista** al final), una frase en una región `aria-live="polite"` que dice dónde quedará el panel, el buscador y todos los agentes por colonia como en la lista lateral (mismo `hive-am.switcher.folded`). **Agregar** agrega y cierra: el panel nuevo pasa a ser el activo, la URL lo sigue, el área se desplaza hasta él, su compositor toma el foco y se anuncia `split.added.*`. Un agente que ya está en la vista muestra **En la vista** e **Ir al panel**.
- **Quitar.** **Quitar** es `removeLeaf` sin confirmación (nada se borra); los hermanos se reparten el espacio, el activo pasa a `afterRemove` y el foco va a su botón **Quitar** (con el último panel, a **Elegir un agente**), y se anuncia `split.removed`.
- **Tira** (`.sp-strip`): el interruptor, una lista (`split.tabs`) de botones simples en orden de lectura, uno por panel con su punto y su estado (`aria-current` en el activo; uno con menos de la mitad visible va punteado y con el nombre `split.hidden`), que se acomoda en dos filas y luego se desplaza por dentro; un clic activa el panel y desplaza el área hasta él. Luego **Agregar agente**.
- **Teclas.** `[` y `]` (`panePrev`, `paneNext` en `lib/hotkeyRules.ts`) pasan al panel anterior o siguiente en orden de lectura, dando la vuelta, desplazan el área hasta él y dejan el foco en su hilo. La vista registra `{ count, move }` en `SplitProvider.panes`; el `useHotkeys` del Shell solo las reconoce con 2 paneles o más.
- **Carga y agentes borrados.** Mientras `!ready` cada hoja guardada muestra un esqueleto en su rectángulo exacto y no se poda nada. Ya con `ready`, las hojas de agentes que ya no existen se quitan (`removeLeaf`) y se anuncia `split.pruned` y se muestra como toast; si el agente de la URL no existe, se activa el primer panel. El borrador que quedó en `hive-am.draft.<id>` se queda ahí.
- Solo el agente activo se escribe en `hive-am.lastChat` y en los recientes.

### Selector de agentes (`AgentSwitcher`)

Se puede **contraer** con el botón de su cabecera (icono de panel): pasa de 290 px a 68 px y deja solo el **avatar con la inicial** de cada agente, agrupados por colonia. Cada grupo empieza con un encabezado compacto, un `<button>` con `aria-expanded` que muestra una flecha, las iniciales de la colonia (las primeras letras de sus dos primeras palabras, o sus dos primeras letras) sobre una barra de su color y el contador; su `aria-label` y su *tooltip* llevan el nombre completo y el contador. Pliega el grupo igual que el encabezado de la lista completa y comparte lo guardado (`hive-am.switcher.folded`), con las mismas reglas: orquestadores primero, un grupo plegado conserva el agente actual y muestra un punto pulsante cuando alguno de sus agentes está en marcha, y todo grupo con coincidencias está abierto mientras la búsqueda tiene texto. Al pasar el mouse, el *tooltip* muestra el nombre y el proveedor; el agente actual sigue resaltado y los que trabajan conservan su punto pulsante. Cambiar de agente no lo expande y la elección se recuerda (`hive-switcher-collapsed` en `localStorage`).

Lista lateral agrupada por colonia (en el orden de las colonias y luego "Sin colonia"; los grupos vacíos se ocultan), con búsqueda. Dentro de cada grupo los orquestadores van primero y después el resto en el orden en que llegan. El encabezado de cada grupo es un `<button>` con `aria-expanded` que lo pliega; los grupos plegados se recuerdan (`hive-am.switcher.folded`, los ids de colonia y `free`; los ids de colonias borradas se descartan en el siguiente cambio). Un grupo plegado conserva la fila del agente actual y muestra un punto pulsante cuando alguno de sus agentes está en marcha. Mientras la búsqueda tiene texto, todo grupo con coincidencias está abierto, sin tocar lo guardado. Sin ningún agente, la lista dice "Aún no hay agentes". El modo contraído (avatares) pliega los mismos grupos. Cada agente muestra:

| Elemento | Origen |
|---|---|
| Avatar hexagonal con su punto de estado: disco que pulsa si trabaja, rombo si hay error, anillo si terminó sin leer, anillo relleno de honey si parece preguntarte algo (`dotState`) | `status`, el aviso sin leer |
| Estrella en la esquina superior derecha, al pasar el cursor o enfocar (siempre visible si está fijado): fija o quita de los fijados al agente (`PinButton`, `aria-pressed`; `aria-disabled` con el tooltip `pin.full` si ya hay 9 fijados). Es hermana del enlace de la fila, con posición absoluta, así que la fila conserva su alto | `hive-am.pinned` |
| Nombre y etiqueta *Orchestrator* | `name`, `role` |
| Subtítulo | Si está en un turno: **actividad en vivo** (p. ej. "Running Shell ls -la", "Thinking…", "Writing a reply…", con prefijo "Delegated task ·" si es una delegación). Si no: su descripción, "Needs attention" si hay error, o "No description yet". |
| Línea inferior | Proveedor · modelo, y "hace cuánto" (o "N queued") |

## 10.2 Cómo llega la información al chat

El chat combina **dos fuentes**:

| Fuente | Qué es | Cuándo se usa |
|---|---|---|
| **Historial nativo** (`GET /api/agents/:id/history`) | La transcripción guardada por el CLI, normalizada | Siempre: es la verdad. Se carga al abrir y se **vuelve a leer** al terminar cada turno |
| **Turno en vivo** (`LiveTurn` en el store) | Lo que llega por WebSocket durante el turno | Solo mientras el agente trabaja |

Al terminar el turno, el estado en vivo se descarta y el historial recién leído ya contiene los mismos mensajes. Si abres la página a mitad de un turno, el store reconstruye el turno con los eventos acumulados (`GET /live`).

### Eco optimista del mensaje del usuario

Al enviar, el texto se muestra de inmediato (`pending`). Se oculta cuando el historial ya contiene un mensaje de usuario con ese mismo texto. Si el envío falla, se quita el eco, se restaura el texto en la caja y se muestra un aviso.

### Cómo se pliega un evento en vivo (`foldEvent`, `lib/store.tsx`)

| Evento | Efecto sobre `LiveTurn.blocks` |
|---|---|
| `text` / `thinking` | Se añade al último bloque del mismo tipo, o se crea uno nuevo |
| `tool` | Nuevo bloque `tool` con `startedAt = ahora` |
| `tool_result` | Completa el bloque `tool` con ese `id` (`output`, `error`) y calcula `durationMs = ahora − startedAt` |
| `usage` | Se **acumula** en `LiveTurn.usage` (tokens se suman; `credits` y `contextPct` toman el último valor); también `cost` y `model` |
| `error` | Guarda `LiveTurn.error` |

## 10.3 Transcripción

### Mensajes del usuario

Burbuja oscura alineada a la derecha, con el texto tal cual (respeta saltos de línea).

### Respuestas del asistente

Encabezado con avatar, nombre y "hace cuánto", seguido de **bloques** en orden:

| Bloque | Cómo se muestra |
|---|---|
| `text` | Markdown (`react-markdown` + `remark-gfm`: tablas, listas, código, enlaces). No se permite HTML crudo. Cada bloque de texto está memoizado y solo se vuelve a procesar si cambia su texto |
| `thinking` | Fila plegable **"Thought process"** (en vivo y siendo el último bloque: "Thinking…") con el razonamiento en cursiva |
| `tool` | Fila de herramienta (ver 10.4) |
| *(resumen)* | Al final de la respuesta, **"Files changed (N)"** (ver 10.4) |

#### Agrupación de respuestas (`coalesce`)

Claude guarda una entrada por cada llamada a herramienta. Para que el usuario vea **una sola respuesta**, los mensajes consecutivos del asistente se **fusionan** en uno: se concatenan los bloques, se suman tokens y costo, se conserva el último modelo y la hora de fin. La duración mostrada es `fin del último mensaje − hora del mensaje del usuario` anterior.

#### Pie de cada respuesta (`ReplyMeta`)

Una línea discreta con (solo lo que exista):

- **Modelo** (sin el prefijo `claude-` ni el sufijo de fecha).
- **Tokens:** `X in · Y out`, donde *in* = entrada + lectura de caché + escritura de caché. El detalle exacto aparece en el *tooltip*.
- **Créditos** (Kiro).
- **Costo** con `≈` si es una estimación (tooltip: "Estimated from list prices" / "Reported by the CLI").
- **N tools** (número de herramientas usadas).
- **Duración.**

### Turno en vivo

Mientras el agente trabaja se muestra, tras el historial:

- Si es una **delegación**: tarjeta "Delegated task from *X*" con el texto de la tarea y una nota de que corre en su propia sesión.
- Si es un mensaje del usuario que aún no aparece en el historial: su burbuja.
- La respuesta parcial (mismos bloques), tres puntos animados "Working" y una línea `LiveMeta` con **tiempo transcurrido** (se actualiza cada 0,5 s), herramientas usadas, tokens acumulados y % de contexto si el CLI lo informa.
- Si ocurre un error: banner rojo con el mensaje y botón **Dismiss**.

## 10.4 Herramientas (`ToolCall.tsx`)

Cada llamada a herramienta es una fila plegable `<details>`:

```
[icono] Etiqueta  resumen (mono)            [exit 1] [N líneas] [duración] [●] ›
```

- **Etiqueta y resumen** vienen de `describe(tool)`, que reconoce los nombres de los cuatro proveedores.
- **Metadatos a la derecha:** código de salida (solo Shell, si el resultado contiene `Exit code N`; rojo si ≠ 0), "failed" si hay error sin código, número de líneas de salida, duración y, si está en curso, un punto pulsante.
- **En curso:** borde miel y cronómetro vivo.
- **Error:** borde rojo.

### Tabla de reconocimiento (`describe`)

El nombre se normaliza a minúsculas sin símbolos (p. ej. `str_replace` → `strreplace`). Para herramientas MCP (`mcp__servidor__herramienta`) se usa el nombre de la herramienta.

| Etiqueta | Nombres reconocidos | Resumen en la fila | Contenido al abrir |
|---|---|---|---|
| **Shell** | `bash`, `shell`, `executebash`, `execute`, `run`, `runcommand`, `command` (o cualquier herramienta con `command` cuyo nombre contenga `bash`) | **El comando completo**, con `$` en miel, hasta 3 líneas (1 al abrir) | Bloque terminal con el comando y botón **Copy command**; descripción del agente; nombre real de la herramienta, directorio de trabajo, *timeout*, *background* (si existen); salida con **Copy output** |
| **Read** | `read`, `fsread`, `view`, `cat` | Ruta completa (con `~` si está bajo tu carpeta personal) | Ruta, `offset`, `limit` |
| **Write** | `write`, `fswrite`, `create`, `writefile` | Ruta · N líneas | Ruta y contenido (máx. 4000 caracteres) |
| **Edit** | `edit`, `strreplace`, `strreplaceeditor`, `patch`, `replace` | Ruta | Ruta y **diff** (líneas viejas en rojo con `−`, nuevas en verde con `+`) |
| **Edit** (varios) | `multiedit` con `edits[]` | Ruta · N changes | Un diff por cada cambio |
| **Grep / Glob / Search…** | `grep`, `glob`, `search`, `find`, `ls`, `list`, `codesearch` | Patrón, consulta o ruta | Todos los parámetros |
| **Web** | `webfetch`, `websearch`, `fetch`, `browser` | URL o consulta | Todos los parámetros |
| **Subagent** | `task`, `agent`, `subagent` | Descripción o tipo | Tipo, descripción y prompt (máx. 1500 caracteres) |
| **Plan** | `todowrite` con `todos[]` | "N/M done" | Lista de tareas con estado (hecha tachada, en curso resaltada) |
| **Delegate** | `mcp__hive__dispatch` | `agente — tarea` | Subagente y tarea completa |
| **Team roster** | otras herramientas de `hive` (`list_agents`) | — | — |
| *Otras* | cualquier otra | Primer parámetro | JSON de los parámetros |

**Salida** (todas): sección *Output* con el texto devuelto, recortado a 12 000 caracteres (con aviso "(truncated)"); alto máximo con scroll; "(no output)" si está vacía.

### Archivos modificados (`ChangedFiles`)

Al final de cada respuesta (también en vivo, mientras el agente trabaja) se muestra un bloque plegable **Files changed (N)** con un renglón por archivo que el agente escribió o editó (`changedFiles()` en `ToolCall.tsx`). Está abierto si son 5 archivos o menos.

- Cuenta solo llamadas **sin error** de escritura (`write`, `fswrite`, `create`, `writefile`) y edición (`edit`, `strreplace`, `strreplaceeditor`, `patch`, `replace`, `multiedit`); varias ediciones del mismo archivo se suman en un renglón.
- Cada renglón muestra la ruta, la marca *written* si el agente escribió el archivo completo, y `+N` / `−N` líneas añadidas y quitadas.
- Cada archivo se **despliega** para ver sus cambios: un bloque rojo/verde por edición (lo quitado y lo añadido) o, si fue una escritura completa, el contenido (máx. 6000 caracteres).
- Los datos salen de los parámetros de la herramienta, no de `git diff`: pueden diferir de lo que muestre el [explorador de cambios](13-explorador-de-cambios-git.md) y no traen líneas de contexto ni números de línea.

### Expandir y contraer

Junto a la caja de texto, el enlace **Expand all tools / Collapse all tools** abre o cierra todas las filas a la vez (contexto `ToolsOpen`); cada fila puede abrirse o cerrarse por separado después.

### Vista normal y compacta (`lib/chat/chatPrefs.ts`, `Pills.tsx`)

El selector **Normal / Compacto** (`.seg` con `aria-pressed`, en `.composer-meta` antes del enlace de expandir) fija una vista para todos los chats del navegador. Se guarda en `localStorage` con la clave `hive-am.chatView` (`'normal' | 'compact'`); un valor ausente o desconocido es `'normal'`. `useChatView()` lo lee con un store externo (`useSyncExternalStore`, instantánea de servidor `'normal'`), el mismo patrón que `lib/git/gitPrefs.ts`, así que no hay desajuste de hidratación. Lo leen `History` (que usa también la página **Sesiones**) y el turno en vivo.

- **Normal** pinta `Blocks` como antes.
- **Compacto** pinta cada respuesta con `PillReply` (`Chat.tsx`). `splitRuns` (`lib/chat/pills.ts`) parte los bloques en textos y tramos de pasos: el primer tramo va en la fila `.who` tras el nombre y la hora, los siguientes (pasos después de un texto) en su propia `.pillrow`. Cada paso es un `button.pill` con `aria-expanded`, `aria-controls` (si está abierto) y un `title` con el comando o la ruta completos; su detalle es un `.pill-detail` de ancho completo (`role="region"`) tras la fila, con el mismo `ToolDetail` que la tarjeta. Las etiquetas y tooltips salen de `describe()` (campos `pill` y `tip`).
- **Plegado**: toda respuesta del asistente salvo la última pinta primero una píldora resumen (`SummaryPill`, `summarize()`: pasos = razonamiento + herramientas, herramientas, la duración de la respuesta o, si falta, la suma de la de sus herramientas, sin las partes en cero) y esconde sus píldoras hasta que se pulsa. Mientras hay un turno en vivo (`History` recibe `live`), se pliegan todas las respuestas guardadas; el turno en vivo nunca se pliega. El estado de plegado y de apertura es local a cada respuesta.
- **Estados**: `err` si `tool.error` o un código de salida de shell distinto de 0 (`toolFailed`), con `salida N` / `falló` en rojo; un resumen que esconde un fallo recibe `err` y `N con error`. `running` conserva el borde miel, el contador de 500 ms (`useTick`) y el punto de ejecución.
- **Archivos modificados** es una píldora con los totales `+añadidas −quitadas` (`ChangedFiles compact`), cerrada por defecto y fuera del plegado.
- **Expandir todo / Contraer todo** (`ToolsOpen`) abre o cierra todas las píldoras (también las que llegan después) y despliega o pliega todos los resúmenes.
- Un clic en una píldora fuera del turno en vivo desancla la vista (ver 10.7), así que abrir un detalle más arriba no mueve lo que estás leyendo.

## 10.5 Barra y panel de estadísticas (`StatsBar.tsx`)

Debajo de la cabecera, una franja con el resumen de la sesión mostrada (la actual, o la que estés leyendo). Se calcula en el servidor (`GET …/stats`, ver [documento 8](08-sesiones-e-historial.md#86-estadísticas-de-sesión-statsts)) y se vuelve a pedir al terminar cada turno. Mientras hay un turno en curso, se **suman** sus números en vivo.

| Indicador | Significado |
|---|---|
| **Contexto** | % de contexto informado por el CLI (Kiro); si no, se calcula `último contexto / 200 000` (valor fijo en `StatsBar.tsx`, `CTX_WINDOW`) |
| **tokens** | Entrada + salida + caché leída + caché escrita (formato `1.2k`, `45.3k`, `1.25M`) |
| **credits** | Créditos (Kiro), si los hay |
| **costo** | Total en USD con `≈` si es estimado |
| **turns** | Mensajes de usuario |
| **tool calls** | Llamadas a herramientas, con "· N failed" si hubo errores |
| **working** | Tiempo de trabajo acumulado (suma de turnos) |

Al hacer clic se despliega un panel con:

1. **Token mix:** barra apilada (caché leída, caché escrita, entrada, salida) y leyenda con cifras; los tokens de razonamiento se indican aparte. Debajo, la lista de **modelos** usados con mensajes y tokens de salida.
2. **Tools used:** hasta 9 herramientas con barra proporcional, veces, errores y tiempo promedio.
3. **Tokens per turn:** mini gráfica de los últimos 40 turnos; el *tooltip* muestra el prompt, tokens, costo, herramientas y duración.

**Una sola petición, compartida.** Las estadísticas vienen de `useSessionStats(agent, session)` (`web/lib/hooks/useContextUsage.ts`), que guarda una caché a nivel de módulo con una entrada por agente y sesión (la sesión actual se identifica por su id, así que una conversación nueva no recibe los totales viejos): el último resultado y la petición en vuelo. Se pide de nuevo cuando `finished[agent.id]` cambió desde la última vez, o cuando nadie mostraba esa entrada (una página abierta otra vez la lee fresca); un componente que se monta mientras otra petición está en vuelo la espera. Así `StatsBar` (en la página) y el medidor de contexto (dentro de `Chat`) hacen **una** `GET …/stats` por agente y turno terminado.

### Franja de tareas (`TasksStrip.tsx`)

Montada **dentro de `Chat`**, para que también exista en un panel de la vista dividida (que solo renderiza `<Chat dense>`). `Chat` renderiza `.chat-body` (una fila) con `.chat-main` (la franja cuando la hay, `.thread-wrap`, la línea de estado y el `Composer`) y, cuando las tareas van a la derecha, la columna después. Dónde van lo decide `tasksPlacement(width, dense)`: `'side'` cuando `.chat-body` mide al menos `THREAD_MIN_PX + TASKS_SIDE_PX` (560 + 280 px) y no es un panel de la vista dividida; si no, `'band'`. `Chat` mide `.chat-body` con un `ResizeObserver` (el área, no la ventana: las barras laterales y la vista dividida ocupan parte); la columna vive dentro de la caja medida, así que mostrarla o plegarla nunca cambia la decisión, y un chat oculto (la pestaña de Cambios, ancho 0) conserva la última ubicación. Solo las tareas cambian de lugar: `.chat-main` mantiene el hilo y el compositor en la misma posición del árbol, así que el borrador, el foco y el botón de "lo último" (absoluto dentro de `.thread-wrap`) no se vuelven a montar. No está en el DOM cuando no hay nada que mostrar (la columna no existe y el hilo usa todo el ancho), y no se pinta al leer una sesión antigua. Las reglas son puras (`web/lib/chat/plan.ts`, `web/lib/chat/tasks.ts`, probadas en `server/scripts/test-web-chat.ts`):

- `latestPlan(blocks)`: el último bloque de herramienta llamado `todowrite` (en minúsculas: `TodoWrite` de Claude, `todowrite` de OpenCode) cuyo `input.todos` es un arreglo; los elementos que no son objetos se descartan y uno sin `status` conocido queda pendiente. `planOf(liveBlocks, msgs)` busca primero en el turno en vivo y luego en el historial cargado (con la hora de ese mensaje). Kiro y Cursor no tienen mapeo de lista de pasos, así que nunca tienen una.
- `tasksOf({ agentId, dispatches, live, plan, nameOf })`: las delegaciones (`openDelegations` por creación y luego las 3 últimas terminadas por `finished_at`; `interrupted` se muestra como fallida; las delegaciones a un agente que ya no existe se omiten, como en la línea de estado), la tarea que atiende cuando `live.source === 'dispatch'` (su orquestador es `live.from`, o si no el de la delegación que corre en este worker, `servedBy`, para una página abierta a media tarea) y las filas del plan. Un paso `in_progress` se muestra en cola cuando no corre ningún turno (una lista que un turno pasado dejó a medias no se está trabajando). `null` si no hay nada. `active` (algo en cola o en curso, o un plan sin terminar mientras corre un turno) decide si empieza abierta.
- `tasksSummary(tasks, t, ago)`: las partes de la línea plegada (delegaciones abiertas, la tarea que atiende, `hechas/total` y, para un plan terminado, de cuándo es).

En la franja el encabezado es un `<button aria-expanded aria-controls>` y la lista muestra hasta 6 filas (`max-height`) y se desplaza por dentro. En la columna (`side`, un `<aside>` de 280 px) la lista no tiene límite de filas y tiene su propio desplazamiento, cada fila apila estado, worker y tarea (la tarea en hasta dos líneas) y la cabecera tiene el título, el resumen y **Ocultar**; plegada es una tira de 44 px con un solo `<button aria-expanded=false>` cuya etiqueta lleva el resumen y una insignia con las delegaciones abiertas. Los dos botones son elementos distintos, así que tras plegar o abrir el foco pasa al que queda visible. La fila de una delegación es un enlace al chat del worker. Abierta o plegada se guarda por agente en `hive-am.tasks.<id>`, la misma elección para la franja y la columna (`null` mientras no se elija: abierta si `active`). Con `dense` empieza plegada y la elección es local al panel. `Chat` le pasa los campos del turno en vivo y el plan como valores estables (el plan se conserva mientras su contenido sea el mismo), así que un token en streaming no la vuelve a renderizar.

## 10.6 Caja de texto (`Composer`)

**Archivos e imágenes.** Pega una imagen o un archivo copiado con **Ctrl+V** (⌘V en Mac), suelta cualquier archivo sobre la caja o usa el botón del clip: cada uno aparece como vista previa (imágenes) o etiqueta (otros archivos) con una × (hasta 5 por mensaje, 20 MB cada uno; si el portapapeles también trae texto, se pega el texto). Al enviar, el servidor los guarda en el buzón del agente (la misma carpeta de los archivos que llegan por Telegram o Slack) y añade al mensaje una nota con sus rutas, para que el agente los abra con sus herramientas de archivos. Las imágenes se reconocen por sus bytes; cualquier otro archivo conserva su nombre (saneado) y nunca se ejecuta. La burbuja muestra las imágenes como miniaturas y los demás archivos como una etiqueta que descarga.

- Es un componente **aislado y memoizado** que guarda su propio texto: escribir no vuelve a renderizar el historial (en una prueba con 12 mensajes se midieron ≈2 ms por tecla en modo desarrollo).
- **Enter** envía; **Shift+Enter** inserta salto de línea; no envía durante composición IME. Crece automáticamente hasta 200 px.
- Mientras el agente trabaja, el marcador cambia a "Queue a follow-up…": el mensaje se **encola** (ver [documento 9](09-orquestacion-y-relaciones.md#94-cola-por-agente)); aparece el botón **Stop**.
- **Interrumpir y enviar** (reglas en `web/lib/chat/sendNow.ts`, probadas en `test-web-chat.ts`): `sendNowState({ running, source, hasInput, readOnly })` es `hidden` (en reposo, sin nada escrito o en solo lectura), `blocked` (el turno en vivo es delegado: el botón se queda, con `aria-disabled` y `chat.sendNowBlocked` como tooltip, y solo muestra ese motivo como toast) o `enabled`. Va a la izquierda de Enviar (solo icono con `dense`) y muestra un spinner mientras la petición está en curso. **Ctrl/⌘+Shift+Enter** en la caja hace lo mismo (se revisa antes que Shift+Enter, el salto de línea); con el agente en reposo es un envío normal. `submit(…, now)` manda `priority: 'now'`, pone la burbuja en espera **primero** en el outbox, muestra el toast `chat.sendNowDone` cuando se interrumpió un turno y, si falla (un 409 muestra `chat.sendNowBlocked`), devuelve el texto y los archivos a la caja, así que el borrador no se pierde.
- Al leer una sesión que no es la actual, la caja se reemplaza por un aviso de solo lectura, y la cabecera ofrece "Make this conversation current" (solo sesiones directas) y "Back to current".
- Debajo se muestra "N queued" si hay mensajes en cola.
- **Medidor de contexto** (`ContextMeter.tsx`, reglas en `web/lib/chat/contextMeter.ts`): en `.composer-meta`, a la izquierda de la ayuda de teclas. Icono, una barra de 88 × 6 px con contorno `1px solid var(--muted)` y el texto "62 % del contexto". `meterLevel(pct)`: debajo de 70 `ok` (relleno `--ink-2`), de 70 a menos de 90 `near` (relleno `--honey`, el texto añade "se acerca al límite"), 90 o más `full` (relleno `--err`, icono `TriangleAlert`, texto en negritas que añade "casi lleno"). El número se redondea **hacia abajo** (`meterPct`), así que 69.9 nunca dice 70 sin el estado. `meterMark(autocompact, contextWindow)` pone una marca de 2 px (tinta con un halo del fondo) cuando `autocompact` son solo dígitos y se conoce la ventana, limitada a 0..100. `role="meter"` con `aria-valuemin/max/now`, `aria-valuetext` y `aria-label`. Datos: `useContextUsage(agent, session, off)`, el `contextPct` del turno en vivo (seleccionado como número, así que solo vuelve a renderizar cuando cambia) o el de la sesión guardada; `null` sin porcentaje, y `off` al leer una sesión antigua (no se pide nada). `Chat` le pasa primitivos al `Composer` memoizado. El paso a `full` desde un nivel menor se anuncia una vez por turno por la región de estado del chat (`ctx.announce`), no al abrir un chat que ya lo superaba.
- **Borrador por agente:** lo que has escrito y no enviado se guarda en el navegador (`hive-am.draft.<agentId>`), así que cambiar de agente o recargar no lo pierde; se borra al enviar.

## 10.7 Comportamiento del scroll

La vista se mantiene anclada al final **mientras no te alejes**:

- Un `ResizeObserver` sobre el contenido **y sobre el propio hilo** mantiene el final a la vista mientras está anclado: cuando algo crece (markdown, herramientas, tablas) y cuando el hilo se encoge (un borrador más alto, cambiar el tamaño de la ventana, el panel de terminal).
- Todo lo que te sube **desancla**, por poco que sea: la rueda, arrastrar con el dedo, desplazarte hacia arriba o las teclas RePág / Flecha arriba / Inicio. Solo cuenta si hay algo que desplazar. Estar a 2 px o menos del final **reancla**; enviar un mensaje reancla. La antigua tolerancia de 40 px ya no existe: el ajuste de la maquetación que sigue al final de un turno se distingue de un scroll de la persona por la ausencia de un gesto reciente (700 ms), no por la distancia.
- Mientras está desanclado **y** con al menos 8 px de contenido fuera de vista aparece sobre la conversación un botón **Ir al final**; salta al fondo y reancla. Una conversación sin nada que desplazar nunca lo muestra.
- La conversación es una región `role="log"` con etiqueta: los mensajes nuevos se anuncian con cortesía a los lectores de pantalla (no palabra por palabra mientras un turno se transmite).
- No se usa `scroll-behavior: smooth` (provocaba que no llegara al final).

## 10.8 Estado vacío y avisos

- Sin conversación: tarjeta "Say hello to *nombre*" con un texto distinto para orquestador (describir una meta) y worker (dar una tarea).
- Los avisos transitorios usan *toasts* (`useToast`): los errores en rojo se anuncian como alertas (`role="alert"`) y duran más (7 s más lo que mida el texto, hasta 15 s); los demás duran 3,5 s más lo que mida el texto, hasta 8 s. Tienen botón de cierre, se pausan mientras el puntero está encima o tienen el foco, un aviso idéntico no se repite y se muestran como máximo 5 a la vez.
- Los errores de la API se muestran con el mensaje exacto del servidor.

## 10.9 Formato de números (`lib/format.ts`)

| Función | Reglas |
|---|---|
| `fmtTokens(n)` | `<1000` → entero; `≥1000` → `x.xxk`; `≥10 000` → `x.xk`; `≥1 000 000` → `x.xxM` |
| `fmtCost(c)` | `0` → `$0`; `<0.01` → `<$0.01`; `<1` → 3 decimales; resto 2 decimales |
| `fmtDur(ms)` | `<1 s` → `ms`; `<10 s` → 1 decimal; `<60 s` → segundos; luego `Xm Ys`; luego `Xh Ym` |
| `ago(ts)` (`lib/meta.ts`) | "just now", "N min ago", "N h ago", "N d ago", o fecha local |
