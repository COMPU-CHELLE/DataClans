# Mythic Shadows en Laravel

La consola de rendimiento vive dentro de Laravel: usuarios con roles, datos en base de datos,
registro por enlace de invitación y lectura de capturas desde el servidor.

## Puesta en marcha

1. Copia estos archivos sobre tu proyecto respetando las rutas, y **borra** los tres que lista `BORRAR.txt`.
2. En `.env` agrega tu clave de Anthropic (para leer capturas):

    ```
    ANTHROPIC_API_KEY=sk-ant-...
    ANTHROPIC_MODEL=claude-sonnet-5-5
    ```

3. Crea las tablas: `php artisan migrate`
   (quien ya tuviera acceso con la versión anterior pasa a ser administrador).
4. Crea tu usuario administrador (pide la contraseña por pantalla):

    ```
    php artisan mythic:user tu@correo.com --name="Tu Nombre"
    ```

5. Arranca como siempre (`composer dev`) y entra a `http://localhost:8000`.

La primera vez que entra un administrador con la base vacía, la página carga los datos de noviembre del
Excel y los guarda en la base. Esos datos viven en `resources/mythic/seed.json` (no en la página).

## Roles

|                                                                                         | Administrador | Manager | Jugador |
| --------------------------------------------------------------------------------------- | ------------- | ------- | ------- |
| Dashboard general, rosters, hoja de datos, jugadores, cierre de mes, histórico, banners | ✅            | ✅      | —       |
| Leer capturas de pantalla                                                               | ✅            | ✅      | —       |
| **Configuración** (puntos por posición, valor por kill)                                 | ✅            | —       | —       |
| Usuarios, invitaciones y datos iniciales                                                | ✅            | —       | —       |
| **Mi dashboard** (solo sus propios datos)                                               | —             | —       | ✅      |

Todo se aplica en el servidor, no solo escondiendo botones:

- Un jugador recibe de la API únicamente sus kills, sus partidas y su histórico. No recibe a otros jugadores,
  ni las kills de otros, ni los resultados por squad. Tampoco puede escribir.
- Un manager puede editar y cerrar el mes (cambia el mes de captura), pero si intenta cambiar los puntos por
  posición o el valor por kill, el servidor responde 403.
- El administrador no puede quitarse a sí mismo ni dejar el sistema sin ningún administrador.
- Un usuario sin rol no ve nada. Sin sesión, nada responde (401/302).

## Usuarios e invitaciones

En la barra superior, un administrador ve **Usuarios** (`/admin/users`):

- **Invitar a alguien al clan:** eliges el rol, el jugador (obligatorio para rol Jugador) y cuántos días
  vale el enlace (1, 3, 7, 14 o 30). Se crea un enlace de **un solo uso** que se muestra una única vez
  (en la base solo se guarda su hash). Quien lo abre pone su nombre, correo y contraseña, y entra ya con ese rol
  y vinculado a su jugador. Un enlace usado, vencido o cancelado muestra por qué ya no sirve.
- **Primero agrega al jugador** en la pestaña _Jugadores_ de la consola; después aparece en el desplegable.
- **Crear usuario directamente:** nombre, correo, contraseña inicial, rol y jugador.
- **Cambiar rol o jugador**, **eliminar** usuarios y **cancelar** invitaciones pendientes.
- Ya **no hay registro abierto**: `/register` no existe.

Por línea de comandos: `php artisan mythic:user correo --role=admin|manager|player` crea el usuario o le cambia
el rol; `--revoke` le quita el acceso.

## Qué se guarda y dónde

Tablas `mythic_*` (configuración, rosters, jugadores, captura del mes, histórico e invitaciones) y, en `users`,
las columnas `role` y `player_id`. El histórico guarda nombres (no ids), así que sobrevive a renombres y bajas.
Cada guardado lleva un número de **versión**: si dos personas editan a la vez, la segunda recibe un aviso en lugar
de pisar el trabajo de la primera.

## Verificación

`composer test` (Pint, PHPStan y 100 pruebas) pasa completo, igual que `npm run types:check` y `npm run check`.
Las pruebas cubren la matriz de acceso por rol, que un jugador no reciba datos ajenos, el límite del manager,
invitaciones (un solo uso, vencidas, canceladas, jugador ya tomado), gestión de usuarios y administrador único,
guardado con versiones, histórico y lectura de capturas con la API simulada.

## Para tener en cuenta

- Cada guardado reemplaza las capturas del mes completas; está pensado para unas pocas decenas de usuarios.
- Los diseños de banner que subas siguen guardados en el navegador de cada persona (no en la base).
- Respaldo: con SQLite basta copiar `database/database.sqlite`.
