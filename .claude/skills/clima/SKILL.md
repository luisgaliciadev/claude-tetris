---
name: clima
description: Obtiene el clima actual y el pronóstico de la ciudad del usuario (por defecto Palencia, España) o de una ciudad indicada, usando wttr.in. Úsala cuando el usuario pregunte por el clima, el tiempo, la temperatura, si va a llover, o invoque /clima.
argument-hint: "[ciudad opcional] [hoy|mañana|3dias]"
allowed-tools: Bash(curl:*)
---

# Clima local

Consulta el clima con el servicio gratuito **wttr.in** (no requiere API key).

## Argumentos

`$ARGUMENTS` puede contener:
- **Una ciudad** (p. ej. `Granada`, `Madrid`, `Ciudad de México`). Si no se indica, usa la ciudad por defecto del usuario: **Palencia, España** (`Palencia,Spain`).
- **Un periodo**: `hoy` (por defecto), `mañana` o `3dias`.

Para la URL, reemplaza los espacios de la ciudad por `+` (p. ej. `Ciudad+de+Mexico`). Si no hay ciudad, usa `Palencia,Spain` (`https://wttr.in/Palencia,Spain`). No uses la detección por IP.

## Pasos

1. **Clima actual** (siempre):
   ```bash
   curl -s --max-time 10 "https://wttr.in/<CIUDAD>?format=%l:+%c+%C,+%t+(sensación+%f),+humedad+%h,+viento+%w,+lluvia+%p,+UV+%u&lang=es"
   ```

2. **Pronóstico** (solo si se pidió `mañana` o `3dias`, o el usuario pregunta por días futuros):
   ```bash
   curl -s --max-time 10 "https://wttr.in/<CIUDAD>?format=j1&lang=es"
   ```
   Del JSON usa `weather[i]` (0 = hoy, 1 = mañana, 2 = pasado): `date`, `mintempC`, `maxtempC`, y de `hourly[]` el `chanceofrain` máximo y la descripción `lang_es[0].value` de las horas 9:00, 15:00 y 21:00 (`time` = `900`, `1500`, `2100`).

## Formato de respuesta

Responde en español, breve:

```
📍 <Ubicación>
🌡️ Ahora: <temp> (sensación <temp>) — <condición>
💧 Humedad <h> · 💨 Viento <w> · ☔ Lluvia <p>
```

Si hay pronóstico, añade una línea por día: `<día>: mín <min>° / máx <max>° — <condición>, <prob. lluvia>% lluvia`.

Termina con una recomendación corta y práctica si aplica (paraguas, abrigo, protector solar).

## Errores

- Si `curl` falla, tarda o devuelve `Unknown location`, dilo claramente y sugiere indicar la ciudad explícitamente (p. ej. `/clima Granada`).
- Si la ubicación devuelta no corresponde a la ciudad pedida (p. ej. otra Palencia), menciónalo para que el usuario la corrija.
