# Spirit Zoo · PoE 2

Planificador de Spirit y evaluador de bestias domesticables (Tame Beast) para Path of Exile 2 1.0, pensado para builds de zoo companion (Huntress Spirit Walker).

## Qué hace

- **Calculadora de Spirit**: pool máximo (100 de campaña por defecto; el resto lo rellena la importación de PoB), reserva de cada bestia (`% del Spirit máximo`) y de skills, eficiencia de reserva (Idolatría, Easy Going, Trusted Kinship, incrementos a companions y a otras skills), límite de companions (1 por defecto; 2 con Trusted Kinship o Yriel's Fostering; ilimitado con Sylvan's Effigy) y estado de presupuesto (restante o te pasas por).
- **Evaluador de bestias**: 262 bestias con Damage% y Life% (poe2db 1.0), velocidad de movimiento (tags del monstruo en poe2db: `very_slow_movement` … `very_fast_movement`), ratio de stats por cada 1% de Spirit, coste real con tu build, mods que conserva el monstruo (hasta 4) y veredicto combinado sobre 10. Filtros combinables a la vez (De la guía, Cabe en mi build, Domesticables y velocidad de movimiento, con varias velocidades a la vez) más búsqueda por nombre o zona. **Domesticables** deja solo las bestias que se pueden domesticar con Tame Beast (243 de 262: variante con categoría Beast que no es un compañero invocado ni un jefe no domesticable); las 19 restantes llevan la marca «No domesticable» (12 compañeros invocados, Count Geonor y Skeleton Spriggan sin categoría Beast, y los jefes Vornas, the Fell Flame, Rakkar, the Frozen Talon y The Vermin Lord) o «Sin confirmar» (The Rabid King y The Rain Festival Beetle, pendientes de verificar en la wiki de poe2db) y se explican en su detalle. Cada bestia muestra **dónde aparece** (zona de campaña con acto y nivel, pisos de prueba, mapas y jefes).
- **Equipo actual**: al importar un build de Path of Building 2 se carga el equipo equipado (armas, armadura, joyas, runas e ídolos, Spirit de cada objeto, corruptos y mods) en un panel bajo la calculadora. Se guarda en `localStorage` junto al resto del estado.
- Persistencia en `localStorage`. Toda la lógica de cálculo (`src/lib/`) es TypeScript puro, reutilizable para una futura overlay con OCR.

## Desarrollo

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run typecheck
npm run build      # dist/
npm run preview
```

## Docker

```bash
docker compose up --build -d   # http://localhost:8086
```

La imagen es multi-stage: `node:24-alpine` compila y `nginx:1.29-alpine` sirve `dist/` con fallback de SPA.

## Despliegue en el homelab

Carpeta `~/poe-companion` en el homelab (192.168.1.138), puerto `8086`, expuesto como <https://poe.reximon.lab> mediante Nginx Proxy Manager con certificado autofirmado y registro DNS local en Pi-hole.

```bash
docker compose up -d --build
```

## CI/CD

- **CI**: GitHub Actions (`.github/workflows/ci.yml`) ejecuta `npm ci`, `npm run typecheck` y `npm run build` en cada push a `master` y en cada pull request; el resultado se ve en la pestaña Actions del repositorio.
- **CD**: en el homelab, el contenedor `poe-deployer` (`deploy/docker-compose.yml` + `scripts/deploy-watch.sh`) consulta `origin/master` cada 5 s; cuando hay un commit nuevo hace `git reset --hard`, `docker compose up -d --build --wait` y, si el build falla o el contenedor no queda sano, revierte al commit anterior. Logs: `docker logs -f poe-deployer`.

```bash
cd ~/poe-companion/deploy && docker compose up -d --build   # instalar/actualizar el deployer
```

## Datos

- Stats de bestias y costes de skills: [poe2db](https://poe2db.tw/) (parche 1.0).
- Domesticables (`tame` en `src/data/beasts.json`): variante del monstruo en poe2db con el tag `beast` y sin `IsSummoned` (compañeros invocados con skills o tótems). 243 de 262; quedan fuera los 12 invocados, las 2 variantes sin categoría Beast (Count Geonor humano y Skeleton Spriggan), los jefes que la lista de bestias únicas de poe2db marca como `untameable` (Vornas, the Fell Flame; Rakkar, the Frozen Talon; The Vermin Lord) y los que marca como pendientes de verificar (The Rabid King; The Rain Festival Beetle).
- Zonas de aparición (`src/data/beastSpawns.json`): tablas de área y jefes de poe2db (actos, interludio y waystones), campo Area de cada monstruo y `spawnLocation` de Path of Building 2 (`Spectres.lua`). 175 de 262 bestias tienen zona; el resto son compañeros invocados, jefes de liga o mobs de mapa aleatorio sin zona fija.
- Prioridades de mods y bestias de ejemplo: guía Companion Spirit Walker de Maxroll.
- Iconos oficiales de skills y de Tame Beast en `public/icons/`.
