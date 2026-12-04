# Contexto y Manual del Proyecto — Conquesta de Catalunya (947 municipis)

## 1. Descripción general
Aplicación web interactiva en **React + TypeScript + Vite** sobre un mapa TopoJSON de los **947 municipios de Catalunya** (`data/catalunya.topo.json`), con soporte bilingüe (`ca` / `es`).
Incluye modo libre de juego (`FreeModeScreen.tsx`) y modo simulación automática por episodios de 3 batallas (`SimulationScreen.tsx`).

- **Repo remoto**: `https://github.com/rogerrejota1/conquestcat.git` (rama `main`)
- **Comandos principales**:
  - `npm run build` → `tsc --noEmit && vite build`
  - `npx vite --host 192.168.1.128 --port 5173` → servidor de desarrollo

---

## 2. Estructura de archivos clave

### `src/game/` (Lógica de juego y estado)
- **`src/game/engine.ts`**: Motor `ConquestEngine`.
  - Gestiona facciones (`factions`), propiedad de municipios (`ownerOf`), fronteras (`frontier`), cálculo de multiplicadores (`multiplierOf`), tiradas de dados y desempates (`battle()`), absorción/conquista (`conquerTerritory()`, `absorb()`), selección aleatoria (`pickSimulationBattle()`), serialización (`serializeState()`, `restoreState()`) y re-semillado (`reseed()`).
  - **Regla de desempate**: Si `aFinal === dFinal`, se lanza 1 dado extra por bando en bucle hasta desempatar, sumando cada dado al total.
- **`src/game/simulationStorage.ts`**: Persistencia en `localStorage` (`readSimulationGames`, `readSimulationGame`, `writeSimulationGame`, `parseSimulationBackup`).

### `src/components/` (Interfaz)
- **`src/components/SimulationScreen.tsx`**: Pantalla principal del modo simulación.
  - Controla el flujo por episodios (`EPISODI X`, 3 batallas por episodio).
  - Bucle `startLoop()`:
    1. Aviso de batalla (`turnIntroVisible`, `1500 ms`).
    2. Sorteo de atacante (`phase = 'select'`, 24 pasos con desaceleración).
    3. Sorteo de defensor (`phase = 'target'`, 12 pasos con desaceleración).
    4. Tirada de dados simultánea (`phase = 'roll'`).
    5. Fusión/invasión territorial (`phase = 'merge'`), actualización de `log`, `battles` y guardado (`saveSnapshot`).
  - Al continuar/importar (`introAction === 'continue'`), restaura el snapshot y llama a `engineRef.current.reseed()` para que las selecciones sean aleatorias.
- **`src/components/SimBattleHud.tsx`**: HUD de duelo unificado para `select`, `target`, `roll` y `merge`.
  - Títulos dinámicos: `Sorteig atacant` / `Sorteig defensor` / `Tirada de daus`.
  - Muestra los dados de ambos bandos simultáneamente y compara cada pareja (`high` verde, `tie` amarillo, `low` rojo).
- **`src/components/BattleModal.tsx`**: Exporta el componente `Die` (con soporte `outcome?: 'high' | 'tie' | 'low'`).
- **`src/components/MapView.tsx`**: Renderizado SVG del mapa, zoom/encuadre (`focus`, `fitRequest`), colores (`colorOf`), ondas de conquista (`isConquestWave`) y flechas de fusión.
- **`src/components/FreeModeScreen.tsx`**: Modo de juego manual.

### `src/styles.css`
- Estilos globales, responsive móvil y animaciones:
  - `.sim-intro-title-turn`: Badge `EPISODI X` de la pantalla de inicio.
  - `.sim-shell .map-stage::before`: Fondo difuminado de la Senyera tras el mapa.
  - `.sim-hud-duel`, `.sim-hud-side`, `.sim-hud-side-head strong`: Diseño del HUD de duelo.
  - `.die.die-high`, `.die.die-tie`, `.die.die-low`: Colores de comparación de dados.
  - `.sim-mobile-recap` y `@keyframes recapFadeIn`: Panel superior de las 3 últimas batallas.
