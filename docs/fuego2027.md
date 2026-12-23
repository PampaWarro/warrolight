# Fuego 2027

La W conserva 1200 LEDs y se agregan diez tótems de 300 LEDs: 4200 en total.
La geometría conserva el orden de los seis tótems originales y agrega dos
pares exteriores. Cada gateway controla cinco clientes independientes.

| Grupo | Tótems | Hostname | Canal | Puerto UDP | LEDs |
|---|---|---|---|---|---|
| A | 1–5 | `warro-totems-gw.local` | 2 | 6677 | 1500 |
| B | 6–10 | `warro-totems-gw-b.local` | 7 | 6678 | 1500 |

Los dos transmiten a 5,5 Mbps (`WIFI_PHY_RATE_5M_L`). Los receptores del grupo A
conservan sus IDs 0–4 y canal 2. Los del grupo B usan IDs locales 0–4 y canal 7.
Los beacons conservan el formato de descubrimiento de los receptores originales.
La W se conecta por `fuego-esp32.local:2222`.

## Ejecutar

Desde `server/`:

```sh
node -r ts-node/register src/index.js fuego2027
```

Es también el setup predeterminado de `yarn start`. `initialProgram` selecciona
`PROGRAM_Main_fuego2024` al arrancar. La velocidad solicitada predeterminada es
60 FPS; los FPS reales dependen del programa, la red y la radio.

## Flashear

Desde `arduino/espnow-gw-eth`, seleccionar el perfil correspondiente:

```sh
pio run -e warro-totems-a-5-5m5 -t upload --upload-port PUERTO
pio run -e warro-totems-b-5-5m5 -t upload --upload-port PUERTO
```

Desde `arduino/espnow-client`, cada receptor B tiene su propio perfil:

| Tótem | Shape | Perfil | ID local | Chip detectado |
|---|---|---|---|---|
| 6 | `totemR3` | `warro-totem6-b` | 0 | ESP32 |
| 7 | `totemL4` | `warro-totem7-b` | 1 | ESP32 |
| 8 | `totemR4` | `warro-totem8-b` | 2 | ESP32 |
| 9 | `totemL5` | `warro-totem9-b` | 3 | ESP32-S2 |
| 10 | `totemR5` | `warro-totem10-b` | 4 | ESP32-S2 |

```sh
pio run -e warro-totem6-b -t upload --upload-port PUERTO
```

Cambiar el nombre del perfil para cada receptor. Los perfiles 9 y 10 usan
`esp32-s2-saola-1` como destino de compilación. Verificar el chip antes de
flashear otra placa. Un repuesto del tótem 10 usa el mismo perfil e ID 4.

El multiplexer conserva la inversión de cada tira. `all`, `totems`, `Warro`
y `wings` incluyen los diez tótems. Los nuevos pares exteriores también están
en `totemsExtExtExt` y `totemsExtExtExtExt`. Los presets que enumeran tótems
individuales necesitan nombrar los nuevos si quieren incluirlos.

## Comprobar funcionamiento

La UI muestra el contador de salida del gateway; no confirma la recepción
en cada tótem. Validar la recepción y la fluidez con ambos gateways en la red y a la
distancia real de uso.
