# Herbario — prototipo

Interfaz del sistema de co-creación botánica descrito en `../docs/`.
SvelteKit 3 + Svelte 5 + Bun. Persistencia en PostgreSQL y generación vía OpenCode Go.

## Requisitos

- Bun
- PostgreSQL 14+ con una base `herbario`

## Configuración

```bash
cd app
bun install
cp .env.example .env
```

Variables de `app/.env`:

| Variable | Requerida | Valor por defecto | Uso |
| --- | --- | --- | --- |
| `DATABASE_URL` | No | `postgresql://postgres:postgres@localhost:5432/herbario` | Conexión a PostgreSQL. |
| `OPENCODE_API_KEY` | Para generación real | — | Clave de OpenCode Go. Sin ella, `/api/llm` responde 503 y se usa el motor local. |
| `OPENCODE_MODEL` | No | `deepseek-v4.1-flash` | Modelo de chat. |
| `OPENCODE_BASE_URL` | No | `https://opencode.ai/zen/go/v1` | Endpoint compatible con OpenAI. |

`app/.env` no se versiona. El servidor busca `.env` en el directorio de ejecución y en `app/.env`.

## PostgreSQL

La app espera PostgreSQL en `localhost:5432` con la base `herbario`. El `DATABASE_URL` por defecto es:

```text
postgresql://postgres:postgres@localhost:5432/herbario
```

Si el servicio no está corriendo:

```bash
sudo systemctl enable --now postgresql
```

Crear la base una vez:

```bash
sudo -u postgres createdb herbario
```

Si tu instancia no acepta el usuario/clave `postgres`, ajustá `DATABASE_URL` en `.env` o definí la clave local:

```bash
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';"
```

Verificar la conexión:

```bash
pg_isready
psql "postgresql://postgres:postgres@localhost:5432/herbario" -c 'select 1'
```

El esquema se crea automáticamente en la primera conexión.

## Correr

```bash
bun run dev
```

Abre `http://localhost:5173`.

Para producción:

```bash
bun run build
bun run start
```

`bun run start` ejecuta `build/index.js` (adapter-node), no genera un sitio estático. Por defecto escucha en `http://localhost:3000`; el puerto se cambia con `PORT`.

## Verificar

```bash
bun run check   # svelte-check
bun test        # tests de Bun
bun run build
```

## Seguimiento ocular

- Requiere cámara y WebGL/WASM (Chrome o Edge). Fuera de `localhost` necesita HTTPS.
- MediaPipe se sirve desde `static/mediapipe/` (`/mediapipe/...`). Los binarios (~33 MB) se versionan para que la app funcione sin descargas extra.
- Calibración: 12 puntos × 3 clics. Validación: 5 puntos no usados en la calibración, con error medio ≤ 7% de la diagonal.
- El mapa de calor pondera cada muestra por el tiempo transcurrido y cada fijación por su duración; no usa el conteo bruto de muestras.
- El tiempo se mide por sub-áreas de la lámina (cabecera, mensaje, respuesta, detalles, candidatas, acciones, refine). Lo colapsado o fuera de pantalla no suma hasta que se ve.
- Los reportes se guardan en `data/gaze/` (ignorado por git).

## Persistencia

- Sesiones, ramas, nodos, cartas y glosario: PostgreSQL.
- Reportes oculares: JSON en `data/gaze/`.

## Qué está implementado

- Tres espacios: Herbario (Sesiones / Biblioteca), Invernadero, Sustrato.
- Navegación por ramas y nodos, sin hilo de mensajes; `[` y `]` recorren la rama.
- Barra de cultivo con aclaraciones contextuales y registro llano/divulgativo/experto.
- Generación vía OpenCode Go con fallback local; `Detener` conserva borrador y permite reanudar.
- La consulta original del usuario queda visible en la lámina y se incluye en la exportación y la búsqueda.
- Selección de planta: lámina comparativa de 3 candidatas con ilustración vectorial, encaje, cuidado, dificultad y seguridad con mascotas; `Elegir esta` crea la rama de especie y fija la ficha.
- Supuestos críticos bajo el composer; corregir marca la lámina como desactualizada.
- Inspector léxico con doble registro: reemplazo por variante ya generada y ámbito (hilo / especie / global).
- Cartas de hecho, supuesto, preferencia y artefacto; fijar, exportar, editar y descartar.
- Sustrato acotado a 3–6 cartas propias, con heredado resumido y contadores que abren la auditoría.
- Auditoría modal con pestañas, filtro, facetas y carga por tramos (vista de archivo).
- Buscador con facetas (`/`), scrubber temporal y Biblioteca de láminas fijadas.
- Estados vacío, generando, podado, error implícito, desactualizado y baja certeza.
- Responsive: tres columnas, panel deslizante y una columna con cajones.

## Caso de estrés

Abre `?estres=1` (o `http://localhost:5173/?estres=1`) para cargar 8 ramas, 200 láminas y 3.400 cartas. El Sustrato sigue mostrando 4 cartas; el árbol colapsa las ramas de más de 12 nodos salvo la activa.

Medición y análisis en `../docs/07-estres-scroll.md`.

## Atajos

`/` buscar · `[` `]` nodo anterior/siguiente · `Esc` cerrar · `Ctrl+.` detener.

## Límites conocidos

- Sin `OPENCODE_API_KEY`, la generación usa el motor local de respaldo.
- Las ternas de selección son conjuntos locales activados por palabras clave (poca luz, sol, flor, mascotas); no hay catálogo externo ni navegación.
- Conflicto entre preferencias: se muestra el aviso, no hay resolución automática.
- No se probó en dispositivo móvil real; el layout responsive está definido por CSS.
